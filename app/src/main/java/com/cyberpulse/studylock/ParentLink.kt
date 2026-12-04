package com.cyberpulse.studylock

import android.app.Activity
import android.app.Application
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import org.json.JSONArray
import org.json.JSONObject
import java.lang.ref.WeakReference

/**
 * Process-wide Student <-> Parent link. It owns the Wi-Fi (direct) client and the cloud client so
 * they no longer die when MainActivity is destroyed. ParentLinkService keeps the process alive.
 *
 * Commands are still executed by the existing WebView logic (studylock-direct-parent.js). When the
 * app screen is not open, a command is queued and the app is woken (via the accessibility
 * service, or a notification as fallback). The Parent is told "Queued…" straight away.
 */
object ParentLink : StudentDirectParentClient.Listener, StudentCloudLink.Listener {
    private const val PREFS = "studylock_parent_link"
    private const val KEY_SEEN = "seen_request_ids"
    private const val MAX_SEEN = 200
    private const val HEARTBEAT_MS = 25_000L
    private const val REQUEST_TTL_MS = 10 * 60 * 1000L
    private const val MAX_REQUESTS = 5
    private const val CMD_CHANNEL = "studylock_parent_command"
    private const val CMD_NOTIFICATION_ID = 7301
    private val WAKE_ACTIONS = setOf(
        "start_focus", "pause_focus", "resume_focus", "end_focus", "set_blocked", "lock_settings"
    )

    private val main = Handler(Looper.getMainLooper())
    private var appContext: Context? = null
    private var direct: StudentDirectParentClient? = null
    private var cloud: StudentCloudLink? = null
    private var activityRef: WeakReference<MainActivity>? = null
    @Volatile private var activityResumed = false
    private val requests = ArrayList<JSONObject>()
    @Volatile private var lastJsState: String = "{}"
    @Volatile private var lastJsStateAt = 0L

    @Volatile private var linkStarted = false
    private var pairingActive = false
    private var directResult: Boolean? = null
    private var cloudResult: Boolean? = null
    private var directMessage = ""
    private var cloudMessage = ""

    private val heartbeat = object : Runnable {
        override fun run() {
            val ctx = appContext ?: return
            if (!hasSavedLink(ctx)) return
            val state = buildState()
            cloud?.heartbeat(state)
            if (!activityResumed) direct?.sendState(state.toString())
            main.postDelayed(this, HEARTBEAT_MS)
        }
    }

    @Synchronized
    fun init(context: Context) {
        if (appContext != null) return
        val app = context.applicationContext
        appContext = app
        direct = StudentDirectParentClient(app, this)
        cloud = StudentCloudLink(app, this)
        (app as? Application)?.registerActivityLifecycleCallbacks(object : Application.ActivityLifecycleCallbacks {
            override fun onActivityCreated(activity: Activity, savedInstanceState: Bundle?) {
                if (activity is MainActivity) activityRef = WeakReference(activity)
            }
            override fun onActivityResumed(activity: Activity) {
                if (activity is MainActivity) {
                    activityRef = WeakReference(activity)
                    activityResumed = true
                    main.postDelayed({ runJs("window.StudyLockDirectParentHooks?.onCommandAvailable?.();") }, 700L)
                }
            }
            override fun onActivityPaused(activity: Activity) {
                if (activity is MainActivity) activityResumed = false
            }
            override fun onActivityDestroyed(activity: Activity) {
                if (activityRef?.get() === activity) activityRef = null
            }
            override fun onActivityStarted(activity: Activity) = Unit
            override fun onActivityStopped(activity: Activity) = Unit
            override fun onActivitySaveInstanceState(activity: Activity, outState: Bundle) = Unit
        })
    }

    fun hasSavedLink(context: Context): Boolean {
        init(context)
        val directCode = context.getSharedPreferences("studylock_direct_parent", Context.MODE_PRIVATE)
            .getString("pairing_code", "").orEmpty()
        return directCode.isNotBlank() || cloud?.savedCode().orEmpty().isNotBlank()
    }

    /**
     * Called on app start, on boot and when the service restarts: reconnect silently if this phone
     * was paired before. Safe to call repeatedly; it only acts once per process.
     */
    fun resume(context: Context, startService: Boolean = true) {
        init(context)
        if (linkStarted) return
        linkStarted = true
        val saved = cloud?.savedCode().orEmpty()
        if (saved.matches(Regex("\\d{6}"))) cloud?.join(saved, false)
        direct?.reconnectSaved()
        if (hasSavedLink(context)) {
            if (startService) ParentLinkService.start(context)
            main.removeCallbacks(heartbeat)
            main.postDelayed(heartbeat, HEARTBEAT_MS)
        } else {
            linkStarted = false
        }
    }

