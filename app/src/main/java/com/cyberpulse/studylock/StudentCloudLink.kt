package com.cyberpulse.studylock

import android.content.Context
import android.os.Handler
import android.os.Looper
import com.google.firebase.auth.FirebaseAuth
import com.google.firebase.firestore.DocumentChange
import com.google.firebase.firestore.DocumentReference
import com.google.firebase.firestore.FirebaseFirestore
import com.google.firebase.firestore.ListenerRegistration
import com.google.firebase.firestore.Query
import org.json.JSONArray
import org.json.JSONObject

/**
 * Native Student side of the cloud Parent channel (collection studylock_parent_channels).
 * It lives in the process-wide ParentLink, not in the WebView, so it keeps working when the
 * app screen is closed. The message format matches ParentCloudGateway in the Parent app.
 */
class StudentCloudLink(context: Context, private val listener: Listener) {
    interface Listener {
        fun onCloudPairing(success: Boolean, message: String)
        fun onCloudCommand(command: JSONObject)
        fun onCloudConnection(connected: Boolean)
    }

    private val appContext = context.applicationContext
    private val handler = Handler(Looper.getMainLooper())
    private val prefs = appContext.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
    private val gateway = FirebaseGateway(appContext)
    private val auth: FirebaseAuth? = gateway.firebaseApp?.let { FirebaseAuth.getInstance(it) }
    private val db: FirebaseFirestore? = gateway.firebaseApp?.let { FirebaseFirestore.getInstance(it) }

    @Volatile var connected: Boolean = false
        private set

    private var channel: DocumentReference? = null
    private var channelListener: ListenerRegistration? = null
    private var messageListener: ListenerRegistration? = null
    private var uid = ""
    private var code = ""
    private var announce = false
    private var generation = 0
    private val retryRunnable = Runnable { if (code.isNotBlank()) join(code, false) }

    fun savedCode(): String = prefs.getString(KEY_CODE, "").orEmpty()

    /** announce = true reports the result to the pairing screen; false is a silent reconnect. */
    fun join(newCode: String, announce: Boolean) {
        stopListeners()
        handler.removeCallbacks(retryRunnable)
        generation++
        val gen = generation
        code = newCode
        this.announce = announce
        prefs.edit().putString(KEY_CODE, newCode).apply()

        val firebaseAuth = auth
        if (firebaseAuth == null || db == null) {
            fail("Cloud sync is not configured in this build.", gen, retry = false)
            return
        }
        val user = firebaseAuth.currentUser
        if (user != null) {
            attach(newCode, user.uid, gen)
        } else {
            firebaseAuth.signInAnonymously()
                .addOnSuccessListener { result ->
                    val id = result.user?.uid.orEmpty()
                    if (id.isBlank()) fail("Cloud sign-in returned no account.", gen, retry = true)
                    else attach(newCode, id, gen)
                }
                .addOnFailureListener { error ->
                    fail("Cloud sign-in failed: ${error.localizedMessage ?: "network error"}", gen, retry = true)
                }
        }
    }

    fun leave() {
        generation++
        handler.removeCallbacks(retryRunnable)
        stopListeners()
        channel = null
        code = ""
        prefs.edit().remove(KEY_CODE).apply()
        setConnected(false)
    }

    fun heartbeat(state: JSONObject) {
        val ref = channel ?: return
        if (!connected) return
        val now = System.currentTimeMillis()
        ref.update(
            mapOf(
                "studentOnline" to true,
                "lastStudentSeenMs" to now,
                "studentState" to jsonToMap(state),
                "updatedAtMs" to now
            )
        )
    }

    fun sendAck(requestId: String, action: String, ok: Boolean, message: String, state: JSONObject) {
        val payload = JSONObject()
            .put("type", "command_ack")
            .put("requestId", requestId)
            .put("action", action)
            .put("ok", ok)
            .put("message", message)
            .put("at", System.currentTimeMillis())
            .put("state", state)
        addMessage("command_ack", payload)
    }

