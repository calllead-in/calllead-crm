package com.calllead.crm

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.telephony.TelephonyManager
import androidx.work.BackoffPolicy
import androidx.work.Constraints
import androidx.work.ExistingPeriodicWorkPolicy
import androidx.work.ExistingWorkPolicy
import androidx.work.NetworkType
import androidx.work.OneTimeWorkRequest
import androidx.work.PeriodicWorkRequest
import androidx.work.WorkManager
import androidx.work.Worker
import androidx.work.WorkerParameters
import org.json.JSONObject
import java.util.concurrent.TimeUnit

/** Background job: read the call log and upload new calls. Android re-runs it with exponential backoff when it asks to retry. */
class SyncWorker(ctx: Context, params: WorkerParameters) : Worker(ctx, params) {
    override fun doWork(): Result {
        val out = try {
            CallSync.run(applicationContext)
        } catch (e: Exception) {
            return if (runAttemptCount < 6) Result.retry() else Result.success()
        }
        if (out.needLogin) return Result.success()                 // nothing to do until the user signs in on this phone
        return if (out.waiting > 0 && runAttemptCount < 8) Result.retry() else Result.success()
    }
}

/** User-triggered sync with a result message (runs on a worker thread, reports on the main thread). */
object ManualSync {
    @Volatile var running = false
        private set

    fun start(c: Context, onStart: () -> Unit = {}, onDone: (message: String, ok: Boolean) -> Unit) {
        if (running) return
        running = true
        val app = c.applicationContext
        val main = android.os.Handler(android.os.Looper.getMainLooper())
        main.post { onStart() }
        Thread {
            var msg: String
            var ok = false
            try {
                if (!app.granted(android.Manifest.permission.READ_CALL_LOG)) {
                    msg = "Call log permission is off. Open Setup and tap Allow."
                } else {
                    val out = CallSync.run(app)
                    when {
                        out.needLogin -> msg = "Sign in to the CRM on this phone first."
                        out.waiting > 0 -> msg = "${out.waiting} call${if (out.waiting == 1) "" else "s"} could not sync yet (will retry automatically)."
                        else -> { msg = "Call logs synced."; ok = true }
                    }
                }
            } catch (e: Exception) {
                msg = "Sync failed. Check your internet connection and try again."
            }
            running = false
            main.post { onDone(msg, ok) }
        }.start()
    }

    fun lastSyncText(c: Context): String {
        val t = Store.lastSync(c)
        return if (t <= 0L) "Last synced: never"
        else "Last synced: " + java.text.SimpleDateFormat("d MMM, HH:mm", java.util.Locale.getDefault()).format(java.util.Date(t))
    }
}

object SyncScheduler {
    private val onlineOnly = Constraints.Builder().setRequiredNetworkType(NetworkType.CONNECTED).build()

    /** Run a sync soon. Waits for a network connection if the phone is offline, then backs off 30s, 1m, 2m... on trouble. */
    fun now(c: Context, delaySeconds: Long = 0) {
        val req = OneTimeWorkRequest.Builder(SyncWorker::class.java)
            .setConstraints(onlineOnly)
            .setBackoffCriteria(BackoffPolicy.EXPONENTIAL, 30, TimeUnit.SECONDS)
            .setInitialDelay(delaySeconds, TimeUnit.SECONDS)
            .build()
        WorkManager.getInstance(c).enqueueUniqueWork("calllead-sync", ExistingWorkPolicy.APPEND_OR_REPLACE, req)
    }

    /** Safety net: also sync every 30 minutes, so nothing is left behind after a long offline period. */
    fun ensurePeriodic(c: Context) {
        val req = PeriodicWorkRequest.Builder(SyncWorker::class.java, 30, TimeUnit.MINUTES)
            .setConstraints(onlineOnly)
            .build()
        WorkManager.getInstance(c).enqueueUniquePeriodicWork("calllead-sync-periodic", ExistingPeriodicWorkPolicy.KEEP, req)
    }
}

/**
 * Phone-state receiver (needs READ_PHONE_STATE; the caller's number needs READ_CALL_LOG).
 *  - incoming call rings / is answered / ends or is missed -> tells the CRM so the laptop shows its pop-up
 *  - any call ends -> starts a background sync (a short delay lets the phone write its call-log entry first)
 * Only the number is sent, and the server ignores numbers that are not CRM customers of this agent.
 */
class CallStateReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        if (intent.action != TelephonyManager.ACTION_PHONE_STATE_CHANGED) return
        val state = intent.getStringExtra(TelephonyManager.EXTRA_STATE) ?: return
        val number = intent.getStringExtra(TelephonyManager.EXTRA_INCOMING_NUMBER)
        val app = context.applicationContext
        val prefs = app.getSharedPreferences("calllead", Context.MODE_PRIVATE)
        val idle = TelephonyManager.EXTRA_STATE_IDLE
        val ringing = TelephonyManager.EXTRA_STATE_RINGING
        val offhook = TelephonyManager.EXTRA_STATE_OFFHOOK
        val last = prefs.getString("lastCallState", idle) ?: idle

        var ringId = prefs.getString("ringId", "") ?: ""
        var ringNum = prefs.getString("ringNum", "") ?: ""
        var posted = prefs.getBoolean("ringPosted", false)
        var event: String? = null

        if (state == ringing) {
            if (last != ringing) { ringId = "ring-${System.currentTimeMillis()}"; ringNum = ""; posted = false }
            if (!number.isNullOrBlank()) ringNum = number
            if (ringNum.isNotEmpty() && !posted) { event = "ringing"; posted = true }
        } else if (state == offhook) {
            if (last == ringing && ringId.isNotEmpty()) event = "answered"
        } else if (state == idle && last != idle) {
            if (last == ringing && ringId.isNotEmpty()) event = "missed"
            else if (last == offhook && ringId.isNotEmpty()) event = "ended"
        }

        val reportId = ringId
        val reportNum = ringNum
        if (state == idle) { ringId = ""; ringNum = ""; posted = false }
        prefs.edit()
            .putString("lastCallState", state)
            .putString("ringId", ringId).putString("ringNum", ringNum).putBoolean("ringPosted", posted)
            .apply()

        if (event != null && reportId.isNotEmpty() && reportNum.isNotEmpty()) {
            val token = Store.deviceToken(app)
            if (token != null) {
                val ev = event
                val pending = goAsync()
                Thread {
                    try {
                        Api.post(
                            token, "/api/mobile/incoming-call",
                            JSONObject().put("android_call_id", reportId).put("phone", reportNum)
                                .put("event_state", ev).put("direction", "inbound"),
                            fast = true
                        )
                    } catch (e: Exception) { /* best effort: the call-log sync still records the call */ }
                    finally { pending.finish() }
                }.start()
            }
        }

        if (state == idle && last != idle) SyncScheduler.now(app, 15)
    }
}
