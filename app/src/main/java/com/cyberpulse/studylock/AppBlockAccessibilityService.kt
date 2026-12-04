package com.cyberpulse.studylock

import android.accessibilityservice.AccessibilityService
import android.content.Intent
import android.os.SystemClock
import android.view.accessibility.AccessibilityEvent

class AppBlockAccessibilityService : AccessibilityService() {
    override fun onServiceConnected() {
        super.onServiceConnected()
        instance = this
    }

    override fun onUnbind(intent: Intent?): Boolean {
        if (instance === this) instance = null
        return super.onUnbind(intent)
    }

    override fun onDestroy() {
        if (instance === this) instance = null
        super.onDestroy()
    }

    private var lastRedirectAt = 0L
    private var lastRedirectedKey: String? = null
    private var lastUrlCheckAt = 0L
    private val matchCache = HashMap<String, Pair<Int, Boolean>>()

    override fun onAccessibilityEvent(event: AccessibilityEvent?) {
        val packageName = event?.packageName?.toString() ?: return
        if (packageName == this.packageName) return
        if (!FocusStateStore.isActive(this)) return
        val entries = FocusStateStore.blockedEntries(this)

        val blockedApp = packageName in FocusStateStore.blockedPackages(this) ||
            isBlockedPackage(packageName, entries)
        var blockedSite: String? = null
        if (!blockedApp && BrowserUrlReader.isBrowser(packageName)) {
            val sites = entries.mapNotNull(BrowserUrlReader::asSite)
            if (sites.isNotEmpty()) {
                val now = SystemClock.elapsedRealtime()
                if (now - lastUrlCheckAt < URL_CHECK_GAP_MS) return
                lastUrlCheckAt = now
                blockedSite = BrowserUrlReader.matchSite(
                    BrowserUrlReader.read(rootInActiveWindow, packageName),
                    sites
                )
            }
        }
        if (!blockedApp && blockedSite == null) return
        redirect(packageName, blockedSite)
    }

    /** Package matching reads app labels, so cache it; events arrive many times a second. */
    private fun isBlockedPackage(packageName: String, entries: Set<String>): Boolean {
        val signature = entries.hashCode()
        val cached = matchCache[packageName]
        if (cached != null && cached.first == signature) return cached.second
        val result = BlockedAppResolver.matches(this, packageName, entries)
        matchCache[packageName] = signature to result
        return result
    }

    private fun redirect(packageName: String, site: String?) {
        val key = site ?: packageName
        val now = SystemClock.elapsedRealtime()
        if (key == lastRedirectedKey && now - lastRedirectAt < REDIRECT_GAP_MS) return
        lastRedirectedKey = key
        lastRedirectAt = now
        startActivity(
            Intent(this, MainActivity::class.java).apply {
                addFlags(
                    Intent.FLAG_ACTIVITY_NEW_TASK or
                        Intent.FLAG_ACTIVITY_CLEAR_TOP or
                        Intent.FLAG_ACTIVITY_SINGLE_TOP
                )
                putExtra("blocked_package", packageName)
                if (site != null) putExtra("blocked_site", site)
            }
        )
    }

    override fun onInterrupt() = Unit

    companion object {
        private const val REDIRECT_GAP_MS = 900L
        private const val URL_CHECK_GAP_MS = 300L
        @Volatile private var instance: AppBlockAccessibilityService? = null

        fun isRunning(): Boolean = instance != null

        /** Brings StudyLock to the front so a queued Parent command can be applied. */
        fun wake(): Boolean {
            val service = instance ?: return false
            return runCatching {
                service.startActivity(
                    Intent(service, MainActivity::class.java).apply {
                        addFlags(
                            Intent.FLAG_ACTIVITY_NEW_TASK or
                                Intent.FLAG_ACTIVITY_REORDER_TO_FRONT or
                                Intent.FLAG_ACTIVITY_SINGLE_TOP
                        )
                        putExtra("parent_command", true)
                    }
                )
                true
            }.getOrDefault(false)
        }
    }
}
