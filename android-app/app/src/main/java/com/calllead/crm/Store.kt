package com.calllead.crm

import android.Manifest
import android.content.Context
import android.content.pm.PackageManager
import androidx.core.content.ContextCompat
import org.json.JSONArray
import org.json.JSONObject
import java.util.UUID

fun last10(s: String?): String = (s ?: "").filter { it.isDigit() }.takeLast(10)

fun Context.granted(perm: String) =
    ContextCompat.checkSelfPermission(this, perm) == PackageManager.PERMISSION_GRANTED

object State {
    const val PENDING = "pending"       // waiting for the call log / the recording file / the network
    const val SYNCED = "synced"
    const val FAILED = "failed"
    const val NOT_FOUND = "not_found"   // unused since recordings were removed (kept so older saved data still loads)
    const val BLOCKED = "blocked"       // company storage is full
}

/**
 * Small persistent store. Two lists live here:
 *  - pending: calls this app placed that are not yet found in the phone's call log
 *  - ledger:  every call being synced, with its state (powers the Call sync screen and the retries)
 */
object Store {
    private val lock = Any()
    private const val LEDGER_MAX = 300
    private fun p(c: Context) = c.getSharedPreferences("calllead", Context.MODE_PRIVATE)

    // ---------- who is signed in on this phone ----------
    fun installId(c: Context): String = synchronized(lock) {
        p(c).getString("installId", null)
            ?: UUID.randomUUID().toString().also { p(c).edit().putString("installId", it).apply() }
    }

    fun deviceToken(c: Context): String? = p(c).getString("devTok", null)?.let { SecureStore.decrypt(it) }
    fun userId(c: Context): String = p(c).getString("devUser", "") ?: ""

    fun saveDevice(c: Context, token: String, userId: String): Boolean {
        val enc = SecureStore.encrypt(token) ?: return false
        p(c).edit().putString("devTok", enc).putString("devUser", userId).apply()
        return true
    }

    fun clearDevice(c: Context) = p(c).edit().remove("devTok").remove("devUser").apply()

    // ---------- call-log scan watermark (only calls newer than this are picked up) ----------
    fun lastScan(c: Context): Long = p(c).getLong("lastScanMs", 0L)
    fun setLastScan(c: Context, ms: Long) = p(c).edit().putLong("lastScanMs", ms).apply()

    // ---------- last successful sync (shown next to the "Sync Call Logs" button) ----------
    fun lastSync(c: Context): Long = p(c).getLong("lastSyncMs", 0L)
    fun setLastSync(c: Context, ms: Long) = p(c).edit().putLong("lastSyncMs", ms).apply()

    /** The three permissions are granted. (A recordings folder is no longer required: recording was removed.) */
    fun setupComplete(c: Context): Boolean =
        c.granted(Manifest.permission.CALL_PHONE) &&
            c.granted(Manifest.permission.READ_CALL_LOG) &&
            c.granted(Manifest.permission.READ_PHONE_STATE)

    // ---------- calls placed from the app, not yet in the call log ----------
    fun pending(c: Context): JSONArray = synchronized(lock) {
        try { JSONArray(p(c).getString("pending", "[]")) } catch (e: Exception) { JSONArray() }
    }

    fun addPending(c: Context, number: String) = synchronized(lock) {
        val a = pending(c)
        a.put(JSONObject().put("number", number).put("startMs", System.currentTimeMillis()).put("user", userId(c)))
        p(c).edit().putString("pending", a.toString()).apply()
    }

    fun savePending(c: Context, list: List<JSONObject>) = synchronized(lock) {
        val a = JSONArray()
        list.forEach { a.put(it) }
        p(c).edit().putString("pending", a.toString()).apply()
    }

    // ---------- ledger ----------
    fun ledger(c: Context): List<JSONObject> = synchronized(lock) { readLedger(c) }

    private fun readLedger(c: Context): MutableList<JSONObject> {
        val out = ArrayList<JSONObject>()
        try {
            val a = JSONArray(p(c).getString("ledger", "[]"))
            for (i in 0 until a.length()) out.add(a.getJSONObject(i))
        } catch (e: Exception) { /* empty */ }
        return out
    }

    private fun writeLedger(c: Context, list: MutableList<JSONObject>) {
        if (list.size > LEDGER_MAX) {
            list.sortBy { it.optLong("dateMs") }
            while (list.size > LEDGER_MAX) {
                val i = list.indexOfFirst { it.optString("state") == State.SYNCED }
                list.removeAt(if (i >= 0) i else 0)
            }
        }
        val a = JSONArray()
        list.forEach { a.put(it) }
        p(c).edit().putString("ledger", a.toString()).apply()
    }

    fun addEntry(c: Context, e: JSONObject): Boolean = synchronized(lock) {
        val list = readLedger(c)
        if (list.any { it.optString("id") == e.optString("id") }) return false
        list.add(e)
        writeLedger(c, list)
        true
    }

    fun updateEntry(c: Context, id: String, change: (JSONObject) -> Unit) = synchronized(lock) {
        val list = readLedger(c)
        val e = list.firstOrNull { it.optString("id") == id } ?: return@synchronized
        change(e)
        e.put("updatedMs", System.currentTimeMillis())
        writeLedger(c, list)
    }

    /** Puts failed / not-found / blocked calls back in the queue. [wide] = look for the file in a wider time window. */
    fun requeue(c: Context, onlyId: String? = null) = synchronized(lock) {
        val list = readLedger(c)
        for (e in list) {
            if (onlyId != null && e.optString("id") != onlyId) continue
            val s = e.optString("state")
            if (s == State.FAILED || s == State.NOT_FOUND || s == State.BLOCKED) {
                e.put("state", State.PENDING).put("attempts", 0).put("err", "").put("manual", true)
                e.put("updatedMs", System.currentTimeMillis())
            }
        }
        writeLedger(c, list)
    }

    fun counts(c: Context): IntArray {                    // [synced, waiting, failed, notFound, blocked]
        val n = IntArray(5)
        for (e in ledger(c)) when (e.optString("state")) {
            State.SYNCED -> n[0]++
            State.PENDING -> n[1]++
            State.FAILED -> n[2]++
            State.NOT_FOUND -> n[3]++
            State.BLOCKED -> n[4]++
        }
        return n
    }
}
