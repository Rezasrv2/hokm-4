package ir.hokm.joker.royal

import android.annotation.SuppressLint
import android.content.Intent
import android.graphics.Color
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.view.View
import android.view.WindowManager
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.activity.OnBackPressedCallback
import androidx.activity.result.contract.ActivityResultContracts
import androidx.appcompat.app.AppCompatActivity
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.WindowInsetsControllerCompat
import androidx.webkit.WebViewAssetLoader

class MainActivity : AppCompatActivity() {

    private lateinit var webView: WebView
    private lateinit var assetLoader: WebViewAssetLoader
    private lateinit var hotspotBridge: LocalHotspotServer

    private val localNetworkPermissionLauncher = registerForActivityResult(
        ActivityResultContracts.RequestMultiplePermissions()
    ) { results ->
        val allGranted = results.values.all { it }
        if (::webView.isInitialized) {
            webView.post {
                webView.evaluateJavascript(
                    "if (typeof window.__hokmNativePermissionResult === 'function') { window.__hokmNativePermissionResult(${if (allGranted) "true" else "false"}); }",
                    null
                )
            }
        }
    }

    private fun applyImmersiveStickyFullscreen() {
        WindowCompat.setDecorFitsSystemWindows(window, false)
        window.statusBarColor = Color.TRANSPARENT
        window.navigationBarColor = Color.TRANSPARENT

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
            window.attributes = window.attributes.apply {
                layoutInDisplayCutoutMode =
                    WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES
            }
        }

        val controller = WindowInsetsControllerCompat(window, window.decorView)
        controller.systemBarsBehavior =
            WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
        controller.hide(WindowInsetsCompat.Type.systemBars())

        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.R) {
            @Suppress("DEPRECATION")
            window.decorView.systemUiVisibility = (
                View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
                    or View.SYSTEM_UI_FLAG_FULLSCREEN
                    or View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                    or View.SYSTEM_UI_FLAG_LAYOUT_STABLE
                    or View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
                    or View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION
            )
        }
    }

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        applyImmersiveStickyFullscreen()

        assetLoader = WebViewAssetLoader.Builder()
            .addPathHandler("/", WebViewAssetLoader.AssetsPathHandler(this))
            .build()

        hotspotBridge = LocalHotspotServer(
            context = this,
            webViewProvider = { if (::webView.isInitialized) webView else null },
            permissionRequester = { perms ->
                localNetworkPermissionLauncher.launch(perms)
            }
        )

        webView = WebView(this).apply {
            setBackgroundColor(Color.parseColor("#0A0A0D"))
            setLayerType(View.LAYER_TYPE_HARDWARE, null)
            overScrollMode = View.OVER_SCROLL_NEVER
            isHorizontalScrollBarEnabled = false
            isVerticalScrollBarEnabled = false

            settings.apply {
                javaScriptEnabled = true
                domStorageEnabled = true
                databaseEnabled = true
                mediaPlaybackRequiresUserGesture = false
                allowFileAccess = false
                allowContentAccess = true
                useWideViewPort = true
                loadWithOverviewMode = true
                cacheMode = WebSettings.LOAD_DEFAULT
                mixedContentMode = WebSettings.MIXED_CONTENT_ALWAYS_ALLOW
            }

            addJavascriptInterface(hotspotBridge, "HokmNativeHotspot")
            webChromeClient = WebChromeClient()
            webViewClient = object : WebViewClient() {
                override fun shouldInterceptRequest(
                    view: WebView,
                    request: WebResourceRequest
                ): WebResourceResponse? {
                    val uri = request.url
                    if (uri.host == "appassets.androidplatform.net") {
                        val path = uri.path ?: "/"
                        val normalized = if (path == "/" || !path.contains('.')) {
                            "/www/index.html"
                        } else if (path.startsWith("/www/")) {
                            path
                        } else {
                            "/www$path"
                        }
                        val mappedUri = uri.buildUpon().path(normalized).build()
                        return assetLoader.shouldInterceptRequest(mappedUri)
                    }
                    return null
                }

                override fun shouldOverrideUrlLoading(
                    view: WebView,
                    request: WebResourceRequest
                ): Boolean {
                    val host = request.url.host ?: return false
                    if (host == "appassets.androidplatform.net") {
                        return false
                    }
                    startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(request.url.toString())))
                    return true
                }
            }
        }

        setContentView(webView)
        val openAnn = intent?.getBooleanExtra("openAnnouncements", false) == true
        val startUrl = if (openAnn) {
            "https://appassets.androidplatform.net/www/index.html?openAnnouncements=1"
        } else {
            "https://appassets.androidplatform.net/www/index.html"
        }
        webView.loadUrl(startUrl)

        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() {
                if (!::webView.isInitialized) {
                    finish()
                    return
                }
                webView.post {
                    webView.evaluateJavascript(
                        "window.dispatchEvent(new Event('hokm:back'));",
                        null
                    )
                }
            }
        })
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        if (intent.getBooleanExtra("openAnnouncements", false) && ::webView.isInitialized) {
            webView.post {
                webView.evaluateJavascript(
                    "if (typeof window.__hokmOpenAnnouncements === 'function') { window.__hokmOpenAnnouncements(); }",
                    null
                )
            }
        }
    }

    override fun onWindowFocusChanged(hasFocus: Boolean) {
        super.onWindowFocusChanged(hasFocus)
        if (hasFocus) {
            applyImmersiveStickyFullscreen()
        }
    }

    override fun onResume() {
        super.onResume()
        applyImmersiveStickyFullscreen()
        webView.onResume()
    }

    override fun onPause() {
        webView.onPause()
        super.onPause()
    }

    override fun onDestroy() {
        if (::hotspotBridge.isInitialized) {
            hotspotBridge.shutdown()
        }
        webView.destroy()
        super.onDestroy()
    }
}
