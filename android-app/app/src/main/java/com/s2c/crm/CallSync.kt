package com.s2c.crm

import android.Manifest
import android.content.Context
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.provider.CallLog
import android.provider.MediaStore
import androidx.core.content.ContextCompat
import androidx.documentfile.provider.DocumentFile
import org.json.JSONArray
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL
import kotlin.math.abs

/** Small persistent store: calls the app placed (waiting to sync) and the optional recordings folder. */
object Store {
    private val lock = Any()
    private fun p(c: Context) = c.getSharedPreferences("s2c", Context.MODE_PRIVATE)

    fun pending(c: Context): JSONArray = synchronized(lock) {
        try { JSONArray(p(c).getString("pending", "[]")) } catch (e: Exception) { JSONArray() }
    }

    fun addPending(c: Context, number: String) = synchronized(lock) {
        val a = pending(c)
        a.put(JSONObject().put("number", number).put("startMs", System.currentTimeMillis()))
        p(c).edit().putString("pending", a.toString()).apply()
    }

    /** Remove finished entries (by startMs) from the freshest list, so calls added meanwhile are kept. */
    fun removePending(c: Context, done: Set<Long>) = synchronized(lock) {
        val src = pending(c)
        val out = JSONArray()
        for (i in 0 until src.length()) {
            val o = src.getJSONObject(i)
            if (o.optLong("startMs") !in done) out.put(o)
        }
        p(c).edit().putString("pending", out.toString()).apply()
    }

    fun addMissing(c: Context) = synchronized(lock) {
        p(c).edit().putInt("missing", p(c).getInt("missing", 0) + 1).apply()
    }

    /** Number of connected calls synced without a recording since last asked (resets to 0). */
    fun takeMissing(c: Context): Int = synchronized(lock) {
        val n = p(c).getInt("missing", 0)
        if (n > 0) p(c).edit().putInt("missing", 0).apply()
        n
    }

    fun recFolder(c: Context): String? = p(c).getString("recFolder", null)
    fun setRecFolder(c: Context, uri: String?) = p(c).edit().putString("recFolder", uri).apply()
    fun setupSeen(c: Context) = p(c).getBoolean("setupSeen", false)
    fun markSetupSeen(c: Context) = p(c).edit().putBoolean("setupSeen", true).apply()
}

fun last10(s: String?): String = (s ?: "").filter { it.isDigit() }.takeLast(10)

fun Context.granted(perm: String) =
    ContextCompat.checkSelfPermission(this, perm) == PackageManager.PERMISSION_GRANTED

fun Context.audioPermission(): String =
    if (Build.VERSION.SDK_INT >= 33) Manifest.permission.READ_MEDIA_AUDIO
    else Manifest.permission.READ_EXTERNAL_STORAGE

class CallEntry(val id: Long, val number: String, val date: Long, val durationSec: Long)
class Recording(val uri: Uri, val name: String, val mime: String, val size: Long)

object CallSync {
    @Volatile private var running = false

    /**
     * Sync the calls this app placed. Returns how many are still waiting (call again later),
     * or -1 if a sync is already running.
     */
    fun run(c: Context, token: String): Int {
        if (running) return -1
        running = true
        try {
            val pending = Store.pending(c)
            val done = HashSet<Long>()
            var waiting = 0
            val now = System.currentTimeMillis()
            for (i in 0 until pending.length()) {
                val p = pending.getJSONObject(i)
                val startMs = p.optLong("startMs")
                if (now - startMs > 24 * 3600_000L) { done.add(startMs); continue }   // give up after 24h
                val entry = findCallLogEntry(c, p.optString("number"), startMs)
                if (entry == null) { waiting++; continue }                             // call log not written yet
                val endMs = entry.date + entry.durationSec * 1000
                val rec = if (entry.durationSec > 0) RecordingFinder.find(c, entry, endMs) else null
                if (entry.durationSec > 0 && rec == null && now < endMs + 10 * 60_000L) {
                    waiting++; continue                                                // recording may still be saving
                }
                if (Uploader.send(c, token, entry, rec)) {
                    done.add(startMs)
                    if (entry.durationSec > 0 && rec == null) Store.addMissing(c)   // connected call, no recording found
                } else waiting++
            }
            Store.removePending(c, done)
            return waiting
        } catch (e: Exception) {
            return 1
        } finally {
            running = false
        }
    }

    private fun findCallLogEntry(c: Context, number: String, startMs: Long): CallEntry? {
        if (!c.granted(Manifest.permission.READ_CALL_LOG)) return null
        val want = last10(number)
        c.contentResolver.query(
            CallLog.Calls.CONTENT_URI,
            arrayOf(CallLog.Calls._ID, CallLog.Calls.NUMBER, CallLog.Calls.DATE, CallLog.Calls.DURATION, CallLog.Calls.TYPE),
            "${CallLog.Calls.DATE} >= ?",
            arrayOf((startMs - 60_000).toString()),
            "${CallLog.Calls.DATE} ASC"
        )?.use { cur ->
            while (cur.moveToNext()) {
                val type = cur.getInt(4)
                val n = cur.getString(1)
                if (type == CallLog.Calls.OUTGOING_TYPE && last10(n) == want) {
                    return CallEntry(cur.getLong(0), n ?: number, cur.getLong(2), cur.getLong(3))
                }
            }
        }
        return null
    }
}

/** Finds the file the phone's own dialer saved for a call (we never record audio ourselves). */
object RecordingFinder {
    private val EXT_MIME = mapOf(
        "m4a" to "audio/mp4", "mp4" to "audio/mp4", "aac" to "audio/aac", "amr" to "audio/amr",
        "3gp" to "audio/3gpp", "mp3" to "audio/mpeg", "wav" to "audio/wav", "ogg" to "audio/ogg", "opus" to "audio/ogg"
    )