    private fun attach(newCode: String, userId: String, gen: Int) {
        if (gen != generation) return
        uid = userId
        val ref = db?.collection(CHANNELS)?.document(newCode) ?: return
        ref.get()
            .addOnSuccessListener { snapshot ->
                if (gen != generation) return@addOnSuccessListener
                if (!snapshot.exists()) {
                    fail("Code not found. Check the 6-digit code in StudyLock Parent and keep that app open.", gen, retry = true)
                    return@addOnSuccessListener
                }
                val owner = snapshot.getString("studentUid")
                if (owner != null && owner != userId) {
                    fail(
                        "That code is already linked to another phone. Tap “Generate new pairing code” in StudyLock Parent.",
                        gen,
                        retry = false
                    )
                    return@addOnSuccessListener
                }
                val now = System.currentTimeMillis()
                ref.update(
                    mapOf(
                        "studentUid" to userId,
                        "connected" to true,
                        "studentOnline" to true,
                        "lastStudentSeenMs" to now,
                        "studentState" to jsonToMap(ParentLink.buildState()),
                        "updatedAtMs" to now
                    )
                )
                    .addOnSuccessListener {
                        if (gen != generation) return@addOnSuccessListener
                        channel = ref
                        startListeners(ref, gen)
                        setConnected(true)
                        addMessage("hello", JSONObject().put("type", "hello").put("state", ParentLink.buildState()))
                        reportPairing(true, "Connected to StudyLock Parent ✓")
                    }
                    .addOnFailureListener { error ->
                        val denied = error.localizedMessage.orEmpty().contains("PERMISSION_DENIED", ignoreCase = true)
                        fail(
                            if (denied) "The parent code expired or was not accepted. Open StudyLock Parent and try again."
                            else "Could not join the parent: ${error.localizedMessage ?: "network error"}",
                            gen,
                            retry = !denied
                        )
                    }
            }
            .addOnFailureListener { error ->
                fail("Could not reach StudyLock cloud: ${error.localizedMessage ?: "network error"}", gen, retry = true)
            }
    }

    private fun startListeners(ref: DocumentReference, gen: Int) {
        channelListener = ref.addSnapshotListener { snapshot, error ->
            if (gen != generation) return@addSnapshotListener
            if (error != null) {
                setConnected(false)
                restartSilently()
                return@addSnapshotListener
            }
            setConnected(snapshot?.exists() == true)
        }
        messageListener = ref.collection("messages")
            .orderBy("createdAtMs", Query.Direction.DESCENDING)
            .limit(50)
            .addSnapshotListener { snapshot, error ->
                if (gen != generation) return@addSnapshotListener
                if (error != null) {
                    restartSilently()
                    return@addSnapshotListener
                }
                val added = snapshot?.documentChanges
                    ?.filter { it.type == DocumentChange.Type.ADDED }
                    ?.map { it.document.data }
                    ?.sortedBy { (it["createdAtMs"] as? Number)?.toLong() ?: 0L }
                    .orEmpty()
                added.forEach(::processMessage)
            }
    }

    private fun processMessage(data: Map<String, Any?>) {
        if (data["senderRole"] != "parent") return
        val payload = runCatching { JSONObject(data["payload"]?.toString().orEmpty()) }.getOrNull() ?: return
        if (payload.optString("type") != "cmd") return
        val requestId = payload.optString("requestId")
        if (requestId.isBlank()) return
        val createdAt = (data["createdAtMs"] as? Number)?.toLong() ?: 0L
        if (System.currentTimeMillis() - createdAt > COMMAND_MAX_AGE_MS) return
        if (!ParentLink.claim(requestId)) return
        ParentCommandStore.enqueue(appContext, payload)
        listener.onCloudCommand(payload)
    }

    private fun addMessage(type: String, payload: JSONObject) {
        val ref = channel ?: return
        ref.collection("messages").add(
            mapOf(
                "senderUid" to uid,
                "senderRole" to "student",
                "type" to type,
                "payload" to payload.toString(),
                "createdAtMs" to System.currentTimeMillis()
            )
        )
    }

    private fun reportPairing(success: Boolean, message: String) {
        if (!announce) return
        announce = false
        listener.onCloudPairing(success, message)
    }

    private fun fail(message: String, gen: Int, retry: Boolean) {
        if (gen != generation) return
        setConnected(false)
        reportPairing(false, message)
        if (retry) handler.postDelayed(retryRunnable, RETRY_DELAY_MS)
    }

    private fun restartSilently() {
        stopListeners()
        handler.removeCallbacks(retryRunnable)
        handler.postDelayed(retryRunnable, RETRY_DELAY_MS)
    }

    private fun setConnected(value: Boolean) {
        if (connected == value) return
        connected = value
        listener.onCloudConnection(value)
    }

    private fun stopListeners() {
        channelListener?.remove()
        messageListener?.remove()
        channelListener = null
        messageListener = null
    }

    private fun jsonToMap(source: JSONObject): Map<String, Any?> {
        val output = HashMap<String, Any?>()
        val keys = source.keys()
        while (keys.hasNext()) {
            val key = keys.next()
            output[key] = jsonValue(source.opt(key))
        }
        return output
    }

    private fun jsonValue(value: Any?): Any? = when {
        value == null || value == JSONObject.NULL -> null
        value is JSONObject -> jsonToMap(value)
        value is JSONArray -> (0 until value.length()).map { jsonValue(value.opt(it)) }
        else -> value
    }

    companion object {
        private const val PREFS = "studylock_cloud_link"
        private const val KEY_CODE = "code"
        private const val CHANNELS = "studylock_parent_channels"
        private const val COMMAND_MAX_AGE_MS = 10 * 60 * 1000L
        private const val RETRY_DELAY_MS = 20_000L
    }
}
