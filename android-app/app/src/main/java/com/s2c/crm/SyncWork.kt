package com.s2c.crm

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
import java.util.concurrent.TimeUnit

/** Background job: match calls, find recordings, upload. Android re-runs it with exponential backoff when it asks to retry. */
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

object SyncScheduler {
    private val onlineOnly = Constraints.Builder().setRequiredNetworkType(NetworkType.CONNECTED).build()

    /** Run a sync soon. Waits for a network connection if the phone is offline, then backs off 30s, 1m, 2m... on trouble. */
    fun now(c: Context, delaySeconds: Long = 0) {
        val req = OneTimeWorkRequest.Builder(SyncWorker::class.java)
            .setConstraints(onlineOnly)
            .setBackoffCriteria(BackoffPolicy.EXPONENTIAL, 30, TimeUnit.SECONDS)
            .setInitialDelay(delaySeconds, TimeUnit.SECONDS)
            .build()
        WorkManager.getInstance(c).enqueueUniqueWork("s2c-sync", ExistingWorkPolicy.APPEND_OR_REPLACE, req)
    }

    /** Safety net: also sync every 30 minutes, so nothing is left behind after a long offline period. */
    fun ensurePeriodic(c: Context) {
        val req = PeriodicWorkRequest.Builder(SyncWorker::class.java, 30, TimeUnit.MINUTES)
            .setConstraints(onlineOnly)
            .build()
        WorkManager.getInstance(c).enqueueUniquePeriodicWork("s2c-sync-periodic", ExistingPeriodicWorkPolicy.KEEP, req)
    }
}

/**
 * Fires when any call ends (needs READ_PHONE_STATE). A short delay lets the phone write its call-log entry and
 * finish saving the recording before the sync job looks for them.
 */
class CallStateReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        if (intent.action != TelephonyManager.ACTION_PHONE_STATE_CHANGED) return
        val state = intent.getStringExtra(TelephonyManager.EXTRA_STATE) ?: return
        val prefs = context.getSharedPreferences("s2c", Context.MODE_PRIVATE)
        val last = prefs.getString("lastCallState", TelephonyManager.EXTRA_STATE_IDLE)
        prefs.edit().putString("lastCallState", state).apply()
        if (state == TelephonyManager.EXTRA_STATE_IDLE && last != TelephonyManager.EXTRA_STATE_IDLE) {
            SyncScheduler.now(context.applicationContext, 20)
        }
    }
}
