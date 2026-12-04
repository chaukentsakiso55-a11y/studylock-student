package com.cyberpulse.studylock

import android.graphics.Color
import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import android.view.Gravity
import android.view.View
import android.view.ViewGroup
import android.webkit.JavascriptInterface
import android.webkit.WebView
import android.widget.FrameLayout
import android.widget.LinearLayout
import androidx.core.graphics.Insets
import androidx.core.view.ViewCompat
import androidx.core.view.WindowInsetsCompat
import com.google.android.gms.ads.AdError
import com.google.android.gms.ads.AdListener
import com.google.android.gms.ads.AdRequest
import com.google.android.gms.ads.AdSize
import com.google.android.gms.ads.AdView
import com.google.android.gms.ads.FullScreenContentCallback
import com.google.android.gms.ads.LoadAdError
import com.google.android.gms.ads.MobileAds
import com.google.android.gms.ads.RequestConfiguration
import com.google.android.gms.ads.interstitial.InterstitialAd
import com.google.android.gms.ads.interstitial.InterstitialAdLoadCallback
import com.google.android.gms.ads.rewarded.RewardedAd
import com.google.android.gms.ads.rewarded.RewardedAdLoadCallback
import java.util.concurrent.CountDownLatch
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicBoolean
import org.json.JSONObject

/**
 * Ads for the Student app. Rules:
 *  - Banner: always on at the top of normal screens. Hidden during a focus session, while Settings
 *    is open, and whenever it has not loaded.
 *  - Interstitial: only when a quiz has just been completed, never during a focus session, and at
 *    most once every [MIN_GAP_MS].
 *  - Treated as child-directed, G-rated content only, no advertising ID.
 */
class StudyLockAds(private val activity: MainActivity) {
    private val handler = Handler(Looper.getMainLooper())
    private var holder: FrameLayout? = null
    private var root: LinearLayout? = null
    private var banner: AdView? = null
    private var interstitial: InterstitialAd? = null
    private var bannerLoaded = false
    private var settingsOpen = false
    private var lastInterstitialAt = 0L
    private var rewarded: RewardedAd? = null
    private var lastRewardedAt = 0L
    private var started = false

    private val poll = object : Runnable {
        override fun run() {
            refreshBanner()
            handler.postDelayed(this, POLL_MS)
        }
    }

