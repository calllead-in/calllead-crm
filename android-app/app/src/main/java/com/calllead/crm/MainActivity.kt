package com.calllead.crm

import android.widget.ProgressBar
import android.widget.FrameLayout
import android.view.View
import android.Manifest
import android.app.DownloadManager
import android.content.ContentValues
import android.content.Intent
import android.graphics.Color
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.Environment
import android.os.Handler
import android.os.Looper
import android.provider.MediaStore
import android.util.Base64
import android.view.ViewGroup
import android.webkit.CookieManager
import android.webkit.JavascriptInterface
import android.webkit.URLUtil
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.Button
import android.widget.LinearLayout
import android.widget.TextView
import android.widget.Toast
import androidx.activity.OnBackPressedCallback
import androidx.activity.result.contract.ActivityResultContracts
import androidx.appcompat.app.AppCompatActivity
import androidx.core.view.ViewCompat
import androidx.core.view.WindowInsetsCompat
import org.json.JSONObject
import java.io.File
import java.util.concurrent.Executors

/**
 * Hosts the CRM web app in a WebView. The CRM is unchanged: when it opens a tel: link we place the
 * call natively and remember it. Syncing (the phone's call log) then runs in a background
 * WorkManager job, so it works even when this screen is closed.
 */
class MainActivity : AppCompatActivity() {
    private lateinit var web: WebView
    private lateinit var progress: ProgressBar
    private lateinit var offline: LinearLayout
    private val handler = Handler(Looper.getMainLooper())
    private val exec = Executors.newSingleThreadExecutor()
    private val baseHost: String = Uri.parse(BuildConfig.API_BASE_URL).host ?: ""
    private var fileCallback: ValueCallback<Array<Uri>>? = null
    private var pendingDial: String? = null
    private lateinit var syncLabel: TextView
    private lateinit var syncBtn: Button
    private var linkAttempt = 0

    private val fileChooser = registerForActivityResult(ActivityResultContracts.StartActivityForResult()) { r ->
        fileCallback?.onReceiveValue(WebChromeClient.FileChooserParams.parseResult(r.resultCode, r.data))
        fileCallback = null
    }

    private val notifPermission = registerForActivityResult(ActivityResultContracts.RequestPermission()) { Push.register(this) }

