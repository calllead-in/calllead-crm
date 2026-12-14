package com.s2c.crm

import android.Manifest
import android.content.Intent
import android.net.Uri
import android.os.Bundle
import android.provider.Settings
import android.view.Gravity
import android.view.View
import android.widget.Button
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView
import androidx.activity.result.contract.ActivityResultContracts
import androidx.appcompat.app.AppCompatActivity
import androidx.core.view.ViewCompat
import androidx.core.view.WindowInsetsCompat

/** One simple screen that explains each permission and lets the user grant it. Reopen from the app icon's long-press menu. */
class SetupActivity : AppCompatActivity() {
    private lateinit var phoneStatus: TextView
    private lateinit var audioStatus: TextView
    private lateinit var folderStatus: TextView

    private val phonePerms = registerForActivityResult(ActivityResultContracts.RequestMultiplePermissions()) { refresh() }
    private val audioPerm = registerForActivityResult(ActivityResultContracts.RequestPermission()) { refresh() }
    private val pickFolder = registerForActivityResult(ActivityResultContracts.OpenDocumentTree()) { uri ->
        if (uri != null) {
            try {
                contentResolver.takePersistableUriPermission(uri, Intent.FLAG_GRANT_READ_URI_PERMISSION)
                Store.setRecFolder(this, uri.toString())
            } catch (e: Exception) { /* ignore */ }
        }
        refresh()
    }

    private fun dp(v: Int) = (v * resources.displayMetrics.density).toInt()

    private fun text(t: String, size: Float, bold: Boolean = false, color: Int = 0xFF0F172A.toInt()) =
        TextView(this).apply {
            text = t; textSize = size; setTextColor(color)
            if (bold) setTypeface(typeface, android.graphics.Typeface.BOLD)
            setPadding(0, dp(4), 0, dp(4))
        }

    private fun button(t: String, onClick: () -> Unit) = Button(this).apply {
        text = t; isAllCaps = false; setOnClickListener { onClick() }
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val col = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(dp(20), dp(20), dp(20), dp(28))
        }
        phoneStatus = text("", 14f); audioStatus = text("", 14f); folderStatus = text("", 14f)

        col.addView(text("Set up S2C CRM", 24f, true))
        col.addView(text("Grant these so calls can be placed and your call history and recordings sync to the CRM. " +
            "Only calls you make from this app are uploaded. You can change any of this later in phone Settings.", 14f, color = 0xFF475569.toInt()))

        col.addView(text("1. Calling and call log", 17f, true))
        col.addView(text("Lets the app place the call when you tap Call and read the result (time, duration).", 13f, color = 0xFF475569.toInt()))
        col.addView(phoneStatus)
        col.addView(button("Allow calling and call log") {
            phonePerms.launch(arrayOf(Manifest.permission.CALL_PHONE, Manifest.permission.READ_CALL_LOG))
        })

        col.addView(text("2. Access to recordings", 17f, true))
        col.addView(text("Lets the app find the call recording your phone's dialer saved, so it can be attached to the lead.", 13f, color = 0xFF475569.toInt()))
        col.addView(audioStatus)
        col.addView(button("Allow audio access") { audioPerm.launch(audioPermission()) })

        col.addView(text("3. Recordings folder (only if needed)", 17f, true))
        col.addView(text("If recordings do not sync after step 2, choose the folder where your phone saves call recordings (often Recordings/Call, Call, or MIUI/sound_recorder/call_rec).", 13f, color = 0xFF475569.toInt()))
        col.addView(folderStatus)
        col.addView(button("Choose recordings folder") { pickFolder.launch(null) })

        col.addView(text("4. Turn on AUTOMATIC call recording (one time)", 17f, true))
        col.addView(text("Android does not let any app start or stop recording. So recording starts by itself only if you switch on auto-record in your phone's own Phone app, once: Phone > Settings > Call recording (Samsung: Phone > Settings > Record calls > Auto record calls) and choose \"All calls\". After that every call made from this app is recorded automatically. Some phones play a \"call is being recorded\" announcement; that is set by the phone maker and cannot be changed by this app. Not every phone or region offers recording.", 13f, color = 0xFF475569.toInt()))
        col.addView(button("Open phone dialer") { startActivity(Intent(Intent.ACTION_DIAL)) })

        col.addView(text("Permissions stuck on \"denied\"?", 15f, true))
        col.addView(button("Open app settings") {
            startActivity(Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.fromParts("package", packageName, null)))
        })

        col.addView(View(this), LinearLayout.LayoutParams(1, dp(12)))
        col.addView(Button(this).apply {
            text = "Done"; isAllCaps = false; gravity = Gravity.CENTER
            setOnClickListener { finish() }
        })

        val sv = ScrollView(this).apply { addView(col); setBackgroundColor(0xFFFFFFFF.toInt()) }
        setContentView(sv)
        ViewCompat.setOnApplyWindowInsetsListener(sv) { v, insets ->
            val b = insets.getInsets(WindowInsetsCompat.Type.systemBars())
            v.setPadding(b.left, b.top, b.right, b.bottom)
            insets
        }
        refresh()
    }

    override fun onResume() { super.onResume(); refresh() }

    private fun refresh() {
        val phoneOk = granted(Manifest.permission.CALL_PHONE) && granted(Manifest.permission.READ_CALL_LOG)
        phoneStatus.text = if (phoneOk) "Status: allowed ✓" else "Status: not allowed yet"
        audioStatus.text = if (granted(audioPermission())) "Status: allowed ✓" else "Status: not allowed yet"
        folderStatus.text = if (Store.recFolder(this) != null) "Status: folder selected ✓" else "Status: not set (optional)"
    }
}
