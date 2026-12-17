package com.lmmslab.ghostbot

import android.net.Uri
import org.json.JSONArray
import org.json.JSONObject
import java.io.BufferedReader
import java.io.InputStreamReader
import java.net.HttpURLConnection
import java.net.URL
import java.util.concurrent.Executors
import java.util.concurrent.ScheduledFuture
import java.util.concurrent.TimeUnit

class ApprovalPoller(private val activity: MainActivity) {

    private val scheduler = Executors.newSingleThreadScheduledExecutor()
    private var task: ScheduledFuture<*>? = null
    private val seenCodes = mutableSetOf<String>()
    private var lastNotifId: Long = 0L
    private var notifBootstrapped: Boolean = false

    @Synchronized
    fun start(baseUrl: String, token: String, hostLabel: String) {
        stop()
        if (baseUrl.isBlank()) return
        val cleanBase = baseUrl.trimEnd('/')
        lastNotifId = 0L
        notifBootstrapped = false
        task = scheduler.scheduleWithFixedDelay({
            try {
                pollNotifications(cleanBase, token, hostLabel)
                pollApprovals(cleanBase, token, hostLabel)
            } catch (_: Exception) {
            }
        }, 5, 15, TimeUnit.SECONDS)
    }

    @Synchronized
    fun stop() {
        task?.cancel(false)
        task = null
    }

    private fun fetchJson(urlStr: String, token: String): String? {
        var conn: HttpURLConnection? = null
        return try {
            conn = (URL(urlStr).openConnection() as HttpURLConnection).apply {
                requestMethod = "GET"
                connectTimeout = 5000
                readTimeout = 5000
                if (token.isNotBlank()) {
                    setRequestProperty("X-Session-API-Key", token)
                    setRequestProperty("X-Harness-Token", token)
                }
            }
            if (conn.responseCode !in 200..299) return null
            BufferedReader(InputStreamReader(conn.inputStream, Charsets.UTF_8)).use { it.readText() }
        } finally {
            conn?.disconnect()
        }
    }

    private fun pollNotifications(baseUrl: String, token: String, hostLabel: String) {
        val qs = buildString {
            append("after=").append(lastNotifId)
            if (token.isNotBlank()) append("&token=").append(Uri.encode(token))
        }
        val raw = fetchJson("$baseUrl/api/agent/notifications?$qs", token) ?: return
        val rows = JSONObject(raw).optJSONArray("notifications") ?: return
        var maxId = lastNotifId
        for (i in 0 until rows.length()) {
            val item = rows.optJSONObject(i) ?: continue
            val id = item.optLong("id", 0L)
            if (id > maxId) maxId = id
            if (!notifBootstrapped) continue
            val title = item.optString("title", "").ifBlank { "Ghost Bot 提醒 · $hostLabel" }
            val body = item.optString("body", "").ifBlank { "有一条新系统通知" }
            val kind = item.optString("kind", "")
            val channel = if (kind == "approval") MainActivity.CHANNEL_APPROVALS else MainActivity.CHANNEL_REMINDERS
            activity.showNotification(
                title = "$title · $hostLabel",
                body = body,
                channelId = channel,
                id = ("notif_$id").hashCode()
            )
        }
        lastNotifId = maxId
        notifBootstrapped = true
    }

    private fun pollApprovals(baseUrl: String, token: String, hostLabel: String) {
        val urlStr = if (token.isNotBlank()) {
            "$baseUrl/api/agent/approvals?token=${Uri.encode(token)}"
        } else {
            "$baseUrl/api/agent/approvals"
        }
        val raw = fetchJson(urlStr, token) ?: return
        val rows: JSONArray = when {
            raw.trim().startsWith("[") -> JSONArray(raw)
            raw.trim().startsWith("{") -> {
                val obj = JSONObject(raw)
                obj.optJSONArray("pending") ?: obj.optJSONArray("approvals") ?: JSONArray()
            }
            else -> JSONArray()
        }
        for (i in 0 until rows.length()) {
            val item = rows.optJSONObject(i) ?: continue
            val key = item.optString("code", "").ifBlank { item.optString("id", "") }
            val state = item.optString("state", "waiting")
            if (key.isBlank() || (state.isNotBlank() && state != "waiting")) continue
            if (seenCodes.add(key)) {
                val what = item.optString("what", "").ifBlank {
                    item.optString("title", "").ifBlank { "有一项操作等待审批（$key）" }
                }
                activity.showNotification(
                    title = "Ghost Bot 等待审批 [$key] · $hostLabel",
                    body = what,
                    channelId = MainActivity.CHANNEL_APPROVALS,
                    id = ("appr_$key").hashCode()
                )
            }
        }
    }
}