    private val callPermission = registerForActivityResult(ActivityResultContracts.RequestPermission()) { ok ->
        val n = pendingDial ?: return@registerForActivityResult
        pendingDial = null
        if (ok) placeCall(n, direct = true) else placeCall(n, direct = false)
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        web = WebView(this)
        // Slim bar above the CRM: "Sync Call Logs" button + last-synced time.
        val density = resources.displayMetrics.density
        syncLabel = TextView(this).apply { textSize = 12f; setTextColor(0xFF52607A.toInt()) }
        syncLabel.textSize = 13f
        syncBtn = Button(this).apply {
            text = "Sync Call Logs"; isAllCaps = false; textSize = 14f
            setOnClickListener { syncCallLogs(auto = false) }
        }
        val bar = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = android.view.Gravity.CENTER_VERTICAL
            setBackgroundColor(0xFFF3F5F8.toInt())
            setPadding((12 * density).toInt(), (4 * density).toInt(), (8 * density).toInt(), (4 * density).toInt())
            addView(syncLabel, LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f))
            addView(syncBtn, LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, (48 * density).toInt()))
        }
        progress = ProgressBar(this, null, android.R.attr.progressBarStyleHorizontal).apply {
            max = 100
            visibility = View.GONE
        }
        // Shown over the page when it cannot be loaded (no internet, server unreachable).
        offline = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            gravity = android.view.Gravity.CENTER
            setBackgroundColor(Color.WHITE)
            isClickable = true
            val pad = (24 * density).toInt()
            setPadding(pad, pad, pad, pad)
            visibility = View.GONE
            addView(TextView(context).apply {
                text = "Cannot open CallLead.\nCheck your internet connection."
                textSize = 16f
                gravity = android.view.Gravity.CENTER
                setTextColor(0xFF101C36.toInt())
                setPadding(0, 0, 0, pad)
            })
            addView(Button(context).apply {
                text = "Retry"; isAllCaps = false; textSize = 16f
                setOnClickListener { web.reload() }
            }, LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, (48 * density).toInt()))
        }
        val page = FrameLayout(this).apply {
            addView(web, FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT))
            addView(offline, FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT))
        }
        val root = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setBackgroundColor(Color.WHITE)
            addView(bar, LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT))
            addView(progress, LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, (4 * density).toInt()))
            addView(page, LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, 0, 1f))
        }
        refreshSyncBar()
        setContentView(root)
        // Android 15 draws edge-to-edge; keep the page clear of status/navigation bars and keyboard.
        ViewCompat.setOnApplyWindowInsetsListener(root) { v, insets ->
            val b = insets.getInsets(WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.ime())
            v.setPadding(b.left, b.top, b.right, b.bottom)
            WindowInsetsCompat.CONSUMED   // space is used here, so the web page must not add it again
        }

        WebView.setWebContentsDebuggingEnabled(BuildConfig.DEBUG)
        web.settings.apply {
            javaScriptEnabled = true
            domStorageEnabled = true
            mediaPlaybackRequiresUserGesture = false
            mixedContentMode = WebSettings.MIXED_CONTENT_NEVER_ALLOW
            allowFileAccess = false
            allowContentAccess = false
            userAgentString = userAgentString + " CallLeadApp/" + BuildConfig.VERSION_NAME   // web can detect the app
        }
        CookieManager.getInstance().setAcceptCookie(true)
        web.addJavascriptInterface(Bridge(), "CallLeadApp")

        web.webViewClient = object : WebViewClient() {
            override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean {
                val u = request.url
                return when (u.scheme) {
                    "tel" -> { startCall(u.schemeSpecificPart ?: ""); true }
                    "http", "https" -> if (u.host == baseHost) false else { openExternal(u); true }
                    "blob", "data", "about" -> false
                    "intent", "file", "content", "javascript", "android-app" -> true   // never opened from a web page
                    else -> { openExternal(u); true }          // sms:, mailto:, whatsapp:, ...
                }
            }

            override fun onPageStarted(view: WebView, url: String?, favicon: android.graphics.Bitmap?) {
                offline.visibility = View.GONE
            }

            override fun onReceivedError(view: WebView, request: WebResourceRequest, error: android.webkit.WebResourceError) {
                if (request.isForMainFrame) offline.visibility = View.VISIBLE
            }

            override fun onPageFinished(view: WebView, url: String?) {
                handler.postDelayed({ linkDevice() }, 1500)    // the page may have just signed the user in
            }
        }
        web.webChromeClient = object : WebChromeClient() {
            override fun onProgressChanged(view: WebView, newProgress: Int) {
                progress.progress = newProgress
                progress.visibility = if (newProgress < 100) View.VISIBLE else View.GONE
            }

            override fun onShowFileChooser(w: WebView, cb: ValueCallback<Array<Uri>>, p: FileChooserParams): Boolean {
                fileCallback?.onReceiveValue(null)
                fileCallback = cb
                try { fileChooser.launch(p.createIntent()) }
                catch (e: Exception) { fileCallback = null; cb.onReceiveValue(null) }
                return true
            }
        }
        web.setDownloadListener { url, _, cd, mime, _ ->
            val name = URLUtil.guessFileName(url, cd, mime)
            if (url.startsWith("blob:")) {
                val js = "(function(){var x=new XMLHttpRequest();x.open('GET'," + JSONObject.quote(url) +
                    ",true);x.responseType='blob';x.onload=function(){var r=new FileReader();r.onloadend=function(){" +
                    "CallLeadApp.saveBase64(" + JSONObject.quote(name) + "," + JSONObject.quote(mime ?: "application/octet-stream") +
                    ",String(r.result).split(',')[1]);};r.readAsDataURL(x.response);};x.send();})()"
                web.evaluateJavascript(js, null)
            } else {
                try {
                    val req = DownloadManager.Request(Uri.parse(url))
                        .setTitle(name)
                        .setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED)
                        .setDestinationInExternalPublicDir(Environment.DIRECTORY_DOWNLOADS, name)
                    CookieManager.getInstance().getCookie(url)?.let { req.addRequestHeader("Cookie", it) }
                    (getSystemService(DOWNLOAD_SERVICE) as DownloadManager).enqueue(req)
                } catch (e: Exception) { openExternal(Uri.parse(url)) }
            }
        }

        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() {
                if (web.canGoBack()) web.goBack() else { isEnabled = false; onBackPressedDispatcher.onBackPressed() }
            }
        })

        if (savedInstanceState != null) web.restoreState(savedInstanceState)
        else web.loadUrl(BuildConfig.API_BASE_URL + "/portal")

        // The three phone permissions are required for sync.
        // Show the setup screen at most once. After that the user can still open it from the app; we do not
        // ask for permissions again on every launch.
        val prefs = getSharedPreferences("calllead", MODE_PRIVATE)
        if (savedInstanceState == null && !Store.setupComplete(this) && !prefs.getBoolean("setupShown", false)) {
            prefs.edit().putBoolean("setupShown", true).apply()
            startActivity(Intent(this, SetupActivity::class.java))
        }
        SyncScheduler.ensurePeriodic(this)

        // Android 13+: ask once for notification permission (needed for the notification-bar actions).
        if (Build.VERSION.SDK_INT >= 33 && !granted(Manifest.permission.POST_NOTIFICATIONS) && !prefs.getBoolean("notifAsked", false)) {
            prefs.edit().putBoolean("notifAsked", true).apply()
            notifPermission.launch(Manifest.permission.POST_NOTIFICATIONS)
        }
    }

    override fun onSaveInstanceState(outState: Bundle) {
        super.onSaveInstanceState(outState)
        web.saveState(outState)
    }

    override fun onResume() {
        super.onResume()
        web.onResume()
        linkAttempt = 0
        handler.removeCallbacksAndMessages(null)
        handler.postDelayed({ linkDevice() }, 1500)
        SyncScheduler.now(this, 3)                 // returning from a call: sync what is waiting
        if (Store.deviceToken(this) != null) syncCallLogs(auto = true)   // opening the app keeps call logs current
        refreshSyncBar()
        Push.register(this)                        // keep the push token current
        warnIfAttentionNeeded()
    }

    override fun onPause() {
        handler.removeCallbacksAndMessages(null)
        web.onPause()
        super.onPause()
    }

    override fun onDestroy() {
        web.destroy()
        super.onDestroy()
    }

    // ---------- calling ----------

    private fun startCall(raw: String) {
        val number = raw.filter { it.isDigit() || it == '+' }       // digits only: blocks USSD (*#) codes
        if (number.length < 4) return
        if (granted(Manifest.permission.CALL_PHONE)) placeCall(number, direct = true)
        else { pendingDial = number; callPermission.launch(Manifest.permission.CALL_PHONE) }
    }

    private fun placeCall(number: String, direct: Boolean) {
        if (granted(Manifest.permission.READ_CALL_LOG)) Store.addPending(this, number)
        val i = Intent(if (direct) Intent.ACTION_CALL else Intent.ACTION_DIAL, Uri.fromParts("tel", number, null))
        try { startActivity(i) } catch (e: Exception) { toast("No phone app available") }
    }

    private fun openExternal(u: Uri) {
        try { startActivity(Intent(Intent.ACTION_VIEW, u)) } catch (e: Exception) { toast("No app found to open this link") }
    }

    // ---------- linking this phone to the signed-in CRM user ----------

    private val tokenJs = "(function(){try{for(var i=0;i<localStorage.length;i++){var k=localStorage.key(i);" +
        "if(/^sb-.*-auth-token\$/.test(k)){var v=JSON.parse(localStorage.getItem(k));" +
        "var t=v&&(v.access_token||(v.currentSession&&v.currentSession.access_token));if(t)return t;}}}catch(e){}return '';})()"

    /**
     * Reads the CRM login once, trades it for this phone's own device token (kept encrypted), and from then on the
     * background sync uses that token. The website login itself is never copied or refreshed by the app.
     */
    private fun linkDevice() {
        web.evaluateJavascript(tokenJs) { raw ->
            val jwt = (raw ?: "").trim('"')
            val sub = if (jwt.isEmpty() || jwt == "null") "" else Jwt.subject(jwt)
            if (sub.isEmpty()) { retryLink(); return@evaluateJavascript }          // not signed in yet
            if (Store.deviceToken(this) != null && Store.userId(this) == sub) return@evaluateJavascript   // already linked
            exec.execute {
                val ok = Device.register(applicationContext, jwt, sub)
                runOnUiThread { if (ok) { Push.register(this); syncCallLogs(auto = false) } else retryLink() }   // just signed in: sync now
            }
        }
    }

    private fun retryLink() {
        if (Store.deviceToken(this) != null) return
        val waits = longArrayOf(5, 15, 30, 60, 120, 300)
        if (linkAttempt >= waits.size) return                 // the next app resume tries again
        handler.postDelayed({ linkDevice() }, waits[linkAttempt++] * 1000)
    }

    private fun warnIfAttentionNeeded() {
        val n = Store.counts(this)
        val bad = n[2] + n[3] + n[4]
        val prefs = getSharedPreferences("calllead", MODE_PRIVATE)
        if (bad > 0 && prefs.getInt("warnedCount", 0) != bad) {
            toast("$bad call${if (bad == 1) "" else "s"} not synced yet. Open Call sync to retry.")
        }
        prefs.edit().putInt("warnedCount", bad).apply()
    }

    private fun refreshSyncBar() {
        syncLabel.text = ManualSync.lastSyncText(this)
        syncBtn.isEnabled = !ManualSync.running
        syncBtn.text = if (ManualSync.running) "Syncing…" else "Sync Call Logs"
    }

    /** auto = true: quiet background refresh (only errors are shown). auto = false: always shows the result. */
    private fun syncCallLogs(auto: Boolean) {
        ManualSync.start(this, onStart = { refreshSyncBar() }, onDone = { msg, ok ->
            refreshSyncBar()
            if (!auto || !ok) if (!auto) toast(msg)
        })
    }

    private fun toast(m: String) = Toast.makeText(this, m, Toast.LENGTH_LONG).show()

    /** Exposed to the CRM page as window.CallLeadApp (only our own site is ever loaded in this WebView). */
    inner class Bridge {
        /** Opens the phone's dialer with the number filled in (no permission needed); the call is still remembered for sync. */
        @JavascriptInterface
        fun dial(raw: String) {
            val number = raw.filter { it.isDigit() || it == '+' }
            if (number.length < 4) return
            runOnUiThread { placeCall(number, direct = false) }
        }

        @JavascriptInterface
        fun openSync() {
            runOnUiThread { startActivity(Intent(this@MainActivity, SyncActivity::class.java)) }
        }

        @JavascriptInterface
        fun openSetup() {
            runOnUiThread { startActivity(Intent(this@MainActivity, SetupActivity::class.java)) }
        }

        @JavascriptInterface
        fun saveBase64(name: String, mime: String, b64: String) {
            try {
                val bytes = Base64.decode(b64, Base64.DEFAULT)
                val safe = name.replace(Regex("[^A-Za-z0-9._ -]"), "_")
                if (Build.VERSION.SDK_INT >= 29) {
                    val cv = ContentValues().apply {
                        put(MediaStore.Downloads.DISPLAY_NAME, safe)
                        put(MediaStore.Downloads.MIME_TYPE, mime)
                        put(MediaStore.Downloads.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS)
                    }
                    val uri = contentResolver.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, cv)!!
                    contentResolver.openOutputStream(uri)!!.use { it.write(bytes) }
                } else {
                    val dir = getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS)!!
                    File(dir, safe).writeBytes(bytes)
                }
                runOnUiThread { toast("Saved to Downloads: $safe") }
            } catch (e: Exception) {
                runOnUiThread { toast("Could not save file") }
            }
        }
    }
}
