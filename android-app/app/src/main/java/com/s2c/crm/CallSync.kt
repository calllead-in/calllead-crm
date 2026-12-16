package com.s2c.crm

import android.Manifest
import android.content.Context
import android.net.Uri
import android.os.Build
import android.provider.CallLog
import android.provider.DocumentsContract
import android.util.Base64
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL
import kotlin.math.abs

class Recording(val uri: Uri, val name: String, val mime: String, val size: Long)

/** Decodes the user id out of a Supabase login token (no verification needed here; the server verifies). */
object Jwt {
    fun subject(token: String): String = try {
        val part = token.split(".")[1]
        val json = String(Base64.decode(part, Base64.URL_SAFE or Base64.NO_PADDING or Base64.NO_WRAP), Charsets.UTF_8)
        JSONObject(json).optString("sub")
    } catch (e: Exception) { "" }
}

object Api {
    class Res(val code: Int, val body: JSONObject?)

    /** code -1 = no network / timeout. */
    fun post(token: String, path: String, body: JSONObject): Res {
        val conn = URL(BuildConfig.API_BASE_URL + path).openConnection() as HttpURLConnection
        return try {
            conn.requestMethod = "POST"
            conn.connectTimeout = 20_000
            conn.readTimeout = 30_000
            conn.doOutput = true
            conn.setRequestProperty("Content-Type", "application/json")
            conn.setRequestProperty("Authorization", "Bearer $token")
            conn.outputStream.use { it.write(body.toString().toByteArray()) }
            val code = conn.responseCode
            val stream = if (code in 200..299) conn.inputStream else conn.errorStream
            val text = stream?.bufferedReader()?.use { it.readText() } ?: ""
            Res(code, try { JSONObject(text) } catch (e: Exception) { null })
        } catch (e: Exception) { Res(-1, null) } finally { conn.disconnect() }
    }
}

/** Links this phone to the signed-in CRM user and gets the device token used for background sync. */
object Device {
    fun register(c: Context, loginToken: String, userId: String): Boolean {
        val body = JSONObject()
            .put("install_id", Store.installId(c))
            .put("label", "${Build.MANUFACTURER} ${Build.MODEL}")
            .put("app_version", BuildConfig.VERSION_NAME)
        val r = Api.post(loginToken, "/api/mobile/device", body)
        val tok = r.body?.optString("token") ?: ""
        if (r.code !in 200..299 || tok.isEmpty()) return false
        return Store.saveDevice(c, tok, userId)
    }
}

/**
 * The sync engine. Runs inside WorkManager (see SyncWork.kt), so it works while the app is closed
 * and is retried automatically with exponential backoff when the phone is offline.
 */
object CallSync {
    private val runLock = Any()
    class Outcome(val waiting: Int, val needLogin: Boolean)

    private const val AUTO_RETRIES = 8

