(() => {
  if (window.StudyLockEconomy) return;

  const KEY = 'studylock_economy_v1';
  const POLICY_KEY = 'studylock_voucher_policy_v1';
  const DAILY_CAP = 120;
  const AD_REWARD = 5;
  const AD_DAILY_MAX = 3;
  const QUIZ_DAILY_MAX = 5;
  const MIN_SESSION_MINUTES = 25;

  const SHOP = [
    { id: 'theme:ocean', kind: 'theme', theme: 'ocean', name: 'Ocean theme', cost: 150, once: true },
    { id: 'theme:forest', kind: 'theme', theme: 'forest', name: 'Forest theme', cost: 200, once: true },
    { id: 'theme:berry', kind: 'theme', theme: 'berry', name: 'Berry theme', cost: 250, once: true },
    { id: 'theme:graphite', kind: 'theme', theme: 'graphite', name: 'Graphite (high contrast)', cost: 300, once: true },
    { id: 'frame:gold', kind: 'frame', name: 'Gold level badge', cost: 180, once: true },
    { id: 'freeze', kind: 'freeze', name: 'Streak freeze (saves one missed day)', cost: 200, max: 2 },
    { id: 'voucher10', kind: 'voucher', name: '10-minute pause voucher (1 per week)', cost: 250, minutes: 10 }
  ];

  const ACHIEVEMENTS = [
    { id: 'first_session', icon: '🌱', name: 'First focus', desc: 'Finish a focus session', coins: 20 },
    { id: 'streak3', icon: '🔥', name: '3-day streak', desc: 'Study 3 days in a row', coins: 40 },
    { id: 'streak7', icon: '🏅', name: '7-day streak', desc: 'Study 7 days in a row', coins: 100, voucher: 30 },
    { id: 'streak14', icon: '🏆', name: '14-day streak', desc: 'Study 14 days in a row', coins: 150, voucher: 30 },
    { id: 'streak30', icon: '👑', name: '30-day streak', desc: 'Study 30 days in a row', coins: 300 },
    { id: 'sessions10', icon: '⏱️', name: '10 sessions', desc: 'Finish 10 focus sessions', coins: 50 },
    { id: 'sessions50', icon: '⚡', name: '50 sessions', desc: 'Finish 50 focus sessions', coins: 150 },
    { id: 'quizzes10', icon: '📝', name: 'Quiz regular', desc: 'Complete 10 quizzes', coins: 60 },
    { id: 'quizzes30', icon: '🎓', name: 'Quiz master', desc: 'Complete 30 quizzes', coins: 100 },
    { id: 'perfect_quiz', icon: '💯', name: 'Perfect score', desc: 'Get every question right in a quiz', coins: 40 },
    { id: 'early_bird', icon: '🌅', name: 'Early bird', desc: 'Finish a session before 7 AM', coins: 30, hidden: true },
    { id: 'night_owl', icon: '🌙', name: 'Night owl', desc: 'Finish a session after 10 PM', coins: 30, hidden: true }
  ];

  const pad = n => String(n).padStart(2, '0');
  const dayKey = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  function weekKey(d) {
    const x = new Date(d.getFullYear(), d.getMonth(), d.getDate());
    x.setDate(x.getDate() - ((x.getDay() + 6) % 7));
    return dayKey(x);
  }
  function daysBetween(a, b) {
    const p = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
    return Math.round((p(b) - p(a)) / 86400000);
  }
  const toast = text => { try { window.StudyLockNativeHooks?.showToast?.(text); } catch (_) {} };

  function blank() {
    return {
      v: 1, coins: 0, lifetime: 0, day: '', earnedToday: 0, quizzesPaid: 0, adsToday: 0,
      owned: {}, theme: 'default', goldFrame: false, freezes: 0,
      dayStreak: 0, bestStreak: 0, lastStudyDay: '', sessions: 0, quizzes: 0, perfect: 0,
      ach: {}, voucher: { minutes: 0, week: '', used: 0, shopWeek: '' }, lastSeenMs: 0
    };
  }
  let data = blank();
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (saved && saved.v === 1) data = Object.assign(blank(), saved, { voucher: Object.assign(blank().voucher, saved.voucher || {}) });
  } catch (_) {}
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(data)); } catch (_) {} };

  let policy = { enabled: true, weeklyCap: 30 };
  try { policy = Object.assign(policy, JSON.parse(localStorage.getItem(POLICY_KEY) || '{}')); } catch (_) {}

  // Coins are only earned while the phone clock looks sane (a clock set backwards freezes earning).
  function clockOk() {
    const now = Date.now();
    const suspicious = now < data.lastSeenMs - 5 * 60 * 1000;
    if (!suspicious) {
      const today = dayKey(new Date());
      if (data.day !== today) { data.day = today; data.earnedToday = 0; data.quizzesPaid = 0; data.adsToday = 0; }
      const week = weekKey(new Date());
      if (data.voucher.week !== week) { data.voucher.week = week; data.voucher.used = 0; }
      data.lastSeenMs = Math.max(data.lastSeenMs, now);
    }
    return !suspicious;
  }

  function add(amount, reason, capped) {
    if (!clockOk()) { toast('Check your phone date and time to keep earning coins.'); return 0; }
    let give = amount;
    if (capped) give = Math.max(0, Math.min(amount, DAILY_CAP - data.earnedToday));
    if (give <= 0) { if (capped) toast('Daily coin limit reached (' + DAILY_CAP + '). Come back tomorrow.'); return 0; }
    data.coins += give;
    data.lifetime += give;
    if (capped) data.earnedToday += give;
    save();
    toast('+' + give + ' coins' + (reason ? ' \u2014 ' + reason : ''));
    return give;
  }

  function grant(id) {
    const a = ACHIEVEMENTS.find(x => x.id === id);
    if (!a || data.ach[id]) return;
    data.ach[id] = true;
    if (a.voucher) data.voucher.minutes += a.voucher;
    save();
    add(a.coins, a.icon + ' ' + a.name, false);
    if (a.voucher) setTimeout(() => toast('Reward: ' + a.voucher + '-minute pause voucher'), 1200);
  }

  function touchStudyDay(now) {
    const today = dayKey(now);
    if (data.lastStudyDay === today) return;
    const gap = data.lastStudyDay ? daysBetween(data.lastStudyDay, today) : null;
    if (gap === null) data.dayStreak = 1;
    else if (gap === 1) data.dayStreak += 1;
    else if (gap === 2 && data.freezes > 0) { data.freezes -= 1; data.dayStreak += 1; toast('Streak freeze used \u2014 your streak is safe.'); }
    else if (gap > 1) data.dayStreak = 1;
    data.lastStudyDay = today;
    data.bestStreak = Math.max(data.bestStreak, data.dayStreak);
    save();
    [['streak3', 3], ['streak7', 7], ['streak14', 14], ['streak30', 30]].forEach(([id, n]) => { if (data.dayStreak >= n) grant(id); });
  }

  const events = window.StudyLockEvents;
  if (events) {
    events.on('session_complete', ({ minutes }) => {
      if (!clockOk()) return;
      const now = new Date();
      data.sessions += 1;
      touchStudyDay(now);
      save();
      if (minutes >= MIN_SESSION_MINUTES) {
        const coins = Math.min(30, 10 + 5 * Math.floor((minutes - MIN_SESSION_MINUTES) / 25));
        add(coins, 'focus session', true);
      }
      grant('first_session');
      if (data.sessions >= 10) grant('sessions10');
      if (data.sessions >= 50) grant('sessions50');
      if (now.getHours() < 7) grant('early_bird');
      if (now.getHours() >= 22) grant('night_owl');
      render();
    });
    events.on('quiz_results', ({ score, total }) => {
      if (!clockOk() || !total || total < 5) return;
      data.quizzes += 1;
      const pct = score / total;
      if (pct === 1) { data.perfect += 1; grant('perfect_quiz'); }
      if (pct >= 0.7 && data.quizzesPaid < QUIZ_DAILY_MAX) {
        data.quizzesPaid += 1;
        add(pct === 1 ? 15 : 8, pct === 1 ? 'perfect quiz' : 'quiz', true);
      }
      if (data.quizzes >= 10) grant('quizzes10');
      if (data.quizzes >= 30) grant('quizzes30');
      save();
      render();
    });
    events.on('badge_unlocked', ({ xp }) => {
      add(Math.min(100, 20 + (xp || 0)), 'badge unlocked', false);
      render();
    });
  }

  // ---------- themes and cosmetics ----------
  function applyLook() {
    const root = document.documentElement;
    if (data.theme && data.theme !== 'default') root.setAttribute('data-theme', data.theme);
    else root.removeAttribute('data-theme');
    if (data.goldFrame) root.setAttribute('data-frame', 'gold');
    else root.removeAttribute('data-frame');
  }

  function buy(id) {
    const item = SHOP.find(x => x.id === id);
    if (!item) return;
    clockOk();
    if (item.once && data.owned[id]) return;
    if (item.kind === 'freeze' && data.freezes >= item.max) { toast('You can hold at most ' + item.max + ' freezes.'); return; }
    if (item.kind === 'voucher' && data.voucher.shopWeek === data.voucher.week) { toast('Limit: one voucher per week.'); return; }
    if (data.coins < item.cost) { toast('Not enough coins (' + data.coins + '/' + item.cost + ').'); return; }
    data.coins -= item.cost;
    if (item.kind === 'theme') { data.owned[id] = true; data.theme = item.theme; }
    else if (item.kind === 'frame') { data.owned[id] = true; data.goldFrame = true; }
    else if (item.kind === 'freeze') data.freezes += 1;
    else if (item.kind === 'voucher') { data.voucher.minutes += item.minutes; data.voucher.shopWeek = data.voucher.week; }
    save();
    applyLook();
    toast('Bought: ' + item.name);
    render();
  }

  function equip(id) {
    if (id === 'theme:default') data.theme = 'default';
    else if (data.owned[id]) data.theme = id.split(':')[1];
    else return;
    save(); applyLook(); render();
  }

  // ---------- pause vouchers (a parent can switch these off or cap them) ----------
  function paired() {
    try { return !!JSON.parse(window.StudyLockParentDirect?.getState?.() || '{}').pairingCode; } catch (_) { return false; }
  }
  function voucherOffer() {
    clockOk();
    if (data.voucher.minutes <= 0) return null;
    let minutes = Math.min(data.voucher.minutes, 30);
    if (paired()) {
      if (!policy.enabled) return null;
      const left = (Number(policy.weeklyCap) || 0) - data.voucher.used;
      if (left <= 0) return null;
      minutes = Math.min(minutes, left);
    }
    return minutes > 0 ? { minutes } : null;
  }
  function useVoucher() {
    const offer = voucherOffer();
    if (!offer) return 0;
    data.voucher.minutes -= offer.minutes;
    data.voucher.used += offer.minutes;
    save(); render();
    return offer.minutes;
  }
  function setVoucherPolicy(next) {
    policy = { enabled: !!next.enabled, weeklyCap: Math.max(0, Math.min(180, Number(next.weeklyCap) || 0)) };
    try { localStorage.setItem(POLICY_KEY, JSON.stringify(policy)); } catch (_) {}
    render();
  }

  // ---------- rewarded ads ----------
  function adsAvailable() {
    try { return !!window.StudyLockAds?.rewardedAvailable?.(); } catch (_) { return false; }
  }
  function watchAd() {
    if (!clockOk()) { toast('Check your phone date and time first.'); return; }
    if (data.adsToday >= AD_DAILY_MAX) { toast('You have watched the maximum of ' + AD_DAILY_MAX + ' ads today.'); return; }
    let ok = false;
    try { ok = !!window.StudyLockAds.showRewarded(); } catch (_) {}
    if (!ok) toast('No ad is ready yet. Try again in a moment (and not during a focus session).');
  }
  function onRewardedResult(granted) {
    if (!granted) { toast('Watch the whole ad to earn coins.'); return; }
    if (!clockOk() || data.adsToday >= AD_DAILY_MAX) return;
    data.adsToday += 1;
    data.coins += AD_REWARD;
    data.lifetime += AD_REWARD;
    save();
    toast('+' + AD_REWARD + ' coins \u2014 thanks for watching');
    render();
  }

  // ---------- Rewards screen ----------
  let lastSignature = '';
  function render(force) {
    const root = document.getElementById('economyRoot');
    if (!root) return;
    clockOk();
    const signature = JSON.stringify([data, policy, adsAvailable()]);
    if (!force && signature === lastSignature) return;
    lastSignature = signature;

    const offer = voucherOffer();
    const shopRows = [{ id: 'theme:default', name: 'Orange Glass (default)', cost: 0, kind: 'theme' }].concat(SHOP).map(item => {
      let action = '';
      if (item.kind === 'theme') {
        const key = item.id;
        const owned = key === 'theme:default' || data.owned[key];
        const active = (data.theme === 'default' && key === 'theme:default') || data.theme === item.theme;
        action = active ? '<span style="opacity:.6;">In use</span>'
          : owned ? '<button class="settings-btn" data-act="equip" data-id="' + key + '">Use</button>'
          : '<button class="settings-btn primary" data-act="buy" data-id="' + key + '">' + item.cost + ' \uD83E\uDE99</button>';
      } else if (item.kind === 'frame') {
        action = data.owned[item.id] ? '<span style="opacity:.6;">Owned</span>'
          : '<button class="settings-btn primary" data-act="buy" data-id="' + item.id + '">' + item.cost + ' \uD83E\uDE99</button>';
      } else {
        const extra = item.kind === 'freeze' ? ' (' + data.freezes + '/' + item.max + ')' : '';
        action = '<button class="settings-btn primary" data-act="buy" data-id="' + item.id + '">' + item.cost + ' \uD83E\uDE99' + extra + '</button>';
      }
      return '<div style="display:flex;align-items:center;justify-content:space-between;gap:10px;padding:8px 0;">' +
        '<div style="font-weight:600;">' + item.name + '</div><div>' + action + '</div></div>';
    }).join('');

    const tiles = ACHIEVEMENTS.map(a => {
      const done = !!data.ach[a.id];
      const hidden = a.hidden && !done;
      return '<div class="badge-tile' + (done ? ' unlocked' : '') + '">' +
        '<div class="badge-icon">' + (hidden ? '❔' : a.icon) + '</div>' +
        '<div class="badge-name">' + (hidden ? 'Hidden' : a.name) + '</div>' +
        '<div class="badge-xp">' + (done ? 'Unlocked' : (hidden ? 'Keep studying' : a.desc)) + '</div></div>';
    }).join('');

    const adLeft = Math.max(0, AD_DAILY_MAX - data.adsToday);
    const adCard = adsAvailable()
      ? '<div class="planner-card"><div class="planner-tasks-title" style="margin-bottom:4px;">Bonus coins</div>' +
        '<div class="settings-row-sub" style="margin-bottom:10px;">Watch a short ad for +' + AD_REWARD + ' coins (' + adLeft + ' left today). Not available during focus sessions.</div>' +
        '<button class="settings-btn primary" data-act="ad"' + (adLeft ? '' : ' disabled') + '>Watch an ad</button></div>'
      : '';

    root.innerHTML =
      '<div class="planner-card">' +
        '<div class="planner-tasks-title" style="margin-bottom:4px;">\uD83E\uDE99 Study coins</div>' +
        '<div style="font-size:30px;font-weight:800;margin:4px 0;">' + data.coins + '</div>' +
        '<div class="settings-row-sub">Today ' + data.earnedToday + '/' + DAILY_CAP + ' \u2022 Day streak ' + data.dayStreak + ' \uD83D\uDD25 (best ' + data.bestStreak + ')' +
        ' \u2022 Pause vouchers ' + data.voucher.minutes + ' min' + (offer ? '' : (data.voucher.minutes > 0 && paired() ? ' (parent limit)' : '')) + '</div>' +
        '<div class="settings-row-sub" style="margin-top:6px;">Earn coins with full focus sessions (25+ min), quizzes (70%+), badges and achievements.</div>' +
      '</div>' + adCard +
      '<div class="planner-card"><div class="planner-tasks-title" style="margin-bottom:4px;">Shop</div>' + shopRows + '</div>' +
      '<div class="planner-card"><div class="planner-tasks-title" style="margin-bottom:4px;">Achievements</div>' +
        '<div class="settings-row-sub" style="margin-bottom:14px;">Streaks and milestones. Some are hidden.</div>' +
        '<div class="badge-grid">' + tiles + '</div></div>';
  }

  document.addEventListener('click', event => {
    const target = event.target.closest && event.target.closest('#economyRoot [data-act]');
    if (!target) return;
    const act = target.getAttribute('data-act');
    const id = target.getAttribute('data-id');
    if (act === 'buy') buy(id);
    else if (act === 'equip') equip(id);
    else if (act === 'ad') watchAd();
  });

  window.StudyLockEconomy = {
    coins: () => data.coins,
    snapshot: () => ({
      coins: data.coins,
      dayStreak: data.dayStreak,
      voucherMinutes: data.voucher.minutes,
      voucherUsedThisWeek: data.voucher.used,
      voucherPolicy: { enabled: policy.enabled, weeklyCap: policy.weeklyCap }
    }),
    voucherOffer, useVoucher, setVoucherPolicy, onRewardedResult,
    render: () => render(true)
  };

  applyLook();
  clockOk(); save();
  const start = () => { render(true); setInterval(() => render(false), 3000); };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})();
