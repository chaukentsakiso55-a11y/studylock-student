package com.cyberpulse.studylock

import android.net.Uri
import com.google.mlkit.vision.barcode.common.Barcode
import com.google.mlkit.vision.codescanner.GmsBarcodeScannerOptions
import com.google.mlkit.vision.codescanner.GmsBarcodeScanning
import org.json.JSONObject

/** Scans the pairing QR shown by StudyLock Parent (uses Google's scanner; no camera permission). */
object QrPairing {
    fun scan(activity: MainActivity) {
        val options = GmsBarcodeScannerOptions.Builder()
            .setBarcodeFormats(Barcode.FORMAT_QR_CODE)
            .build()
        GmsBarcodeScanning.getClient(activity, options).startScan()
            .addOnSuccessListener { barcode ->
                val code = extractCode(barcode.rawValue.orEmpty())
                if (code == null) {
                    activity.runJavascript(hook("onQrFailed", "That QR code is not a StudyLock pairing code."))
                } else {
                    activity.runJavascript(hook("onQrScanned", code))
                }
            }
            .addOnFailureListener { error ->
                activity.runJavascript(
                    hook(
                        "onQrFailed",
                        "Could not open the scanner (${error.localizedMessage ?: "unavailable"}). Type the 6 digits instead."
                    )
                )
            }
    }

    /** Accepts studylock://pair?code=123456 or a bare 6-digit code. */
    fun extractCode(raw: String): String? {
        val fromUri = runCatching { Uri.parse(raw).getQueryParameter("code") }.getOrNull()
        val digits = (fromUri ?: raw).filter(Char::isDigit)
        return digits.takeIf { it.length == 6 }
    }

    private fun hook(name: String, argument: String): String =
        "window.StudyLockDirectParentHooks?.$name(${JSONObject.quote(argument)});"
}
