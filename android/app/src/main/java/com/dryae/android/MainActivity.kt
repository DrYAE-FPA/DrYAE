package com.dryae.android

import android.Manifest
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.view.View
import android.view.inputmethod.EditorInfo
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.PopupMenu
import android.widget.Toast
import androidx.activity.OnBackPressedCallback
import androidx.activity.result.contract.ActivityResultContracts
import androidx.appcompat.app.AppCompatActivity
import androidx.core.content.ContextCompat
import com.dryae.android.databinding.ActivityMainBinding
import com.dryae.android.downloads.DownloadHelper
import com.dryae.android.downloads.DownloadsActivity
import java.net.URLEncoder

class MainActivity : AppCompatActivity() {

    private lateinit var b: ActivityMainBinding
    private val web get() = b.webView

    private val notifPermission =
        registerForActivityResult(ActivityResultContracts.RequestPermission()) { }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        b = ActivityMainBinding.inflate(layoutInflater)
        setContentView(b.root)

        setupWebView()
        setupBars()
        askNotificationPermission()

        val start = intent?.data?.toString()
        if (savedInstanceState == null) {
            if (!start.isNullOrEmpty()) web.loadUrl(start) else goHome()
        }

        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() {
                if (web.canGoBack()) web.goBack() else { isEnabled = false; onBackPressedDispatcher.onBackPressed() }
            }
        })
    }

    @Suppress("SetJavaScriptEnabled")
    private fun setupWebView() {
        web.settings.apply {
            javaScriptEnabled = true
            domStorageEnabled = true
            loadWithOverviewMode = true
            useWideViewPort = true
            builtInZoomControls = true
            displayZoomControls = false
            mediaPlaybackRequiresUserGesture = false
            setSupportMultipleWindows(false)
        }

        web.webViewClient = object : WebViewClient() {
            override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean {
                val url = request.url.toString()
                if (url.startsWith("http://") || url.startsWith("https://")) return false
                // schémas non web (mailto:, tel:, intent:, market:…) : on passe la main à Android
                return runCatching {
                    startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(url)))
                    true
                }.getOrElse { true }
            }

            override fun onPageStarted(view: WebView, url: String?, favicon: android.graphics.Bitmap?) {
                if (!b.urlBar.hasFocus()) b.urlBar.setText(url ?: "")
            }

            override fun onPageFinished(view: WebView, url: String?) {
                b.swipe.isRefreshing = false
            }
        }

        web.webChromeClient = object : WebChromeClient() {
            override fun onProgressChanged(view: WebView, newProgress: Int) {
                b.progress.progress = newProgress
                b.progress.visibility = if (newProgress in 1..99) View.VISIBLE else View.GONE
            }
        }

        web.setDownloadListener { url, userAgent, contentDisposition, mimetype, _ ->
            DownloadHelper.enqueue(this, url, userAgent, contentDisposition, mimetype)
        }
    }

    private fun setupBars() {
        b.urlBar.setOnEditorActionListener { _, actionId, _ ->
            if (actionId == EditorInfo.IME_ACTION_GO) {
                go(b.urlBar.text.toString())
                true
            } else false
        }
        b.reloadBtn.setOnClickListener { web.reload() }
        b.swipe.setOnRefreshListener { web.reload() }

        b.backBtn.setOnClickListener { if (web.canGoBack()) web.goBack() }
        b.forwardBtn.setOnClickListener { if (web.canGoForward()) web.goForward() }
        b.homeBtn.setOnClickListener { goHome() }
        b.downloadsBtn.setOnClickListener { startActivity(Intent(this, DownloadsActivity::class.java)) }
        b.menuBtn.setOnClickListener { showMenu() }
    }

    private fun showMenu() {
        val menu = PopupMenu(this, b.menuBtn)
        menu.menu.add(0, 1, 0, R.string.share)
        menu.menu.add(0, 2, 0, R.string.copy_link)
        menu.menu.add(0, 3, 0, R.string.open_in_browser)
        menu.setOnMenuItemClickListener { item ->
            val url = web.url ?: return@setOnMenuItemClickListener true
            when (item.itemId) {
                1 -> startActivity(Intent.createChooser(Intent(Intent.ACTION_SEND).apply {
                    type = "text/plain"; putExtra(Intent.EXTRA_TEXT, url)
                }, getString(R.string.share)))
                2 -> {
                    val cm = getSystemService(CLIPBOARD_SERVICE) as android.content.ClipboardManager
                    cm.setPrimaryClip(android.content.ClipData.newPlainText("url", url))
                    Toast.makeText(this, R.string.copied, Toast.LENGTH_SHORT).show()
                }
                3 -> runCatching { startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(url))) }
            }
            true
        }
        menu.show()
    }

    private fun go(input: String) {
        val q = input.trim()
        if (q.isEmpty()) return
        val url = toUrl(q)
        b.urlBar.clearFocus()
        web.loadUrl(url)
    }

    private fun goHome() {
        web.loadUrl("file:///android_asset/start.html")
        b.urlBar.setText("")
    }

    private fun askNotificationPermission() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU &&
            ContextCompat.checkSelfPermission(this, Manifest.permission.POST_NOTIFICATIONS)
            != PackageManager.PERMISSION_GRANTED
        ) {
            notifPermission.launch(Manifest.permission.POST_NOTIFICATIONS)
        }
    }

    companion object {
        /** Une adresse ? on la charge. Sinon, recherche Google. */
        fun toUrl(input: String): String {
            val q = input.trim()
            if (q.startsWith("http://") || q.startsWith("https://")) return q
            val looksLikeDomain = q.matches(Regex("^[^\\s]+\\.[^\\s]{2,}(/.*)?$")) && !q.contains(" ")
            return if (looksLikeDomain) "https://$q"
            else "https://www.google.com/search?q=" + URLEncoder.encode(q, "UTF-8")
        }
    }
}
