package ir.hokm.joker.royal

import android.Manifest
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.job.JobInfo
import android.app.job.JobParameters
import android.app.job.JobScheduler
import android.app.job.JobService
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.BitmapFactory
import android.os.Build
import androidx.core.app.NotificationCompat
import androidx.core.content.ContextCompat
import org.json.JSONArray
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL
import java.util.concurrent.Executors
import kotlin.math.abs

class AnnouncementSyncJobService : JobService() {
    companion object {
        private const val JOB_ID = 8767
        private val executor = Executors.newSingleThreadExecutor()

        fun schedule(context: Context, centralUrl: String) {
            if (centralUrl.isBlank()) return
            try {
                val scheduler = context.getSystemService(Context.JOB_SCHEDULER_SERVICE) as? JobScheduler
                    ?: return
                val component = ComponentName(context, AnnouncementSyncJobService::class.java)
                val info = JobInfo.Builder(JOB_ID, component)
                    .setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY)
                    .setPeriodic(15 * 60 * 1000L)
                    .setPersisted(true)
                    .build()
                scheduler.schedule(info)
            } catch (_: Exception) {
            }
        }

        fun cancel(context: Context) {
            try {
                val scheduler = context.getSystemService(Context.JOB_SCHEDULER_SERVICE) as? JobScheduler
                    ?: return
                scheduler.cancel(JOB_ID)
            } catch (_: Exception) {
            }
        }
    }

    override fun onStartJob(params: JobParameters?): Boolean {
        executor.execute {
            try {
                syncAndNotify()
            } finally {
                jobFinished(params, false)
            }
        }
        return true
    }

    override fun onStopJob(params: JobParameters?): Boolean = true

    private fun syncAndNotify() {
        val prefs = applicationContext.getSharedPreferences(
            LocalHotspotServer.OWNER_PREFS_NAME,
            Context.MODE_PRIVATE
        )
        val baseUrl = (prefs.getString(LocalHotspotServer.KEY_CENTRAL_URL, "") ?: "")
            .trim()
            .trimEnd('/')
        if (baseUrl.isEmpty()) return
        if (!baseUrl.startsWith("http://") && !baseUrl.startsWith("https://")) return

        val url = URL("$baseUrl/api/announcements")
        val conn = (url.openConnection() as HttpURLConnection).apply {
            connectTimeout = 5000
            readTimeout = 5000
            requestMethod = "GET"
        }

        try {
            if (conn.responseCode !in 200..299) return
            val raw = conn.inputStream.bufferedReader().use { it.readText() }
            val json = JSONObject(raw)
            if (!json.optBoolean("ok", false)) return
            val incoming = json.optJSONArray("announcements") ?: return
            if (incoming.length() == 0) return

            prefs.edit().putString(LocalHotspotServer.KEY_ANNOUNCEMENTS, incoming.toString()).apply()

            val notifiedRaw = prefs.getString(LocalHotspotServer.KEY_NOTIFIED_ANN_IDS, "[]") ?: "[]"
            val notifiedArr = try { JSONArray(notifiedRaw) } catch (_: Exception) { JSONArray() }
            val notifiedSet = HashSet<String>()
            for (i in 0 until notifiedArr.length()) {
                notifiedSet.add(notifiedArr.optString(i))
            }

            val newest = incoming.optJSONObject(0) ?: return
            val id = newest.optString("id", "").trim()
            val title = newest.optString("title", "اعلان بازی حکم")
            val body = newest.optString("body", "").trim()
            if (id.isNotEmpty() && body.isNotEmpty() && !notifiedSet.contains(id)) {
                notifiedArr.put(id)
                prefs.edit().putString(LocalHotspotServer.KEY_NOTIFIED_ANN_IDS, notifiedArr.toString()).apply()
                postBackgroundNotification(title, body, abs(id.hashCode()).coerceAtLeast(1001))
            }
        } catch (_: Exception) {
        } finally {
            conn.disconnect()
        }
    }

    private fun postBackgroundNotification(title: String, body: String, notificationId: Int) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            val granted = ContextCompat.checkSelfPermission(
                applicationContext,
                Manifest.permission.POST_NOTIFICATIONS
            ) == PackageManager.PERMISSION_GRANTED
            if (!granted) return
        }

        val manager = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
        val channelId = "hokm_owner_announcements"
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val channel = NotificationChannel(
                channelId,
                "اعلان‌های مالک بازی حکم",
                NotificationManager.IMPORTANCE_HIGH
            ).apply {
                description = "پیام‌ها و اطلاعیه‌های مهم مالک بازی حتی خارج از بازی"
                enableVibration(true)
            }
            manager.createNotificationChannel(channel)
        }

        val launchIntent = Intent(applicationContext, MainActivity::class.java).apply {
            flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP
            putExtra("openAnnouncements", true)
        }
        val pendingFlags = PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        val pendingIntent = PendingIntent.getActivity(applicationContext, 0, launchIntent, pendingFlags)

        val largeIcon = try {
            BitmapFactory.decodeResource(resources, R.mipmap.ic_launcher)
        } catch (_: Exception) {
            null
        }

        val builder = NotificationCompat.Builder(applicationContext, channelId)
            .setSmallIcon(R.drawable.ic_notification)
            .setContentTitle(title.ifBlank { "اعلان بازی حکم" })
            .setContentText(body)
            .setStyle(NotificationCompat.BigTextStyle().bigText(body))
            .setPriority(NotificationCompat.PRIORITY_HIGH)
            .setAutoCancel(true)
            .setContentIntent(pendingIntent)

        if (largeIcon != null) {
            builder.setLargeIcon(largeIcon)
        }

        manager.notify(notificationId, builder.build())
    }
}
