
package com.example.kaichat

import android.app.Activity
import android.os.Bundle
import android.content.Intent
import android.net.Uri
import android.webkit.WebView
import android.webkit.WebViewClient
import android.webkit.WebChromeClient
import android.webkit.ValueCallback
import android.webkit.JavascriptInterface
import android.os.Build
import android.content.pm.PackageManager
import android.Manifest
import android.util.Log
import android.widget.Toast
import com.google.firebase.messaging.FirebaseMessaging

class MainActivity : Activity() {

    private var fileCallback: ValueCallback<Array<Uri>>? = null
    private val fileRequestCode = 1001
    private val notificationRequestCode = 2001

    private lateinit var webView: WebView

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        requestNotificationPermission()

        webView = WebView(this)

        webView.settings.javaScriptEnabled = true
        webView.settings.domStorageEnabled = true
        webView.settings.allowFileAccess = true

        webView.webViewClient = WebViewClient()

        webView.webChromeClient = object : WebChromeClient() {

            override fun onShowFileChooser(
                webView: WebView?,
                callback: ValueCallback<Array<Uri>>?,
                fileChooserParams: FileChooserParams?
            ): Boolean {

                fileCallback?.onReceiveValue(null)
                fileCallback = callback

                val intent = Intent(Intent.ACTION_GET_CONTENT)
                intent.type = "*/*"
                intent.putExtra(
                    Intent.EXTRA_MIME_TYPES,
                    arrayOf("image/*", "video/*")
                )
                intent.addCategory(Intent.CATEGORY_OPENABLE)

                return try {
                    startActivityForResult(
                        Intent.createChooser(
                            intent,
                            "Select Photo or Video"
                        ),
                        fileRequestCode
                    )
                    true
                } catch (e: Exception) {
                    fileCallback?.onReceiveValue(null)
                    fileCallback = null
                    false
                }
            }
        }

        webView.addJavascriptInterface(
            NotificationBridge(),
            "AndroidNotifications"
        )

        setContentView(webView)
        webView.loadUrl("file:///android_asset/index.html")
    }

    private fun requestNotificationPermission() {
        if (Build.VERSION.SDK_INT >= 33) {
            if (checkSelfPermission(
                    Manifest.permission.POST_NOTIFICATIONS
                ) != PackageManager.PERMISSION_GRANTED
            ) {
                requestPermissions(
                    arrayOf(Manifest.permission.POST_NOTIFICATIONS),
                    notificationRequestCode
                )
            }
        }
    }

    inner class NotificationBridge {

        @JavascriptInterface
        fun requestFcmToken() {
            Log.d("KaiChatFCM", "FCM token request started")

            FirebaseMessaging.getInstance().token
                .addOnSuccessListener { token ->

                    Log.d("KaiChatFCM", "FCM token received")

                    runOnUiThread {
                        Toast.makeText(
                            this@MainActivity,
                            "FCM Token Received",
                            Toast.LENGTH_LONG
                        ).show()

                        val safeToken = token
                            .replace("\\", "\\\\")
                            .replace("'", "\\'")

                        webView.evaluateJavascript(
                            "window.onNativeFcmToken && " +
                                "window.onNativeFcmToken('$safeToken')",
                            null
                        )
                    }
                }
                .addOnFailureListener { error ->
                    Log.e(
                        "KaiChatFCM",
                        "FCM token error",
                        error
                    )

                    runOnUiThread {
                        Toast.makeText(
                            this@MainActivity,
                            "FCM Token Error: ${error.message}",
                            Toast.LENGTH_LONG
                        ).show()
                    }
                }
        }
    }

    override fun onActivityResult(
        requestCode: Int,
        resultCode: Int,
        data: Intent?
    ) {
        super.onActivityResult(requestCode, resultCode, data)

        if (requestCode == fileRequestCode) {
            val result =
                if (resultCode == RESULT_OK && data?.data != null) {
                    arrayOf(data.data!!)
                } else {
                    null
                }

            fileCallback?.onReceiveValue(result)
            fileCallback = null
        }
    }

    override fun onDestroy() {
        fileCallback?.onReceiveValue(null)
        fileCallback = null
        webView.destroy()
        super.onDestroy()
    }
}
