
package com.example.kaichat

import android.app.Activity
import android.os.Bundle
import android.webkit.WebChromeClient
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.TextView
import android.graphics.Color

class MainActivity : Activity() {

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        try {
            val webView = WebView(this)

            webView.settings.apply {
                javaScriptEnabled = true
                domStorageEnabled = true
                databaseEnabled = true
                allowFileAccess = true
            }

            webView.webViewClient = WebViewClient()
            webView.webChromeClient = WebChromeClient()

            setContentView(webView)
            webView.loadUrl("file:///android_asset/index.html")

        } catch (e: Exception) {
            val errorView = TextView(this)
            errorView.text = "KaiChat Startup Error:\n${e.message}"
            errorView.textSize = 16f
            errorView.setTextColor(Color.RED)
            errorView.setPadding(20, 40, 20, 20)
            setContentView(errorView)
        }
    }
}