    fun run(c: Context): Outcome = synchronized(runLock) {
        val token = Store.deviceToken(c) ?: return Outcome(0, true)    // not signed in on this phone yet
        val me = Store.userId(c)
        var waiting = resolvePending(c, me)

        val now = System.currentTimeMillis()
        val claimed = HashSet<String>()
        Store.ledger(c).forEach { e -> e.optString("rec").takeIf { it.isNotEmpty() }?.let { claimed.add(it) } }

        for (e in Store.ledger(c)) {
            val owner = e.optString("user")
            if (owner.isNotEmpty() && me.isNotEmpty() && owner != me) continue   // belongs to another user of this phone
            val st = e.optString("state")
            val retryable = st == State.PENDING || (st == State.FAILED && e.optInt("attempts") in 1 until AUTO_RETRIES)
            if (!retryable) continue

            val id = e.optString("id")
            val durSec = e.optLong("durSec")
            val manual = e.optBoolean("manual")
            val endMs = e.optLong("dateMs") + durSec * 1000
            val rec = if (durSec > 0) RecordingFinder.find(c, e, manual, claimed) else null

            // The phone may still be saving the file: give it 10 minutes after the call ended.
            if (durSec > 0 && rec == null && !manual && now < endMs + 10 * 60_000L) { waiting++; continue }

            val res = Uploader.send(c, token, e, rec)
            when (res.kind) {
                Uploader.Kind.OK -> {
                    val notFound = durSec > 0 && rec == null
                    Store.updateEntry(c, id) {
                        it.put("state", if (notFound) State.NOT_FOUND else State.SYNCED)
                        it.put("err", if (notFound) "No recording file found in the chosen folder" else "")
                        it.put("manual", false)
                        if (rec != null) it.put("rec", rec.uri.toString()).put("recName", rec.name)
                    }
                    if (rec != null) claimed.add(rec.uri.toString())
                }
                Uploader.Kind.RETRY -> {
                    Store.updateEntry(c, id) {
                        it.put("state", State.FAILED).put("err", res.msg).put("attempts", it.optInt("attempts") + 1)
                    }
                    waiting++
                }
                Uploader.Kind.REJECTED -> Store.updateEntry(c, id) {
                    it.put("state", State.FAILED).put("err", res.msg).put("attempts", AUTO_RETRIES)   // needs a manual retry
                }
                Uploader.Kind.BLOCKED -> Store.updateEntry(c, id) {
                    it.put("state", State.BLOCKED).put("err", res.msg)
                }
                Uploader.Kind.AUTH -> {
                    Store.clearDevice(c)                       // revoked / signed out: link again next time the app opens
                    return Outcome(waiting, true)
                }
            }
        }
        Outcome(waiting, false)
    }

    /** Matches calls placed from the app to the phone's call log and puts them in the ledger. Returns how many are still unmatched. */
    private fun resolvePending(c: Context, me: String): Int {
        val list = Store.pending(c)
        if (list.length() == 0) return 0
        val known = Store.ledger(c).map { it.optString("id") }.toHashSet()
        val keep = ArrayList<JSONObject>()
        val now = System.currentTimeMillis()
        var waiting = 0
        for (i in 0 until list.length()) {
            val p = list.getJSONObject(i)
            val startMs = p.optLong("startMs")
            if (now - startMs > 24 * 3600_000L) continue                                   // give up after 24h
            val owner = p.optString("user")
            if (owner.isNotEmpty() && me.isNotEmpty() && owner != me) { keep.add(p); continue }
            val entry = findCallLogEntry(c, p.optString("number"), startMs, known)
            if (entry == null) { keep.add(p); waiting++; continue }                        // call log not written yet
            val id = "${entry.first}-${entry.second}"
            known.add(id)
            Store.addEntry(
                c, JSONObject()
                    .put("id", id).put("user", owner.ifEmpty { me })
                    .put("number", entry.third.first).put("dateMs", entry.second).put("durSec", entry.third.second)
                    .put("state", State.PENDING).put("attempts", 0).put("err", "")
                    .put("updatedMs", now)
            )
        }
        Store.savePending(c, keep)
        return waiting
    }

    /** Returns Triple(callLogId, dateMs, Pair(number, durationSec)) of the first outgoing call to [number] since [startMs]. */
    private fun findCallLogEntry(c: Context, number: String, startMs: Long, known: Set<String>): Triple<Long, Long, Pair<String, Long>>? {
        if (!c.granted(Manifest.permission.READ_CALL_LOG)) return null
        val want = last10(number)
        try {
            c.contentResolver.query(
                CallLog.Calls.CONTENT_URI,
                arrayOf(CallLog.Calls._ID, CallLog.Calls.NUMBER, CallLog.Calls.DATE, CallLog.Calls.DURATION, CallLog.Calls.TYPE),
                "${CallLog.Calls.DATE} >= ?",
                arrayOf((startMs - 60_000).toString()),
                "${CallLog.Calls.DATE} ASC"
            )?.use { cur ->
                while (cur.moveToNext()) {
                    val n = cur.getString(1)
                    if (cur.getInt(4) != CallLog.Calls.OUTGOING_TYPE || last10(n) != want) continue
                    val id = "${cur.getLong(0)}-${cur.getLong(2)}"
                    if (known.contains(id)) continue
                    return Triple(cur.getLong(0), cur.getLong(2), Pair(n ?: number, cur.getLong(3)))
                }
            }
        } catch (e: Exception) { /* permission revoked mid-run */ }
        return null
    }
}