    private fun mimeFor(name: String, reported: String?): String? {
        if (reported != null && reported.startsWith("audio/")) return reported
        return EXT_MIME[name.substringAfterLast('.', "").lowercase()]
    }

    private fun score(name: String, path: String, wantDigits: String, timeMs: Long, startMs: Long): Int {
        var s = 0
        if (wantDigits.length >= 7 && name.filter { it.isDigit() }.contains(wantDigits.takeLast(7))) s += 100
        if (path.contains("call")) s += 20
        s -= (abs(timeMs - startMs) / 10_000).toInt()
        return s
    }

    @Suppress("DEPRECATION")
    fun find(c: Context, e: CallEntry, endMs: Long): Recording? {
        val lo = e.date - 90_000
        val hi = endMs + 5 * 60_000
        val want = last10(e.number)
        var best: Recording? = null
        var bestScore = Int.MIN_VALUE

        // 1) MediaStore (needs the audio permission). Most dialers' recordings are indexed here.
        if (c.granted(c.audioPermission())) {
            val loSec = (lo / 1000).toString()
            c.contentResolver.query(
                MediaStore.Audio.Media.EXTERNAL_CONTENT_URI,
                arrayOf(
                    MediaStore.Audio.Media._ID, MediaStore.Audio.Media.DISPLAY_NAME, MediaStore.Audio.Media.MIME_TYPE,
                    MediaStore.Audio.Media.SIZE, MediaStore.Audio.Media.DATE_ADDED,
                    MediaStore.Audio.Media.DATE_MODIFIED, MediaStore.Audio.Media.DATA
                ),
                "${MediaStore.Audio.Media.DATE_ADDED} >= ? OR ${MediaStore.Audio.Media.DATE_MODIFIED} >= ?",
                arrayOf(loSec, loSec),
                "${MediaStore.Audio.Media.DATE_ADDED} DESC"
            )?.use { cur ->
                var seen = 0
                while (cur.moveToNext() && seen++ < 150) {
                    val name = cur.getString(1) ?: continue
                    val size = cur.getLong(3)
                    val t = maxOf(cur.getLong(4), cur.getLong(5)) * 1000
                    val path = (cur.getString(6) ?: "").lowercase()
                    if (size <= 0 || t < lo || cur.getLong(4) * 1000 > hi) continue
                    // must look like a call recording, not music/voice notes
                    val look = path.contains("call") || name.lowercase().contains("call") || path.contains("record") || path.contains("rec")
                    if (!look) continue
                    val mime = mimeFor(name, cur.getString(2)) ?: continue
                    val sc = score(name, path, want, cur.getLong(4) * 1000, e.date)
                    if (sc > bestScore) {
                        bestScore = sc
                        val uri = Uri.withAppendedPath(MediaStore.Audio.Media.EXTERNAL_CONTENT_URI, cur.getLong(0).toString())
                        best = Recording(uri, name, mime, size)
                    }
                }
            }
        }
        if (best != null) return best

        // 2) Folder the user picked in setup (for phones that keep recordings outside MediaStore).
        val tree = Store.recFolder(c) ?: return null
        val root = try { DocumentFile.fromTreeUri(c, Uri.parse(tree)) } catch (ex: Exception) { null } ?: return null
        fun walk(dir: DocumentFile, depth: Int) {
            val files = try { dir.listFiles() } catch (ex: Exception) { return }
            for (f in files) {
                if (f.isDirectory) { if (depth < 2) walk(f, depth + 1); continue }
                val name = f.name ?: continue
                val t = f.lastModified()
                if (f.length() <= 0 || t < lo || t > hi + 5 * 60_000) continue
                val mime = mimeFor(name, f.type) ?: continue
                val sc = score(name, "call", want, t, e.date)
                if (sc > bestScore) { bestScore = sc; best = Recording(f.uri, name, mime, f.length()) }
            }
        }
        walk(root, 0)
        return best
    }
}

object Uploader {
    private fun postJson(token: String, path: String, body: JSONObject): JSONObject? {
        val conn = URL(BuildConfig.BASE_URL + path).openConnection() as HttpURLConnection
        return try {
            conn.requestMethod = "POST"
            conn.connectTimeout = 20_000
            conn.readTimeout = 30_000
            conn.doOutput = true
            conn.setRequestProperty("Content-Type", "application/json")
            conn.setRequestProperty("Authorization", "Bearer $token")
            conn.outputStream.use { it.write(body.toString().toByteArray()) }
            if (conn.responseCode !in 200..299) null
            else JSONObject(conn.inputStream.bufferedReader().readText())
        } catch (e: Exception) { null } finally { conn.disconnect() }
    }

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

    fun send(c: Context, token: String, e: CallEntry, rec: Recording?): Boolean {
        val meta = JSONObject()
            .put("device_call_id", "${e.id}-${e.date}")
            .put("phone", e.number)
            .put("direction", "outgoing")
            .put("started_at_ms", e.date)
            .put("duration_seconds", e.durationSec)
            .put("has_recording", rec != null)
            .put("mime", rec?.mime ?: "")
            .put("size", rec?.size ?: 0L)
            .put("device_info", JSONObject()
                .put("brand", Build.MANUFACTURER).put("model", Build.MODEL)
                .put("android", Build.VERSION.SDK_INT).put("app", BuildConfig.VERSION_NAME))
        val r = postJson(token, "/api/mobile/call-sync", meta) ?: return false
        val upload = r.optJSONObject("upload")
        if (rec != null && upload != null) {
            if (!putFile(c, upload.getString("url"), rec)) return false
            postJson(token, "/api/mobile/call-sync", JSONObject().put("action", "confirm").put("id", r.getString("id")))
                ?: return false
        }
        return true
    }
}
