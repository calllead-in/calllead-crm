package com.calllead.crm

import android.Manifest
import android.content.Context
import android.os.Build
import android.provider.CallLog
import android.util.Base64
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL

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
    fun post(token: String, path: String, body: JSONObject, fast: Boolean = false): Res {
        val conn = URL(BuildConfig.API_BASE_URL + path).openConnection() as HttpURLConnection
        return try {
            conn.requestMethod = "POST"
            conn.connectTimeout = if (fast) 6_000 else 20_000
            conn.readTimeout = if (fast) 8_000 else 30_000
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
 *
 * What it syncs: calls from the phone's call log (outgoing, incoming, missed). The server keeps only calls whose
 * number belongs to a CRM lead of this agent and ignores everything else. No audio is read or uploaded.
 */
object CallSync {
    private val runLock = Any()
    class Outcome(val waiting: Int, val needLogin: Boolean)

    private const val AUTO_RETRIES = 8
    private const val BATCH = 50

    fun run(c: Context): Outcome = synchronized(runLock) {
        val token = Store.deviceToken(c) ?: return Outcome(0, true)    // not signed in on this phone yet
        val me = Store.userId(c)
        var waiting = resolvePending(c, me)
        scanCallLog(c, me)

        val todo = Store.ledger(c).filter { e ->
            val owner = e.optString("user")
            val mine = owner.isEmpty() || me.isEmpty() || owner == me
            val st = e.optString("state")
            mine && (st == State.PENDING || (st == State.FAILED && e.optInt("attempts") in 1 until AUTO_RETRIES))
        }

        for (chunk in todo.chunked(BATCH)) {
            val arr = org.json.JSONArray()
            for (e in chunk) arr.put(callJson(e))
            val r = Api.post(token, "/api/mobile/call-sync", JSONObject().put("calls", arr))
            if (r.code == 401) {
                Store.clearDevice(c)                       // revoked / signed out: link again next time the app opens
                return Outcome(waiting, true)
            }
            val results = r.body?.optJSONArray("results")
            if (r.code == 403 || r.code == 400 || r.code == 413) {
                for (e in chunk) Store.updateEntry(c, e.optString("id")) {
                    it.put("state", State.FAILED).put("err", r.body?.optString("error").orEmpty().ifEmpty { "Rejected by server" })
                        .put("attempts", AUTO_RETRIES)                          // needs a manual retry
                }
                continue
            }
            if (r.code !in 200..299 || results == null) {
                for (e in chunk) Store.updateEntry(c, e.optString("id")) {
                    it.put("state", State.FAILED).put("err", if (r.code == -1) "No internet connection" else "Server error (${r.code})")
                        .put("attempts", it.optInt("attempts") + 1)
                }
                waiting += chunk.size
                continue
            }
            val byId = HashMap<String, JSONObject>()
            for (i in 0 until results.length()) results.optJSONObject(i)?.let { byId[it.optString("android_call_id")] = it }
            for (e in chunk) {
                val id = e.optString("id")
                val res = byId[id]
                val status = res?.optString("status").orEmpty()
                if (status == "saved" || status == "updated" || status == "ignored") {
                    Store.updateEntry(c, id) {
                        it.put("state", State.SYNCED).put("err", "")
                        it.put("crm", status != "ignored")                          // false = not a CRM number, nothing stored
                    }
                } else {
                    Store.updateEntry(c, id) {
                        it.put("state", State.FAILED).put("err", res?.optString("reason").orEmpty().ifEmpty { "Not saved" })
                            .put("attempts", it.optInt("attempts") + 1)
                    }
                    waiting++
                }
            }
        }
        if (waiting == 0) Store.setLastSync(c, System.currentTimeMillis())
        Outcome(waiting, false)
    }

    private fun callJson(e: JSONObject): JSONObject {
        val dur = e.optLong("durSec")
        val type = e.optString("type").ifEmpty { "out" }
        val outcome = when (type) {
            "in" -> "incoming_connected"
            "missed" -> "incoming_missed"
            else -> if (dur > 0) "outgoing_connected" else "outgoing_not_connected"
        }
        return JSONObject()
            .put("android_call_id", e.optString("id"))
            .put("phone", e.optString("number"))
            .put("direction", if (type == "out") "outgoing" else if (type == "in") "incoming" else "missed")
            .put("call_direction", if (type == "out") "outgoing" else if (type == "in") "incoming" else "missed")
            .put("call_outcome", outcome)
            .put("duration_seconds", dur)
            .put("called_at", e.optLong("dateMs").toString())
    }

    /** Calls placed from the app: matched to the phone's call log so the exact call is tracked. Returns how many are unmatched. */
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
                    .put("id", id).put("user", owner.ifEmpty { me }).put("type", "out")
                    .put("number", entry.third.first).put("dateMs", entry.second).put("durSec", entry.third.second)
                    .put("state", State.PENDING).put("attempts", 0).put("err", "")
                    .put("updatedMs", now)
            )
        }
        Store.savePending(c, keep)
        return waiting
    }

    /** Picks up incoming, outgoing and missed calls from the call log since the last scan (never older history). */
    private fun scanCallLog(c: Context, me: String) {
        if (!c.granted(Manifest.permission.READ_CALL_LOG)) return
        val now = System.currentTimeMillis()
        // First run after login: pick up the last 24 h so the CRM is current straight away.
        val since = Store.lastScan(c).let { if (it <= 0L) now - 24 * 3600_000L else it }
        val ledger = Store.ledger(c)
        val known = ledger.map { it.optString("id") }.toHashSet()
        val byId = ledger.associateBy { it.optString("id") }
        var newest = since
        // Some phones write a call's duration to the call log a little after it ends. Look back 30 min so a
        // call first read with 0:00 is re-sent with its real duration.
        val lookback = minOf(since, now - 30 * 60_000L)
        try {
            c.contentResolver.query(
                CallLog.Calls.CONTENT_URI,
                arrayOf(CallLog.Calls._ID, CallLog.Calls.NUMBER, CallLog.Calls.DATE, CallLog.Calls.DURATION, CallLog.Calls.TYPE),
                "${CallLog.Calls.DATE} > ?",
                arrayOf(lookback.toString()),
                "${CallLog.Calls.DATE} ASC"
            )?.use { cur ->
                var n = 0
                while (cur.moveToNext() && n < 300) {
                    val number = cur.getString(1) ?: ""
                    val date = cur.getLong(2)
                    val dur = cur.getLong(3)
                    if (date > newest) newest = date
                    val type = when (cur.getInt(4)) {
                        CallLog.Calls.INCOMING_TYPE -> "in"
                        CallLog.Calls.OUTGOING_TYPE -> "out"
                        CallLog.Calls.MISSED_TYPE, CallLog.Calls.REJECTED_TYPE -> "missed"
                        else -> continue
                    }
                    if (last10(number).length < 10) continue                                   // private / short codes
                    val id = "${cur.getLong(0)}-$date"
                    if (known.contains(id)) {
                        val old = byId[id]
                        if (old != null && old.optLong("durSec") != dur && now - date < 30 * 60_000L) {
                            Store.updateEntry(c, id) {                         // duration arrived late: send it again
                                it.put("durSec", dur).put("state", State.PENDING).put("attempts", 0).put("err", "")
                            }
                        }
                        continue
                    }
                    known.add(id); n++
                    Store.addEntry(
                        c, JSONObject()
                            .put("id", id).put("user", me).put("type", type)
                            .put("number", number).put("dateMs", date).put("durSec", dur)
                            .put("state", State.PENDING).put("attempts", 0).put("err", "")
                            .put("updatedMs", now)
                    )
                }
            }
            Store.setLastScan(c, newest)
        } catch (e: Exception) { /* permission revoked mid-run: try again next time */ }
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
