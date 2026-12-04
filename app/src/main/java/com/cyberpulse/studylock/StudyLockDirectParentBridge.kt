package com.cyberpulse.studylock

import android.os.Handler
import android.os.Looper
import android.webkit.JavascriptInterface

/**
 * JavaScript-facing wrapper. The real connection lives in [ParentLink] (kept alive by
 * [ParentLinkService]) so it survives the activity being closed.
 */
class StudyLockDirectParentBridge(
    private val activity: MainActivity
) {
    private val appContext = activity.applicationContext

    init {
        ParentLink.init(appContext)
        Handler(Looper.getMainLooper()).postDelayed({ ParentLink.resume(appContext) }, 1_200L)
    }

    @JavascriptInterface
    fun pair(code: String) {
        ParentLink.pair(appContext, code)
    }

    @JavascriptInterface
    fun disconnect() {
        ParentLink.disconnect(appContext)
    }

    @JavascriptInterface
    fun sendState(json: String): Boolean = ParentLink.onJsState(json)

    @JavascriptInterface
    fun ackCommand(
        requestId: String,
        action: String,
        ok: Boolean,
        message: String,
        stateJson: String
    ): Boolean = ParentLink.ack(requestId, action, ok, message, stateJson)

    @JavascriptInterface
    fun requestPause(minutes: Int, note: String): String = ParentLink.requestPause(minutes, note)

    @JavascriptInterface
    fun sendRequest(type: String, minutes: Int, note: String): String =
        ParentLink.sendRequest(type, minutes, note)

    @JavascriptInterface
    fun scanQr() {
        activity.runOnUiThread { QrPairing.scan(activity) }
    }

    @JavascriptInterface
    fun getState(): String = ParentLink.stateJson()

    @JavascriptInterface
    fun drainCommands(): String = ParentCommandStore.drain(appContext).toString()

    /** Intentionally does nothing: the link must outlive the activity. */
    fun close() = Unit
}
