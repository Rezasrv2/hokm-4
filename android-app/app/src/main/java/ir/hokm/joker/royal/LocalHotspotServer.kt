package ir.hokm.joker.royal

import android.Manifest
import android.app.Activity
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.BitmapFactory
import android.net.ConnectivityManager
import android.net.wifi.WifiManager
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.os.PowerManager
import android.webkit.JavascriptInterface
import android.webkit.WebView
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import androidx.core.content.ContextCompat
import org.json.JSONArray
import org.json.JSONObject
import java.io.BufferedInputStream
import java.io.ByteArrayOutputStream
import java.io.EOFException
import java.io.IOException
import java.io.InputStream
import java.io.OutputStream
import java.net.DatagramPacket
import java.net.DatagramSocket
import java.net.HttpURLConnection
import java.net.Inet4Address
import java.net.InetAddress
import java.net.InetSocketAddress
import java.net.NetworkInterface
import java.net.ServerSocket
import java.net.Socket
import java.net.URL
import java.nio.charset.StandardCharsets
import java.security.MessageDigest
import java.security.SecureRandom
import java.util.Base64
import java.util.Collections
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.ExecutorService
import java.util.concurrent.Executors
import java.util.concurrent.atomic.AtomicBoolean
import java.util.concurrent.atomic.AtomicInteger