/**
 * Finds the file the phone's own dialer saved for a call. We never record audio ourselves.
 * Reads ONLY the folder the user picked (Storage Access Framework): no broad storage permission needed.
 */
object RecordingFinder {
    private val EXT_MIME = mapOf(
        "m4a" to "audio/mp4", "mp4" to "audio/mp4", "aac" to "audio/aac", "amr" to "audio/amr",
        "3gp" to "audio/3gpp", "mp3" to "audio/mpeg", "wav" to "audio/wav", "ogg" to "audio/ogg", "opus" to "audio/ogg"
    )

    // File extension first: some providers report odd types (e.g. audio/mp4a-latm) the server does not accept.
    private fun mimeFor(name: String, reported: String?): String? {
        EXT_MIME[name.substringAfterLast('.', "").lowercase()]?.let { return it }
        return if (reported != null && EXT_MIME.values.contains(reported)) reported else null
    }

    class Candidate(val uri: Uri, val name: String, val mime: String, val size: Long, val modified: Long)

    fun hasAccess(c: Context, tree: Uri): Boolean =
        c.contentResolver.persistedUriPermissions.any { it.uri == tree && it.isReadPermission }

    /** Audio files in the picked folder (and up to [maxDepth] sub-folders), using one fast query per folder. */
    fun listAudio(c: Context, tree: Uri, maxDepth: Int = 2, cap: Int = 6000): List<Candidate> {
        val out = ArrayList<Candidate>()
        val rootId = try { DocumentsContract.getTreeDocumentId(tree) } catch (e: Exception) { return out }

        fun walk(docId: String, depth: Int) {
            if (out.size >= cap) return
            val children = DocumentsContract.buildChildDocumentsUriUsingTree(tree, docId)
            try {
                c.contentResolver.query(
                    children,
                    arrayOf(
                        DocumentsContract.Document.COLUMN_DOCUMENT_ID,
                        DocumentsContract.Document.COLUMN_DISPLAY_NAME,
                        DocumentsContract.Document.COLUMN_MIME_TYPE,
                        DocumentsContract.Document.COLUMN_LAST_MODIFIED,
                        DocumentsContract.Document.COLUMN_SIZE
                    ),
                    null, null, null
                )?.use { cur ->
                    while (cur.moveToNext() && out.size < cap) {
                        val id = cur.getString(0) ?: continue
                        val name = cur.getString(1) ?: continue
                        val type = cur.getString(2)
                        if (type == DocumentsContract.Document.MIME_TYPE_DIR) {
                            if (depth < maxDepth) walk(id, depth + 1)
                            continue
                        }
                        val mime = mimeFor(name, type) ?: continue
                        val size = cur.getLong(4)
                        if (size <= 0) continue
                        out.add(Candidate(DocumentsContract.buildDocumentUriUsingTree(tree, id), name, mime, size, cur.getLong(3)))
                    }
                }
            } catch (e: Exception) { /* folder removed or access revoked */ }
        }
        walk(rootId, 0)
        return out
    }

