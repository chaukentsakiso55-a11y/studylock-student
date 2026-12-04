package com.cyberpulse.studylock

import android.view.accessibility.AccessibilityNodeInfo

/** Reads the address bar of common browsers so blocked websites can be caught. */
object BrowserUrlReader {
    private val packageRoots = setOf("app", "co", "com", "dev", "io", "net", "org", "za")
    private val sitePattern = Regex("^[a-z0-9-]+(\\.[a-z0-9-]+)+$")

    private val urlBarIds = mapOf(
        "com.android.chrome" to listOf("com.android.chrome:id/url_bar"),
        "com.chrome.beta" to listOf("com.chrome.beta:id/url_bar"),
        "com.brave.browser" to listOf("com.brave.browser:id/url_bar"),
        "com.microsoft.emmx" to listOf("com.microsoft.emmx:id/url_bar"),
        "com.opera.browser" to listOf("com.opera.browser:id/url_field"),
        "com.sec.android.app.sbrowser" to listOf(
            "com.sec.android.app.sbrowser:id/location_bar_edit_text"
        ),
        "org.mozilla.firefox" to listOf(
            "org.mozilla.firefox:id/mozac_browser_toolbar_url_view",
            "org.mozilla.firefox:id/url_bar_title"
        ),
        "com.duckduckgo.mobile.android" to listOf(
            "com.duckduckgo.mobile.android:id/omnibarTextInput"
        )
    )

    fun isBrowser(packageName: String): Boolean = packageName in urlBarIds

    /** Returns a bare host (e.g. "youtube.com") if the entry is a website, or null for an app/name. */
    fun asSite(entry: String): String? {
        val host = entry.trim().lowercase()
            .removePrefix("https://").removePrefix("http://").removePrefix("www.")
            .substringBefore('/').substringBefore('?')
        if (!sitePattern.matches(host)) return null
        if (host.substringBefore('.') in packageRoots) return null // looks like an app package id
        return host
    }

    fun read(root: AccessibilityNodeInfo?, packageName: String): String? {
        val node = root ?: return null
        val ids = urlBarIds[packageName] ?: return null
        for (id in ids) {
            val text = runCatching {
                node.findAccessibilityNodeInfosByViewId(id).firstOrNull()?.text?.toString()
            }.getOrNull()
            if (!text.isNullOrBlank()) return text
        }
        return null
    }

    /** Returns the blocked site that [urlText] belongs to, or null. */
    fun matchSite(urlText: String?, sites: Collection<String>): String? {
        val text = urlText?.trim()?.lowercase().orEmpty()
        if (text.isEmpty() || text.contains(' ')) return null // typing a search, not an address
        val host = text.removePrefix("https://").removePrefix("http://").removePrefix("www.")
            .substringBefore('/').substringBefore('?').substringBefore('#').substringBefore(':')
        return sites.firstOrNull { site -> host == site || host.endsWith(".$site") }
    }
}