class LocalHotspotServer(
    private val context: Context,
    private val webViewProvider: () -> WebView?,
    private val permissionRequester: (Array<String>) -> Unit
) {
    companion object {
        const val DEFAULT_WS_PORT = 8765
        const val DISCOVERY_UDP_PORT = 8766
        private const val WS_MAGIC_GUID = "258EAFA5-E914-47DA-95CA-C5AB0DC85B11"
        private const val MAX_FRAME_BYTES = 512 * 1024
        private const val DISCOVER_PROBE_MSG = "HOKM_DISCOVER_V1"
        const val OWNER_PREFS_NAME = "hokm_native_owner_prefs"
        const val KEY_OWNER_CREDS = "owner_creds_json"
        const val KEY_ANNOUNCEMENTS = "announcements_json"
        const val KEY_CENTRAL_URL = "central_announcement_url"
        const val KEY_NOTIFIED_ANN_IDS = "os_notified_ann_ids_json"
    }

    private val ownerPrefs by lazy {
        context.applicationContext.getSharedPreferences(OWNER_PREFS_NAME, Context.MODE_PRIVATE)
    }

    private val mainHandler = Handler(Looper.getMainLooper())
    private val ioExecutor: ExecutorService = Executors.newCachedThreadPool()
    private val guestWriteExecutor: ExecutorService = Executors.newSingleThreadExecutor()
    private val secureRandom = SecureRandom()
    private val clientIdCounter = AtomicInteger(1)

    // Host server state
    private val hostRunning = AtomicBoolean(false)
    @Volatile
    private var serverSocket: ServerSocket? = null
    @Volatile
    private var udpResponderSocket: DatagramSocket? = null
    @Volatile
    private var latestRoomsMetadataJson: String = "[]"
    @Volatile
    private var latestAnnouncementsJson: String = "[]"
    @Volatile
    private var activeServerPort: Int = DEFAULT_WS_PORT
    private val hostClients = ConcurrentHashMap<String, HostWsClient>()

    @JavascriptInterface
    fun exitApp() {
        mainHandler.post {
            (context as? Activity)?.finish()
        }
    }

    init {
        latestAnnouncementsJson = ownerPrefs.getString(KEY_ANNOUNCEMENTS, "[]") ?: "[]"
    }

    // Guest client state
    private val guestConnected = AtomicBoolean(false)
    @Volatile
    private var guestSocket: Socket? = null
    @Volatile
    private var guestOut: OutputStream? = null

    // Hardware power/Wi-Fi locks during active local hosting
    private var wakeLock: PowerManager.WakeLock? = null
    private var wifiLock: WifiManager.WifiLock? = null
    private var multicastLock: WifiManager.MulticastLock? = null

    private inner class HostWsClient(
        val id: String,
        val socket: Socket,
        private val out: OutputStream
    ) {
        private val writeLock = Any()
        private val closed = AtomicBoolean(false)

        fun sendText(text: String): Boolean {
            if (closed.get() || socket.isClosed) return false
            return try {
                val bytes = text.toByteArray(StandardCharsets.UTF_8)
                synchronized(writeLock) {
                    writeWsFrame(out, 0x1, bytes, masked = false)
                }
                true
            } catch (_: Exception) {
                close()
                false
            }
        }

        fun sendPong(payload: ByteArray) {
            if (closed.get() || socket.isClosed) return
            try {
                synchronized(writeLock) {
                    writeWsFrame(out, 0xA, payload, masked = false)
                }
            } catch (_: Exception) {
                close()
            }
        }

        fun close() {
            if (closed.compareAndSet(false, true)) {
                hostClients.remove(id)
                try {
                    socket.close()
                } catch (_: Exception) {
                }
                val evt = JSONObject().apply {
                    put("event", "client_closed")
                    put("clientId", id)
                }
                dispatchToWebView("window.__hokmNativeHostEvent", evt.toString())
            }
        }
    }

    private fun dispatchToWebView(callbackName: String, payloadJson: String) {
        val quoted = JSONObject.quote(payloadJson)
        mainHandler.post {
            val wv = webViewProvider() ?: return@post
            try {
                wv.evaluateJavascript(
                    "if (typeof $callbackName === 'function') { $callbackName($quoted); }",
                    null
                )
            } catch (_: Exception) {
            }
        }
    }

    @JavascriptInterface
    fun requestLocalNetworkPermissions(): Boolean {
        val needed = mutableListOf<String>()
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            if (ContextCompat.checkSelfPermission(
                    context,
                    Manifest.permission.NEARBY_WIFI_DEVICES
                ) != PackageManager.PERMISSION_GRANTED
            ) {
                needed.add(Manifest.permission.NEARBY_WIFI_DEVICES)
            }
        } else if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            if (ContextCompat.checkSelfPermission(
                    context,
                    Manifest.permission.ACCESS_FINE_LOCATION
                ) != PackageManager.PERMISSION_GRANTED
            ) {
                needed.add(Manifest.permission.ACCESS_FINE_LOCATION)
            }
        }
        if (needed.isNotEmpty()) {
            mainHandler.post {
                try {
                    permissionRequester(needed.toTypedArray())
                } catch (_: Exception) {
                }
            }
            return false
        }
        return true
    }

    @JavascriptInterface
    fun getNotificationPermissionState(): String {
        val enabled = NotificationManagerCompat.from(context).areNotificationsEnabled()
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            val granted = ContextCompat.checkSelfPermission(
                context,
                Manifest.permission.POST_NOTIFICATIONS
            ) == PackageManager.PERMISSION_GRANTED
            return if (granted && enabled) "granted" else "default"
        }
        return if (enabled) "granted" else "denied"
    }

    @JavascriptInterface
    fun requestNotificationPermission(): Boolean {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            val granted = ContextCompat.checkSelfPermission(
                context,
                Manifest.permission.POST_NOTIFICATIONS
            ) == PackageManager.PERMISSION_GRANTED
            if (!granted) {
                mainHandler.post {
                    try {
                        permissionRequester(arrayOf(Manifest.permission.POST_NOTIFICATIONS))
                    } catch (_: Exception) {
                    }
                }
                return false
            }
        }
        return NotificationManagerCompat.from(context).areNotificationsEnabled()
    }

    @JavascriptInterface
    fun showSystemNotification(title: String, body: String, notificationId: Int): Boolean {
        return try {
            val manager = context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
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

            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                val granted = ContextCompat.checkSelfPermission(
                    context,
                    Manifest.permission.POST_NOTIFICATIONS
                ) == PackageManager.PERMISSION_GRANTED
                if (!granted) return false
            }

            val launchIntent = Intent(context, MainActivity::class.java).apply {
                flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP
                putExtra("openAnnouncements", true)
            }
            val pendingFlags = PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
            val pendingIntent = PendingIntent.getActivity(context, 0, launchIntent, pendingFlags)

            val largeIcon = try {
                BitmapFactory.decodeResource(context.resources, R.mipmap.ic_launcher)
            } catch (_: Exception) {
                null
            }

            val builder = NotificationCompat.Builder(context, channelId)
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
            true
        } catch (_: Exception) {
            false
        }
    }

    @JavascriptInterface
    fun getOwnerCredentialsJson(): String {
        return ownerPrefs.getString(KEY_OWNER_CREDS, "") ?: ""
    }

    @JavascriptInterface
    fun saveOwnerCredentialsJson(json: String): Boolean {
        return try {
            ownerPrefs.edit().putString(KEY_OWNER_CREDS, json).apply()
            true
        } catch (_: Exception) {
            false
        }
    }

    @JavascriptInterface
    fun getAnnouncementsJson(): String {
        val stored = ownerPrefs.getString(KEY_ANNOUNCEMENTS, "[]") ?: "[]"
        latestAnnouncementsJson = stored
        return stored
    }

    @JavascriptInterface
    fun saveAnnouncementsJson(json: String): Boolean {
        return try {
            val clean = if (json.isBlank()) "[]" else json
            latestAnnouncementsJson = clean
            ownerPrefs.edit().putString(KEY_ANNOUNCEMENTS, clean).apply()
            true
        } catch (_: Exception) {
            false
        }
    }

    @JavascriptInterface
    fun getCentralAnnouncementUrl(): String {
        return ownerPrefs.getString(KEY_CENTRAL_URL, "") ?: ""
    }

    @JavascriptInterface
    fun setCentralAnnouncementUrl(url: String) {
        val clean = url.trim()
        ownerPrefs.edit().putString(KEY_CENTRAL_URL, clean).apply()
        if (clean.isNotEmpty()) {
            AnnouncementSyncJobService.schedule(context, clean)
        } else {
            AnnouncementSyncJobService.cancel(context)
        }
    }

    private fun maybeTriggerNativeAnnouncementFromWs(text: String) {
        try {
            val obj = JSONObject(text)
            if (obj.optString("type") == "announcement:new") {
                val ann = obj.optJSONObject("announcement") ?: return
                val id = ann.optString("id", "").trim()
                val title = ann.optString("title", "اعلان جدید حکم")
                val body = ann.optString("body", "").trim()
                if (id.isNotEmpty() && body.isNotEmpty()) {
                    val notifiedRaw = ownerPrefs.getString(KEY_NOTIFIED_ANN_IDS, "[]") ?: "[]"
                    val arr = try { JSONArray(notifiedRaw) } catch (_: Exception) { JSONArray() }
                    var alreadyNotified = false
                    for (i in 0 until arr.length()) {
                        if (arr.optString(i) == id) {
                            alreadyNotified = true
                            break
                        }
                    }
                    if (!alreadyNotified) {
                        arr.put(id)
                        val trimmed = JSONArray()
                        val start = (arr.length() - 60).coerceAtLeast(0)
                        for (i in start until arr.length()) {
                            trimmed.put(arr.optString(i))
                        }
                        ownerPrefs.edit().putString(KEY_NOTIFIED_ANN_IDS, trimmed.toString()).apply()
                        showSystemNotification(title, body, kotlin.math.abs(id.hashCode()).coerceAtLeast(1001))
                    }
                }
            }
        } catch (_: Exception) {
        }
    }

    @JavascriptInterface
    fun getLocalIpAddressesJson(): String {
        val arr = JSONArray()
        for ((name, addr) in getLocalIpv4Addresses()) {
            arr.put(
                JSONObject().apply {
                    put("name", name)
                    put("address", addr)
                }
            )
        }
        return arr.toString()
    }

    @JavascriptInterface
    fun getDiscoveryInfoJson(): String {
        val obj = JSONObject()
        obj.put("port", activeServerPort)
        obj.put("gatewayIp", detectGatewayIp() ?: "192.168.43.1")
        obj.put("addresses", JSONArray(getLocalIpAddressesJson()))
        return obj.toString()
    }

    @JavascriptInterface
    fun startHostServer(port: Int, metadataJson: String): String {
        latestRoomsMetadataJson = metadataJson.ifBlank { "[]" }
        val targetPort = if (port in 1024..65535) port else DEFAULT_WS_PORT
        if (hostRunning.get() && activeServerPort == targetPort) {
            return JSONObject().apply {
                put("ok", true)
                put("port", activeServerPort)
                put("addresses", JSONArray(getLocalIpAddressesJson()))
            }.toString()
        }

        stopHostServerInternal()
        acquireLocks()

        return try {
            val ss = ServerSocket()
            ss.reuseAddress = true
            ss.bind(InetSocketAddress("0.0.0.0", targetPort))
            serverSocket = ss
            activeServerPort = ss.localPort
            hostRunning.set(true)

            ioExecutor.execute { acceptLoop(ss) }
            ioExecutor.execute { udpResponderLoop() }

            JSONObject().apply {
                put("ok", true)
                put("port", activeServerPort)
                put("addresses", JSONArray(getLocalIpAddressesJson()))
            }.toString()
        } catch (e: Exception) {
            releaseLocks()
            hostRunning.set(false)
            JSONObject().apply {
                put("ok", false)
                put("error", e.message ?: "خطا در شروع سرور محلی")
            }.toString()
        }
    }

    @JavascriptInterface
    fun updateRoomMetadata(metadataJson: String) {
        latestRoomsMetadataJson = metadataJson.ifBlank { "[]" }
    }

    @JavascriptInterface
    fun sendToClient(clientId: String, jsonPayload: String): Boolean {
        val client = hostClients[clientId] ?: return false
        return client.sendText(jsonPayload)
    }

    @JavascriptInterface
    fun disconnectClient(clientId: String) {
        hostClients[clientId]?.close()
    }

    @JavascriptInterface
    fun stopHostServer(): String {
        stopHostServerInternal()
        return JSONObject().apply { put("ok", true) }.toString()
    }

    @JavascriptInterface
    fun startDiscoverLocalRooms(timeoutMs: Int) {
        val effectiveTimeout = timeoutMs.coerceIn(450, 3000)
        ioExecutor.execute {
            val found = discoverRoomsOnLocalNetwork(effectiveTimeout)
            dispatchToWebView("window.__hokmNativeDiscoveryResult", found.toString())
        }
    }

    @JavascriptInterface
    fun checkRemoteRoomAsync(requestId: String, hostIp: String, port: Int, roomCode: String) {
        ioExecutor.execute {
            var exists = false
            val targetHost = hostIp.trim().ifBlank { detectGatewayIp() ?: "192.168.43.1" }
            val targetPort = if (port in 1..65535) port else DEFAULT_WS_PORT
            try {
                val url = URL("http://$targetHost:$targetPort/api/rooms/${roomCode.trim().uppercase()}")
                val conn = (url.openConnection() as HttpURLConnection).apply {
                    connectTimeout = 2000
                    readTimeout = 2000
                    requestMethod = "GET"
                }
                val code = conn.responseCode
                if (code in 200..299) {
                    val body = conn.inputStream.bufferedReader().use { it.readText() }
                    exists = JSONObject(body).optBoolean("ok", false)
                }
                conn.disconnect()
            } catch (_: Exception) {
                exists = false
            }
            val result = JSONObject().apply {
                put("requestId", requestId)
                put("exists", exists)
            }
            dispatchToWebView("window.__hokmNativeRoomCheckResult", result.toString())
        }
    }

    @JavascriptInterface
    fun guestConnect(hostIp: String, port: Int): String {
        guestDisconnectInternal()
        val cleanHost = hostIp.trim().ifBlank { detectGatewayIp() ?: "192.168.43.1" }
        val targetPort = if (port in 1..65535) port else DEFAULT_WS_PORT

        ioExecutor.execute {
            var socket: Socket? = null
            try {
                socket = Socket()
                socket.tcpNoDelay = true
                socket.connect(InetSocketAddress(cleanHost, targetPort), 6500)
                val input = BufferedInputStream(socket.getInputStream())
                val output = socket.getOutputStream()

                val keyBytes = ByteArray(16)
                secureRandom.nextBytes(keyBytes)
                val wsKey = encodeBase64(keyBytes)

                val handshake = buildString {
                    append("GET /ws HTTP/1.1\r\n")
                    append("Host: $cleanHost:$targetPort\r\n")
                    append("Upgrade: websocket\r\n")
                    append("Connection: Upgrade\r\n")
                    append("Sec-WebSocket-Key: $wsKey\r\n")
                    append("Sec-WebSocket-Version: 13\r\n\r\n")
                }
                output.write(handshake.toByteArray(StandardCharsets.US_ASCII))
                output.flush()

                val headerBlock = readHttpHeaderBlock(input)
                if (!headerBlock.startsWith("HTTP/1.1 101") && !headerBlock.startsWith("HTTP/1.0 101")) {
                    throw IOException("میزبان درخواست اتصال وب‌سوکت را نپذیرفت")
                }

                guestSocket = socket
                guestOut = output
                guestConnected.set(true)

                dispatchToWebView(
                    "window.__hokmNativeGuestEvent",
                    JSONObject().apply { put("event", "open") }.toString()
                )

                val messageAccumulator = ByteArrayOutputStream()
                while (guestConnected.get() && !socket.isClosed) {
                    val frame = readWsFrame(input) ?: break
                    when (frame.opcode) {
                        0x1 -> { // text
                            if (frame.fin) {
                                val text = if (messageAccumulator.size() > 0) {
                                    messageAccumulator.write(frame.payload)
                                    val full = messageAccumulator.toString(StandardCharsets.UTF_8.name())
                                    messageAccumulator.reset()
                                    full
                                } else {
                                    String(frame.payload, StandardCharsets.UTF_8)
                                }
                                maybeTriggerNativeAnnouncementFromWs(text)
                                dispatchToWebView(
                                    "window.__hokmNativeGuestEvent",
                                    JSONObject().apply {
                                        put("event", "message")
                                        put("data", text)
                                    }.toString()
                                )
                            } else {
                                messageAccumulator.write(frame.payload)
                            }
                        }
                        0x0 -> { // continuation
                            messageAccumulator.write(frame.payload)
                            if (frame.fin) {
                                val full = messageAccumulator.toString(StandardCharsets.UTF_8.name())
                                messageAccumulator.reset()
                                maybeTriggerNativeAnnouncementFromWs(full)
                                dispatchToWebView(
                                    "window.__hokmNativeGuestEvent",
                                    JSONObject().apply {
                                        put("event", "message")
                                        put("data", full)
                                    }.toString()
                                )
                            }
                        }
                        0x9 -> { // ping -> masked pong
                            guestWriteExecutor.execute {
                                try {
                                    guestOut?.let { writeWsFrame(it, 0xA, frame.payload, masked = true) }
                                } catch (_: Exception) {
                                }
                            }
                        }
                        0x8 -> { // close
                            break
                        }
                    }
                }
            } catch (e: Exception) {
                if (!guestConnected.get()) {
                    dispatchToWebView(
                        "window.__hokmNativeGuestEvent",
                        JSONObject().apply {
                            put("event", "error")
                            put("message", e.message ?: "اتصال به میزبان برقرار نشد")
                        }.toString()
                    )
                }
            } finally {
                val wasConnected = guestConnected.getAndSet(false)
                guestOut = null
                try {
                    socket?.close()
                } catch (_: Exception) {
                }
                if (guestSocket === socket) {
                    guestSocket = null
                }
                if (wasConnected) {
                    dispatchToWebView(
                        "window.__hokmNativeGuestEvent",
                        JSONObject().apply {
                            put("event", "close")
                            put("reason", "closed")
                        }.toString()
                    )
                }
            }
        }

        return JSONObject().apply { put("ok", true) }.toString()
    }

    @JavascriptInterface
    fun guestSend(jsonPayload: String): Boolean {
        val out = guestOut
        if (!guestConnected.get() || out == null) return false
        val bytes = jsonPayload.toByteArray(StandardCharsets.UTF_8)
        guestWriteExecutor.execute {
            try {
                if (guestConnected.get()) {
                    writeWsFrame(out, 0x1, bytes, masked = true)
                }
            } catch (_: Exception) {
                guestDisconnectInternal()
            }
        }
        return true
    }

    @JavascriptInterface
    fun guestDisconnect() {
        guestDisconnectInternal()
    }

    private fun guestDisconnectInternal() {
        guestConnected.set(false)
        guestOut = null
        try {
            guestSocket?.close()
        } catch (_: Exception) {
        }
        guestSocket = null
    }

    fun shutdown() {
        stopHostServerInternal()
        guestDisconnectInternal()
        ioExecutor.shutdownNow()
        guestWriteExecutor.shutdownNow()
    }

    private fun stopHostServerInternal() {
        hostRunning.set(false)
        try {
            serverSocket?.close()
        } catch (_: Exception) {
        }
        serverSocket = null

        try {
            udpResponderSocket?.close()
        } catch (_: Exception) {
        }
        udpResponderSocket = null

        val snapshot = hostClients.values.toList()
        hostClients.clear()
        for (client in snapshot) {
            try {
                client.socket.close()
            } catch (_: Exception) {
            }
        }
        releaseLocks()
    }

    private fun acceptLoop(ss: ServerSocket) {
        while (hostRunning.get() && !ss.isClosed) {
            try {
                val socket = ss.accept()
                socket.tcpNoDelay = true
                ioExecutor.execute { handleIncomingHostConnection(socket) }
            } catch (_: Exception) {
                if (!hostRunning.get() || ss.isClosed) break
            }
        }
    }

    private fun handleIncomingHostConnection(socket: Socket) {
        val input = BufferedInputStream(socket.getInputStream())
        val output = socket.getOutputStream()
        var registeredClient: HostWsClient? = null
        try {
            val headerText = readHttpHeaderBlock(input)
            if (headerText.isBlank()) {
                socket.close()
                return
            }
            val lines = headerText.split("\r\n")
            val requestLine = lines.firstOrNull() ?: ""
            val parts = requestLine.split(" ")
            val path = parts.getOrNull(1)?.substringBefore('?') ?: "/"

            val headers = mutableMapOf<String, String>()
            for (line in lines.drop(1)) {
                val idx = line.indexOf(':')
                if (idx > 0) {
                    headers[line.substring(0, idx).trim().lowercase()] =
                        line.substring(idx + 1).trim()
                }
            }

            val isWsUpgrade = headers["upgrade"]?.lowercase() == "websocket"
            val wsKey = headers["sec-websocket-key"]
            if (!isWsUpgrade || wsKey.isNullOrBlank()) {
                serveHttpApiRequest(output, path)
                socket.close()
                return
            }

            val acceptValue = computeWsAccept(wsKey)
            val upgradeResponse = buildString {
                append("HTTP/1.1 101 Switching Protocols\r\n")
                append("Upgrade: websocket\r\n")
                append("Connection: Upgrade\r\n")
                append("Sec-WebSocket-Accept: $acceptValue\r\n\r\n")
            }
            output.write(upgradeResponse.toByteArray(StandardCharsets.US_ASCII))
            output.flush()

            val clientId = "hc_${clientIdCounter.getAndIncrement()}"
            val client = HostWsClient(clientId, socket, output)
            registeredClient = client
            hostClients[clientId] = client

            val accumulator = ByteArrayOutputStream()
            while (hostRunning.get() && !socket.isClosed) {
                val frame = readWsFrame(input) ?: break
                when (frame.opcode) {
                    0x1 -> {
                        if (frame.fin) {
                            val text = if (accumulator.size() > 0) {
                                accumulator.write(frame.payload)
                                val full = accumulator.toString(StandardCharsets.UTF_8.name())
                                accumulator.reset()
                                full
                            } else {
                                String(frame.payload, StandardCharsets.UTF_8)
                            }
                            val evt = JSONObject().apply {
                                put("event", "client_message")
                                put("clientId", clientId)
                                put("data", text)
                            }
                            dispatchToWebView("window.__hokmNativeHostEvent", evt.toString())
                        } else {
                            accumulator.write(frame.payload)
                        }
                    }
                    0x0 -> {
                        accumulator.write(frame.payload)
                        if (frame.fin) {
                            val full = accumulator.toString(StandardCharsets.UTF_8.name())
                            accumulator.reset()
                            val evt = JSONObject().apply {
                                put("event", "client_message")
                                put("clientId", clientId)
                                put("data", full)
                            }
                            dispatchToWebView("window.__hokmNativeHostEvent", evt.toString())
                        }
                    }
                    0x9 -> client.sendPong(frame.payload)
                    0x8 -> break
                }
            }
        } catch (_: Exception) {
        } finally {
            if (registeredClient != null) {
                registeredClient.close()
            } else {
                try {
                    socket.close()
                } catch (_: Exception) {
                }
            }
        }
    }

    private fun serveHttpApiRequest(output: OutputStream, rawPath: String) {
        val rooms = try {
            JSONArray(latestRoomsMetadataJson)
        } catch (_: Exception) {
            JSONArray()
        }

        val (statusLine, bodyObj) = when {
            rawPath == "/api/health" -> {
                "HTTP/1.1 200 OK" to JSONObject().apply {
                    put("ok", true)
                    put("mode", "hotspot")
                    put("port", activeServerPort)
                    put("serverTime", System.currentTimeMillis())
                }
            }
            rawPath == "/api/announcements" -> {
                val anns = try {
                    JSONArray(latestAnnouncementsJson)
                } catch (_: Exception) {
                    JSONArray()
                }
                "HTTP/1.1 200 OK" to JSONObject().apply {
                    put("ok", true)
                    put("announcements", anns)
                    put("serverTime", System.currentTimeMillis())
                }
            }
            rawPath == "/api/rooms" -> {
                "HTTP/1.1 200 OK" to JSONObject().apply {
                    put("ok", true)
                    put("rooms", rooms)
                }
            }
            rawPath.startsWith("/api/rooms/") -> {
                val code = rawPath.removePrefix("/api/rooms/").trim().uppercase()
                var matched: JSONObject? = null
                for (i in 0 until rooms.length()) {
                    val item = rooms.optJSONObject(i) ?: continue
                    if (item.optString("roomCode").uppercase() == code) {
                        matched = item
                        break
                    }
                }
                if (matched != null) {
                    "HTTP/1.1 200 OK" to JSONObject().apply {
                        put("ok", true)
                        put("room", matched)
                    }
                } else {
                    "HTTP/1.1 404 Not Found" to JSONObject().apply {
                        put("ok", false)
                        put("error", "اتاق پیدا نشد")
                    }
                }
            }
            else -> {
                "HTTP/1.1 404 Not Found" to JSONObject().apply {
                    put("ok", false)
                    put("error", "Not found")
                }
            }
        }

        val bodyBytes = bodyObj.toString().toByteArray(StandardCharsets.UTF_8)
        val responseHeaders = buildString {
            append("$statusLine\r\n")
            append("Content-Type: application/json; charset=utf-8\r\n")
            append("Access-Control-Allow-Origin: *\r\n")
            append("Content-Length: ${bodyBytes.size}\r\n")
            append("Connection: close\r\n\r\n")
        }
        output.write(responseHeaders.toByteArray(StandardCharsets.US_ASCII))
        output.write(bodyBytes)
        output.flush()
    }

    private fun udpResponderLoop() {
        var udp: DatagramSocket? = null
        try {
            udp = DatagramSocket(null).apply {
                reuseAddress = true
                broadcast = true
                bind(InetSocketAddress(DISCOVERY_UDP_PORT))
                soTimeout = 1500
            }
            udpResponderSocket = udp
            val buf = ByteArray(1024)
            while (hostRunning.get()) {
                try {
                    val packet = DatagramPacket(buf, buf.size)
                    udp.receive(packet)
                    val msg = String(packet.data, 0, packet.length, StandardCharsets.UTF_8).trim()
                    if (msg == DISCOVER_PROBE_MSG) {
                        val payloadObj = JSONObject().apply {
                            put("port", activeServerPort)
                            put("rooms", JSONArray(latestRoomsMetadataJson))
                        }
                        val replyBytes = payloadObj.toString().toByteArray(StandardCharsets.UTF_8)
                        val reply = DatagramPacket(
                            replyBytes,
                            replyBytes.size,
                            packet.address,
                            packet.port
                        )
                        udp.send(reply)
                    }
                } catch (_: Exception) {
                    // soTimeout or transient packet read
                }
            }
        } catch (_: Exception) {
        } finally {
            try {
                udp?.close()
            } catch (_: Exception) {
            }
            if (udpResponderSocket === udp) {
                udpResponderSocket = null
            }
        }
    }

    private fun discoverRoomsOnLocalNetwork(timeoutMs: Int): JSONArray {
        val merged = LinkedHashMap<String, JSONObject>()

        // 1. UDP broadcast + direct gateway probe from ephemeral port
        var udp: DatagramSocket? = null
        try {
            udp = DatagramSocket().apply {
                broadcast = true
                soTimeout = 280
            }
            val probeBytes = DISCOVER_PROBE_MSG.toByteArray(StandardCharsets.UTF_8)
            val targets = linkedSetOf("255.255.255.255", "192.168.43.1", "192.168.49.1")
            detectGatewayIp()?.let { targets.add(it) }
            for ((_, ip) in getLocalIpv4Addresses()) {
                val dot = ip.lastIndexOf('.')
                if (dot > 0) {
                    val prefix = ip.substring(0, dot)
                    targets.add("$prefix.255")
                    targets.add("$prefix.1")
                }
            }
            for (targetIp in targets) {
                try {
                    val addr = InetAddress.getByName(targetIp)
                    udp.send(DatagramPacket(probeBytes, probeBytes.size, addr, DISCOVERY_UDP_PORT))
                } catch (_: Exception) {
                }
            }

            val deadline = System.currentTimeMillis() + timeoutMs
            val buf = ByteArray(8192)
            while (System.currentTimeMillis() < deadline) {
                try {
                    val pkt = DatagramPacket(buf, buf.size)
                    udp.receive(pkt)
                    val hostIp = pkt.address?.hostAddress ?: continue
                    val raw = String(pkt.data, 0, pkt.length, StandardCharsets.UTF_8)
                    val obj = JSONObject(raw)
                    val port = obj.optInt("port", DEFAULT_WS_PORT)
                    val rooms = obj.optJSONArray("rooms") ?: continue
                    mergeDiscoveredRooms(merged, hostIp, port, rooms, "udp")
                } catch (_: Exception) {
                    // wait next receive until deadline
                }
            }
        } catch (_: Exception) {
        } finally {
            try {
                udp?.close()
            } catch (_: Exception) {
            }
        }

        // 2. Fallback direct HTTP GET /api/rooms against probable Hotspot / LAN gateways
        val httpHosts = linkedSetOf("192.168.43.1", "192.168.49.1")
        detectGatewayIp()?.let { httpHosts.add(it) }
        for ((_, ip) in getLocalIpv4Addresses()) {
            val dot = ip.lastIndexOf('.')
            if (dot > 0) {
                httpHosts.add("${ip.substring(0, dot)}.1")
            }
            httpHosts.add(ip)
        }
        val probePorts = listOf(DEFAULT_WS_PORT, 3000)
        for (h in httpHosts) {
            for (p in probePorts) {
                try {
                    val url = URL("http://$h:$p/api/rooms")
                    val conn = (url.openConnection() as HttpURLConnection).apply {
                        connectTimeout = 350
                        readTimeout = 350
                        requestMethod = "GET"
                    }
                    if (conn.responseCode in 200..299) {
                        val body = conn.inputStream.bufferedReader().use { it.readText() }
                        val obj = JSONObject(body)
                        val rooms = obj.optJSONArray("rooms")
                        if (rooms != null) {
                            mergeDiscoveredRooms(merged, h, p, rooms, "gateway")
                        }
                    }
                    conn.disconnect()
                } catch (_: Exception) {
                }
            }
        }

        val outArr = JSONArray()
        for (item in merged.values) {
            outArr.put(item)
        }
        return outArr
    }

    private fun mergeDiscoveredRooms(
        merged: MutableMap<String, JSONObject>,
        hostIp: String,
        port: Int,
        rooms: JSONArray,
        source: String
    ) {
        for (i in 0 until rooms.length()) {
            val room = rooms.optJSONObject(i) ?: continue
            val code = room.optString("roomCode", "").trim().uppercase()
            if (code.isEmpty()) continue
            val key = "$hostIp:$port:$code"
            if (!merged.containsKey(key)) {
                merged[key] = JSONObject().apply {
                    put("hostIp", hostIp)
                    put("port", port)
                    put("roomCode", code)
                    put("hostName", room.optString("hostName", "میزبان"))
                    put("playerCount", room.optInt("playerCount", 4))
                    put("threePlayerMode", room.optString("threePlayerMode", "normal"))
                    put("filledCount", room.optInt("filledCount", 1))
                    put("started", room.optBoolean("started", false))
                    put("source", source)
                }
            }
        }
    }

    private fun getLocalIpv4Addresses(): List<Pair<String, String>> {
        val list = mutableListOf<Pair<String, String>>()
        try {
            val ifaces = Collections.list(NetworkInterface.getNetworkInterfaces())
            for (iface in ifaces) {
                if (!iface.isUp || iface.isLoopback) continue
                val addrs = Collections.list(iface.inetAddresses)
                for (addr in addrs) {
                    if (addr is Inet4Address && !addr.isLoopbackAddress) {
                        val ip = addr.hostAddress ?: continue
                        list.add(iface.name to ip)
                    }
                }
            }
        } catch (_: Exception) {
        }
        list.sortBy { (_, ip) ->
            when {
                ip.startsWith("192.168.43.") -> 0 // Android Wi-Fi Hotspot subnet
                ip.startsWith("192.168.49.") -> 1 // Wi-Fi Direct / P2P Hotspot
                ip.startsWith("192.168.") -> 2
                ip.startsWith("10.") -> 3
                else -> 4
            }
        }
        return list
    }

    private fun detectGatewayIp(): String? {
        try {
            val cm = context.getSystemService(Context.CONNECTIVITY_SERVICE) as? ConnectivityManager
            val network = cm?.activeNetwork
            val linkProps = if (network != null) cm.getLinkProperties(network) else null
            if (linkProps != null) {
                for (route in linkProps.routes) {
                    val gw = route.gateway
                    if (gw is Inet4Address && !gw.isLoopbackAddress && !gw.isAnyLocalAddress) {
                        val ip = gw.hostAddress
                        if (!ip.isNullOrBlank()) return ip
                    }
                }
                val dhcp = linkProps.dhcpServerAddress
                if (dhcp is Inet4Address && !dhcp.isLoopbackAddress) {
                    val ip = dhcp.hostAddress
                    if (!ip.isNullOrBlank()) return ip
                }
            }
        } catch (_: Exception) {
        }
        val local = getLocalIpv4Addresses().firstOrNull()?.second
        if (local != null) {
            val dot = local.lastIndexOf('.')
            if (dot > 0) return "${local.substring(0, dot)}.1"
        }
        return null
    }

    private fun acquireLocks() {
        try {
            val pm = context.applicationContext.getSystemService(Context.POWER_SERVICE) as? PowerManager
            if (wakeLock == null && pm != null) {
                wakeLock = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "HokmRoyal:HotspotHostLock")
            }
            if (wakeLock?.isHeld == false) {
                wakeLock?.acquire(4 * 60 * 60 * 1000L)
            }
        } catch (_: Exception) {
        }
        try {
            val wm = context.applicationContext.getSystemService(Context.WIFI_SERVICE) as? WifiManager
            if (wm != null) {
                if (wifiLock == null) {
                    @Suppress("DEPRECATION")
                    val mode = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                        WifiManager.WIFI_MODE_FULL_LOW_LATENCY
                    } else {
                        WifiManager.WIFI_MODE_FULL_HIGH_PERF
                    }
                    wifiLock = wm.createWifiLock(mode, "HokmRoyal:WifiLock")
                }
                if (wifiLock?.isHeld == false) {
                    wifiLock?.acquire()
                }
                if (multicastLock == null) {
                    multicastLock = wm.createMulticastLock("HokmRoyal:MulticastLock").apply {
                        setReferenceCounted(false)
                    }
                }
                if (multicastLock?.isHeld == false) {
                    multicastLock?.acquire()
                }
            }
        } catch (_: Exception) {
        }
    }

    private fun releaseLocks() {
        try {
            if (wakeLock?.isHeld == true) wakeLock?.release()
        } catch (_: Exception) {
        }
        try {
            if (wifiLock?.isHeld == true) wifiLock?.release()
        } catch (_: Exception) {
        }
        try {
            if (multicastLock?.isHeld == true) multicastLock?.release()
        } catch (_: Exception) {
        }
    }

    // --- RFC 6455 Framing Helpers ---

    private data class WsFrame(val fin: Boolean, val opcode: Int, val payload: ByteArray)

    private fun computeWsAccept(clientKey: String): String {
        val digest = MessageDigest.getInstance("SHA-1")
            .digest((clientKey + WS_MAGIC_GUID).toByteArray(StandardCharsets.US_ASCII))
        return encodeBase64(digest)
    }

    private fun encodeBase64(bytes: ByteArray): String {
        return if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            Base64.getEncoder().encodeToString(bytes)
        } else {
            android.util.Base64.encodeToString(bytes, android.util.Base64.NO_WRAP)
        }
    }

    private fun readHttpHeaderBlock(input: InputStream): String {
        val out = ByteArrayOutputStream()
        var matched = 0
        while (out.size() < 16384) {
            val b = input.read()
            if (b == -1) break
            out.write(b)
            matched = when {
                (matched == 0 || matched == 2) && b == '\r'.code -> matched + 1
                (matched == 1 || matched == 3) && b == '\n'.code -> matched + 1
                b == '\r'.code -> 1
                else -> 0
            }
            if (matched == 4) break
        }
        return out.toString(StandardCharsets.UTF_8.name())
    }

    private fun readExact(input: InputStream, len: Int): ByteArray {
        val buf = ByteArray(len)
        var offset = 0
        while (offset < len) {
            val read = input.read(buf, offset, len - offset)
            if (read == -1) throw EOFException("Unexpected EOF")
            offset += read
        }
        return buf
    }

    private fun readWsFrame(input: InputStream): WsFrame? {
        val b0 = input.read()
        if (b0 == -1) return null
        val b1 = input.read()
        if (b1 == -1) return null

        val fin = (b0 and 0x80) != 0
        val opcode = b0 and 0x0F
        val masked = (b1 and 0x80) != 0
        var length = (b1 and 0x7F).toLong()

        if (length == 126L) {
            val ext = readExact(input, 2)
            length = (((ext[0].toInt() and 0xFF) shl 8) or (ext[1].toInt() and 0xFF)).toLong()
        } else if (length == 127L) {
            val ext = readExact(input, 8)
            var v = 0L
            for (i in 0 until 8) {
                v = (v shl 8) or (ext[i].toInt() and 0xFF).toLong()
            }
            length = v
        }

        if (length < 0 || length > MAX_FRAME_BYTES) {
            throw IOException("Frame too large: $length")
        }

        val maskKey = if (masked) readExact(input, 4) else null
        val payload = readExact(input, length.toInt())
        if (maskKey != null) {
            for (i in payload.indices) {
                payload[i] = (payload[i].toInt() xor maskKey[i % 4].toInt()).toByte()
            }
        }
        return WsFrame(fin, opcode, payload)
    }

    private fun writeWsFrame(
        out: OutputStream,
        opcode: Int,
        payload: ByteArray,
        masked: Boolean
    ) {
        val len = payload.size
        val header = ByteArrayOutputStream(14)
        header.write(0x80 or (opcode and 0x0F))
        val maskBit = if (masked) 0x80 else 0x00

        when {
            len <= 125 -> header.write(maskBit or len)
            len <= 65535 -> {
                header.write(maskBit or 126)
                header.write((len ushr 8) and 0xFF)
                header.write(len and 0xFF)
            }
            else -> {
                header.write(maskBit or 127)
                val len64 = len.toLong()
                for (shift in 56 downTo 0 step 8) {
                    header.write(((len64 ushr shift) and 0xFFL).toInt())
                }
            }
        }

        out.write(header.toByteArray())
        if (masked) {
            val maskKey = ByteArray(4)
            secureRandom.nextBytes(maskKey)
            out.write(maskKey)
            val maskedPayload = ByteArray(len)
            for (i in 0 until len) {
                maskedPayload[i] = (payload[i].toInt() xor maskKey[i % 4].toInt()).toByte()
            }
            out.write(maskedPayload)
        } else {
            out.write(payload)
        }
        out.flush()
    }
}