    /** Wraps the WebView in a column with a banner slot above it and returns the new root. */
    fun install(webView: WebView): View {
        val column = LinearLayout(activity).apply { orientation = LinearLayout.VERTICAL }
        val slot = FrameLayout(activity).apply {
            visibility = View.GONE
            setBackgroundColor(Color.TRANSPARENT)
        }
        column.addView(
            slot,
            LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT)
        )
        column.addView(webView, LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, 0, 1f))
        holder = slot
        root = column
        ViewCompat.setOnApplyWindowInsetsListener(column) { _, insets ->
            val bars = insets.getInsets(WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.displayCutout())
            slot.setPadding(0, bars.top, 0, 0)
            if (slot.visibility == View.VISIBLE) {
                // The banner sits under the status bar, so the web page must not add the gap again.
                WindowInsetsCompat.Builder(insets)
                    .setInsets(WindowInsetsCompat.Type.systemBars(), Insets.of(bars.left, 0, bars.right, bars.bottom))
                    .setInsets(WindowInsetsCompat.Type.displayCutout(), Insets.NONE)
                    .build()
            } else {
                insets
            }
        }
        return column
    }

    fun start() {
        if (started) return
        started = true
        runCatching {
            MobileAds.setRequestConfiguration(
                RequestConfiguration.Builder()
                    .setTagForChildDirectedTreatment(RequestConfiguration.TAG_FOR_CHILD_DIRECTED_TREATMENT_TRUE)
                    .setTagForUnderAgeOfConsent(RequestConfiguration.TAG_FOR_UNDER_AGE_OF_CONSENT_TRUE)
                    .setMaxAdContentRating(RequestConfiguration.MAX_AD_CONTENT_RATING_G)
                    .build()
            )
            MobileAds.initialize(activity) {
                activity.runOnUiThread {
                    createBanner()
                    loadInterstitial()
                    loadRewarded()
                }
            }
        }
        handler.postDelayed(poll, POLL_MS)
    }

    fun onResume() { banner?.resume() }
    fun onPause() { banner?.pause() }

    fun onDestroy() {
        handler.removeCallbacksAndMessages(null)
        banner?.destroy()
        banner = null
        interstitial = null
        rewarded = null
    }

    @JavascriptInterface
    fun setSettingsOpen(open: Boolean) {
        activity.runOnUiThread {
            settingsOpen = open
            refreshBanner()
        }
    }

    /** Called by the page when the quiz results screen appears. */
    @JavascriptInterface
    fun quizFinished() {
        handler.postDelayed({ showInterstitialIfAllowed() }, RESULT_DELAY_MS)
    }

    /** True when this build has a rewarded ad unit configured. */
    @JavascriptInterface
    fun rewardedAvailable(): Boolean = BuildConfig.ADMOB_REWARDED_ID.isNotBlank()

    /**
     * Starts a rewarded ad if one is ready. The page is told the outcome through
     * StudyLockEconomy.onRewardedResult(true|false); coins are only granted after the viewer earned it.
     */
    @JavascriptInterface
    fun showRewarded(): Boolean {
        if (!rewardedAvailable()) return false
        val started = AtomicBoolean(false)
        val latch = CountDownLatch(1)
        activity.runOnUiThread {
            started.set(showRewardedOnUi())
            latch.countDown()
        }
        latch.await(1500, TimeUnit.MILLISECONDS)
        return started.get()
    }

    private fun showRewardedOnUi(): Boolean {
        val ad = rewarded ?: return false
        if (activity.isFinishing || activity.isDestroyed) return false
        if (FocusStateStore.isActive(activity)) return false
        val now = SystemClock.elapsedRealtime()
        if (lastRewardedAt != 0L && now - lastRewardedAt < REWARDED_GAP_MS) return false
        var earned = false
        ad.fullScreenContentCallback = object : FullScreenContentCallback() {
            override fun onAdDismissedFullScreenContent() {
                rewarded = null
                loadRewarded()
                if (!earned) activity.runJavascript("window.StudyLockEconomy?.onRewardedResult(false);")
            }

            override fun onAdFailedToShowFullScreenContent(error: AdError) {
                rewarded = null
                loadRewarded()
                activity.runJavascript("window.StudyLockEconomy?.onRewardedResult(false);")
            }
        }
        lastRewardedAt = now
        rewarded = null
        ad.show(activity) {
            earned = true
            activity.runJavascript("window.StudyLockEconomy?.onRewardedResult(true);")
        }
        return true
    }

    private fun loadRewarded() {
        if (!rewardedAvailable()) return
        RewardedAd.load(
            activity,
            BuildConfig.ADMOB_REWARDED_ID,
            AdRequest.Builder().build(),
            object : RewardedAdLoadCallback() {
                override fun onAdLoaded(ad: RewardedAd) {
                    rewarded = ad
                }

                override fun onAdFailedToLoad(error: LoadAdError) {
                    rewarded = null
                    handler.postDelayed({ loadRewarded() }, RETRY_MS)
                }
            }
        )
    }

    private fun createBanner() {
        val slot = holder ?: return
        if (banner != null) return
        val view = AdView(activity).apply {
            setAdSize(AdSize.BANNER)
            adUnitId = BuildConfig.ADMOB_BANNER_ID
            adListener = object : AdListener() {
                override fun onAdLoaded() {
                    bannerLoaded = true
                    refreshBanner()
                }

                override fun onAdFailedToLoad(error: LoadAdError) {
                    bannerLoaded = false
                    refreshBanner()
                    handler.postDelayed({ banner?.loadAd(AdRequest.Builder().build()) }, RETRY_MS)
                }
            }
        }
        banner = view
        slot.addView(
            view,
            FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.WRAP_CONTENT,
                ViewGroup.LayoutParams.WRAP_CONTENT,
                Gravity.CENTER_HORIZONTAL
            )
        )
        view.loadAd(AdRequest.Builder().build())
    }

    private fun refreshBanner() {
        val slot = holder ?: return
        val shouldShow = bannerLoaded && !settingsOpen && !FocusStateStore.isActive(activity)
        val target = if (shouldShow) View.VISIBLE else View.GONE
        if (slot.visibility != target) {
            slot.visibility = target
            root?.let { ViewCompat.requestApplyInsets(it) }
        }
    }

    private fun loadInterstitial() {
        InterstitialAd.load(
            activity,
            BuildConfig.ADMOB_INTERSTITIAL_ID,
            AdRequest.Builder().build(),
            object : InterstitialAdLoadCallback() {
                override fun onAdLoaded(ad: InterstitialAd) {
                    interstitial = ad
                }

                override fun onAdFailedToLoad(error: LoadAdError) {
                    interstitial = null
                    handler.postDelayed({ loadInterstitial() }, RETRY_MS)
                }
            }
        )
    }

    private fun showInterstitialIfAllowed() {
        val ad = interstitial ?: return
        if (activity.isFinishing || activity.isDestroyed) return
        if (FocusStateStore.isActive(activity)) return
        val now = SystemClock.elapsedRealtime()
        if (lastInterstitialAt != 0L && now - lastInterstitialAt < MIN_GAP_MS) return
        ad.fullScreenContentCallback = object : FullScreenContentCallback() {
            override fun onAdDismissedFullScreenContent() {
                interstitial = null
                loadInterstitial()
            }

            override fun onAdFailedToShowFullScreenContent(error: AdError) {
                interstitial = null
                loadInterstitial()
            }
        }
        lastInterstitialAt = now
        interstitial = null
        ad.show(activity)
    }

    private companion object {
        const val POLL_MS = 2_000L
        const val RETRY_MS = 60_000L
        const val RESULT_DELAY_MS = 1_500L
        const val MIN_GAP_MS = 5 * 60 * 1000L
        const val REWARDED_GAP_MS = 60 * 1000L
    }
}
