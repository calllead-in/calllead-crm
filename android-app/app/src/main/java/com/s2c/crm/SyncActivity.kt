package com.s2c.crm

import android.content.Intent
import android.graphics.Color
import android.graphics.Typeface
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.view.View
import android.widget.Button
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView
import androidx.appcompat.app.AppCompatActivity
import androidx.core.view.ViewCompat
import androidx.core.view.WindowInsetsCompat
import org.json.JSONObject
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

/** "Recordings sync": every call being synced, its status, and Retry buttons. Works offline (reads the local list). */
class SyncActivity : AppCompatActivity() {
    private lateinit var summary: TextView
    private lateinit var notice: TextView
    private lateinit var list: LinearLayout
    private val handler = Handler(Looper.getMainLooper())
    private val ticker = object : Runnable {
        override fun run() { render(); handler.postDelayed(this, 3000) }   // live updates while this screen is open
    }

    private fun dp(v: Int) = (v * resources.displayMetrics.density).toInt()

    private fun label(t: String, size: Float, bold: Boolean = false, color: Int = 0xFF0F172A.toInt()) =
        TextView(this).apply {
            text = t; textSize = size; setTextColor(color)
            if (bold) setTypeface(typeface, Typeface.BOLD)
            setPadding(0, dp(3), 0, dp(3))
        }

    private fun button(t: String, onClick: () -> Unit) = Button(this).apply {
        text = t; isAllCaps = false; setOnClickListener { onClick() }
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val col = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(dp(16), dp(16), dp(16), dp(24))
        }
        summary = label("", 15f, true)
        notice = label("", 13f, color = 0xFFB45309.toInt())
        list = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL }

        col.addView(label("Recordings sync", 22f, true))
        col.addView(summary)
        col.addView(notice)
        col.addView(button("Sync now") {
            SyncScheduler.now(this, 0)
            render()
        })
        col.addView(button("Retry all failed / not found") {
            Store.requeue(this)
            SyncScheduler.now(this, 0)
            render()
        })
        col.addView(button("Setup (permissions & recordings folder)") {
            startActivity(Intent(this, SetupActivity::class.java))
        })
        col.addView(View(this), LinearLayout.LayoutParams(1, dp(8)))
        col.addView(list)

        val sv = ScrollView(this).apply { addView(col); setBackgroundColor(Color.WHITE) }
        setContentView(sv)
        ViewCompat.setOnApplyWindowInsetsListener(sv) { v, insets ->
            val b = insets.getInsets(WindowInsetsCompat.Type.systemBars())
            v.setPadding(b.left, b.top, b.right, b.bottom)
            insets
        }
    }

    override fun onResume() { super.onResume(); handler.post(ticker) }
    override fun onPause() { handler.removeCallbacks(ticker); super.onPause() }

    private fun stateText(e: JSONObject): Pair<String, Int> = when (e.optString("state")) {
        State.SYNCED ->
            if (e.optLong("durSec") <= 0L) Pair("Not answered - nothing to sync", 0xFF64748B.toInt())
            else Pair("Synced ✓", 0xFF15803D.toInt())
        State.PENDING -> Pair("Waiting to sync...", 0xFF1D4ED8.toInt())
        State.FAILED -> Pair("Failed: " + e.optString("err").ifEmpty { "will retry" }, 0xFFB91C1C.toInt())
        State.NOT_FOUND -> Pair("Recording not found in the chosen folder", 0xFFB45309.toInt())
        State.BLOCKED -> Pair("Company storage is full - ask your admin", 0xFFB91C1C.toInt())
        else -> Pair("", Color.GRAY)
    }

    private fun render() {
        val n = Store.counts(this)
        summary.text = "Synced ${n[0]}  ·  Waiting ${n[1]}  ·  Failed ${n[2]}  ·  Not found ${n[3]}" +
            if (n[4] > 0) "  ·  Storage full ${n[4]}" else ""

        notice.text = when {
            Store.deviceToken(this) == null -> "This phone is not linked to your account yet. Open the CRM and sign in; syncing starts automatically."
            Store.recFolder(this) == null -> "Recordings folder not chosen. Open Setup and choose the folder where your phone saves call recordings."
            else -> ""
        }
        notice.visibility = if (notice.text.isEmpty()) View.GONE else View.VISIBLE

        list.removeAllViews()
        val rows = Store.ledger(this).sortedByDescending { it.optLong("dateMs") }.take(100)
        if (rows.isEmpty()) {
            list.addView(label("No calls yet. Calls you place from the CRM appear here after they end.", 13f, color = 0xFF64748B.toInt()))
            return
        }
        val fmt = SimpleDateFormat("d MMM, HH:mm", Locale.getDefault())
        for (e in rows) {
            val (text, color) = stateText(e)
            val digits = e.optString("number").filter { it.isDigit() }
            val shown = if (digits.length > 4) "••••" + digits.takeLast(4) else digits
            val dur = e.optLong("durSec")
            val card = LinearLayout(this).apply {
                orientation = LinearLayout.VERTICAL
                setBackgroundColor(0xFFF8FAFC.toInt())
                setPadding(dp(12), dp(10), dp(12), dp(10))
                layoutParams = LinearLayout.LayoutParams(
                    LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT
                ).apply { setMargins(0, 0, 0, dp(8)) }
            }
            card.addView(label("${fmt.format(Date(e.optLong("dateMs")))}  ·  $shown  ·  ${dur / 60}:${(dur % 60).toString().padStart(2, '0')}", 14f, true))
            card.addView(label(text, 13f, color = color))
            val s = e.optString("state")
            if (s == State.FAILED || s == State.NOT_FOUND || s == State.BLOCKED) {
                val id = e.optString("id")
                card.addView(button("Retry") {
                    Store.requeue(this, id)
                    SyncScheduler.now(this, 0)
                    render()
                })
            }
            list.addView(card)
        }
    }
}
