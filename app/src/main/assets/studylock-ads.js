(() => {
  if (window.__studyLockAdsAttached || !window.StudyLockAds) return;
  window.__studyLockAdsAttached = true;

  const ads = window.StudyLockAds;
  const settings = document.getElementById('settingsBackdrop');
  const results = document.getElementById('quizResults');

  // Hide the banner while Settings is open.
  if (settings) {
    let wasOpen = false;
    const checkSettings = () => {
      const open = settings.classList.contains('open');
      if (open !== wasOpen) {
        wasOpen = open;
        try { ads.setSettingsOpen(open); } catch (_) {}
      }
    };
    new MutationObserver(checkSettings).observe(settings, { attributes: true, attributeFilter: ['class'] });
    checkSettings();
  }

  // One interstitial opportunity each time the quiz results screen appears.
  if (results) {
    let shown = getComputedStyle(results).display !== 'none';
    const checkResults = () => {
      const visible = getComputedStyle(results).display !== 'none';
      if (visible && !shown) {
        try { ads.quizFinished(); } catch (_) {}
      }
      shown = visible;
    };
    new MutationObserver(checkResults).observe(results, { attributes: true, attributeFilter: ['style', 'class'] });
  }
})();
