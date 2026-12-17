package com.lmmslab.ghostbot

import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.webkit.JavascriptInterface
import android.widget.Toast
import org.json.JSONObject
import java.io.BufferedReader
import java.io.InputStreamReader
import java.net.HttpURLConnection
import java.net.URL
import java.util.concurrent.Executors

class GhostBridge(
    private val activity: MainActivity,
    private val poller: ApprovalPoller
) {
    private val executor = Executors.newCachedThreadPool()
    private val prefs = activity.getSharedPreferences("ghostbot_prefs", Context.MODE_PRIVATE)

    @JavascriptInterface
    fun isNative(): Boolean = true

    @JavascriptInterface
    fun getVersion(): String = "1.1.1"

    @JavascriptInterface
    fun getPref(key: String): String = prefs.getString(key, "") ?: ""

    @JavascriptInterface
    fun setPref(key: String, value: String) {
        prefs.edit().putString(key, value).apply()
    }

    @JavascriptInterface
    fun setSystemTheme(theme: String) {
        activity.applySystemBars(theme)
    }

    @JavascriptInterface
    fun scanQr() {
        activity.runOnUiThread { activity.launchQrScanner() }
    }

    @JavascriptInterface
    fun openRemoteHost(baseUrl: String, token: String, label: String) {
        val cleanBase = baseUrl.trim().trimEnd('/')
        val cleanToken = token.trim()
        val fullUrl = if (cleanToken.isNotEmpty()) {
            val sep = if (cleanBase.contains("?")) "&" else "?"
            "$cleanBase${sep}token=${Uri.encode(cleanToken)}"
        } else {
            cleanBase
        }
        poller.start(cleanBase, cleanToken, label.ifBlank { cleanBase })
        activity.openRemoteHost(fullUrl)
    }

    @JavascriptInterface
    fun stopRemotePoller() {
        poller.stop()
    }

    @JavascriptInterface
    fun openLocalApp(tab: String) {
        activity.openLocalApp(tab)
    }

    @JavascriptInterface
    fun notify(title: String, body: String, channel: String) {
        val ch = if (channel == "approvals") MainActivity.CHANNEL_APPROVALS else MainActivity.CHANNEL_REMINDERS
        activity.showNotification(title, body, ch)
    }

    @JavascriptInterface
    fun toast(msg: String) {
        activity.runOnUiThread {
            Toast.makeText(activity, msg, Toast.LENGTH_SHORT).show()
        }
    }

    @JavascriptInterface
    fun copyText(text: String) {
        activity.runOnUiThread {
            val cm = activity.getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager
            cm.setPrimaryClip(ClipData.newPlainText("Ghost Bot", text))
            Toast.makeText(activity, "已复制", Toast.LENGTH_SHORT).show()
        }
    }

    @JavascriptInterface
    fun shareText(title: String, text: String) {
        activity.runOnUiThread {
            val intent = Intent(Intent.ACTION_SEND).apply {
                type = "text/plain"
                putExtra(Intent.EXTRA_SUBJECT, title)
                putExtra(Intent.EXTRA_TEXT, text)
            }
            activity.startActivity(Intent.createChooser(intent, title.ifBlank { "分享" }))
        }
    }

    @JavascriptInterface
    fun composeEmail(to: String, subject: String, body: String) {
        activity.runOnUiThread {
            val uri = Uri.parse(
                "mailto:${Uri.encode(to)}?subject=${Uri.encode(subject)}&body=${Uri.encode(body)}"
            )
            val intent = Intent(Intent.ACTION_SENDTO, uri)
            try {
                activity.startActivity(intent)
            } catch (_: Exception) {
                Toast.makeText(activity, "未找到邮件客户端，已复制内容", Toast.LENGTH_SHORT).show()
                copyText("To: $to\nSubject: $subject\n\n$body")
            }
        }
    }

    @JavascriptInterface
    fun httpRequest(reqId: String, method: String, urlStr: String, headersJson: String, body: String) {
        executor.execute {
            val result = JSONObject()
            var conn: HttpURLConnection? = null
            try {
                val url = URL(urlStr)
                conn = (url.openConnection() as HttpURLConnection).apply {
                    requestMethod = method.uppercase()
                    connectTimeout = 20000
                    readTimeout = 90000
                    doInput = true
                    if (headersJson.isNotBlank()) {
                        val hdrs = JSONObject(headersJson)
                        val keys = hdrs.keys()
                        while (keys.hasNext()) {
                            val k = keys.next()
                            setRequestProperty(k, hdrs.optString(k, ""))
                        }
                    }
                    if (method.uppercase() in listOf("POST", "PUT", "PATCH") && body.isNotEmpty()) {
                        doOutput = true
                        outputStream.use { os ->
                            os.write(body.toByteArray(Charsets.UTF_8))
                        }
                    }
                }
                val code = conn.responseCode
                val stream = if (code in 200..399) conn.inputStream else (conn.errorStream ?: conn.inputStream)
                val text = if (stream != null) {
                    BufferedReader(InputStreamReader(stream, Charsets.UTF_8)).use { it.readText() }
                } else {
                    ""
                }
                result.put("ok", code in 200..299)
                result.put("status", code)
                result.put("body", text)
            } catch (e: Exception) {
                result.put("ok", false)
                result.put("status", 0)
                result.put("error", e.message ?: e.javaClass.simpleName)
                result.put("body", "")
            } finally {
                conn?.disconnect()
            }
            val idQuoted = JSONObject.quote(reqId)
            val payloadQuoted = JSONObject.quote(result.toString())
            activity.runOnUiThread {
                activity.webView.evaluateJavascript(
                    "window.__onNativeHttp && window.__onNativeHttp($idQuoted, $payloadQuoted);",
                    null
                )
            }
        }
    }
}
