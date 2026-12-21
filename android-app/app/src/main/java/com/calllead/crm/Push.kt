package com.calllead.crm

import android.Manifest
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import androidx.core.app.NotificationCompat
import com.google.firebase.FirebaseApp
import com.google.firebase.messaging.FirebaseMessaging
import com.google.firebase.messaging.FirebaseMessagingService
import com.google.firebase.messaging.RemoteMessage
import org.json.JSONObject

/**
 * Laptop -> phone actions while the app is closed or in the background.
 * The server sends a data-only FCM message; we show a notification whose buttons start the dialer / SMS /
 * WhatsApp / mail app directly (PendingIntent.getActivity: allowed from a notification tap, unlike starting
 * an activity from a BroadcastReceiver, which Android 12+ blocks).
 */
class CrmMessagingService : FirebaseMessagingService() {
    override fun onNewToken(token: String) { Push.upload(applicationContext, token) }

    override fun onMessageReceived(message: RemoteMessage) {
        if (message.data.isNotEmpty()) Push.show(applicationContext, message.data)
    }
}

object Push {
    const val CHANNEL_ID = "crm_actions_channel"

    /** India: 10-digit / 0-prefixed / 91-prefixed numbers -> +91XXXXXXXXXX. Other numbers are left as they are. */
    fun e164(raw: String): String {
        val d = raw.filter { it.isDigit() }
        val ten = when {
            d.length == 10 -> d
            d.length == 11 && d.startsWith("0") -> d.drop(1)
            d.length == 12 && d.startsWith("91") -> d.drop(2)
            else -> ""
        }
        return if (ten.isNotEmpty()) "+91$ten" else if (d.isNotEmpty()) "+$d" else ""
    }

    private fun ensureChannel(c: Context) {
        if (Build.VERSION.SDK_INT < 26) return
        val nm = c.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
        nm.createNotificationChannel(
            NotificationChannel(CHANNEL_ID, "CRM call & message alerts", NotificationManager.IMPORTANCE_HIGH)
                .apply { description = "Call, SMS, WhatsApp and email actions sent from your laptop" }
        )
    }

    /** Call from MainActivity (and after login): gets the FCM token and sends it to the CRM. No-op without google-services.json. */
    fun register(c: Context) {
        try {
            if (FirebaseApp.getApps(c).isEmpty()) return
            FirebaseMessaging.getInstance().token.addOnSuccessListener { upload(c, it) }
        } catch (e: Exception) { /* push is optional */ }
    }

    fun upload(c: Context, token: String) {
        val dev = Store.deviceToken(c) ?: return                       // not linked yet: register() runs again after linking
        val prefs = c.getSharedPreferences("calllead", Context.MODE_PRIVATE)
        val stamp = token + "|" + Store.userId(c) + "|" + dev.hashCode()   // re-upload after the phone is re-linked
        if (prefs.getString("fcmUploaded", "") == stamp) return
        Thread {
            val r = Api.post(dev, "/api/mobile/fcm-token", JSONObject().put("fcm_token", token), fast = true)
            if (r.code in 200..299) prefs.edit().putString("fcmUploaded", stamp).apply()
        }.start()
    }

    private fun pending(c: Context, req: Int, intent: Intent): PendingIntent =
        PendingIntent.getActivity(c, req, intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK), PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)

    fun show(c: Context, d: Map<String, String>) {
        if (Build.VERSION.SDK_INT >= 33 && !c.granted(Manifest.permission.POST_NOTIFICATIONS)) return
        ensureChannel(c)
        val id = d["action_id"].orEmpty().ifEmpty { System.currentTimeMillis().toString() }
        val type = d["action_type"].orEmpty().ifEmpty { "call" }
        val name = d["lead_name"].orEmpty().ifEmpty { "Customer" }
        val campaign = d["campaign_name"].orEmpty()
        val phone = d["phone_e164"].orEmpty().ifEmpty { e164(d["phone_raw"].orEmpty()) }
        val wa = d["phone_wa"].orEmpty().ifEmpty { phone.removePrefix("+") }
        val text = d["body_text"].orEmpty()
        val hidden = d["phone_hidden"] == "1"
        val shown = if (hidden) "••••" + phone.takeLast(4) else phone
        val n = id.hashCode()

        val call = Intent(
            if (c.granted(Manifest.permission.CALL_PHONE)) Intent.ACTION_CALL else Intent.ACTION_DIAL,
            Uri.fromParts("tel", phone, null)
        )
        val sms = Intent(Intent.ACTION_SENDTO, Uri.parse("smsto:$phone")).putExtra("sms_body", text)
        val whatsapp = Intent(Intent.ACTION_VIEW, Uri.parse("https://wa.me/$wa" + if (text.isNotEmpty()) "?text=" + Uri.encode(text) else ""))
        val mail = Intent(Intent.ACTION_SENDTO, Uri.parse("mailto:" + Uri.encode(d["email_to"].orEmpty())))
            .putExtra(Intent.EXTRA_SUBJECT, d["subject"].orEmpty()).putExtra(Intent.EXTRA_TEXT, text)

        val title = when (type) {
            "whatsapp" -> "WhatsApp: $name"
            "sms" -> "SMS: $name"
            "email" -> "Email: $name"
            else -> "Call: $name"
        }
        val open = c.packageManager.getLaunchIntentForPackage(c.packageName) ?: Intent()
        val b = NotificationCompat.Builder(c, CHANNEL_ID)
            .setSmallIcon(R.drawable.ic_launcher_foreground)
            .setContentTitle(title)
            .setContentText((if (campaign.isNotEmpty()) "$campaign · " else "") + (if (type == "email") d["email_to"].orEmpty() else shown))
            .setPriority(NotificationCompat.PRIORITY_HIGH)
            .setCategory(NotificationCompat.CATEGORY_MESSAGE)
            .setAutoCancel(true)
            .setTimeoutAfter(120_000)
            .setContentIntent(pending(c, n + 9, open))

        val actions = when (type) {                                  // the requested action first (Android shows 3 buttons)
            "whatsapp" -> listOf("WhatsApp" to whatsapp, "Call" to call, "SMS" to sms)
            "sms" -> listOf("SMS" to sms, "Call" to call, "WhatsApp" to whatsapp)
            "email" -> listOf("Email" to mail)
            else -> listOf("Call" to call, "SMS" to sms, "WhatsApp" to whatsapp)
        }
        actions.forEachIndexed { i, (label, intent) -> b.addAction(0, label, pending(c, n + i + 1, intent)) }
        try {
            (c.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager).notify(n, b.build())
        } catch (e: SecurityException) { /* notification permission revoked */ }
    }
}
