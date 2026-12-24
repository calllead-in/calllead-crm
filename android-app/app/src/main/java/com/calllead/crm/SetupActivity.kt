package com.calllead.crm

import android.Manifest
import android.content.Intent
import android.net.Uri
import android.os.Build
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

/** One simple screen: allow calling, call log and call state, and see whether this phone is linked to your account. */
class SetupActivity : AppCompatActivity() {
    private lateinit var phoneStatus: TextView
    private lateinit var linkStatus: TextView

    private val phonePerms = registerForActivityResult(ActivityResultContracts.RequestMultiplePermissions()) { refresh() }

    private fun dp(v: Int) = (v * resources.displayMetrics.density).toInt()

    private fun text(t: String, size: Float, bold: Boolean = false, color: Int = 0xFF101C36.toInt()) =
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
        val grey = 0xFF52607A.toInt()
        val col = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(dp(20), dp(20), dp(20), dp(28))
        }
        phoneStatus = text("", 14f); linkStatus = text("", 14f)

        col.addView(text("Set up CallLead", 24f, true))
        col.addView(text("Do this once. It lets the app open the dialer for the calls your laptop sends, show incoming CRM customers on your laptop, " +
            "and sync your call history to the CRM. Only calls with CRM customers are saved; everything else is ignored. Calls are never recorded.", 14f, color = grey))

        col.addView(text("Calling, call log and call state", 17f, true))
        col.addView(text("Used to read the result of a call (time, duration, incoming or missed) and to notice when a call rings or ends.", 13f, color = grey))
        col.addView(phoneStatus)
        col.addView(button("Allow") {
            phonePerms.launch(arrayOf(Manifest.permission.CALL_PHONE, Manifest.permission.READ_CALL_LOG, Manifest.permission.READ_PHONE_STATE))
        })

        col.addView(text("Account link", 17f, true))
        col.addView(linkStatus)

        col.addView(text("Call sync", 17f, true))
        col.addView(text("See which calls are synced, and retry any that failed.", 13f, color = grey))
        col.addView(button("Open Call sync") { startActivity(Intent(this, SyncActivity::class.java)) })

        col.addView(text("Permission stuck on \"denied\"?", 15f, true))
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
            val bars = insets.getInsets(WindowInsetsCompat.Type.systemBars())
            v.setPadding(bars.left, bars.top, bars.right, bars.bottom)
            insets
        }
        refresh()
    }

    override fun onResume() { super.onResume(); refresh() }

    private fun refresh() {
        val phoneOk = granted(Manifest.permission.CALL_PHONE) &&
            granted(Manifest.permission.READ_CALL_LOG) && granted(Manifest.permission.READ_PHONE_STATE)
        phoneStatus.text = if (phoneOk) "Status: allowed ✓" else "Status: not allowed yet"
        linkStatus.text = if (Store.deviceToken(this) != null)
            "Status: linked ✓ (${Build.MANUFACTURER} ${Build.MODEL})"
        else "Status: not linked yet - open the CRM and sign in; it links automatically."
    }
}