    fun pair(context: Context, rawCode: String) {
        init(context)
        val code = rawCode.filter(Char::isDigit).take(6)
        if (!code.matches(Regex("\\d{6}"))) {
            runJs(pairingScript(false, "Enter the 6-digit code from StudyLock Parent."))
            return
        }
        linkStarted = true
        pairingActive = true
        directResult = null
        cloudResult = null
        ParentLinkService.start(context)
        direct?.pair(code)
        cloud?.join(code, true)
        main.removeCallbacks(heartbeat)
        main.postDelayed(heartbeat, HEARTBEAT_MS)
    }

    fun disconnect(context: Context) {
        init(context)
        pairingActive = false
        linkStarted = false
        main.removeCallbacks(heartbeat)
        direct?.disconnect(clearSaved = true)
        cloud?.leave()
        context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().remove(KEY_SEEN).apply()
        ParentLinkService.stop(context)
    }

    fun onJsState(json: String): Boolean {
        lastJsState = json
        lastJsStateAt = System.currentTimeMillis()
        return direct?.sendState(buildState().toString()) ?: false
    }

    fun ack(requestId: String, action: String, ok: Boolean, message: String, stateJson: String): Boolean {
        val state = runCatching { JSONObject(stateJson) }.getOrElse { buildState() }
        val viaDirect = direct?.sendCommandAck(requestId, action, ok, message, stateJson) ?: false
        cloud?.sendAck(requestId, action, ok, message, state)
        return viaDirect || cloud?.connected == true
    }

    /**
     * Student asks the Parent for something. type: break | app_pass | schedule_change | help.
     * Returns the request id, or "" if no parent is reachable right now.
     */
    fun sendRequest(type: String, minutes: Int, note: String): String {
        val reachable = runCatching { JSONObject(stateJson()).optBoolean("connected") }.getOrDefault(false)
        if (!reachable) return ""
        val id = java.util.UUID.randomUUID().toString()
        val entry = JSONObject()
            .put("id", id)
            .put("type", type.take(24))
            .put("minutes", minutes.coerceIn(0, 30))
            .put("note", note.take(160))
            .put("at", System.currentTimeMillis())
        synchronized(requests) {
            requests.add(entry)
            while (requests.size > MAX_REQUESTS) requests.removeAt(0)
        }
        pushStateNow()
        return id
    }

    fun requestPause(minutes: Int, note: String): String = sendRequest("break", minutes, note)

    private fun clearRequest(requestId: String) {
        if (requestId.isBlank()) return
        val removed = synchronized(requests) { requests.removeAll { it.optString("id") == requestId } }
        if (removed) pushStateNow()
    }

    private fun pushStateNow() {
        val state = buildState()
        cloud?.heartbeat(state)
        direct?.sendState(state.toString())
    }

    fun stateJson(): String {
        val directConnected = runCatching { JSONObject(direct?.stateJson().orEmpty()).optBoolean("connected") }
            .getOrDefault(false)
        val code = runCatching { JSONObject(direct?.stateJson().orEmpty()).optString("pairingCode") }
            .getOrDefault("").ifBlank { cloud?.savedCode().orEmpty() }
        return JSONObject()
            .put("connected", directConnected || cloud?.connected == true)
            .put("pairingCode", code)
            .put("direct", directConnected)
            .put("cloud", cloud?.connected == true)
            .toString()
    }

    /** Fresh state for the Parent. Focus fields always come from the native store. */
    fun buildState(): JSONObject {
        val state = runCatching { JSONObject(lastJsState) }.getOrElse { JSONObject() }
        val ctx = appContext ?: return state
        val active = FocusStateStore.isActive(ctx)
        val paused = FocusStateStore.isPaused(ctx)
        state.put("focusActive", active).put("active", active)
        state.put("focusPaused", paused).put("paused", paused)
        state.put("remainingSeconds", FocusStateStore.remainingSeconds(ctx))
        val protection = state.optJSONObject("protection") ?: JSONObject()
        protection.put("accessibilityEnabled", AppBlockAccessibilityService.isRunning())
        state.put("protection", protection)
        val live = JSONArray()
        synchronized(requests) {
            val cutoff = System.currentTimeMillis() - REQUEST_TTL_MS
            requests.removeAll { it.optLong("at") < cutoff }
            requests.forEach { live.put(it) }
        }
        if (live.length() > 0) state.put("requests", live)
        state.put(
            "link",
            JSONObject()
                .put("appAwake", activityResumed)
                .put("jsStateAgeSec", if (lastJsStateAt == 0L) -1 else (System.currentTimeMillis() - lastJsStateAt) / 1000)
        )
        return state
    }

