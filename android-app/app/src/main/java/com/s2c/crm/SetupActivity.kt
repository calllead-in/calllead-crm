package com.s2c.crm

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

/** One simple screen: allow calling + call log, pick the recordings folder, and learn how to turn on auto call recording. */
class SetupActivity : AppCompatActivity() {
    private lateinit var phoneStatus: TextView
    private lateinit var folderStatus: TextView
    private lateinit var linkStatus: TextView

    private val phonePerms = registerForActivityResult(ActivityResultContracts.RequestMultiplePermissions()) { refresh() }
    private val pickFolder = registerForActivityResult(ActivityResultContracts.OpenDocumentTree()) { uri ->
        if (uri != null) {
            try {
                contentResolver.takePersistableUriPermission(uri, Intent.FLAG_GRANT_READ_URI_PERMISSION)
                Store.setRecFolder(this, uri.toString())
                SyncScheduler.now(this, 0)                       // anything waiting for a folder can sync now
                checkFolder(uri)
            } catch (e: Exception) {
                folderStatus.text = "Could not keep access to that folder. Please choose it again."
            }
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
        val grey = 0xFF475569.toInt()
        val col = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(dp(20), dp(20), dp(20), dp(28))
        }
        phoneStatus = text("", 14f); folderStatus = text("", 14f); linkStatus = text("", 14f)

        col.addView(text("Set up S2C CRM", 24f, true))
        col.addView(text("Do these steps once so your calls and their recordings sync to the CRM automatically, even when the app is closed. " +
            "Only calls you place from this app are uploaded.", 14f, color = grey))

        col.addView(text("1. Calling, call log and call state", 17f, true))
        col.addView(text("Lets the app place the call, read the result (time, duration) and notice when a call ends so it can start syncing.", 13f, color = grey))
        col.addView(phoneStatus)
        col.addView(button("Allow") {
            phonePerms.launch(arrayOf(Manifest.permission.CALL_PHONE, Manifest.permission.READ_CALL_LOG, Manifest.permission.READ_PHONE_STATE))
        })

        col.addView(text("2. Choose your call recordings folder", 17f, true))
        col.addView(text("Select the folder where your phone's Phone app saves call recordings. The app can read ONLY this folder, nothing else on your phone. " +
            "Tip: open your Files app, search for \"call\" or \"recordings\" and note the folder; common places are Recordings/Call, Call, " +
            "Music/Recordings/Call Recordings or MIUI/sound_recorder/call_rec. On the next screen open that folder and tap \"Use this folder\".", 13f, color = grey))
        col.addView(folderStatus)
        col.addView(button("Choose recordings folder") { pickFolder.launch(null) })

        col.addView(text("3. Turn on AUTOMATIC call recording (one time)", 17f, true))
        col.addView(text("Since Android 10 the phone system does not allow any app to record phone calls (apps that try need risky \"accessibility\" access, " +
            "and banking / UPI apps then refuse to work). So this app never records. Instead, switch on the recording feature of your phone's own Phone app, once: " +
            "Phone > Settings > Call recording (Samsung: Phone > Settings > Record calls > Auto record calls) and choose \"All calls\". " +
            "After that, this app finds every recording by itself right after the call ends and uploads it to the lead. " +
            "Some phones announce \"this call is being recorded\"; that is set by the phone maker. Not every phone or region offers call recording.", 13f, color = grey))
        col.addView(button("Open phone dialer") { startActivity(Intent(Intent.ACTION_DIAL)) })

        col.addView(text("Account link", 17f, true))
        col.addView(linkStatus)

        col.addView(text("Recordings sync", 17f, true))
        col.addView(text("See which recordings are synced, and retry any that failed.", 13f, color = grey))
        col.addView(button("Open Recordings sync") { startActivity(Intent(this, SyncActivity::class.java)) })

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
            val b = insets.getInsets(WindowInsetsCompat.Type.systemBars())
            v.setPadding(b.left, b.top, b.right, b.bottom)
            insets
        }
        refresh()
    }

    override fun onResume() { super.onResume(); refresh() }

    /** Looks inside the picked folder so a wrong choice is noticed straight away. */
    private fun checkFolder(uri: Uri) {
        folderStatus.text = "Checking folder..."
        Thread {
            val files = RecordingFinder.listAudio(applicationContext, uri, 2, 3000)
            val msg = if (files.isEmpty())
                "Folder saved, but no audio files were found in it yet. If this is not where your phone saves call recordings, choose the folder again."
            else
                "Folder selected ✓  (${files.size} audio file${if (files.size == 1) "" else "s"} found)"
            runOnUiThread { folderStatus.text = msg }
        }.start()
    }

    private fun refresh() {
        val phoneOk = granted(Manifest.permission.CALL_PHONE) &&
            granted(Manifest.permission.READ_CALL_LOG) && granted(Manifest.permission.READ_PHONE_STATE)
        phoneStatus.text = if (phoneOk) "Status: allowed ✓" else "Status: not allowed yet"
        val tree = Store.recFolder(this)
        if (tree == null) folderStatus.text = "Status: required - not chosen yet"
        else if (!RecordingFinder.hasAccess(this, Uri.parse(tree))) folderStatus.text = "Status: access was lost - please choose the folder again"
        else if (folderStatus.text.isNullOrEmpty() || folderStatus.text.startsWith("Status:")) folderStatus.text = "Status: folder selected ✓"
        linkStatus.text = if (Store.deviceToken(this) != null)
            "Status: linked ✓ (${Build.MANUFACTURER} ${Build.MODEL})"
        else "Status: not linked yet - open the CRM and sign in; it links automatically."
    }
}