    /** Best file for this call: close to the call's end time and/or with the number in its name. */
    fun find(c: Context, e: JSONObject, manual: Boolean, claimed: Set<String>): Recording? {
        val tree = Store.recFolder(c)?.let { Uri.parse(it) } ?: return null
        if (!hasAccess(c, tree)) return null
        val start = e.optLong("dateMs")
        val end = start + e.optLong("durSec") * 1000
        val want = last10(e.optString("number"))
        val lo = start - 90_000L
        val hi = end + (if (manual) 30 else 5) * 60_000L
        val now = System.currentTimeMillis()

        var best: Candidate? = null
        var bestScore = Int.MIN_VALUE
        for (f in listAudio(c, tree)) {
            if (claimed.contains(f.uri.toString())) continue                    // already used for another call
            val nameMatch = want.length >= 7 && f.name.filter { it.isDigit() }.contains(want.takeLast(7))
            val t = f.modified
            val inWindow = t in lo..hi
            val nearByName = nameMatch && t in (start - 10 * 60_000L)..(end + 30 * 60_000L)
            if (!(inWindow || nearByName || (t <= 0L && nameMatch))) continue
            if (t > 0L && now - t < 5_000L) continue                            // still being written
            var score = if (nameMatch) 100 else 0
            if (t > 0L) score -= (abs(t - end) / 10_000L).toInt()
            if (score > bestScore) { bestScore = score; best = f }
        }
        return best?.let { Recording(it.uri, it.name, it.mime, it.size) }
    }
}

object Uploader {
    enum class Kind { OK, RETRY, REJECTED, BLOCKED, AUTH }
    class Result(val kind: Kind, val msg: String = "")

    private fun putFile(c: Context, url: String, rec: Recording): Boolean {
        val conn = URL(url).openConnection() as HttpURLConnection
        return try {
            conn.requestMethod = "PUT"
            conn.connectTimeout = 20_000
            conn.readTimeout = 120_000
            conn.doOutput = true
            conn.setFixedLengthStreamingMode(rec.size)
            conn.setRequestProperty("Content-Type", rec.mime)
            val input = c.contentResolver.openInputStream(rec.uri) ?: return false
            input.use { i -> conn.outputStream.use { o -> i.copyTo(o) } }
            conn.responseCode in 200..299
        } catch (e: Exception) { false } finally { conn.disconnect() }
    }

    fun send(c: Context, token: String, e: JSONObject, rec: Recording?): Result {
        val durSec = e.optLong("durSec")
        val meta = JSONObject()
            .put("device_call_id", e.optString("id"))
            .put("phone", e.optString("number"))
            .put("direction", "outgoing")
            .put("started_at_ms", e.optLong("dateMs"))
            .put("duration_seconds", durSec)
            .put("has_recording", rec != null)
            .put("recording_state", if (rec == null && durSec > 0) "not_found" else "")
            .put("mime", rec?.mime ?: "")
            .put("size", rec?.size ?: 0L)
            .put("device_info", JSONObject()
                .put("brand", Build.MANUFACTURER).put("model", Build.MODEL)
                .put("android", Build.VERSION.SDK_INT).put("app", BuildConfig.VERSION_NAME))

        val r = Api.post(token, "/api/mobile/call-sync", meta)
        if (r.code == 401) return Result(Kind.AUTH)
        if (r.code == 403) return Result(Kind.REJECTED, "This account is not allowed to sync")
        val body = r.body
        if (r.code !in 200..299 || body == null) {
            return Result(Kind.RETRY, if (r.code == -1) "No internet connection" else "Server error (${r.code})")
        }
        if (body.optString("blocked") == "quota") return Result(Kind.BLOCKED, "Company storage is full")
        val rejected = body.optString("rejected")
        if (rejected.isNotEmpty()) return Result(Kind.REJECTED, rejected)

        val upload = body.optJSONObject("upload")
        if (rec != null && upload != null) {
            if (!putFile(c, upload.getString("url"), rec)) return Result(Kind.RETRY, "Upload interrupted")
            val ok = Api.post(token, "/api/mobile/call-sync", JSONObject().put("action", "confirm").put("id", body.getString("id")))
            if (ok.code !in 200..299) return Result(Kind.RETRY, "Could not confirm upload")
        }
        return Result(Kind.OK)
    }
}