    /** True the first time a request id is seen (shared by the Wi-Fi and cloud paths). */
    @Synchronized
    fun claim(requestId: String): Boolean {
        val ctx = appContext ?: return true
        val prefs = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
        val seen = runCatching { org.json.JSONArray(prefs.getString(KEY_SEEN, "[]")) }
            .getOrDefault(org.json.JSONArray())
        for (i in 0 until seen.length()) if (seen.optString(i) == requestId) return false
        val trimmed = org.json.JSONArray()
        for (i in (seen.length() - (MAX_SEEN - 1)).coerceAtLeast(0) until seen.length()) trimmed.put(seen.opt(i))
        trimmed.put(requestId)
        prefs.edit().putString(KEY_SEEN, trimmed.toString()).apply()
        return true
    }

    // ---- Wi-Fi client callbacks ----
    override fun onPairingResult(success: Boolean, message: String) {
        if (pairingActive) {
            directResult = success
            directMessage = message
            evaluatePairing()
        } else if (success) {
            runJs(pairingScript(true, message))
        }
    }

    override fun onCommand(command: JSONObject) {
        val requestId = command.optString("requestId")
        if (requestId.isNotBlank() && !claim(requestId)) return
        handleIncoming(command)
    }

    override fun onConnectionChanged(connected: Boolean, message: String) {
        val any = connected || cloud?.connected == true
        runJs("window.StudyLockDirectParentHooks?.onConnectionChanged($any,${JSONObject.quote(message)});")
    }

    // ---- Cloud client callbacks ----
    override fun onCloudPairing(success: Boolean, message: String) {
        if (pairingActive) {
            cloudResult = success
            cloudMessage = message
            evaluatePairing()
        } else if (success) {
            runJs(pairingScript(true, message))
        }
    }

    override fun onCloudCommand(command: JSONObject) = handleIncoming(command)

    override fun onCloudConnection(connected: Boolean) {
        val any = connected || runCatching { JSONObject(direct?.stateJson().orEmpty()).optBoolean("connected") }.getOrDefault(false)
        runJs("window.StudyLockDirectParentHooks?.onConnectionChanged($any,\"\");")
    }

    // ---- internals ----
    private fun evaluatePairing() {
        val d = directResult
        val c = cloudResult
        when {
            d == true || c == true -> {
                pairingActive = false
                val message = if (d == true) "Connected directly to StudyLock Parent ✓" else cloudMessage
                runJs(pairingScript(true, message))
            }
            d == false && c == false -> {
                pairingActive = false
                runJs(pairingScript(false, "$cloudMessage (Wi-Fi: $directMessage)"))
            }
        }
    }

    private fun handleIncoming(command: JSONObject) {
        if (command.optString("type") != "cmd") return
        clearRequest(command.optJSONObject("payload")?.optString("requestId").orEmpty())
        if (activityResumed) {
            runJs("window.StudyLockDirectParentHooks?.onCommandAvailable?.();")
            return
        }
        val requestId = command.optString("requestId")
        val action = command.optString("action")
        val state = buildState()
        when {
            action == "refresh_state" || action == "protection_status" ->
                ack(requestId, action, true, "Student state refreshed", state.toString())
            action in WAKE_ACTIONS -> {
                ack(requestId, action, true, "Queued — waking StudyLock on the student phone", state.toString())
                if (!AppBlockAccessibilityService.wake()) notifyCommandWaiting()
            }
            else -> ack(requestId, action, true, "Queued — will apply when StudyLock opens", state.toString())
        }
    }

    private fun notifyCommandWaiting() {
        val ctx = appContext ?: return
        val manager = ctx.getSystemService(NotificationManager::class.java)
        manager.createNotificationChannel(
            NotificationChannel(CMD_CHANNEL, "Parent commands", NotificationManager.IMPORTANCE_HIGH)
        )
        val open = PendingIntent.getActivity(
            ctx, 0,
            Intent(ctx, MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP),
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )
        val notification = android.app.Notification.Builder(ctx, CMD_CHANNEL)
            .setSmallIcon(R.drawable.ic_notification_lock)
            .setContentTitle("StudyLock Parent sent a command")
            .setContentText("Tap to open StudyLock and apply it.")
            .setContentIntent(open)
            .setAutoCancel(true)
            .build()
        runCatching { manager.notify(CMD_NOTIFICATION_ID, notification) }
    }

    private fun pairingScript(success: Boolean, message: String): String =
        "window.StudyLockDirectParentHooks?.onPairingResult($success,${JSONObject.quote(message)});"

    private fun runJs(script: String) {
        activityRef?.get()?.runJavascript(script)
    }
}
