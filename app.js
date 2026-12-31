/* BD INCOME — app UI + data layer (local preview mode / Supabase mode). */
(function () {
  'use strict';
  var C = window.BDCore;
  var CFG = window.BD_CONFIG || {};
  var SUPABASE_MODE = !!(CFG.SUPABASE_URL && CFG.SUPABASE_ANON_KEY);
  var DB_KEY = 'bd_income_db_v1', SESSION_KEY = 'bd_income_session_v1',
      SB_SESSION_KEY = 'bd_income_sb_session_v1', PENDING_KEY = 'bd_income_pending_profile_v1',
      THEME_KEY = 'bd_income_theme_v1';

  /* ---------------- theme (dark mode) ---------------- */
  function currentTheme() {
    return document.documentElement.getAttribute('data-theme') === 'dark'
      ? 'dark' : 'light';
  }
  function applyTheme(theme) {
    document.documentElement.setAttribute('data-theme', theme);
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', theme === 'dark' ? '#121714' : '#006A4E');
  }
  function initTheme() {
    var saved = null;
    try { saved = localStorage.getItem(THEME_KEY); } catch (e) { /* ignore */ }
    if (saved === 'dark' || saved === 'light') { applyTheme(saved); return; }
    var prefersDark = window.matchMedia &&
      window.matchMedia('(prefers-color-scheme: dark)').matches;
    applyTheme(prefersDark ? 'dark' : 'light');
  }
  function toggleTheme() {
    var next = currentTheme() === 'dark' ? 'light' : 'dark';
    applyTheme(next);
    try { localStorage.setItem(THEME_KEY, next); } catch (e) { /* ignore */ }
    render();
  }

  /* ---------------- helpers ---------------- */
  function $(sel, el) { return (el || document).querySelector(sel); }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (ch) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch];
    });
  }
  function money(n) { return '৳ ' + (Math.round((Number(n) || 0) * 100) / 100).toLocaleString('en-IN'); }
  function plural(n, word) {
    var num = Number(n) || 0;
    if (num === 1) return num + ' ' + word;
    var irregular = { box: 'boxes', quiz: 'quizzes', person: 'people',
      search: 'searches' };
    var parts = String(word).split(' ');
    var last = parts[parts.length - 1];
    parts[parts.length - 1] = irregular[last] || (last + 's');
    return num + ' ' + parts.join(' ');
  }
  function localDateTimeValue(iso) {
    var d = new Date(iso);
    if (isNaN(d)) return '';
    var pad = function (n) { return (n < 10 ? '0' : '') + n; };
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' +
      pad(d.getDate()) + 'T' + pad(d.getHours()) + ':' +
      pad(d.getMinutes());
  }
  function fmtDate(iso) {
    if (!iso) return '';
    try {
      return new Date(iso).toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit', hour12: true });
    } catch (e) { return String(iso).slice(0, 16); }
  }
  function sha256(text) {
    return crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)).then(function (buf) {
      return Array.from(new Uint8Array(buf)).map(function (b) { return b.toString(16).padStart(2, '0'); }).join('');
    });
  }

  /* Device fingerprint for fake-referral protection: a SHA-256
     hash of stable device signals + a persistent random device id.
     Only the hash ever leaves the phone — no raw fingerprint is
     stored or sent. Any failure = null (fail open, registration
     is never blocked; shared family phones keep working). */
  var deviceHashPromise = null;
  function deviceHash() {
    if (deviceHashPromise) return deviceHashPromise;
    deviceHashPromise = (function () {
      try {
        var deviceId = '';
        try {
          deviceId = localStorage.getItem('bd_income_device_id') || '';
          if (!deviceId) {
            deviceId = (window.crypto && crypto.randomUUID)
              ? crypto.randomUUID()
              : Array.from(crypto.getRandomValues(new Uint8Array(16)))
                  .map(function (b) { return b.toString(16).padStart(2, '0'); }).join('');
            localStorage.setItem('bd_income_device_id', deviceId);
          }
        } catch (e) { deviceId = ''; }
        var canvasPart = '';
        try {
          var cv = document.createElement('canvas');
          cv.width = 220; cv.height = 40;
          var ctx = cv.getContext('2d');
          ctx.textBaseline = 'top';
          ctx.font = '14px Arial';
          ctx.fillStyle = '#006A4E';
          ctx.fillText('BD INCOME device check 12345', 2, 2);
          ctx.fillStyle = 'rgba(200,30,30,0.7)';
          ctx.fillRect(10, 22, 60, 10);
          canvasPart = cv.toDataURL();
        } catch (e) { canvasPart = ''; }
        var webglPart = '';
        try {
          var gl = document.createElement('canvas').getContext('webgl');
          if (gl) {
            var ext = gl.getExtension('WEBGL_debug_renderer_info');
            webglPart = ext
              ? String(gl.getParameter(ext.UNMASKED_VENDOR_WEBGL)) + '|' +
                String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL))
              : String(gl.getParameter(gl.VERSION));
          }
        } catch (e) { webglPart = ''; }
        var parts = [
          deviceId, canvasPart, webglPart,
          screen.width + 'x' + screen.height + 'x' + screen.colorDepth,
          String(window.devicePixelRatio || 1),
          (Intl.DateTimeFormat().resolvedOptions().timeZone || ''),
          navigator.language || '',
          (navigator.languages || []).join(','),
          String(navigator.hardwareConcurrency || ''),
          navigator.platform || '',
          String(navigator.maxTouchPoints || 0)
        ];
        if (!window.crypto || !crypto.subtle) return Promise.resolve(null);
        return sha256(parts.join('|')).catch(function () { return null; });
      } catch (e) {
        return Promise.resolve(null);
      }
    })();
    return deviceHashPromise;
  }
  var toastTimer = null;
  var inFlight = {};
  function guard(key) {
    if (inFlight[key]) return false;
    inFlight[key] = true; return true;
  }
  function unguard(key) { delete inFlight[key]; }
  function toast(msg) {
    clearTimeout(toastTimer);
    var old = $('#toast');
    if (old) old.remove();
    var t = document.createElement('div');
    t.id = 'toast'; t.setAttribute('role', 'status');
    t.textContent = msg;
    document.body.appendChild(t);
    // Force reflow so the show transition runs on the new element.
    void t.offsetWidth;
    t.classList.add('show');
    toastTimer = setTimeout(function () {
      t.classList.remove('show');
      setTimeout(function () { if (t.parentNode) t.remove(); }, 300);
    }, 3400);
  }
  /* Optimistic balance: apply a claim result to the topbar at once,
     before the slower full state refresh replaces S. A numeric
     res.balance/newBalance wins; otherwise add the reward delta. */
  function applyResultBalance(res, delta) {
    if (!S || !S.user) return;
    var bal = res && (res.balance !== undefined ? res.balance
      : res.newBalance);
    if (bal !== undefined && bal !== null && !isNaN(Number(bal))) {
      S.user.balance = Number(bal);
    } else if (delta !== undefined && delta !== null &&
        !isNaN(Number(delta))) {
      S.user.balance = Math.round(
        ((Number(S.user.balance) || 0) + Number(delta)) * 100) / 100;
    } else return;
    renderTopbar();
  }
  function icon(paths) {
    return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + paths + '</svg>';
  }
  var ICONS = {
    home: icon('<path d="M3 10.5 12 3l9 7.5"/><path d="M5 9.5V21h14V9.5"/><path d="M9.5 21v-6h5v6"/>'),
    earn: icon('<circle cx="12" cy="12" r="9"/><path d="M12 7v10M15 9.2c-.6-1-1.7-1.5-3-1.5-1.7 0-3 .9-3 2.2 0 3 6 1.6 6 4 0 1.3-1.3 2.2-3 2.2-1.4 0-2.6-.6-3.2-1.6"/>'),
    wallet: icon('<path d="M3 7a2 2 0 0 1 2-2h13a1 1 0 0 1 1 1v2"/><path d="M3 7v11a2 2 0 0 0 2 2h15a1 1 0 0 0 1-1v-8a1 1 0 0 0-1-1H5a2 2 0 0 1-2-3z"/><circle cx="16.5" cy="15" r="1.2" fill="currentColor"/>'),
    refer: icon('<circle cx="9" cy="8" r="3.5"/><path d="M3 20c.6-3.4 3-5 6-5s5.4 1.6 6 5"/><path d="M16 5.5a3.5 3.5 0 0 1 0 6M18.5 15.4c1.4.7 2.3 2.2 2.6 4.6"/>'),
    profile: icon('<circle cx="12" cy="8" r="4"/><path d="M4.5 21c.8-4 3.9-6 7.5-6s6.7 2 7.5 6"/>'),
    quiz: icon('<circle cx="12" cy="12" r="9"/><path d="M9.5 9.3A2.6 2.6 0 1 1 12 13v1.5"/><circle cx="12" cy="17.4" r=".6" fill="currentColor"/>'),
    ad: icon('<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m10 9.5 5 2.5-5 2.5z"/>'),
    youtube: icon('<rect x="2.5" y="6" width="19" height="12.5" rx="3.5"/><path d="m10.5 9.8 4.5 2.5-4.5 2.5z"/>'),
    spin: icon('<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="2.4"/><path d="M12 3v6.6M12 14.4V21M3 12h6.6M14.4 12H21M5.6 5.6l4.7 4.7M13.7 13.7l4.7 4.7M18.4 5.6l-4.7 4.7M10.3 13.7l-4.7 4.7"/>'),
    telegram: icon('<path d="M21 4 3.5 11.2l5.6 2L11 19l2.8-4.2 4.6 3.4z"/><path d="M9.1 13.2 21 4"/>'),
    calendar: icon('<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/><path d="m9 16 2 2 4-4"/>'),
    target: icon('<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.2" fill="currentColor"/>'),
    trophy: icon('<path d="M7 4h10v5a5 5 0 0 1-10 0z"/><path d="M7 5H4a3 3 0 0 0 3 4M17 5h3a3 3 0 0 1-3 4M12 14v3M8.5 21h7M12 17l-2 4h4z"/>'),
    ticket: icon('<path d="M3 8a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v2a2.5 2.5 0 0 0 0 5v1a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-1a2.5 2.5 0 0 0 0-5z"/><path d="M13 6v2M13 11v2M13 16v2"/>'),
    gift: icon('<rect x="3" y="8" width="18" height="4"/><path d="M5 12v9h14v-9M12 8v13M12 8a3 3 0 1 1 3-3c0 2-3 3-3 3zM12 8a3 3 0 1 0-3-3c0 2 3 3 3 3z"/>'),
    social: icon('<circle cx="6" cy="12" r="3"/><circle cx="18" cy="6" r="3"/><circle cx="18" cy="18" r="3"/><path d="m8.7 10.7 6.6-3.4M8.7 13.3l6.6 3.4"/>'),
    video: icon('<rect x="2.5" y="6" width="13" height="12" rx="2"/><path d="m15.5 10.5 6-3.5v10l-6-3.5"/>'),
    camera: icon('<path d="M4 8h3l2-2.5h6L17 8h3a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1z"/><circle cx="12" cy="14" r="3.5"/>'),
    chart: icon('<path d="M4 20V10M10 20V4M16 20v-8M22 20H2"/>'),
    support: icon('<path d="M4 13a8 8 0 0 1 16 0"/><rect x="3" y="13" width="4" height="6" rx="1.5"/><rect x="17" y="13" width="4" height="6" rx="1.5"/><path d="M19 19a3 3 0 0 1-3 2h-2"/>'),
    star: icon('<path d="m12 3.5 2.6 5.3 5.9.9-4.3 4.1 1 5.8-5.2-2.7-5.2 2.7 1-5.8L3.5 9.7l5.9-.9z"/>'),
    check: icon('<path d="m4.5 12.5 5 5 10-11"/>'),
    copy: icon('<rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>'),
    bell: icon('<path d="M6 9a6 6 0 0 1 12 0c0 5 2 6 2 6H4s2-1 2-6"/><path d="M10 20a2.2 2.2 0 0 0 4 0"/>'),
    download: icon('<path d="M12 3v12M7 10l5 5 5-5"/><path d="M4 21h16"/>'),
    phone: icon('<rect x="7" y="2.5" width="10" height="19" rx="2"/><path d="M11 18.5h2"/>'),
    moon: icon('<path d="M20 13.5A8.5 8.5 0 1 1 10.5 4a7 7 0 0 0 9.5 9.5z"/>'),
    sun: icon('<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2.5M12 19v2.5M2.5 12H5M19 12h2.5M5 5l1.8 1.8M17.2 17.2 19 19M19 5l-1.8 1.8M6.8 17.2 5 19"/>'),
    clock: icon('<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.5 2"/>'),
    math: icon('<rect x="5" y="2.5" width="14" height="19" rx="2"/><path d="M8.5 6.5h7M8.5 11h.01M12 11h.01M15.5 11h.01M8.5 14.5h.01M12 14.5h.01M15.5 14.5h.01M8.5 18h.01M12 18h.01M15.5 18h.01"/>'),
    memory: icon('<rect x="3.5" y="3.5" width="7" height="7" rx="1.5"/><rect x="13.5" y="3.5" width="7" height="7" rx="1.5"/><rect x="3.5" y="13.5" width="7" height="7" rx="1.5"/><rect x="13.5" y="13.5" width="7" height="7" rx="1.5"/>'),
    crown: icon('<path d="m3 18 1.5-9L9 13l3-7 3 7 4.5-4L21 18z"/><path d="M4 21h16"/>'),
    globe: icon('<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.5 2.6 3.8 5.7 3.8 9S14.5 18.4 12 21c-2.5-2.6-3.8-5.7-3.8-9S9.5 5.6 12 3z"/>'),
    book: icon('<path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20V4a2 2 0 0 0-2-2H6.5A2.5 2.5 0 0 0 4 4.5z"/><path d="M4 19.5A2.5 2.5 0 0 0 6.5 22H20v-5"/>'),
    cake: icon('<path d="M4 21h16M5 21v-6a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v6"/><path d="M12 9V5M12 5a1.8 1.8 0 1 0 0-3.6A1.8 1.8 0 0 0 12 5zM5 17c1.5 1.2 3 1.2 4.5 0s3-1.2 4.5 0 3 1.2 4.5 0"/>'),
    megaphone: icon('<path d="m3 11 14-5v12L3 13z"/><path d="M7 13v5a2 2 0 0 0 4 0v-3.5M20.5 9.5a4 4 0 0 1 0 5"/>'),
    captcha: icon('<path d="M12 3l7 3v5c0 4.5-3 8.5-7 10-4-1.5-7-5.5-7-10V6z"/><path d="m9 12 2 2 4-4"/>'),
    word: icon('<path d="M4 20 10 4l6 16M6.2 14h7.6M17 20l3.5-9L24 20" transform="translate(-1.5 0)"/>'),
    truefalse: icon('<path d="m3 12.5 4.5 4.5L15 9.5"/><path d="m15.5 15.5 5 5M20.5 15.5l-5 5"/>'),
    picture: icon('<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="10" r="2"/><path d="m4 18 5.5-5.5 3 3L17 11l3 3.5"/>'),
    typing: icon('<rect x="2.5" y="6" width="19" height="12" rx="2"/><path d="M6 10h.01M10 10h.01M14 10h.01M18 10h.01M6 14h.01M18 14h.01M9 14h6"/>'),
    search: icon('<circle cx="11" cy="11" r="7"/><path d="m20.5 20.5-4.8-4.8"/>'),
    puzzle: icon('<path d="M9 4h4v3a2.5 2.5 0 1 0 3 0V4h4v6h-3a2.5 2.5 0 1 0 0 3h3v7H9v-3a2.5 2.5 0 1 0-3 0v3H4V9h3a2.5 2.5 0 1 0 2-2.6z" transform="translate(0.5 0)"/>'),
    dots: icon('<circle cx="12" cy="5" r="1.6" fill="currentColor" stroke="none"/><circle cx="12" cy="12" r="1.6" fill="currentColor" stroke="none"/><circle cx="12" cy="19" r="1.6" fill="currentColor" stroke="none"/>'),
    poll: icon('<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/><path d="m14.5 7.5 2 2 4-4.5"/>')
  };
  var LEDGER_LABELS = {
    referral: 'Referral bonus', quiz: 'Quiz', ad: 'Watch ads', youtube: 'YouTube task',
    spin: 'Spin', checkin: 'Daily check-in', mission: 'Daily mission',
    scratch: 'Scratch card', promo: 'Promo code', social: 'Social task',
    video: 'Watch video', proof: 'Proof task', level: 'Level bonus',
    commission: 'Referral commission', commission2: 'Level 2 commission',
    contest: 'Quiz contest', luckydraw: 'Lucky draw',
    mystery: 'Mystery box', math: 'Math task', hourly: 'Hourly bonus',
    memory: 'Memory game', campaign: 'Campaign bonus', plan: 'Plan bonus',
    visit: 'Website visit', article: 'Article reading', share: 'Share task',
    refcontest: 'Referral contest', welcome: 'Welcome bonus',
    birthday: 'Birthday bonus', gift: 'Gift shop', gift_refund: 'Gift refund',
    captcha: 'Captcha task', word: 'Word game', truefalse: 'True / False',
    picture: 'Picture quiz', typing: 'Typing task', search: 'Search task',
    puzzle: 'Daily puzzle', poll: 'Poll vote',
    refplan: 'Referral plan bonus', telegram: 'Telegram join bonus',
    clawback: 'Referral earnings removed', double: 'Double reward',
    balance_reset: 'Balance reset',
    withdraw_request: 'Withdraw request',
    withdraw_refund: 'Withdraw refund', admin_adjust: 'Admin adjustment'
  };

  /* ---------------- state ---------------- */
  var db = null;              // local mode database
  var S = null;               // unified view state
  var view = 'home';          // home | earn | wallet | refer | profile
  var earnTab = 'quiz';       // quiz | ad | youtube | spin
  var earnMenuOpen = false;   // three-dot category menu on the Earn page
  var adminTab = 'dashboard';
  var adminMenuOpen = false;  // "All sections" grid menu in admin panel
  var authTab = 'login'; // login | register | forgot
  var forgotStep = 'email'; // email | code
  var forgotEmail = '';
  var registerStep = 'form'; // form | code (v41 signup OTP)
  var pendingRegister = null; // in memory only, never stored
  var authError = '', authNotice = '';
  var quizSession = null;     // {queue:[ids], index, answered, correctCount, earned, deadline, picked}
  var quizTimer = null, quizAdvanceTimer = null;
  var taskRuns = {}; adRun = null;          // taskId -> {startedAt, sessionId, kind}
  var countdownTimer = null;
  var spinRotation = 0, spinBusy = false, spinResult = '';
  var scratchBusy = false, scratchResult = null; // {prize}
  var scratchRevealed = false, scratchRevealOnReady = false;
  var dbConnected = null; // null=unknown/connecting, true/false (Supabase)
  var mysteryBusy = false, mysteryResult = null; // {prize}
  var mathSession = null;    // {challengeId, question, result}
  var memorySession = null;  // {challengeId, sequence, phase, entered, result}
  var memoryTimer = null;
  var adminUserSearch = '', adminAdjustUserId = null, adminResetPwUserId = null;
  var editingQuizId = null, editingTask = null; // {kind,id}
  var adminQuizFilter = 'all'; // all | easy | medium | hard
  var editingPromoId = null, editingProofId = null;
  var selectedPlan = null; // plan id chosen on the plans page
  var selectedPayMethod = null; // 'bKash' | 'Nagad' chosen in plan payment
  var editingArticleId = null, editingGiftId = null;
  var articleSession = null; // {sessionId, article, startedAt, result}
  var shareRun = null; // {startedAt, sessionId}
  var adRun = null; // v63 {sessionId, startedAt, seconds}
  var doubleRun = null; // v67 {amount, token, sessionId, step, startedAt, phase}
  var doubleTimer = null;
  var autoGrantAttempts = {}; // one birthday auto-claim try per user/day
  var challengeSessions = {}; // kind -> {challengeId, payload..., result}
  var puzzleResult = null;
  var editingPollId = null;
  var refLandingDismissed = false; // referral landing -> continue on website
  var refAutoDownloadTried = false;

  function loadLocalDb() {
    try {
      var raw = localStorage.getItem(DB_KEY);
      if (raw) {
        var parsed = C.migrateDb(JSON.parse(raw));
        if (C.validateDb(parsed)) { localStorage.setItem(DB_KEY, JSON.stringify(parsed)); return parsed; }
      }
    } catch (e) { /* fall through to fresh db */ }
    var fresh = C.createDb();
    localStorage.setItem(DB_KEY, JSON.stringify(fresh));
    return fresh;
  }
  function saveLocalDb() { localStorage.setItem(DB_KEY, JSON.stringify(db)); }
  function localSessionUserId() { return localStorage.getItem(SESSION_KEY); }

  function publicUser(u) {
    if (!u) return null;
    return {
      id: u.id, name: u.name, phone: u.phone, email: u.email,
      referralCode: u.referralCode, telegramJoined: !!u.telegramJoined,
      banned: !!u.banned, balance: u.balance,
      referralBalance: C.referralBalanceOf ? C.referralBalanceOf(u) : 0,
      workBalance: C.round2((u.balance || 0) -
        (C.referralBalanceOf ? C.referralBalanceOf(u) : 0)),
      totalEarned: u.totalEarned,
      totalWithdrawn: u.totalWithdrawn, isAdmin: !!u.isAdmin, createdAt: u.createdAt,
      level: u.level || 1, checkinStreak: u.checkinStreak || 0,
      plan: u.plan || 'free', planExpiresAt: u.planExpiresAt || null,
      dailyCapOverride: u.dailyCapOverride == null ? null : u.dailyCapOverride,
      telegramVerifyCode: u.telegramVerifyCode || '',
      dateOfBirth: u.dateOfBirth || null
    };
  }

  function buildLocalState() {
    var uid = localSessionUserId();
    var me = uid ? C.findUser(db, uid) : null;
    if (me && me.banned) { localStorage.removeItem(SESSION_KEY); me = null; }
    if (me && ((C.maybeWelcome && C.maybeWelcome(db, me)) ||
        (C.maybeBirthday && C.maybeBirthday(db, me)))) saveLocalDb();
    S = {
      user: publicUser(me),
      settings: db.settings,
      quizQuestions: db.quizQuestions.filter(function (q) { return q.active; })
        .map(function (q) { return { id: q.id, question: q.question, options: q.options, difficulty: q.difficulty || 'easy' }; }),
      adTasks: db.adTasks.filter(function (t) { return t.active; }),
      ytTasks: db.ytTasks.filter(function (t) { return t.active; }),
      socialTasks: db.socialTasks.filter(function (t) { return t.active; }),
      videoTasks: db.videoTasks.filter(function (t) { return t.active; }),
      proofTasks: db.proofTasks.filter(function (t) { return t.active; }),
      visitTasks: (db.visitTasks || []).filter(function (t) { return t.active; }),
      searchTasks: (db.searchTasks || []).filter(function (t) { return t.active; }),
      polls: me && C.pollsForUser ? C.pollsForUser(db, me.id) : [],
      puzzle: me && C.puzzleState ? C.puzzleState(db, me.id) : null,
      articles: (db.articles || []).filter(function (a) { return a.active; })
        .map(function (a) { return { id: a.id, title: a.title, seconds: a.seconds,
          reward: a.reward, repeatMode: a.repeatMode, dailyLimit: a.dailyLimit }; }),
      giftItems: (db.giftItems || []).filter(function (x) { return x.active; }),
      giftOrders: me ? (db.giftOrders || []).filter(function (o) { return o.userId === me.id; }).slice().reverse() : [],
      welcome: null,
      birthday: me && C.birthdayState ? C.birthdayState(db, me.id) : null,
      refContest: me && C.refContestInfo ? C.refContestInfo(db, me.id) : null,
      proofSubmissions: me ? db.proofSubmissions.filter(function (s) { return s.userId === me.id; }).slice().reverse() : [],
      ledger: me ? db.ledger.filter(function (l) { return l.userId === me.id; }).slice().reverse() : [],
      withdraws: me ? db.withdraws.filter(function (w) { return w.userId === me.id; }).slice().reverse() : [],
      referrals: me ? db.referrals.filter(function (r) { return r.referrerId === me.id; })
        .slice().reverse().map(function (r) {
          var refUser = C.findUser(db, r.referredId);
          return Object.assign({}, r, {
            referredName: r.referredName || (refUser ? refUser.name : 'New user'),
            referredPlan: refUser && C.userPlanId ? C.userPlanId(db, refUser) : 'free',
            commissionEarned: C.round2(db.ledger.filter(function (l) {
              return l.userId === me.id && l.type === 'commission' && l.referredId === r.referredId;
            }).reduce(function (sum, l) { return sum + l.amount; }, 0))
          });
        }) : [],
      commissionTotal: me ? C.round2(db.ledger.filter(function (l) {
        return l.userId === me.id && l.type === 'commission';
      }).reduce(function (sum, l) { return sum + l.amount; }, 0)) : 0,
      commission2Total: me ? C.round2(db.ledger.filter(function (l) {
        return l.userId === me.id && l.type === 'commission2';
      }).reduce(function (sum, l) { return sum + l.amount; }, 0)) : 0,
      tickets: me ? db.supportTickets.filter(function (t) { return t.userId === me.id; }).slice().reverse() : [],
      minWithdrawForUser: me ? C.withdrawMinFor(db, me.id).minWithdrawForUser : null,
      maxWithdrawForUser: me ? C.withdrawMinFor(db, me.id).maxWithdrawForUser : null,
      exactWithdrawAmount: me ? C.withdrawMinFor(db, me.id).exactWithdrawAmount : null,
      withdrawUnlockAt: me ? C.withdrawMinFor(db, me.id).withdrawUnlockAt : null,
      withdrawLocked: me ? C.withdrawMinFor(db, me.id).withdrawLocked : false,
      hasWithdrawnBefore: me ? C.withdrawMinFor(db, me.id).hasWithdrawnBefore : false,
      referralWithdrawUsed: me ? C.withdrawMinFor(db, me.id).referralWithdrawUsed : false,
      referralWithdrawMin: 200,
      packageRequiredForWithdraw: me
        ? C.withdrawMinFor(db, me.id).packageRequiredForWithdraw : false,
      withdrawTodayUsed: me ? C.withdrawMinFor(db, me.id).withdrawTodayUsed : false,
      referralBalance: me ? C.balanceSplit(db, me.id).referralBalance : 0,
      workBalance: me ? C.balanceSplit(db, me.id).workBalance : 0,
      planInfo: me ? C.planInfo(db, me.id) : null,
      planRequiredLock: me && C.planRequiredLock ? C.planRequiredLock(db, me.id) : false,
      effectiveDailyLimits: me && C.effectiveDailyLimits ? C.effectiveDailyLimits(db, me.id) : null,
      earnedToday: me ? C.capInfo(db, me.id).earnedToday : 0,
      dailyEarningCap: me ? C.capInfo(db, me.id).dailyEarningCap : 0,
      luckyDraw: me ? C.luckyDrawInfo(db, me.id) : null,
      hourly: me ? C.hourlyState(db, me.id) : null,
      notifications: me ? C.notificationsFor(db, me.id).list : [],
      unreadNotifications: me ? C.notificationsFor(db, me.id).unread : 0,
      pushPublicKey: me && C.pushState ? C.pushState(db, me.id).pushPublicKey : '',
      pushSubscribed: !!(me && C.pushState && C.pushState(db, me.id).pushSubscribed),
      contest: me ? C.contestInfo(db, me.id) : null,
      claims: me ? db.claims.filter(function (c) { return c.userId === me.id; }) : [],
      checkin: me ? C.checkinState(db, me.id) : null,
      mission: me ? C.missionState(db, me.id) : null,
      leaderboard: me ? C.leaderboard(db, me.id) : null,
      quizTier: me && C.quizState ? C.quizState(db, me.id).quizTier : null,
      quizCorrectTotal: me && C.quizState ? C.quizState(db, me.id).quizCorrectTotal : 0,
      quizNextTierAt: me && C.quizState ? C.quizState(db, me.id).quizNextTierAt : null,
      quizTierReward: me && C.quizState ? C.quizState(db, me.id).quizTierReward : null,
      quizDailyLimitForUser: me && C.quizState ? C.quizState(db, me.id).quizDailyLimitForUser : null,
      quizLeftToday: me && C.quizState ? C.quizState(db, me.id).quizLeftToday : null,
      quizDoneToday: me && C.quizState ? C.quizState(db, me.id).quizDoneToday : 0,
      admin: null
    };
    if (sessionStorage.getItem('bd_admin') === '1') {
      S.admin = {
        users: db.users.map(function (u) {
          return Object.assign(publicUser(u), {
            sameNetwork: db.referrals.some(function (r) {
              return r.referredId === u.id && r.sameNetwork;
            }),
            sameDevice: db.referrals.some(function (r) {
              return r.referredId === u.id && r.sameDevice;
            })
          });
        }).slice().reverse(),
        withdraws: db.withdraws.slice().reverse().map(function (w) {
          var u = C.findUser(db, w.userId);
          return Object.assign({}, w, { userName: u ? u.name : '', userPhone: u ? u.phone : '' });
        }),
        ledger: db.ledger.slice().reverse().slice(0, 150).map(function (l) {
          var u = C.findUser(db, l.userId);
          return Object.assign({}, l, { userName: u ? u.name : '' });
        }),
        quizQuestions: db.quizQuestions, adTasks: db.adTasks, ytTasks: db.ytTasks,
        socialTasks: db.socialTasks, videoTasks: db.videoTasks,
        visitTasks: db.visitTasks || [], articles: db.articles || [],
        searchTasks: db.searchTasks || [],
        polls: (db.polls || []).slice().reverse().map(function (poll) {
          var votes = (db.pollVotes || []).filter(function (v) {
            return v.pollId === poll.id;
          });
          return Object.assign({}, poll, {
            totalVotes: votes.length,
            counts: poll.options.map(function (opt, i) {
              return votes.filter(function (v) {
                return v.optionIndex === i;
              }).length;
            })
          });
        }),
        puzzleOverride: db.puzzleOverride || null,
        puzzleToday: C.puzzleForDate
          ? C.puzzleForDate(db, C.dhakaDate()) : null,
        giftItems: db.giftItems || [],
        giftOrders: (db.giftOrders || []).slice().reverse().map(function (o) {
          var u = C.findUser(db, o.userId);
          return Object.assign({}, o, { userName: u ? u.name : '', userPhone: u ? u.phone : '' });
        }),
        refContest: {
          current: C.refContestInfo(db, null),
          previousStandings: C.refContestStandings(db,
            C.refContestInfo(db, null).previousWeekStart, null),
          awards: (db.refContestAwards || []).slice().reverse().slice(0, 20).map(function (a) {
            var u = C.findUser(db, a.userId);
            return Object.assign({}, a, { userName: u ? u.name : '' });
          })
        },
        promoCodes: db.promoCodes.slice().reverse(),
        proofTasks: db.proofTasks,
        proofSubmissions: db.proofSubmissions.slice().reverse().map(function (s) {
          var u = C.findUser(db, s.userId);
          var t = db.proofTasks.find(function (x) { return x.id === s.taskId; });
          return Object.assign({}, s, { userName: u ? u.name : '', userPhone: u ? u.phone : '', taskTitle: t ? t.title : '', reward: t ? t.reward : 0 });
        }),
        planOrders: db.planOrders.slice().reverse().map(function (o) {
          var u = C.findUser(db, o.userId);
          return Object.assign({}, o, { userName: u ? u.name : '', userPhone: u ? u.phone : '' });
        }),
        tickets: db.supportTickets.slice().reverse().map(function (t) {
          var u = C.findUser(db, t.userId);
          return Object.assign({}, t, { userName: u ? u.name : '', userPhone: u ? u.phone : '' });
        }),
        luckyDraw: {
          current: C.luckyDrawInfo(db, null),
          draws: db.luckyDraws.slice().reverse().slice(0, 20).map(function (d) {
            var u = C.findUser(db, d.userId);
            return Object.assign({}, d, { userName: u ? u.name : '' });
          })
        },
        pushSubscriberCount: (db.pushSubscriptions || []).length,
        pushQueue: (db.pushQueue || []).slice().reverse().slice(0, 20),
        report7: C.report7(db),
        notifications: db.notifications.slice().reverse().slice(0, 50).map(function (n) {
          var u = n.userId ? C.findUser(db, n.userId) : null;
          return Object.assign({}, n, { userName: u ? u.name : 'All users' });
        }),
        contest: {
          current: C.contestInfo(db, null),
          previousStandings: C.contestStandings(db,
            C.contestInfo(db, null).previousWeekStart, null),
          awards: db.contestAwards.slice().reverse().slice(0, 20).map(function (a) {
            var u = C.findUser(db, a.userId);
            return Object.assign({}, a, { userName: u ? u.name : '' });
          })
        },
        stats: C.stats(db)
      };
    }
  }

  /* ---------------- Supabase ---------------- */
  function sbSession() {
    try { return JSON.parse(localStorage.getItem(SB_SESSION_KEY) || 'null'); } catch (e) { return null; }
  }
  function sbHeaders(withAuth) {
    var h = { 'apikey': CFG.SUPABASE_ANON_KEY, 'Content-Type': 'application/json' };
    var s = sbSession();
    h['Authorization'] = 'Bearer ' + ((withAuth && s && s.access_token) || CFG.SUPABASE_ANON_KEY);
    return h;
  }
  var sbRefreshing = null;
  function sbRefreshSession() {
    var sess = sbSession();
    if (!sess || !sess.refresh_token) {
      return Promise.reject(new Error('Session expired. Please log in again.'));
    }
    if (sbRefreshing) return sbRefreshing;
    sbRefreshing = fetch(CFG.SUPABASE_URL.replace(/\/$/, '') +
      '/auth/v1/token?grant_type=refresh_token', {
      method: 'POST',
      headers: { 'apikey': CFG.SUPABASE_ANON_KEY,
        'Content-Type': 'application/json' },
      body: JSON.stringify({ refresh_token: sess.refresh_token })
    }).then(function (res) {
      return res.text().then(function (text) {
        var data = null;
        try { data = text ? JSON.parse(text) : null; } catch (e) { /* keep null */ }
        if (!res.ok || !data || !data.access_token) {
          localStorage.removeItem(SB_SESSION_KEY);
          throw new Error('Session expired. Please log in again.');
        }
        localStorage.setItem(SB_SESSION_KEY, JSON.stringify(data));
        return data;
      });
    }).then(function (d) { sbRefreshing = null; return d; },
      function (e) { sbRefreshing = null; throw e; });
    return sbRefreshing;
  }
  function sbFetch(path, options, retried) {
    var sess = sbSession();
    if (!retried && sess && sess.refresh_token && sess.expires_at &&
        path.indexOf('/auth/v1/') !== 0 &&
        sess.expires_at * 1000 - Date.now() < 60000) {
      return sbRefreshSession().then(function () {
        return sbFetch(path,
          Object.assign({}, options, { headers: sbHeaders(true) }), true);
      });
    }
    return fetch(CFG.SUPABASE_URL.replace(/\/$/, '') + path, options)
      .then(function (res) {
      return res.text().then(function (text) {
        var data = null;
        try { data = text ? JSON.parse(text) : null; } catch (e) { /* keep null */ }
        if (!res.ok) {
          if (res.status === 401 && !retried && sbSession() &&
              path.indexOf('/auth/v1/') !== 0) {
            return sbRefreshSession().then(function () {
              return sbFetch(path,
                Object.assign({}, options, { headers: sbHeaders(true) }), true);
            });
          }
          var msg = (data && (data.message || data.msg ||
            data.error_description || data.hint)) ||
            ('Server error (' + res.status + ')');
          var err = new Error(msg); err.status = res.status;
          throw err;
        }
        return data;
      });
    });
  }
  function sbRpc(name, args) {
    return sbFetch('/rest/v1/rpc/' + name, {
      method: 'POST', headers: sbHeaders(true), body: JSON.stringify(args || {})
    });
  }
  function emptyState() {
    return { user: null, settings: C.defaultSettings(), quizQuestions: [], adTasks: [], ytTasks: [],
      socialTasks: [], videoTasks: [], proofTasks: [], proofSubmissions: [],
      visitTasks: [], articles: [], giftItems: [], giftOrders: [],
      searchTasks: [], polls: [], puzzle: null,
      welcome: null, birthday: null, refContest: null,
      ledger: [], withdraws: [], referrals: [], claims: [],
      commissionTotal: 0, commission2Total: 0, tickets: [], luckyDraw: null,
      minWithdrawForUser: null, maxWithdrawForUser: null, hasWithdrawnBefore: false, planInfo: null,
      withdrawUnlockAt: null, withdrawLocked: false, referralWithdrawUsed: false, withdrawTodayUsed: false,
      referralWithdrawMin: 200, packageRequiredForWithdraw: false,
      referralBalance: 0, workBalance: 0,
      planRequiredLock: false,
      effectiveDailyLimits: null, earnedToday: 0, dailyEarningCap: 0,
      hourly: null, notifications: [], unreadNotifications: 0, contest: null,
      pushPublicKey: '', pushSubscribed: false,
      checkin: null, mission: null, leaderboard: null,
      quizTier: null, quizCorrectTotal: 0, quizNextTierAt: null,
      quizLeftToday: null, quizDailyLimitForUser: null, admin: null };
  }
  function normalizeState(state) {
    var base = emptyState();
    Object.keys(base).forEach(function (k) { if (state[k] === undefined) state[k] = base[k]; });
    var defaults = C.defaultSettings();
    state.settings = state.settings || {};
    Object.keys(defaults).forEach(function (k) {
      if (state.settings[k] === undefined) state.settings[k] = defaults[k];
    });
    if (state.user && state.user.level === undefined) state.user.level = 1;
    // v69 fallbacks for an older server: referral withdraw
    // minimum 200 TK and a package (active plan) is required
    // to withdraw; expired plan = free, no benefits.
    if (state.user) {
      if (state.referralBalance === undefined ||
          state.referralBalance === null) {
        state.referralBalance = state.user.referralBalance || 0;
      }
      if (state.workBalance === undefined || state.workBalance === null) {
        state.workBalance = C.round2((state.user.balance || 0) -
          (state.referralBalance || 0));
      }
      var planCaps = { plus: ['withdrawMaxPlus', 190],
        pro: ['withdrawMaxPro', 390], premium: ['withdrawMaxPremium', 990],
        ultra: ['withdrawMaxUltra', 1990],
        proultra: ['withdrawMaxProUltra', 3990],
        proultraxd: ['withdrawMaxProUltraXd', 8500] };
      var capDef = planCaps[state.user.plan];
      var planActive = !!(capDef && state.user.planExpiresAt &&
        new Date(state.user.planExpiresAt) > new Date());
      var planAmount = planActive
        ? (Number(state.settings[capDef[0]]) > 0
            ? Number(state.settings[capDef[0]]) : capDef[1]) : 0;
      if (state.minWithdrawForUser == null) {
        state.minWithdrawForUser = planActive ? planAmount : 200;
      }
      if (state.maxWithdrawForUser === undefined ||
          state.maxWithdrawForUser === null) {
        state.maxWithdrawForUser = planAmount;
      }
      if (state.exactWithdrawAmount === undefined) {
        state.exactWithdrawAmount = planActive ? planAmount : null;
      }
      if (state.referralWithdrawMin == null) {
        state.referralWithdrawMin = 200;
      }
      if (state.packageRequiredForWithdraw === undefined) {
        state.packageRequiredForWithdraw = !planActive;
      }
      if (state.withdrawUnlockAt === undefined) {
        var waitDays = state.settings.withdrawWaitDays == null
          ? 4 : Math.max(0, Math.floor(Number(
              state.settings.withdrawWaitDays)) || 0);
        var unlockMs = 0;
        if (waitDays > 0 && state.user.createdAt) {
          unlockMs = Math.max(unlockMs,
            new Date(state.user.createdAt).getTime() +
              waitDays * 86400000);
        }
        if (state.settings.withdrawUnlockAt) {
          unlockMs = Math.max(unlockMs, new Date(
            state.settings.withdrawUnlockAt).getTime());
        }
        state.withdrawUnlockAt = unlockMs
          ? new Date(unlockMs).toISOString() : null;
        state.withdrawLocked = !!(unlockMs &&
          unlockMs > Date.now());
      }
      // v59: free earning for everyone, no plan lock.
      state.planRequiredLock = false;
    }
    if (!state.planInfo && state.user) {
      var active = state.user.plan && state.user.plan !== 'free' &&
        state.user.planExpiresAt && new Date(state.user.planExpiresAt) > new Date();
      state.planInfo = {
        plan: active ? state.user.plan : 'free',
        expiresAt: active ? state.user.planExpiresAt : null,
        pendingOrder: null, orders: []
      };
    }
    if (state.mission && state.mission.complete === undefined) {
      state.mission.complete = !!state.mission.checkinDone &&
        state.mission.quizDone >= state.mission.quizTarget &&
        state.mission.spinDone >= state.mission.spinTarget;
    }
    if (state.checkin && Array.isArray(state.checkin.recentDates) &&
        typeof state.checkin.recentDates[0] === 'string') {
      var doneSet = {};
      state.checkin.recentDates.forEach(function (d) { doneSet[d] = true; });
      var today = C.dhakaDate();
      state.checkin.recentDates = [];
      for (var i = 6; i >= 0; i--) {
        var d = C.dhakaDate(new Date(Date.now() - i * 86400000));
        state.checkin.recentDates.push({ date: d, isToday: d === today, done: !!doneSet[d] });
      }
    }
    return state;
  }
  function refreshSupabaseState() {
    if (!sbSession()) {
      S = emptyState();
      // Public, read-only ticker settings so the headline bar also
      // works on the login screen. Fail soft to the built-in default
      // if the v9 migration has not been applied yet.
      return sbRpc('bd_public_ticker', {}).then(function (ticker) {
        dbConnected = true;
        if (/^Could not connect to the database/.test(authError)) authError = '';
        if (ticker && typeof ticker === 'object') {
          if (ticker.tickerEnabled !== undefined) {
            S.settings.tickerEnabled = ticker.tickerEnabled;
          }
          if (ticker.tickerText !== undefined) {
            S.settings.tickerText = ticker.tickerText;
          }
          if (ticker.tickerSpeed !== undefined) {
            S.settings.tickerSpeed = ticker.tickerSpeed;
          }
          if (ticker.otpEnabled !== undefined) {
            S.settings.otpEnabled = ticker.otpEnabled;
          }
        }
      }).catch(function (err) {
        // Truly disconnected: pill and banner must agree.
        dbConnected = false;
        authError = 'Could not connect to the database: ' +
          (err && err.message ? err.message : 'network error');
      });
    }
    var loadState = function () {
      return sbRpc('bd_my_state', {}).then(function (state) {
        dbConnected = true;
        if (/^Could not connect to the database/.test(authError)) authError = '';
        S = normalizeState(state);
      });
    };
    return loadState().then(function () {
      // Auto-grant birthday bonus on first state load. The server checks
      // eligibility again; attempts are capped once per user/day so
      // a server error can never cause a refresh loop.
      if (!S.user) return null;
      var today = C.dhakaDate();
      var jobs = [];
      if (S.birthday && S.birthday.isBirthday &&
          !S.birthday.grantedThisYear) {
        var bKey = S.user.id + ':birthday:' + today;
        if (!autoGrantAttempts[bKey]) {
          autoGrantAttempts[bKey] = true;
          jobs.push(sbRpc('bd_claim_birthday', {}).catch(function () { return null; }));
        }
      }
      if (!jobs.length) return null;
      return Promise.all(jobs).then(loadState);
    }).then(function () {
      if (S.user && S.user.isAdmin && location.hash.indexOf('#admin') === 0) {
        return sbRpc('bd_admin_state', {}).then(function (admin) { S.admin = admin; });
      }
    }).catch(function (err) {
      if (err.status === 401 ||
          /JWT|token|401|Session expired/i.test(err.message)) {
        // Session loss is not a database outage: the server answered,
        // so clear any stale DB banner instead of contradicting the pill.
        localStorage.removeItem(SB_SESSION_KEY);
        S = emptyState();
        dbConnected = true;
        authError = ''; authNotice = '';
      } else {
        dbConnected = false;
      }
      throw err;
    });
  }
  function refresh() {
    if (SUPABASE_MODE) return refreshSupabaseState();
    buildLocalState();
    return Promise.resolve();
  }
  function refreshAndRender() {
    return refresh().then(function () { render(); syncPushSubscription(); syncFcmToken(); })
      .catch(function (err) {
        if (SUPABASE_MODE && !(S && S.user)) {
          // Banner only when truly disconnected; never beside a
          // "Database connected" pill.
          authError = dbConnected === false
            ? 'Could not connect to the database: ' + err.message : '';
        }
        toast(err.message); render();
      });
  }

  /* ---------------- shared view bits ---------------- */
  function claimsToday(kind) {
    var today = C.dhakaDate();
    return (S.claims || []).filter(function (c) { return c.kind === kind && c.dateDhaka === today; });
  }
  function referLink() {
    var code = encodeURIComponent(S.user.referralCode);
    var fallback = String(CFG.siteUrl || 'https://amar-jersey.com').replace(/\/+$/, '');
    // On the real website share that origin with a clean root link.
    // Inside the APK the page is file:///android_asset/... and on
    // localhost the address is useless to friends, so share the
    // public site address from config.js instead.
    var host = String(location.hostname || '');
    var isLocal = !host || host === 'localhost' || host === '127.0.0.1' ||
      /^(192\.168\.|10\.|172\.(1[6-9]|2[0-9]|3[01])\.)/.test(host);
    if (location.protocol === 'https:' && !isLocal && location.origin && location.origin !== 'null') {
      return location.origin + '/?ref=' + code;
    }
    return fallback + '/?ref=' + code;
  }
  function telegramLink() {
    // Admin support link wins; otherwise the main channel link, so the
    // Telegram button is always visible beyond the join gate.
    return String((S && S.settings && S.settings.supportTelegram) || '').trim() ||
      String((S && S.settings && S.settings.telegramUrl) || '').trim() ||
      'https://t.me/onlineincomefreetipsall';
  }
  function telegramHandle() {
    var m = telegramLink().match(/t\.me\/([A-Za-z0-9_]+)/);
    return m ? '@' + m[1] : '@onlineincomefreetipsall';
  }
  function isInApk() { return /BDIncomeApp\//.test(navigator.userAgent || '') || location.protocol === 'file:'; }
  function apkUpgradeBlocked() {
    return !!(C.apkNeedsUpgrade && C.apkNeedsUpgrade(navigator.userAgent || ''));
  }
  function upgradeView() {
    return '<div class="card" style="text-align:center;padding:32px 20px">' +
      '<img src="logo-192.png" alt="BD INCOME" style="width:96px;height:96px;border-radius:24px">' +
      '<h2 lang="bn">নতুন অ্যাপ download করুন</h2>' +
      '<p lang="bn">পুরনো অ্যাপ আর চলবে না। নতুন অ্যাপ download করে install করুন।</p>' +
      '<a class="btn block" href="BD-INCOME.apk" download="BD-INCOME.apk" lang="bn">নতুন অ্যাপ download করুন</a></div>';
  }
  function isAndroidBrowser() {
    return /Android/i.test(navigator.userAgent || '') && !isInApk();
  }
  function cleanRefCode(v) {
    return String(v || '').replace(/[^A-Za-z0-9]/g, '').toUpperCase().slice(0, 20);
  }
  function storedRefCode() {
    var fromUrl = cleanRefCode(new URLSearchParams(location.search).get('ref'));
    if (fromUrl) {
      try { localStorage.setItem('bd_income_ref', fromUrl); } catch (e) { /* ignore */ }
      return fromUrl;
    }
    try { return cleanRefCode(localStorage.getItem('bd_income_ref')); }
    catch (e) { return ''; }
  }
  function showRefLanding() {
    return !refLandingDismissed && !(S && S.user) && isAndroidBrowser() &&
      !!cleanRefCode(new URLSearchParams(location.search).get('ref'));
  }
  function maybeAutoDownloadApk() {
    // Referral link opened on Android: try to start the APK download
    // once. Browsers may block automatic downloads, so the landing
    // page always keeps a big manual Download button as well.
    if (refAutoDownloadTried || !showRefLanding()) return;
    var code = storedRefCode();
    try {
      if (sessionStorage.getItem('bd_apk_auto_' + code)) return;
      sessionStorage.setItem('bd_apk_auto_' + code, '1');
    } catch (e) { /* ignore */ }
    refAutoDownloadTried = true;
    setTimeout(function () {
      var a = document.createElement('a');
      a.href = 'BD-INCOME.apk';
      a.setAttribute('download', 'BD-INCOME.apk');
      a.style.display = 'none';
      document.body.appendChild(a);
      a.click();
      setTimeout(function () { a.remove(); }, 1000);
    }, 900);
  }
  function telegramCard() {
    var tg = telegramLink();
    if (!tg) return '';
    return '<div class="card telegram-card"><img class="card-logo-badge" src="logo-192.png" alt="">' +
      '<div class="row"><span class="ic telegram-ic">' + ICONS.telegram + '</span>' +
      '<div class="grow"><h3 style="margin:0">Join our Telegram channel</h3>' +
      '<div class="telegram-handle">' + esc(telegramHandle()) + '</div>' +
      '<div class="small">New tasks, updates and payment news — join now so you never miss an earning chance.</div></div>' +
      '<a class="btn gold telegram-join" href="' + esc(tg) + '" target="_blank" rel="noopener">' +
      ICONS.telegram + ' Join Telegram</a></div></div>';
  }

  /* ---------------- Web Push notifications (v8) ----------------
     Works for PWA-installed / site users on Android Chrome after
     they tap Enable. Inside the WebView APK there is no PushManager
     (APK push needs Firebase FCM), so the card explains that.
     No VAPID public key configured = feature hidden. */
  function pushPublicKey() {
    return String((S && S.pushPublicKey) || CFG.vapidPublicKey || '').trim();
  }
  function pushSupported() {
    return 'serviceWorker' in navigator && 'PushManager' in window &&
      'Notification' in window && location.protocol === 'https:';
  }
  function urlBase64ToUint8Array(base64String) {
    var padding = '='.repeat((4 - base64String.length % 4) % 4);
    var base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
    var raw = window.atob(base64);
    var out = new Uint8Array(raw.length);
    for (var i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
    return out;
  }
  function savePushSubscription(sub) {
    var json = sub.toJSON ? sub.toJSON() : sub;
    var keys = json.keys || {};
    if (SUPABASE_MODE) {
      return sbRpc('bd_save_push_subscription', {
        p_endpoint: json.endpoint, p_p256dh: keys.p256dh, p_auth: keys.auth
      });
    }
    var res = C.savePushSubscription(db, S.user.id, {
      endpoint: json.endpoint, p256dh: keys.p256dh, auth: keys.auth
    });
    if (res && res.ok === false) throw new Error(res.error);
    saveLocalDb();
    return Promise.resolve(res);
  }
  function enablePush() {
    if (!pushSupported()) { toast('Push is not supported in this browser.'); return; }
    Notification.requestPermission().then(function (perm) {
      if (perm !== 'granted') { toast('Notification permission was not given.'); render(); return null; }
      return navigator.serviceWorker.ready.then(function (reg) {
        return reg.pushManager.getSubscription().then(function (existing) {
          var want = urlBase64ToUint8Array(pushPublicKey());
          var have = existing && existing.options &&
            existing.options.applicationServerKey;
          var same = have && have.byteLength === want.byteLength &&
            new Uint8Array(have).every(function (b, i) {
              return b === want[i];
            });
          if (existing && same) return existing;
          var sub = function () {
            return reg.pushManager.subscribe({
              userVisibleOnly: true, applicationServerKey: want });
          };
          return existing ? existing.unsubscribe().then(sub) : sub();
        });
      }).then(function (sub) {
        return savePushSubscription(sub).then(function () {
          S.pushSubscribed = true;
          toast('Push notifications enabled.');
          render();
        });
      });
    }).catch(function (e) { toast(e.message || 'Could not enable notifications.'); });
  }
  function disablePush() {
    if (!pushSupported()) { S.pushSubscribed = false; render(); return; }
    navigator.serviceWorker.ready.then(function (reg) {
      return reg.pushManager.getSubscription();
    }).then(function (sub) {
      var endpoint = sub ? sub.endpoint : '';
      var done = function () {
        if (SUPABASE_MODE) {
          return sbRpc('bd_delete_push_subscription', { p_endpoint: endpoint });
        }
        C.deletePushSubscription(db, S.user.id, endpoint);
        saveLocalDb();
        return Promise.resolve();
      };
      return (sub ? sub.unsubscribe() : Promise.resolve(true)).then(done);
    }).then(function () {
      S.pushSubscribed = false;
      toast('Push notifications turned off.');
      render();
    }).catch(function (e) { toast(e.message || 'Could not turn off notifications.'); });
  }
  var pushSyncedFor = null;
  function syncPushSubscription() {
    // If this browser already has a subscription (e.g. after login
    // on a shared phone), attach it to the current account.
    if (!S.user || !pushPublicKey() || !pushSupported()) return;
    if (Notification.permission !== 'granted') return;
    if (pushSyncedFor === S.user.id) return;
    var uid = S.user.id;
    navigator.serviceWorker.ready.then(function (reg) {
      return reg.pushManager.getSubscription();
    }).then(function (sub) {
      if (!sub) { pushSyncedFor = uid; return null; }
      return savePushSubscription(sub).then(function () {
        pushSyncedFor = uid;
        if (!S.pushSubscribed) { S.pushSubscribed = true; render(); }
      });
    }).catch(function () { /* retry on next refresh */ });
  }
  /* ---------- FCM token (Android APK) ----------
     The native shell exposes BDIncomeNative.getFcmToken() and fires
     a 'bd-fcm-token' window event; register the token against the
     signed-in account so admin broadcasts reach this phone. */
  var fcmSyncedKey = null;
  function nativeFcmToken() {
    try {
      if (window.BDIncomeNative && window.BDIncomeNative.getFcmToken) {
        return String(window.BDIncomeNative.getFcmToken() || '');
      }
    } catch (e) { /* bridge unavailable */ }
    return String(window.__bdFcmToken || '');
  }
  function syncFcmToken() {
    if (!S.user || !isInApk()) return;
    var token = nativeFcmToken();
    if (!token) return;
    var key = S.user.id + ':' + token;
    if (fcmSyncedKey === key) return;
    var uid = S.user.id;
    var done = function () {
      fcmSyncedKey = key;
      if (!S.pushSubscribed) { S.pushSubscribed = true; render(); }
    };
    if (SUPABASE_MODE) {
      sbRpc('bd_save_fcm_token', { p_token: token })
        .then(done).catch(function () { /* retry next refresh */ });
    } else {
      var res = C.saveFcmToken(db, uid, token);
      if (res && res.ok !== false) { saveLocalDb(); done(); }
    }
  }
  window.addEventListener('bd-fcm-token', function () { syncFcmToken(); });
  function apkDownloadCard() {
    if (isInApk()) {
      var site = String(CFG.siteUrl || 'https://amar-jersey.com').replace(/\/+$/, '');
      return '<div class="card apk-card"><div class="row"><span class="ic gold-bg">' + ICONS.phone + '</span>' +
        '<div class="grow"><h3 style="margin:0">BD INCOME app</h3>' +
        '<div class="small muted">You are already using the app. Send friends the site link: ' + esc(site) + '</div></div>' +
        '<button class="btn plain small-btn" data-action="copy" data-text="' + esc(site) + '">' +
        ICONS.copy + ' Copy link</button></div></div>';
    }
    return '<div class="card apk-card"><div class="row"><span class="ic gold-bg">' + ICONS.phone + '</span>' +
      '<div class="grow"><h3 style="margin:0">BD INCOME Android app</h3>' +
      '<div class="small muted">Version 1.3.1 • About 3.2 MB • Auto-updates</div></div>' +
      '<a class="btn gold" href="BD-INCOME.apk" download>' + ICONS.download + ' Download APK</a>' +
      '</div></div>';
  }
  function modePill() {
    if (!SUPABASE_MODE) {
      return '<span class="mode-pill local" title="Data stays in this browser">Local preview mode</span>';
    }
    if (dbConnected === true) return '<span class="mode-pill">Database connected</span>';
    if (dbConnected === false) return '<span class="mode-pill offline">Database offline</span>';
    return '<span class="mode-pill local">Connecting…</span>';
  }
  function tickerHtml() {
    var settings = (S && S.settings) || {};
    var enabled = settings.tickerEnabled === undefined ||
      settings.tickerEnabled === true || settings.tickerEnabled === 1 ||
      settings.tickerEnabled === '1' || settings.tickerEnabled === 'true';
    var text = String(settings.tickerText == null ? '' : settings.tickerText)
      .replace(/\s+/g, ' ').trim().slice(0, 300);
    if (!enabled || !text) return '';
    var speed = Math.floor(Number(settings.tickerSpeed));
    if (isNaN(speed)) speed = 24;
    speed = Math.min(120, Math.max(8, speed));
    // Repeat short headlines inside each half so the loop has no
    // empty gap on wide screens; two identical halves make the
    // -50% marquee loop seamless.
    var repeats = Math.max(1, Math.ceil(140 / Math.max(1, text.length)));
    var half = '';
    for (var i = 0; i < repeats; i++) {
      half += '<span class="ticker-item">' + esc(text) + '</span>';
    }
    return '<div class="ticker-bar" role="region" aria-label="Updates">' +
      '<span class="ticker-label">UPDATE</span>' +
      '<div class="ticker-viewport" tabindex="0" aria-label="' + esc(text) + '">' +
      '<div class="ticker-track" style="animation-duration:' +
        (speed * repeats) + 's">' +
      '<div class="ticker-half">' + half + '</div>' +
      '<div class="ticker-half" aria-hidden="true">' + half + '</div>' +
      '</div></div></div>';
  }
  var lastTopbarKey = null;
  function renderTopbar() {
    var isAdmin = location.hash.indexOf('#admin') === 0;
    var topKey = [isAdmin, currentTheme(), S && S.user ? S.user.id : '',
      S && S.user ? S.user.balance : '', S ? S.unreadNotifications : '', dbConnected,
      S && S.user && currentPlan() ? currentPlan().plan : '',
      tickerHtml()].join('|');
    if (topKey === lastTopbarKey && $('#topbar').innerHTML) return;
    lastTopbarKey = topKey;
    $('#topbar').innerHTML =
      '<div class="topbar-inner' + (isAdmin ? ' admin-topbar' : '') + '">' +
        '<a class="brand" href="#" data-action="go" data-view="home">' +
          '<img src="logo-192.png" alt="BD INCOME logo">' +
          '<span><span class="brand-name">BD <b>INCOME</b></span><br>' +
          '<span class="brand-sub">' + (isAdmin ? 'Admin panel' : 'Quiz • Tasks • Refer') + '</span></span>' +
        '</a><div class="topbar-spacer"></div>' +
        '<button class="theme-btn" data-action="theme-toggle" aria-label="Toggle dark mode" title="Dark mode">' +
          (currentTheme() === 'dark' ? ICONS.sun : ICONS.moon) + '</button>' +
        (S && S.user && !isAdmin
          ? '<button class="bell-btn" data-action="go" data-view="notifications" aria-label="Notifications">' +
            ICONS.bell +
            (S.unreadNotifications > 0
              ? '<span class="bell-badge">' + (S.unreadNotifications > 99 ? '99+' : S.unreadNotifications) + '</span>' : '') +
            '</button>' : '') + modePill() +
        (S && S.user && S.user.telegramJoined && !isAdmin && currentPlan()
          ? '<span class="header-plan-badge">' + planChip(currentPlan().plan) + '</span>' : '') +
        (S && S.user && S.user.telegramJoined && !isAdmin
          ? '<span class="balance-pill ' + planThemeClass(currentPlan() && currentPlan().plan) +
            '">' + ICONS.wallet + money(S.user.balance) + '</span>' : '') +
      '</div>' + (isAdmin ? '' : tickerHtml());
  }
  function renderBottomNav() {
    var nav = $('#bottomNav');
    var show = S && S.user && S.user.telegramJoined && location.hash.indexOf('#admin') !== 0;
    nav.hidden = !show;
    if (!show) return;
    var items = [
      ['home', 'Home', ICONS.home], ['earn', 'Earn', ICONS.earn],
      ['wallet', 'Wallet', ICONS.wallet], ['refer', 'Refer', ICONS.refer],
      ['profile', 'Profile', ICONS.profile]
    ];
    nav.innerHTML = '<div class="bottom-nav-inner">' + items.map(function (it) {
      return '<button data-action="go" data-view="' + it[0] + '" class="' + (view === it[0] ? 'active' : '') + '">' +
        it[2] + it[1] + '</button>';
    }).join('') + '</div>';
  }

  /* ---------------- forgot password (email OTP) ---------------- */
  // Supabase mode: the send-otp Edge Function emails the code
  // via Resend and verifies it server-side. It only works after
  // the owner sets the Resend key (README-BN.md) and turns
  // otpEnabled on in Admin -> Settings.
  function sendOtpRequest(payload) {
    return fetch(CFG.SUPABASE_URL.replace(/\/$/, '') +
      '/functions/v1/send-otp', {
      method: 'POST',
      headers: { 'apikey': CFG.SUPABASE_ANON_KEY,
        'Authorization': 'Bearer ' + CFG.SUPABASE_ANON_KEY,
        'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    }).then(function (res) {
      return res.text().then(function (text) {
        var data = null;
        try { data = text ? JSON.parse(text) : null; } catch (e) { /* keep null */ }
        if (!res.ok) {
          throw new Error((data && data.error) ||
            'Password reset is not available yet. Please contact support.');
        }
        return data;
      });
    });
  }
  function requestForgotCode(email) {
    forgotEmail = email;
    if (SUPABASE_MODE) {
      return sendOtpRequest({ action: 'request', email: email })
        .then(function () {
          forgotStep = 'code'; authError = '';
          authNotice = 'If this email has an account, a 6-digit code has been sent.';
          render();
        });
    }
    var res = C.requestPasswordOtp(db, email);
    if (!res.ok) return Promise.reject(new Error(res.error));
    saveLocalDb();
    forgotStep = 'code'; authError = '';
    authNotice = 'Local preview only — your test code is ' +
      (res.code || '(no account with this email)') + '.';
    render();
    return Promise.resolve();
  }

  // v41: new accounts verify their email with a 6-digit code
  // before the account is created. Supabase mode needs
  // otpEnabled on (same Resend setup as forgot password);
  // with it off, registration keeps the old direct flow.
  function signupOtpOn() {
    return !SUPABASE_MODE || !!S.settings.otpEnabled;
  }
  function requestSignupCode(input) {
    if (C.isDisposableEmail(input.email)) {
      return Promise.reject(new Error(C.DISPOSABLE_EMAIL_ERROR));
    }
    pendingRegister = input;
    if (SUPABASE_MODE) {
      return sendOtpRequest({ action: 'signup_request',
        name: input.name, phone: input.phone, email: input.email,
        referralCode: input.referralCode })
        .then(function () {
          registerStep = 'code'; authError = '';
          authNotice = 'We sent a 6-digit code to ' + input.email + '.';
          render();
        });
    }
    var res = C.requestSignupOtp(db, input.email, input.phone);
    if (!res.ok) return Promise.reject(new Error(res.error));
    saveLocalDb();
    registerStep = 'code'; authError = '';
    authNotice = 'Local preview only — your test code is ' +
      res.code + '.';
    render();
    return Promise.resolve();
  }

  /* ---------------- auth view ---------------- */
  function refLandingView(code) {
    return '<div class="auth-wrap"><div class="card center ref-landing">' +
      '<img class="auth-logo" src="logo-512.png" alt="BD INCOME logo">' +
      '<h1 class="auth-title">BD <b>INCOME</b></h1>' +
      '<p class="auth-sub">Your friend invited you to earn with BD INCOME.</p>' +
      '<p class="small muted" style="margin:0">Your referral code</p>' +
      '<div class="refer-code ref-landing-code">' + esc(code) + '</div>' +
      '<p><button class="btn plain small-btn" data-action="copy" data-text="' + esc(code) + '">' +
      ICONS.copy + ' Copy code</button></p>' +
      '<p class="small muted">The app download should start automatically. ' +
      'If it does not, tap the button below. After installing, create your account ' +
      'and paste this code in the Referral code box.</p>' +
      '<p><a class="btn gold block ref-download" data-action="ref-download" data-text="' + esc(code) + '" href="BD-INCOME.apk" download>' +
      ICONS.download + ' Download BD INCOME App</a></p>' +
      '<button class="btn block" data-action="ref-continue">Continue on website</button>' +
      '</div></div>';
  }
  function authView() {
    var ref = storedRefCode();
    if (showRefLanding()) return refLandingView(ref);
    var html = '<div class="auth-wrap">' +
      '<img class="auth-logo" src="logo-512.png" alt="BD INCOME logo">' +
      '<h1 class="auth-title">BD <b>INCOME</b></h1>' +
      '<p class="auth-sub">Play quizzes, watch ads, finish tasks —<br>Refer and get ' + money(S.settings.referralBonus) + ' bonus</p>' +
      (authError ? '<div class="error-box">' + esc(authError) + '</div>' : '') +
      (authNotice ? '<div class="success-box">' + esc(authNotice) + '</div>' : '') +
      '<div class="card"><div class="tabs">' +
        '<button data-action="auth-tab" data-tab="login" class="' + (authTab === 'login' ? 'active' : '') + '">Login</button>' +
        '<button data-action="auth-tab" data-tab="register" class="' + (authTab === 'register' ? 'active' : '') + '">New account</button>' +
      '</div>';
    if (authTab === 'forgot') {
      var otpOn = !SUPABASE_MODE || !!S.settings.otpEnabled;
      html += '<h3 style="margin:0 0 8px">Forgot password</h3>';
      if (!otpOn) {
        html += '<p class="muted small">Password reset by email code ' +
          'is not available yet. Please open a support ticket or ' +
          'contact the admin to reset your password.</p>' +
          '<button class="btn plain block" data-action="auth-tab" ' +
          'data-tab="login">Back to login</button>';
      } else if (forgotStep === 'code') {
        html += '<p class="muted small">We sent a 6-digit code to ' +
          '<b>' + esc(forgotEmail) + '</b>. It works for 10 minutes.</p>' +
          '<form data-form="forgot-reset">' +
          '<label class="field">Email<input type="email" name="email" required autocomplete="email" value="' +
          esc(forgotEmail) + '"></label>' +
          '<label class="field">6-digit code<input type="text" name="code" required inputmode="numeric" maxlength="6" autocomplete="one-time-code" placeholder="123456"></label>' +
          '<label class="field">New password <span class="hint">(at least 6 characters)</span>' +
          '<input type="password" name="password" required minlength="6" autocomplete="new-password" placeholder="••••••••"></label>' +
          '<button class="btn block" type="submit">Set new password</button></form>' +
          '<p class="small muted center mt">No code? ' +
          '<button type="button" class="btn plain small-btn" data-action="forgot-again">Send a new code</button></p>';
      } else {
        html += '<p class="muted small">Enter your account email. ' +
          'We will send a 6-digit code to set a new password.</p>' +
          '<form data-form="forgot-request">' +
          '<label class="field">Email<input type="email" name="email" required autocomplete="email" placeholder="you@example.com" value="' +
          esc(forgotEmail) + '"></label>' +
          '<button class="btn block" type="submit">Send code</button></form>' +
          '<p class="small muted center mt">' +
          '<button type="button" class="btn plain small-btn" data-action="auth-tab" data-tab="login">Back to login</button></p>';
      }
    } else if (authTab === 'login') {
      html += '<form data-form="login">' +
        '<label class="field">Email or mobile number<input type="text" name="emailOrPhone" required autocomplete="username" placeholder="you@example.com"></label>' +
        '<label class="field">Password<input type="password" name="password" required autocomplete="current-password" placeholder="••••••••"></label>' +
        '<button class="btn block" type="submit">Log in</button></form>' +
        '<p class="small center mt"><button type="button" class="btn plain small-btn" data-action="auth-tab" data-tab="forgot">Forgot password?</button></p>' +
        '<p class="small muted center mt">No account? Create one from “New account” above.</p>';
    } else if (registerStep === 'code' && pendingRegister) {
      html += '<h3 style="margin:0 0 8px">Verify your email</h3>' +
        '<p class="muted small">We sent a 6-digit code to ' +
        '<b>' + esc(pendingRegister.email) + '</b>. ' +
        'It works for 10 minutes.</p>' +
        '<form data-form="register-verify">' +
        '<label class="field">6-digit code<input type="text" name="code" required inputmode="numeric" maxlength="6" autocomplete="one-time-code" placeholder="123456"></label>' +
        '<button class="btn block" type="submit">Verify and create account</button></form>' +
        '<p class="small muted center mt">No code? ' +
        '<button type="button" class="btn plain small-btn" data-action="signup-again">Send a new code</button></p>' +
        '<p class="small muted center mt">' +
        '<button type="button" class="btn plain small-btn" data-action="signup-back">Back to the form</button></p>';
    } else {
      html += '<form data-form="register">' +
        '<label class="field">Your name<input type="text" name="name" required autocomplete="name" placeholder="e.g. Md. Rahim Uddin"></label>' +
        '<label class="field">Mobile number<input type="tel" name="phone" required autocomplete="tel" placeholder="01XXXXXXXXX" maxlength="11"></label>' +
        '<label class="field">Email<input type="email" name="email" required autocomplete="email" placeholder="you@example.com"></label>' +
        '<label class="field">Password <span class="hint">(at least 6 characters)</span><input type="password" name="password" required minlength="6" autocomplete="new-password" placeholder="••••••••"></label>' +
        '<label class="field ref-field">Referral code <span class="hint">' +
          (isInApk() ? '(paste the code from your friend\'s link)' : '(enter if you have one, otherwise leave blank)') +
          '</span><input type="text" name="referralCode" value="' + esc(ref) +
          '" placeholder="Paste referral code here" autocomplete="off" style="text-transform:uppercase"></label>' +
        '<p style="margin:-6px 0 10px"><button type="button" class="btn plain small-btn" data-action="paste-ref">' + ICONS.copy + ' Paste referral code</button></p>' +
        '<button class="btn block" type="submit">' +
        (signupOtpOn() ? 'Send verification code' : 'Create account') +
        '</button></form>';
    }
    html += '</div><p class="small muted center">Joining the Telegram channel after registration is mandatory.</p>' +
      apkDownloadCard() + '</div>';
    return html;
  }

  function telegramGateView() {
    var tgMax = S.settings.telegramBonusMax == null
      ? 10 : S.settings.telegramBonusMax;
    var tgMin = S.settings.telegramBonusMin == null
      ? 7 : S.settings.telegramBonusMin;
    return '<div class="auth-wrap"><div class="card center" style="position:relative">' +
      '<img class="card-logo-badge" src="logo-192.png" alt="">' +
      '<img class="auth-logo" src="logo-512.png" alt="BD INCOME logo">' +
      '<h2>Join Telegram with ' + money(tgMax) + '</h2>' +
      '<p class="muted">Join our Telegram channel and get a ' +
      money(tgMin) + '–' + money(tgMax) + ' join bonus. ' +
      'Your balance and wallet will show after you join. ' +
      'All updates, new tasks and payment news are posted there.</p>' +
      '<p class="telegram-handle center">' + esc(telegramHandle()) + '</p>' +
      '<p><a class="btn gold block" href="' + esc(S.settings.telegramUrl) + '" target="_blank" rel="noopener">' +
        ICONS.telegram + ' Join the Telegram channel</a></p>' +
      (S.settings.telegramBotUsername && S.user.telegramVerifyCode
        ? '<p><a class="btn block" href="https://t.me/' + esc(S.settings.telegramBotUsername) +
          '?start=' + esc(S.user.telegramVerifyCode) + '" target="_blank" rel="noopener">' +
          ICONS.telegram + ' Verify with the bot</a></p>' +
          '<p class="small muted">After joining the channel, tap the bot link and verification will happen automatically.</p>'
        : '') +
      '<button class="btn block" data-action="telegram-confirm">' + ICONS.check + ' I have joined</button>' +
      '<p class="small muted mt">Join the channel, then tap the button above to get your bonus.</p>' +
      '<p><button class="btn plain small-btn" data-action="logout">Log out</button></p>' +
      '</div></div>';
  }

  /* ---------------- home ---------------- */
  function earnTile(tab, iconHtml, goldBg, title, desc, leftText) {
    var cur = currentPlan();
    return '<button class="earn-tile ' + planThemeClass(cur && cur.plan) +
      '" style="padding-right:44px" data-action="go-earn" data-tab="' + tab + '"><img class="task-logo-badge" src="logo-192.png" alt="">' +
      (cur ? '<span class="earn-plan-badge">' + planChip(cur.plan) + '</span>' : '') +
      '<span class="ic' + (goldBg ? ' gold-bg' : '') + '">' + iconHtml + '</span>' +
      '<span class="t">' + title + '</span><br><span class="d">' + desc + '</span>' +
      (leftText ? '<br><span class="left">' + leftText + '</span>' : '') + '</button>';
  }
  function levelBadge(u) {
    return '<span class="badge gold">' + ICONS.star + ' Level ' + (u.level || 1) + '</span>';
  }
  function checkinMissionCard() {
    var s = S.settings, ci = S.checkin, m = S.mission;
    if (!ci || !m) return '';
    var dayLetters = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
    var dots = ci.recentDates.map(function (d) {
      var wd = dayLetters[new Date(d.date + 'T00:00:00Z').getUTCDay()] || '·';
      return '<span class="day-dot' + (d.done ? ' done' : '') + (d.isToday ? ' today' : '') +
        '" title="' + d.date + (d.isToday ? ' (today)' : '') + '" aria-label="' + d.date +
        (d.done ? ' checked in' : ' not checked in') + (d.isToday ? ', today' : '') + '">' +
        (d.done ? '✓' : wd) + '</span>';
    }).join('');
    function missionRow(label, done, target) {
      var pct = Math.min(100, Math.round((done / Math.max(1, target)) * 100));
      return '<div class="mission-row"><div class="row"><span class="grow">' + label + '</span>' +
        '<b>' + Math.min(done, target) + '/' + target + '</b></div>' +
        '<div class="progress"><div style="width:' + pct + '%"></div></div></div>';
    }
    return '<div class="card"><div class="row"><span class="ic">' + ICONS.calendar + '</span>' +
      '<div class="grow"><h3 style="margin:0">Daily check-in</h3>' +
      '<div class="small muted">Streak <b>' + plural(ci.streak, 'day') + '</b> • Every day ' + money(s.checkinReward) +
      ', plus an extra ' + money(s.checkinStreakBonus) + ' for a 7-day streak</div></div>' +
      (ci.checkedToday ? '<span class="badge green">Done today</span>'
        : '<button class="btn gold small-btn" data-action="checkin">Check in</button>') +
      '</div><div class="day-dots">' + dots + '</div>' +
      '<hr class="sep"><div class="row"><span class="ic gold-bg">' + ICONS.target + '</span>' +
      '<div class="grow"><h3 style="margin:0">Today\'s mission</h3>' +
      '<div class="small muted">Complete every goal for an extra <b>' + money(m.bonus) + '</b></div></div>' +
      (m.claimedToday ? '<span class="badge green">Bonus claimed</span>'
        : '<button class="btn small-btn" data-action="mission-claim" ' + (m.complete ? '' : 'disabled') + '>Claim bonus</button>') +
      '</div>' +
      missionRow('Check in', m.checkinDone ? 1 : 0, 1) +
      missionRow('Answer quiz questions', m.quizDone, m.quizTarget) +
      missionRow('Spin', m.spinDone, m.spinTarget) +
      '</div>';
  }
  function contestCard() {
    var c = S.contest;
    if (!c) return '';
    var prizes = c.prizes || [100, 50, 25];
    var rows = (c.standings || []).length ? c.standings.map(function (r) {
      return '<div class="list-row"><span class="rank">' + r.rank + '</span>' +
        '<div class="grow"><div class="title">' + esc(r.name) + '</div></div>' +
        '<b>' + plural(r.points, 'point') + '</b>' +
        (r.rank <= 3 ? '<span class="badge gold">' + money(prizes[r.rank - 1]) + '</span>' : '') +
        '</div>';
    }).join('') : '<p class="muted small">No one has answered correctly this week yet — be the first!</p>';
    var prev = (c.previousWinners || []).length
      ? '<hr class="sep"><h4>Last week winners</h4>' + c.previousWinners.map(function (w) {
          return '<div class="list-row"><span class="rank">' + w.rank + '</span>' +
            '<div class="grow"><div class="title">' + esc(w.name) + '</div>' +
            '<div class="small muted">' + plural(w.points, 'point') + '</div></div>' +
            '<b>' + money(w.amount) + '</b></div>';
        }).join('')
      : '';
    return '<div class="card" style="position:relative;padding-right:44px"><img class="card-logo-badge" src="logo-192.png" alt=""><div class="row"><span class="ic gold-bg">' + ICONS.trophy + '</span>' +
      '<div class="grow"><h3 style="margin:0">Weekly quiz contest</h3>' +
      '<div class="small muted">Mon–Sun (Dhaka time) • Correct answer = ' + plural(1, 'point') + ' • ' +
      '1st ' + money(prizes[0]) + ', 2nd ' + money(prizes[1]) + ', 3rd ' + money(prizes[2]) + '</div></div></div>' +
      '<p class="small" style="margin:10px 0 4px">Your points: <b>' + (c.myPoints || 0) + '</b>' +
      (c.myRank ? ' • Rank: <b>' + c.myRank + '</b>' : '') + '</p>' + rows + prev +
      '<p class="small muted mt">On equal points, whoever reached that score first ranks higher. ' +
      'When the admin awards prizes at the end of the week, the money will be added to your balance.</p></div>';
  }
  function leaderboardCard() {
    var lb = S.leaderboard;
    if (!lb) return '';
    function rows(list, key, suffix) {
      if (!list.length) return '<p class="muted small">No one is here this week yet — be the first!</p>';
      return list.map(function (r, i) {
        return '<div class="list-row"><span class="rank">' + (i + 1) + '</span>' +
          '<div class="grow"><div class="title">' + esc(r.name) + ' ' +
          planChip(r.plan) + '</div></div>' +
          '<b>' + (key === 'amount' ? money(r.amount) : plural(r.count, suffix)) + '</b></div>';
      }).join('');
    }
    return '<div class="card"><div class="row"><span class="ic gold-bg">' + ICONS.trophy + '</span>' +
      '<div class="grow"><h3 style="margin:0">Weekly leaderboard</h3>' +
      '<div class="small muted">Monday to Sunday • Top earners count task earnings only ' +
      '(birthday and admin adjustments are not counted)</div></div></div>' +
      '<div class="lb-grid"><div><h4>Top earners</h4>' + rows(lb.earners, 'amount', '') +
      (lb.myEarnRank && lb.myEarnRank > 10 ? '<p class="small muted">Your rank: ' + lb.myEarnRank + '</p>' : '') +
      '</div><div><h4>Top referrers</h4>' + rows(lb.referrers, 'count', 'person') +
      (lb.myReferRank && lb.myReferRank > 10 ? '<p class="small muted">Your rank: ' + lb.myReferRank + '</p>' : '') +
      '</div></div></div>';
  }
  function campaignBanner() {
    var s = S.settings;
    if (!s.campaignEnabled) return '';
    return '<div class="card campaign-card"><div class="row">' +
      '<span class="ic gold-bg">' + ICONS.megaphone + '</span>' +
      '<div class="grow"><h3 style="margin:0">' +
      esc(s.campaignTitle || 'A special campaign is running!') + '</h3>' +
      '<div class="small muted">' + esc(s.campaignText || '') +
      (s.campaignText ? ' ' : '') +
      'During the campaign, every earning gets an extra <b>' +
      (s.campaignBonusPercent == null ? 0 : s.campaignBonusPercent) +
      '% bonus</b>.</div></div></div></div>';
  }
  function luckyDrawCard() {
    var d = S.luckyDraw;
    if (!d) return '';
    var prev = '';
    if (d.previousWinner) {
      prev = '<hr class="sep"><p class="small" style="margin:0">Last week winner: <b>' +
        esc(d.previousWinner.name) + '</b> — ' + money(d.previousWinner.amount) +
        ' (' + d.previousWinner.tickets + '/' + plural(d.previousWinner.totalTickets, 'ticket') + ')</p>';
    } else if (d.previousTotalTickets > 0) {
      prev = '<hr class="sep"><p class="small muted" style="margin:0">Last week draw will happen soon — ' +
        plural(d.previousParticipants, 'person') + ' took part, with ' + plural(d.previousTotalTickets, 'ticket') + ' in total.</p>';
    }
    return '<div class="card" style="position:relative;padding-right:44px"><img class="card-logo-badge" src="logo-192.png" alt=""><div class="row"><span class="ic gold-bg">' + ICONS.ticket + '</span>' +
      '<div class="grow"><h3 style="margin:0">Weekly lucky draw</h3>' +
      '<div class="small muted">Mon–Sun (Dhaka time) • Prize <b>' + money(d.prize) + '</b> (1 winner)</div></div>' +
      '<span class="badge gold">My ' + plural(d.myTickets, 'ticket') + '</span></div>' +
      '<p class="small" style="margin:10px 0 0"><b>1 ticket</b> for the daily check-in, <b>1 ticket</b> for every 5 correct quiz answers. ' +
      'This week there are <b>' + plural(d.totalTickets, 'ticket') + '</b> and <b>' + plural(d.participants, 'participant') + '</b>. ' +
      'The more tickets you have, the higher your chance of winning.</p>' + prev + '</div>';
  }
  function promoCard() {
    return '<div class="card"><div class="row"><span class="ic">' + ICONS.ticket + '</span>' +
      '<div class="grow"><h3 style="margin:0">Promo code</h3>' +
      '<div class="small muted">Enter a code to claim your bonus</div></div></div>' +
      '<form data-form="promo" class="copy-row mt">' +
      '<input type="text" name="code" required placeholder="Enter promo code" autocomplete="off">' +
      '<button class="btn" type="submit">Claim bonus</button></form></div>';
  }
  function supportCard() {
    var s = S.settings;
    var wa = String(s.supportWhatsapp || '').trim();
    var waHref = /^https?:\/\//.test(wa) ? wa : 'https://wa.me/' + wa.replace(/[^0-9]/g, '');
    return '<div class="card support-card"><img class="card-logo-badge" src="logo-192.png" alt=""><div class="row support-head"><span class="ic">' + ICONS.support + '</span>' +
      '<div class="grow"><h3 style="margin:0">Support</h3>' +
      '<div class="small muted">Tell us if you have a problem — the admin will reply.</div></div>' +
      '<div class="row support-actions">' +
      (wa ? '<a class="btn plain small-btn" href="' + esc(waHref) + '" target="_blank" rel="noopener">WhatsApp</a>' : '') +
      '<button class="btn plain small-btn" data-action="go" data-view="support">' +
      ICONS.support + ' Support ticket</button>' +
      '</div></div></div>';
  }
  var PLAN_DEFS = [
    { id: 'plus', name: 'Plus', priceKey: 'planPlusPrice', bonusKey: 'planPlusBonusPercent', capKey: 'dailyCapPlus', capDefault: 190, withdrawMaxKey: 'withdrawMaxPlus', withdrawMaxDefault: 190, quizKey: 'quizDailyPlus' },
    { id: 'pro', name: 'Pro', priceKey: 'planProPrice', bonusKey: 'planProBonusPercent', capKey: 'dailyCapPro', capDefault: 390, withdrawMaxKey: 'withdrawMaxPro', withdrawMaxDefault: 390, quizKey: 'quizDailyPro' },
    { id: 'premium', name: 'Premium', priceKey: 'planPremiumPrice', bonusKey: 'planPremiumBonusPercent', capKey: 'dailyCapPremium', capDefault: 990, withdrawMaxKey: 'withdrawMaxPremium', withdrawMaxDefault: 990, quizKey: 'quizDailyPremium' },
    { id: 'ultra', name: 'Ultra', priceKey: 'planUltraPrice', bonusKey: 'planUltraBonusPercent', capKey: 'dailyCapUltra', capDefault: 1990, withdrawMaxKey: 'withdrawMaxUltra', withdrawMaxDefault: 1990, quizKey: 'quizDailyUltra' },
    { id: 'proultra', name: 'Pro Ultra', priceKey: 'planProUltraPrice', bonusKey: 'planProUltraBonusPercent', capKey: 'dailyCapProUltra', capDefault: 3990, withdrawMaxKey: 'withdrawMaxProUltra', withdrawMaxDefault: 3990, quizKey: 'quizDailyProUltra' },
    { id: 'proultraxd', name: 'Pro Ultra XD', priceKey: 'planProUltraXdPrice', bonusKey: 'planProUltraXdBonusPercent', capKey: 'dailyCapProUltraXd', capDefault: 8500, withdrawMaxKey: 'withdrawMaxProUltraXd', withdrawMaxDefault: 8500, quizKey: 'quizDailyProUltraXd' }
  ];
  function planName(planId) {
    var d = PLAN_DEFS.find(function (x) { return x.id === planId; });
    return d ? d.name : 'Free';
  }
  function currentPlan() {
    var info = S.planInfo;
    // v69: expired plan = no benefits, even if state is stale.
    if (info && info.plan && info.plan !== 'free' &&
        (!info.expiresAt || new Date(info.expiresAt) > new Date())) {
      return info;
    }
    var u = S.user;
    if (u && u.plan && u.plan !== 'free' && u.planExpiresAt &&
        new Date(u.planExpiresAt) > new Date()) {
      return { plan: u.plan, expiresAt: u.planExpiresAt };
    }
    return null;
  }
  /* Daily task limits scale by plan withdraw maximum/100 capped
     at x3 (free x1, plus x1.5, pro and above x3, rounded up);
     settings hold the free base values. State may provide
     effectiveDailyLimits; otherwise compute from plan. */
  function planMultFor(planId) {
    var d = PLAN_DEFS.find(function (x) { return x.id === planId; });
    if (!d) return 1;
    var cap = Number(S.settings[d.withdrawMaxKey]);
    if (!(cap > 0)) cap = d.withdrawMaxDefault;
    return Math.min(3, Math.max(1, cap / 100));
  }
  function planLimitMultiplier() {
    var cur = currentPlan();
    if (C.planLimitMultiplier) return C.planLimitMultiplier(cur, S.settings);
    return planMultFor(cur && cur.plan);
  }
  function effectiveLimit(base, key) {
    var eff = S.effectiveDailyLimits;
    if (key && eff && eff[key] != null && !isNaN(Number(eff[key]))) {
      return Math.max(0, Math.floor(Number(eff[key])));
    }
    var b = Math.max(0, Math.floor(Number(base)) || 0);
    return b ? Math.ceil(b * planLimitMultiplier()) : 0;
  }
  // Plan visual identity: free green, plus silver/blue-grey, pro
  // gold, premium purple, ultra black+gold, pro ultra deep red,
  // pro ultra xd black+red/gold (see styles.css).
  function planThemeClass(planId) {
    return 'plan-theme-' + (PLAN_DEFS.some(function (d) { return d.id === planId; })
      ? planId : 'free');
  }
  function planChip(planId, suffix) {
    if (!planId || planId === 'free') return '';
    return '<span class="badge plan-chip ' + planThemeClass(planId) + '">' +
      ICONS.crown + ' ' + planName(planId) + (suffix || '') + '</span>';
  }
  function planBadge() {
    var cur = currentPlan();
    if (!cur) return '<span class="badge plan-chip plan-theme-free">Free plan</span>';
    return planChip(cur.plan, ' plan');
  }
  function planPayNumbers() {
    if (C.planPaymentNumbers) return C.planPaymentNumbers(S.settings);
    var legacy = String(S.settings.planPaymentNumber || '').trim();
    var m = S.settings.planPaymentMethod === 'Nagad' ? 'Nagad' : 'bKash';
    var out = { bKash: '', Nagad: '' }; out[m] = legacy; return out;
  }
  function currentPlanText() {
    var cur = currentPlan();
    return cur
      ? 'Current plan: ' + planName(cur.plan) +
        ' — valid until ' + fmtDate(cur.expiresAt)
      : 'Current plan: Free';
  }
  // v59: no plan-lock card; everyone earns free.
  // v42: plan offer card on Home (where the Telegram card was);
  // the Telegram card now sits where the plan-lock card was.
  function planOfferCard() {
    return '<div class="card plan-offer-card">' +
      '<img class="card-logo-badge" src="logo-192.png" alt=""><div class="row">' +
      '<span class="ic plan-ic">' + ICONS.crown + '</span>' +
      '<div class="grow"><h3 style="margin:0">Plan অফার — plan কিনে বেশি ইনকাম করো!</h3>' +
      '<div class="plan-offers">' +
      '<span class="plan-offer">১০০ টাকায় <b>১৯০ টাকা</b></span>' +
      '<span class="plan-offer">২০০ টাকায় <b>৩৯০ টাকা</b></span>' +
      '<span class="plan-offer">৫০০ টাকায় <b>৯৯০ টাকা</b></span>' +
      '</div><div class="small muted" style="margin-top:6px">মেয়াদ <b>১ মাস</b> (1 month)</div></div>' +
      '<button class="btn gold plan-offer-btn" data-action="go" data-view="plans">View plans</button>' +
      '</div></div>';
  }
  function planCard() {
    var cur = currentPlan();
    var pending = S.planInfo && S.planInfo.pendingOrder;
    var desc = cur
      ? currentPlanText() + '. You are getting an extra bonus on every earning.'
      : 'Current plan: Free. Plus to Pro Ultra — get an extra bonus on every earning with a plan.';
    return '<div class="card plan-home-card ' + planThemeClass(cur && cur.plan) +
      '" style="position:relative;padding-right:44px"><img class="card-logo-badge" src="logo-192.png" alt=""><div class="row">' +
      '<span class="ic plan-ic">' + ICONS.crown + '</span>' +
      '<div class="grow"><h3 style="margin:0">Plan ' + planBadge() + '</h3>' +
      '<div class="small muted">' + desc + '</div>' +
      (pending ? '<div class="small"><span class="badge gold">' + planName(pending.plan) +
        ' order awaiting verification</span></div>' : '') +
      '</div><button class="btn gold small-btn" data-action="go" data-view="plans">' +
      (cur ? 'View plans' : 'Get a plan') + '</button></div></div>';
  }
  // Daily earning cap for a plan id (v72 plan-wise limit,
  // shown to users; Watch Ads category stays Unlimited).
  function planDailyCap(planId) {
    var base = S.settings.dailyEarningCap == null ? 50
      : Number(S.settings.dailyEarningCap);
    if (!(base > 0)) return 0;
    var d = PLAN_DEFS.find(function (x) { return x.id === planId; });
    if (!d) return base;
    var v = Number(S.settings[d.capKey]);
    return v > 0 ? v : d.capDefault;
  }
  function planCapText(planId) {
    return 'Daily limit: <b>' + money(planDailyCap(planId)) + '</b>';
  }
  function planWithdrawMax(planId) {
    var d = PLAN_DEFS.find(function (x) { return x.id === planId; });
    if (!d) return 0;
    var v = Number(S.settings[d.withdrawMaxKey]);
    return v > 0 ? v : d.withdrawMaxDefault;
  }
  function plansView() {
    var s = S.settings;
    var cur = currentPlan();
    var pending = S.planInfo && S.planInfo.pendingOrder;
    var days = s.planDurationDays == null ? 30 : s.planDurationDays;
    var html = '<h2 style="margin:2px 2px 12px">Plans</h2>' +
      '<div class="card"><p class="muted" style="margin:0">Validity <b>1 month</b>.' +
      '<br><b>' + currentPlanText() + '</b></p>' +
      (pending ? '<p style="margin:10px 0 0"><span class="badge gold">' +
        planName(pending.plan) + ' plan order (' + money(pending.amount) +
        ') is awaiting verification — TrxID: ' + esc(pending.trxId) + '</span></p>' : '') +
      '</div><div class="plan-grid">';
    html += '<div class="card plan-card plan-theme-free' + (!cur ? ' plan-current' : '') +
      '" style="position:relative;padding-right:44px">' +
      '<img class="card-logo-badge" src="logo-192.png" alt="">' +
      '<div class="row"><span class="ic">' + ICONS.crown + '</span>' +
      '<h3 style="margin:0" class="grow">Free</h3>' +
      (!cur ? '<span class="badge green">Current plan</span>' : '') + '</div>' +
      '<div class="plan-price">' + money(0) +
      '<span class="plan-price-suffix">/forever</span></div>' +
      '<p class="small muted" style="margin:4px 0 12px">No extra bonus<br>' +
      '<b>' + plural(quizDailyLimitForPlan('free'), 'quiz') +
      '</b> a day • daily task limits <b>x1</b><br>' +
      planCapText('free') + '<br><b>Unlimited ads</b></p>' +
      '<button class="btn plain block" disabled>' +
      (!cur ? 'Current plan: Free' : 'Free plan') + '</button></div>';
    html += PLAN_DEFS.filter(function(d){return d.id!=='proultraxd';}).map(function (d) {
      var price = s[d.priceKey], bonus = s[d.bonusKey];
      var isCurrent = cur && cur.plan === d.id;
      return '<div class="card plan-card ' + planThemeClass(d.id) + (isCurrent ? ' plan-current' : '') +
        (selectedPlan === d.id ? ' plan-selected' : '') + '" style="position:relative;padding-right:44px"><img class="card-logo-badge" src="logo-192.png" alt="">' +
        '<div class="row"><span class="ic plan-ic">' + ICONS.crown + '</span>' +
        '<h3 style="margin:0" class="grow">' + d.name + '</h3>' +
        (isCurrent ? '<span class="badge green">Current plan</span>' : '') + '</div>' +
        '<div class="plan-price">' + money(price) + '<span class="plan-price-suffix">/1 month</span></div>' +
        '<p class="small muted" style="margin:4px 0 12px">Extra <b>' + bonus + '% bonus</b> on every earning<br>' +
        '<b>' + plural(quizDailyLimitForPlan(d.id), 'quiz') + '</b> a day • daily task limits <b>x' +
        planMultFor(d.id) + '</b><br>' +
        planCapText(d.id) + '<br><b>Unlimited ads — double ads income</b><br>Maximum withdraw <b>' +
        money(planWithdrawMax(d.id)) + '</b></p>' +
        '<button class="btn plan-buy-btn ' + (selectedPlan === d.id ? 'plain' : '') + ' block" data-action="plan-select" data-plan="' + d.id + '"' +
        (pending ? ' disabled' : '') + '>' +
        (isCurrent ? 'Extend ' + d.name : 'Get ' + d.name) + '</button></div>';
    }).join('') + '</div>';
    if (pending) {
      html += '<div class="card"><p class="muted" style="margin:0">Your order is being verified. ' +
        'Once approved, the plan will start and you will get a notification. Open a support ticket if there is a problem.</p></div>';
    } else if (selectedPlan) {
      var def = PLAN_DEFS.find(function (x) { return x.id === selectedPlan; });
      var payNums = planPayNumbers();
      var methods = ['bKash', 'Nagad'].filter(function (m) { return payNums[m]; });
      if (!selectedPayMethod || methods.indexOf(selectedPayMethod) === -1) {
        selectedPayMethod = methods[0] || null;
      }
      html += '<div class="card plan-pay-card ' + planThemeClass(def.id) +
        '"><h3>' + def.name + ' plan — pay with bKash or Nagad</h3>';
      if (!methods.length) {
        html += '<p class="muted">The payment number has not been set yet. ' +
          'Open a support ticket and the admin will help you buy this plan.</p>' +
          '<button class="btn plain" data-action="go" data-view="support">Open a support ticket</button>';
      } else {
        var payMethod = selectedPayMethod;
        var payNum = payNums[payMethod];
        html += '<ol class="pay-steps">' +
          '<li><b>Choose bKash or Nagad</b> below.</li>' +
          '<li><b>Send ' + money(s[def.priceKey]) + '</b> to the ' + payMethod +
          ' number shown (Send Money).</li>' +
          '<li><b>Enter your number and TrxID</b>, then submit — the plan ' +
          'starts after the admin verifies the payment.</li></ol>' +
          '<div class="pay-methods" role="radiogroup" aria-label="Payment method">' +
          ['bKash', 'Nagad'].map(function (m) {
            var num = payNums[m];
            var sel = m === payMethod;
            return '<button type="button" class="pay-method pay-method-' +
              m.toLowerCase() + (sel ? ' selected' : '') + '"' +
              (num ? ' data-action="plan-pay-method" data-method="' + m + '"'
                   : ' disabled') +
              ' role="radio" aria-checked="' + (sel ? 'true' : 'false') + '">' +
              '<span class="pay-method-name">' + m + '</span>' +
              '<span class="pay-method-sub">' +
              (num ? esc(num) : 'Not available yet') + '</span></button>';
          }).join('') + '</div>' +
          '<label class="field">' + payMethod + ' number to send ' +
          money(s[def.priceKey]) + ' to</label>' +
          '<div class="copy-row pay-copy-row"><input type="text" readonly value="' +
          esc(payNum) + '" aria-label="' + payMethod + ' payment number">' +
          '<button class="btn" data-action="copy" data-text="' + esc(payNum) +
          '">Copy number</button></div>' +
          '<form data-form="plan-order" class="mt">' +
          '<input type="hidden" name="plan" value="' + def.id + '">' +
          '<input type="hidden" name="method" value="' + payMethod + '">' +
          '<div class="form-grid">' +
          '<label class="field">Your ' + payMethod + ' number' +
          '<input type="tel" name="senderNumber" required maxlength="11" ' +
          'inputmode="numeric" placeholder="01XXXXXXXXX"></label>' +
          '<label class="field">TrxID<input type="text" name="trxId" required ' +
          'maxlength="30" placeholder="e.g. 9HX7K2LMNP" ' +
          'style="text-transform:uppercase"></label>' +
          '</div><button class="btn plan-buy-btn block" type="submit">' +
          'I have paid — submit order (' + money(s[def.priceKey]) + ' via ' +
          payMethod + ')</button>' +
          '<p class="small muted" style="margin:10px 0 0">Payment is verified ' +
          'manually by the admin. Do not submit the same TrxID twice.</p></form>';
      }
      html += '</div>';
    }
    var orders = (S.planInfo && S.planInfo.orders) || [];
    if (orders.length) {
      html += '<div class="card"><h3>My plan orders</h3>' + orders.map(function (o) {
        var badge = o.status === 'approved' ? '<span class="badge green">Activated</span>'
          : o.status === 'rejected' ? '<span class="badge red">Rejected</span>'
          : '<span class="badge gold">Awaiting verification</span>';
        return '<div class="list-row"><div class="grow"><div class="title">' +
          planName(o.plan) + ' plan — ' + money(o.amount) + ' ' + planChip(o.plan) + '</div>' +
          '<div class="small muted">' + (o.method ? esc(o.method) + ' • ' : '') +
          'TrxID: ' + esc(o.trxId) + ' • ' + fmtDate(o.createdAt) + '</div></div>' +
          badge + '</div>';
      }).join('') + '</div>';
    }
    return html;
  }
  function capLine() {
    var earned = S.earnedToday || 0;
    var cur = currentPlan();
    // Server state carries the effective cap (admin override
    // wins); fall back to the current plan's limit.
    var cap = Number(S.dailyEarningCap) > 0
      ? Number(S.dailyEarningCap)
      : planDailyCap(cur ? cur.plan : 'free');
    return '<div class="card"><div class="row"><span class="ic">' + ICONS.target + '</span>' +
      '<div class="grow"><h3 style="margin:0">Today\'s earnings</h3>' +
      '<div class="small muted">' + money(earned) +
      ' • Daily limit: <b>' + money(cap) + '</b></div></div></div></div>';
  }

  /* ---------------- Adsterra ads (v63) ----------------
     Ads show ONLY inside Earn -> Watch Ads, and only after
     the user taps Watch ad. No ads on Home, Wallet, Refer,
     Profile, admin, login or the Telegram gate. Each unit
     runs in its own iframe (srcdoc) so atOptions cannot
     collide; slots lazy-load and reserve height. */
  var AD_UNITS = {
    native: { kind: 'native', id: '6c26f52a23a4c12977a1840637134ea5',
      src: 'https://bicea.org/21/6c26f52a23a4c12977a1840637134ea5', h: 250 },
    b468: { kind: 'banner', key: '8ffbca04b5517e8099d564a31bfe6e2a',
      src: 'https://bicea.org/22/8ffbca04b5517e8099d564a31bfe6e2a', w: 468, h: 60 }
  };
  function adSlot(name) {
    var u = AD_UNITS[name];
    if (!u) return '';
    return '<div class="ad-slot ad-slot-' + name + '" data-ad="' + name +
      '" style="min-height:' + u.h + 'px" aria-label="Advertisement">' +
      '<span class="ad-slot-tag">Ad</span></div>';
  }
  function adFrameDoc(u) {
    if (u.kind === 'native') {
      return '<!doctype html><html><head><meta charset="utf-8">' +
        '<meta name="viewport" content="width=device-width,initial-scale=1">' +
        '<style>body{margin:0;font-family:sans-serif}</style></head><body>' +
        '<script async fetchpriority="high" data-cfasync="false" src="' + u.src + '"><\/script>' +
        '<div id="container-' + u.id + '"></div></body></html>';
    }
    return '<!doctype html><html><head><meta charset="utf-8">' +
      '<style>body{margin:0;display:flex;justify-content:center}</style></head><body>' +
      '<script>atOptions={\'key\':\'' + u.key + '\',\'format\':\'iframe\',\'height\':' +
      u.h + ',\'width\':' + u.w + ',\'params\':{}};<\/script>' +
      '<script data-cfasync="false" src="' + u.src + '"><\/script></body></html>';
  }
  var adObserver = null;
  function initAdSlots() {
    var slots = document.querySelectorAll('.ad-slot[data-ad]:not([data-ad-loaded])');
    if (!slots.length) return;
    var load = function (el) {
      if (el.getAttribute('data-ad-loaded')) return;
      el.setAttribute('data-ad-loaded', '1');
      var u = AD_UNITS[el.getAttribute('data-ad')];
      if (!u) return;
      var f = document.createElement('iframe');
      f.className = 'ad-frame';
      f.title = 'Advertisement';
      f.loading = 'lazy';
      f.setAttribute('scrolling', 'no');
      f.style.height = u.h + 'px';
      if (u.w) f.style.width = 'min(100%,' + u.w + 'px)';
      f.srcdoc = adFrameDoc(u);
      el.appendChild(f);
    };
    if (!('IntersectionObserver' in window)) {
      slots.forEach(load);
      return;
    }
    if (adObserver) adObserver.disconnect();
    adObserver = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        if (e.isIntersecting) { load(e.target); adObserver.unobserve(e.target); }
      });
    }, { rootMargin: '300px 0px' });
    slots.forEach(function (el) { adObserver.observe(el); });
  }

  function homeView() {
    var s = S.settings, u = S.user;
    var quizLeft = quizDailyInfo().left;
    var spinLeft = Math.max(0, effectiveLimit(s.spinDailyLimit, 'spin') - claimsToday('spin').length);
    var scratchLeft = Math.max(0, effectiveLimit(s.scratchDailyLimit || 2, 'scratch') - claimsToday('scratch').length);
    var mysteryLeft = Math.max(0, effectiveLimit(s.mysteryDailyLimit == null ? 1 : s.mysteryDailyLimit, 'mystery') - claimsToday('mystery').length);
    var mathLeft = Math.max(0, effectiveLimit(s.mathDailyLimit == null ? 10 : s.mathDailyLimit, 'math') - claimsToday('math').length);
    var memoryLeft = Math.max(0, effectiveLimit(s.memoryDailyLimit == null ? 3 : s.memoryDailyLimit, 'memory') - claimsToday('memory').length);
    var hourlyLeft = Math.max(0, effectiveLimit(s.hourlyDailyLimit == null ? 8 : s.hourlyDailyLimit, 'hourly') - claimsToday('hourly').length);
    var captchaLeft = challengeLeft('captcha').left;
    var wordLeft = challengeLeft('word').left;
    var truefalseLeft = challengeLeft('truefalse').left;
    var pictureLeft = challengeLeft('picture').left;
    var typingLeft = challengeLeft('typing').left;
    var pollOpen = (S.polls || []).filter(function (p) {
      return !p.voted && !p.ended;
    }).length;
    var html = '';
    if (s.notice) html += '<div class="notice-box">' + esc(s.notice) + '</div>';
    html += campaignBanner();
    html += '<div class="card wallet-card ' + planThemeClass(currentPlan() && currentPlan().plan) + '">' +
      '<div class="label">Hello, ' + esc(u.name.split(' ')[0]) + ' — your balance ' + levelBadge(u) + ' ' + planBadge() + '</div>' +
      '<div class="amount">' + money(u.balance) + '</div>' +
      '<div class="wallet-stats">' +
        '<div><div class="n">' + money(u.totalEarned) + '</div><div class="t">Total earned</div></div>' +
        '<div><div class="n">' + money(u.totalWithdrawn) + '</div><div class="t">Total withdrawn</div></div>' +
        '<div><div class="n">' + plural(S.referrals.length, 'person') + '</div><div class="t">Referred</div></div>' +
      '</div><div class="small muted" style="margin-top:8px">Referral balance <b>' +
      money(S.referralBalance || 0) + '</b> • Plan / work balance <b>' +
      money(S.workBalance || 0) + '</b></div></div>';
    html += planOfferCard();
    html += birthdayCard();
    html += capLine();
    html += telegramCard();
    html += planCard();
    html += checkinMissionCard();
    html += '<h3 style="margin:4px 2px 10px">Today\'s earning tasks</h3><div class="earn-grid">' +
      earnTile('quiz', ICONS.quiz, false, 'Play quiz',
        quizTierInfo().label + ' • ' +
          money(quizTierInfo().rewards[quizTierInfo().tier] === null
            ? s.quizReward : quizTierInfo().rewards[quizTierInfo().tier]) + ' per correct answer',
        quizLeft + ' of ' + quizDailyInfo().limit + ' left today • ' + quizTierInfo().correctTotal +
          (quizTierInfo().nextAt ? ' / ' + quizTierInfo().nextAt + ' to ' + quizTierInfo().nextLabel
            : ' correct in total')) +
      earnTile('ad', ICONS.ad, true, 'Watch ads', 'Watch 30 seconds, earn ' + adRewardText(), 'Unlimited') +
      earnTile('youtube', ICONS.youtube, false, 'YouTube tasks', 'Channel subscribe tasks', S.ytTasks.length ? plural(S.ytTasks.length, 'task') + ' available' : 'Coming soon') +
      earnTile('spin', ICONS.spin, true, 'Spin', 'Win ' + money(1) + '–' + money(10) + ' every spin', plural(spinLeft, 'spin') + ' left today') +
      earnTile('scratch', ICONS.gift, false, 'Scratch card', 'Scratch to win up to ' + money(5), plural(scratchLeft, 'card') + ' left today') +
      earnTile('social', ICONS.social, true, 'Social tasks', 'Follow / join tasks', S.socialTasks.length ? plural(S.socialTasks.length, 'task') + ' available' : 'Coming soon') +
      earnTile('video', ICONS.video, false, 'Watch videos', 'Earn by watching videos', S.videoTasks.length ? plural(S.videoTasks.length, 'video') + ' available' : 'Coming soon') +
      earnTile('proof', ICONS.camera, true, 'Proof tasks', 'Earn by submitting proof', S.proofTasks.length ? plural(S.proofTasks.length, 'task') + ' available' : 'Coming soon') +
      earnTile('mystery', ICONS.gift, true, 'Mystery box', 'Open a box to win up to ' + money(s.mysteryMaxPrize == null ? 10 : s.mysteryMaxPrize), plural(mysteryLeft, 'box') + ' left today') +
      earnTile('math', ICONS.math, false, 'Math task', 'Per correct answer ' + money(s.mathReward == null ? 0.5 : s.mathReward), mathLeft + ' left today') +
      earnTile('memory', ICONS.memory, true, 'Memory game', 'Remember numbers to win ' + money(s.memoryReward == null ? 1 : s.memoryReward), plural(memoryLeft, 'round') + ' left today') +
      earnTile('hourly', ICONS.clock, false, 'Hourly bonus', 'Every hour ' + money(s.hourlyBonus == null ? 0.5 : s.hourlyBonus), hourlyLeft + ' left today') +
      earnTile('visit', ICONS.globe, true, 'Website visit', 'Visit websites to earn', (S.visitTasks || []).length ? plural((S.visitTasks || []).length, 'website') + ' available' : 'Coming soon') +
      earnTile('article', ICONS.book, false, 'Read articles', 'Read and answer to earn', (S.articles || []).length ? plural((S.articles || []).length, 'article') + ' available' : 'Coming soon') +
      earnTile('share', ICONS.social, true, 'Share task', 'Share the app daily', claimsToday('share').length ? 'Claimed today' : money(s.shareReward == null ? 1 : s.shareReward) + ' today') +
      earnTile('captcha', ICONS.captcha, true, 'Captcha task', 'Type the code to earn ' + money(s.captchaReward == null ? 0.5 : s.captchaReward), captchaLeft + ' left today') +
      earnTile('word', ICONS.word, false, 'Word game', 'Unscramble the word to earn ' + money(s.wordReward == null ? 1 : s.wordReward), wordLeft + ' left today') +
      earnTile('truefalse', ICONS.truefalse, true, 'True / False', 'Quick answers earn ' + money(s.trueFalseReward == null ? 0.5 : s.trueFalseReward), truefalseLeft + ' left today') +
      earnTile('picture', ICONS.picture, false, 'Picture quiz', 'Guess the picture to earn ' + money(s.pictureReward == null ? 1 : s.pictureReward), pictureLeft + ' left today') +
      earnTile('typing', ICONS.typing, true, 'Typing task', 'Type the sentence to earn ' + money(s.typingReward == null ? 1 : s.typingReward), typingLeft + ' left today') +
      earnTile('search', ICONS.search, false, 'Search task', 'Search on Google to earn', (S.searchTasks || []).length ? plural((S.searchTasks || []).length, 'search') + ' available' : 'Coming soon') +
      earnTile('puzzle', ICONS.puzzle, true, 'Daily puzzle', 'Solve today\'s riddle to win ' + money(s.puzzleReward == null ? 5 : s.puzzleReward), S.puzzle ? (S.puzzle.solved ? 'Solved today' : plural(S.puzzle.attemptsLeft, 'attempt') + ' left') : '') +
      earnTile('poll', ICONS.poll, false, 'Poll', 'Vote in polls to earn', pollOpen ? plural(pollOpen, 'poll') + ' open' : 'No polls yet') +
      '</div>';
    html += luckyDrawCard() + contestCard() + refContestCard() + leaderboardCard() + promoCard() + apkDownloadCard() + supportCard();
    html += '<div class="card mt"><div class="row"><div class="grow">' +
      '<h3>Refer a friend, get ' + money(s.referralBonus) + '</h3>' +
      '<p class="muted small" style="margin:0">When a friend opens an account with your code, joins Telegram, ' +
      money(s.referralBonus) + ' will be added to your balance.</p></div>' +
      '<button class="btn gold" data-action="go" data-view="refer">Refer now</button></div></div>';
    if (S.ledger.length) {
      html += '<div class="card"><h3>Recent transactions</h3>' + S.ledger.slice(0, 5).map(ledgerRow).join('') +
        '<p class="center" style="margin:10px 0 0"><button class="btn plain small-btn" data-action="go" data-view="wallet">View all transactions</button></p></div>';
    }
    return html;
  }
  function ledgerRow(l) {
    var plus = l.amount >= 0;
    return '<div class="list-row"><div class="grow"><div class="title">' + esc(LEDGER_LABELS[l.type] || l.type) + '</div>' +
      '<div class="small muted">' + esc(l.note || '') + (l.note ? ' • ' : '') + fmtDate(l.createdAt) + '</div></div>' +
      '<span class="' + (plus ? 'amount-plus' : 'amount-minus') + '">' + (plus ? '+' : '−') + money(Math.abs(l.amount)).replace('৳ ', '৳') + '</span></div>';
  }

  /* ---------------- earn views ---------------- */
  var EARN_CATEGORIES = [
    ['quiz', 'Quiz', 'quiz'], ['ad', 'Watch Ads', 'ad'], ['youtube', 'YouTube', 'youtube'],
    ['spin', 'Spin', 'spin'], ['scratch', 'Scratch Card', 'gift'],
    ['mystery', 'Mystery Box', 'gift'], ['math', 'Math Task', 'math'],
    ['memory', 'Memory Game', 'memory'], ['hourly', 'Hourly Bonus', 'clock'],
    ['social', 'Social Tasks', 'social'], ['video', 'Watch Videos', 'video'],
    ['proof', 'Proof Tasks', 'camera'], ['visit', 'Website Visit', 'globe'],
    ['article', 'Read Articles', 'book'], ['share', 'Share Task', 'social'],
    ['captcha', 'Captcha', 'captcha'],
    ['word', 'Word Game', 'word'], ['truefalse', 'True / False', 'truefalse'],
    ['picture', 'Picture Quiz', 'picture'], ['typing', 'Typing', 'typing'],
    ['search', 'Search Task', 'search'], ['puzzle', 'Daily Puzzle', 'puzzle'],
    ['poll', 'Poll', 'poll']
  ];
  function earnCategoryBar() {
    var current = EARN_CATEGORIES.filter(function (t) { return t[0] === earnTab; })[0] ||
      EARN_CATEGORIES[0];
    var menu = '';
    if (earnMenuOpen) {
      menu = '<div class="earn-menu-wrap"><div class="earn-menu" role="menu" aria-label="All task categories">' +
        EARN_CATEGORIES.map(function (t) {
          return '<button class="earn-menu-item' + (earnTab === t[0] ? ' active' : '') +
            '" role="menuitem" data-action="earn-tab" data-tab="' + t[0] + '">' +
            '<span class="ic">' + ICONS[t[2]] + '</span>' +
            '<span class="earn-menu-label">' + t[1] + '</span>' +
            '<img class="earn-menu-logo" src="logo-192.png" alt="">' +
            (earnTab === t[0] ? '<span class="earn-menu-check">' + ICONS.check + '</span>' : '') +
            '</button>';
        }).join('') + '</div><div class="earn-menu-cue" aria-hidden="true">Scroll for more \u2193</div></div>';
    }
    return '<div class="earn-bar-wrap"><div class="earn-bar">' +
      '<span class="ic">' + ICONS[current[2]] + '</span>' +
      '<span class="earn-bar-title">' + current[1] + '</span>' +
      '<span class="earn-bar-hint">All tasks</span>' +
      '<button class="earn-dots-btn" data-action="earn-menu" aria-haspopup="menu" ' +
      'aria-expanded="' + (earnMenuOpen ? 'true' : 'false') + '" ' +
      'aria-label="Open all task categories" title="All task categories">' +
      ICONS.dots + '</button></div>' + menu + '</div>';
  }
  function earnView() {
    if (earnTab === 'gift') earnTab = 'quiz';
    var body = '';
    if (earnTab === 'quiz') body = quizView();
    else if (earnTab === 'ad') body = watchAdsView();
    else if (earnTab === 'youtube') body = taskListView('youtube');
    else if (earnTab === 'spin') body = spinView();
    else if (earnTab === 'scratch') body = scratchView();
    else if (earnTab === 'social') body = taskListView('social');
    else if (earnTab === 'video') body = taskListView('video');
    else if (earnTab === 'proof') body = proofView();
    else if (earnTab === 'mystery') body = mysteryView();
    else if (earnTab === 'math') body = mathView();
    else if (earnTab === 'memory') body = memoryView();
    else if (earnTab === 'hourly') body = hourlyView();
    else if (earnTab === 'visit') body = taskListView('visit');
    else if (earnTab === 'article') body = articleView();
    else if (earnTab === 'share') body = shareView();
    else if (earnTab === 'captcha' || earnTab === 'word' ||
             earnTab === 'truefalse' || earnTab === 'picture' ||
             earnTab === 'typing') body = challengeView(earnTab);
    else if (earnTab === 'search') body = taskListView('search');
    else if (earnTab === 'puzzle') body = puzzleView();
    else if (earnTab === 'poll') body = pollView();
    return '<h2 style="margin:2px 2px 12px">Earn</h2>' + capLine() +
      earnCategoryBar() + body;
  }


  /* Quiz difficulty tiers. Questions/options themselves stay in Bangla
     (they come from data); only the UI labels here are English.
     Tier data is read defensively: bd_my_state may provide quizTier /
     quizCorrectTotal / quizNextTierAt (or close variants, possibly nested
     under S.quiz), and tier rewards may come from settings. */
  function quizPick(sources, keys) {
    for (var i = 0; i < sources.length; i++) {
      var src = sources[i];
      if (!src) continue;
      for (var j = 0; j < keys.length; j++) {
        if (src[keys[j]] !== undefined && src[keys[j]] !== null && src[keys[j]] !== '') return src[keys[j]];
      }
    }
    return null;
  }
  function quizNormTier(v) {
    if (v === null || v === undefined) return null;
    if (typeof v === 'number') return v >= 3 ? 'hard' : v === 2 ? 'medium' : 'easy';
    var t = String(v).toLowerCase();
    if (t.indexOf('hard') > -1 || t === '3') return 'hard';
    if (t.indexOf('med') > -1 || t === '2') return 'medium';
    if (t.indexOf('easy') > -1 || t === '1') return 'easy';
    return null;
  }
  function quizTierLabel(tier) {
    return tier === 'hard' ? 'Hard' : tier === 'medium' ? 'Medium' : 'Easy';
  }
  function quizTierInfo() {
    var s = S.settings || {};
    var sources = [S, S.quiz, S.quizTierInfo, S.user];
    var correctTotal = quizPick(sources,
      ['quizCorrectTotal', 'quizCorrectCount', 'totalQuizCorrect', 'quizCorrect', 'correctTotal']);
    if (correctTotal === null) {
      correctTotal = (S.claims || []).filter(function (c) {
        return c.kind === 'quiz' && (c.correct || c.amount > 0);
      }).length;
    }
    correctTotal = Math.max(0, Math.floor(Number(correctTotal)) || 0);
    var mediumAt = quizPick([s, S, S.quiz],
      ['quizMediumAt', 'quizTierMediumAt', 'quizTier2At', 'mediumTierAt', 'quizMediumThreshold']);
    var hardAt = quizPick([s, S, S.quiz],
      ['quizHardAt', 'quizTierHardAt', 'quizTier3At', 'hardTierAt', 'quizHardThreshold']);
    mediumAt = mediumAt === null ? null : Number(mediumAt);
    hardAt = hardAt === null ? null : Number(hardAt);
    var tier = quizNormTier(quizPick(sources,
      ['quizTier', 'quizDifficulty', 'difficultyTier', 'tier', 'difficulty']));
    if (!tier) {
      if (hardAt !== null && correctTotal >= hardAt) tier = 'hard';
      else if (mediumAt !== null && correctTotal >= mediumAt) tier = 'medium';
      else tier = 'easy';
    }
    var nextAt = quizPick(sources,
      ['quizNextTierAt', 'quizNextTierThreshold', 'nextTierAt', 'quizNextAt']);
    nextAt = nextAt === null ? (tier === 'easy' ? mediumAt : tier === 'medium' ? hardAt : null)
      : Number(nextAt);
    if (tier === 'hard') nextAt = null;
    var rewardMap = quizPick([s, S, S.quiz], ['quizTierRewards', 'quizRewards', 'tierRewards']) || {};
    function tierReward(t) {
      var v = quizPick([s], ['quizReward' + quizTierLabel(t), 'quiz' + quizTierLabel(t) + 'Reward',
        t + 'QuizReward', 'quizReward_' + t]);
      if (v === null && rewardMap[t] !== undefined) v = rewardMap[t];
      if (v === null && t === tier) v = s.quizReward;
      if (v === null && t === 'easy') v = s.quizReward;
      return v === null || v === undefined ? null : Number(v);
    }
    return {
      tier: tier, label: quizTierLabel(tier), correctTotal: correctTotal,
      nextAt: nextAt, nextLabel: tier === 'easy' ? 'Medium' : tier === 'medium' ? 'Hard' : null,
      rewards: { easy: tierReward('easy'), medium: tierReward('medium'), hard: tierReward('hard') }
    };
  }
  function quizTierHtml() {
    var info = quizTierInfo();
    function rewardText(t) {
      return info.rewards[t] === null ? '—' : money(info.rewards[t]);
    }
    var progress = '';
    if (info.nextAt !== null && info.nextAt > 0) {
      var pct = Math.min(100, Math.round((info.correctTotal / info.nextAt) * 100));
      var remaining = Math.max(0, info.nextAt - info.correctTotal);
      progress = '<div class="progress" style="margin:8px 0 6px"><div style="width:' + pct + '%"></div></div>' +
        '<div class="small muted">' + info.correctTotal + ' / ' + info.nextAt +
        ' correct answers — ' + remaining + ' more to reach ' + info.nextLabel + '</div>';
    } else if (info.tier === 'hard') {
      progress = '<div class="small muted" style="margin-top:6px">' + info.correctTotal +
        ' correct answers in total — you are at the highest difficulty.</div>';
    } else {
      progress = '<div class="small muted" style="margin-top:6px">' + info.correctTotal +
        ' correct answers in total. Keep answering correctly to move up to ' +
        info.nextLabel + '.</div>';
    }
    return '<div class="quiz-tier" style="margin:10px 0">' +
      '<span class="badge gold">Difficulty: ' + info.label + '</span> ' +
      '<span class="badge">Easy ' + rewardText('easy') + '</span> ' +
      '<span class="badge">Medium ' + rewardText('medium') + '</span> ' +
      '<span class="badge">Hard ' + rewardText('hard') + '</span>' +
      progress + '</div>';
  }


  /* Daily quiz allowance by plan: Free 10, Plus 15, Pro 20, Premium
     25, Ultra 30, Pro Ultra 35, Pro Ultra XD 40 (admin settings
     quizDaily* can override). State may provide quizLeftToday /
     quizDailyLimitForUser; otherwise computed from plan + settings. */
  var QUIZ_DAILY_DEFAULTS = { free: 10, plus: 15, pro: 20, premium: 25,
    ultra: 30, proultra: 35, proultraxd: 40 };
  function quizDailyLimitForPlan(planId) {
    var def = PLAN_DEFS.find(function (x) { return x.id === planId; });
    var key = def ? def.quizKey : 'quizDailyFree';
    var v = S.settings ? S.settings[key] : null;
    return v === null || v === undefined || isNaN(Number(v))
      ? QUIZ_DAILY_DEFAULTS[planId] : Math.max(0, Math.floor(Number(v)));
  }
  function quizDailyInfo() {
    var cur = currentPlan();
    var planId = cur && QUIZ_DAILY_DEFAULTS[cur.plan] !== undefined ? cur.plan : 'free';
    var limit = quizPick([S, S.quiz, S.user],
      ['quizDailyLimitForUser', 'quizDailyLimitUser', 'dailyQuizLimitForUser']);
    limit = limit === null ? quizDailyLimitForPlan(planId)
      : Math.max(0, Math.floor(Number(limit)) || 0);
    var done = claimsToday('quiz').length;
    var left = quizPick([S, S.quiz, S.user],
      ['quizLeftToday', 'quizRemainingToday', 'quizLeft']);
    left = left === null ? Math.max(0, limit - done)
      : Math.max(0, Math.floor(Number(left)) || 0);
    return {
      plan: planId, planLabel: planName(planId), limit: limit,
      done: done, left: left, isFree: planId === 'free',
      ultraLimit: quizDailyLimitForPlan('proultraxd')
    };
  }
  function quizPlanUpsellHtml(info) {
    if (!info.isFree || info.left > 0) return '';
    return '<div class="notice-box" style="margin-top:12px">' +
      '<b>Upgrade your plan for up to ' + plural(info.ultraLimit, 'quiz') + ' a day</b><br>' +
      '<span class="small">Free ' + quizDailyLimitForPlan('free') +
      ' • Plus ' + quizDailyLimitForPlan('plus') +
      ' • Pro ' + quizDailyLimitForPlan('pro') +
      ' • Premium ' + quizDailyLimitForPlan('premium') +
      ' • Ultra ' + quizDailyLimitForPlan('ultra') +
      ' • Pro Ultra ' + quizDailyLimitForPlan('proultra') +
      ' • Pro Ultra XD ' + quizDailyLimitForPlan('proultraxd') + ' quizzes a day</span><br>' +
      '<button class="btn gold small-btn" style="margin-top:8px" data-action="go" data-view="plans">' +
      ICONS.crown + ' View plans</button></div>';
  }

  function quizView() {
    var s = S.settings;
    var doneToday = claimsToday('quiz');
    var daily = quizDailyInfo();
    var left = daily.left;
    if (!quizSession) {
      var tierInfo = quizTierInfo();
      var tierReward = tierInfo.rewards[tierInfo.tier];
      return '<div class="card center task-card-head"><img class="task-logo-badge" src="logo-192.png" alt=""><h2>Play quiz</h2>' +
        quizTierHtml() +
        '<p class="muted"><b>' + money(tierReward === null ? s.quizReward : tierReward) +
        '</b> for every correct ' + tierInfo.label + ' answer. You have ' +
        plural(30, 'second') + ' per question.<br>' +
        'Today you have answered ' + plural(doneToday.length, 'question') +
        ', with <b>' + left + ' of ' + daily.limit + ' left</b> (' +
        daily.planLabel + ' plan: ' + plural(daily.limit, 'quiz') +
        ' a day).</p>' +
        (left > 0
          ? '<button class="btn" data-action="quiz-start">Start quiz</button>'
          : '<p class="badge gold">Today\'s quiz is finished — come back tomorrow</p>') +
        quizPlanUpsellHtml(daily) +
        '</div>' + contestCard();
    }
    if (quizSession.index >= quizSession.queue.length) {
      var qs = quizSession;
      return '<div class="card center task-card-head"><img class="task-logo-badge" src="logo-192.png" alt=""><h2>Quiz finished</h2>' +
        '<p class="muted">' + qs.correctCount + ' of ' + qs.queue.length + ' answers were correct.<br>' +
        'You earned <b>' + money(qs.earned) + '</b> in this round.</p>' +
        '<div class="row" style="justify-content:center">' +
        (left > 0 ? '<button class="btn" data-action="quiz-start">Play again</button>' : '') +
        '<button class="btn plain" data-action="quiz-close">Close</button></div>' +
        quizPlanUpsellHtml(daily) + '</div>';
    }
    var qid = quizSession.queue[quizSession.index];
    var q = S.quizQuestions.find(function (x) { return x.id === qid; });
    if (!q) { quizSession.index++; return quizView(); }
    var pct = Math.round((quizSession.index / quizSession.queue.length) * 100);
    var html = '<div class="card task-card-head" style="padding-right:44px"><img class="task-logo-badge" src="logo-192.png" alt=""><div class="quiz-meta"><span>Question ' + (quizSession.index + 1) + ' / ' + quizSession.queue.length + '</span>' +
      '<span class="badge gold">' + quizTierLabel(quizNormTier(q.difficulty) || quizTierInfo().tier) + '</span>' +
      '<span id="quizClock">' + plural(30, 'second') + '</span></div>' +
      '<div class="progress"><div style="width:' + pct + '%"></div></div>' +
      '<div class="quiz-question">' + esc(q.question) + '</div>';
    q.options.forEach(function (opt, i) {
      var cls = 'quiz-option', dis = '';
      if (quizSession.busy) dis = 'disabled';
      if (quizSession.picked !== null) {
        dis = 'disabled';
        if (i === quizSession.correctOption) cls += ' correct';
        else if (i === quizSession.picked) cls += ' wrong';
      }
      html += '<button class="' + cls + '" data-action="quiz-answer" data-option="' + i + '" ' + dis + '>' +
        ['A', 'B', 'C', 'D'][i] + '. ' + esc(opt) + '</button>';
    });
    if (quizSession.picked !== null) {
      html += '<div class="' + (quizSession.lastCorrect ? 'success-box' : 'error-box') + ' mt">' +
        (quizSession.lastCorrect
          ? 'Correct answer! ' + money(quizSession.lastReward) + ' has been added to your balance.'
          : quizSession.picked === -1
            ? 'Time is up! No reward for this question. The correct answer is shown in green.'
            : 'Wrong answer. The correct answer is shown in green.') + '</div>' +
        '<button class="btn block" data-action="quiz-next">' +
        (quizSession.index + 1 >= quizSession.queue.length ? 'See result' : 'Next question') +
        '</button><p class="small muted center">Continuing automatically…</p>';
    }
    return html + '</div>';
  }


  function adRewardText() {
    var s = S.settings;
    var mult = currentPlan() ? 2 : 1;
    return money((s.adRewardMin == null ? 1 : s.adRewardMin) * mult) + '–' +
      money((s.adRewardMax == null ? 2 : s.adRewardMax) * mult);
  }
  function watchAdsView() {
    var s = S.settings;
    var limit = Math.max(0, Math.floor(s.adDailyLimit == null ? 60 : s.adDailyLimit) || 0);
    var left = Math.max(0, limit - claimsToday('ad').length);
    var rMult = currentPlan() ? 2 : 1;
    var rMin = (s.adRewardMin == null ? 1 : s.adRewardMin) * rMult;
    var rMax = (s.adRewardMax == null ? 2 : s.adRewardMax) * rMult;
    var html = '<div class="card task-card-head" style="padding-right:44px">' +
      '<img class="task-logo-badge" src="logo-192.png" alt="">' +
      '<h2>Earn by watching ads</h2>' +
      '<p class="muted" style="margin:0">Tap Watch ad, watch for 30 seconds, ' +
      'then claim ' + money(rMin) + '–' + money(rMax) + '. ' +
      '<b>Unlimited</b> ads.</p></div>';
    if (adRun) {
      var remain = Math.ceil(adRun.seconds - (Date.now() - adRun.startedAt) / 1000);
      html += adSlot('b468') + adSlot('native') +
        '<div class="card center">' +
        '<button class="btn block" data-action="ad-reward-claim" id="claim-ad-reward"' +
        (remain > 0 ? ' disabled>Please wait… ' + plural(remain, 'second') : '>Claim reward') +
        '</button></div>';
    } else if (left <= 0) {
      html += '<div class="card"><div class="empty">' +
        '<div class="big">Please try again tomorrow</div>' +
        'Please come back tomorrow.</div></div>';
    } else {
      html += '<div class="card center">' +
        '<button class="btn block" data-action="ad-reward-start">Watch ad</button></div>';
    }
    return html;
  }

  function taskListView(kind) {
    var conf = {
      ad: { tasks: S.adTasks, title: 'Earn by watching ads', btn: 'Watch ad',
        desc: 'Open the ad, watch for the full time, then tap the claim button. Unlimited ads.' },
      youtube: { tasks: S.ytTasks, title: 'YouTube channel tasks', btn: 'Open channel',
        desc: 'Open the channel and subscribe, then claim when the wait is over. Each channel reward can be claimed only once.' },
      social: { tasks: S.socialTasks, title: 'Social tasks', btn: 'Open task',
        desc: 'Open the link, follow or join, then claim when the wait is over.' },
      video: { tasks: S.videoTasks, title: 'Earn by watching videos', btn: 'Open video',
        desc: 'Open the video, watch for the full time, then claim.' },
      visit: { tasks: S.visitTasks || [], title: 'Visit websites', btn: 'Visit website',
        desc: 'Open the website, stay for the full time, then claim.' },
      search: { tasks: S.searchTasks || [], title: 'Search tasks', btn: 'Search on Google',
        desc: 'Tap the button to open a Google search for the keyword. Look through the results, wait for the full time, then claim.' }
    }[kind];
    var tasks = conf.tasks || [];
    var head = '<div class="card task-card-head" style="padding-right:44px"><img class="task-logo-badge" src="logo-192.png" alt=""><h2>' + conf.title + '</h2>' +
      '<p class="muted" style="margin:0">' + conf.desc + '</p></div>';
    if (!tasks.length) {
      return head + '<div class="card"><div class="empty"><div class="big">No tasks have been added yet</div>' +
        'Tasks will appear here as soon as the admin adds them. Until then, earn with quizzes and spins.</div></div>';
    }
    var todayClaims = claimsToday(kind);
    return head + tasks.map(function (t) {
      var todayThis = todayClaims.filter(function (c) { return c.refId === t.id; }).length;
      var everThis = (S.claims || []).some(function (c) { return c.kind === kind && c.refId === t.id; });
      var done = false, doneText = 'Completed';
      if (kind === 'ad') done = todayThis > 0;
      else if (kind === 'youtube') done = everThis;
      else if (kind === 'social') done = t.repeatMode === 'once' ? everThis : todayThis >= effectiveLimit(1);
      else if (kind === 'video' || kind === 'visit' || kind === 'search') { done = todayThis >= effectiveLimit(Math.max(1, t.dailyLimit || 1)); doneText = 'Daily limit reached'; }
      var run = taskRuns[t.id];
      var btn;
      if (done) btn = '<span class="badge green">' + doneText + '</span>';
      else if (run) btn = '<button class="btn gold small-btn" data-action="task-claim" data-kind="' + kind + '" data-id="' + t.id + '" id="claim-' + t.id + '" disabled>Please wait…</button>';
      else btn = '<button class="btn small-btn" data-action="task-start" data-kind="' + kind + '" data-id="' + t.id + '">' + conf.btn + '</button>';
      var meta = (t.platform ? esc(t.platform) + ' • ' : '') + plural(t.seconds, 'second') + ' wait • Reward <b>' + money(t.reward) + '</b>' +
        (kind === 'social' ? (t.repeatMode === 'once' ? ' • Once only' : ' • Daily') : '') +
        ((kind === 'video' || kind === 'visit' || kind === 'search') ? ' • ' + effectiveLimit(Math.max(1, t.dailyLimit || 1)) + ' per day (' + todayThis + ' done)' : '');
      return '<div class="card task-card-head" style="padding-right:44px"><img class="task-logo-badge" src="logo-192.png" alt=""><div class="row"><div class="grow">' +
        '<div class="title" style="font-weight:700">' + esc(t.title) + '</div>' +
        '<div class="small muted">' + meta + '</div></div>' +
        btn + '</div></div>';
    }).join('');
  }

  function scratchView() {
    var s = S.settings;
    var limit = effectiveLimit(s.scratchDailyLimit || 2, 'scratch');
    var left = Math.max(0, limit - claimsToday('scratch').length);
    var hasCard = left > 0 || scratchBusy || scratchResult;
    var prizeText = scratchResult ? money(scratchResult.prize)
      : scratchBusy ? '…' : '?';
    var prizeSub = scratchResult
      ? (scratchResult.prize > 0 ? 'Added to your balance' : 'No prize this time')
      : 'Your prize is under the cover';
    var cardInner;
    if (!hasCard) {
      cardInner = '<div class="scratch-card"><span>BD INCOME</span>' +
        '<span class="small">No cards left today</span></div>';
    } else if (scratchRevealed && scratchResult) {
      cardInner = '<div class="scratch-card revealed">' +
        '<span class="scratch-prize">' + money(scratchResult.prize) + '</span>' +
        '<span class="small muted">' + prizeSub + '</span></div>';
    } else {
      // Prize layer underneath, canvas cover on top. The prize is
      // decided by the server on claim; scratching only reveals it.
      cardInner = '<div class="scratch-wrap" id="scratchWrap">' +
        '<div class="scratch-card revealed scratch-under">' +
        '<span class="scratch-prize" id="scratchPrize">' + prizeText + '</span>' +
        '<span class="small muted" id="scratchPrizeSub">' + prizeSub + '</span></div>' +
        '<canvas class="scratch-canvas" id="scratchCanvas" width="640" height="360" ' +
        'aria-label="Scratch card cover — drag to scratch, or use the Scratch card button"></canvas>' +
        '</div>' +
        '<p class="small muted">Drag on the card to scratch it.</p>';
    }
    var btnText, btnDisabled = '';
    if (scratchBusy && !scratchRevealOnReady) {
      btnText = 'Scratch card'; // button can still reveal when ready
    } else if (scratchBusy) btnText = 'Scratching…';
    else if (scratchResult && !scratchRevealed) btnText = 'Reveal prize';
    else if (left <= 0) { btnText = 'No cards left today'; btnDisabled = 'disabled'; }
    else if (scratchResult) btnText = 'Scratch another card';
    else btnText = 'Scratch card';
    if (scratchBusy && scratchRevealOnReady) btnDisabled = 'disabled';
    return '<div class="card center task-card-head"><img class="task-logo-badge" src="logo-192.png" alt=""><h2>Scratch card</h2>' +
      '<p class="muted">Every day ' + plural(limit, 'card') + '. You have <b>' +
      plural(left, 'card') + ' left</b> today. Top prize ' + money(5) + '.</p>' +
      cardInner +
      '<button class="btn gold" data-action="scratch" ' + btnDisabled + '>' +
      btnText + '</button>' +
      (left <= 0 && scratchRevealed
        ? '<p class="small muted mt">Tomorrow you will get ' + plural(limit, 'card') + ' again.</p>' : '') +
      '</div>';
  }

  function proofView() {
    var head = '<div class="card task-card-head" style="padding-right:44px"><img class="task-logo-badge" src="logo-192.png" alt=""><h2>Proof tasks</h2>' +
      '<p class="muted" style="margin:0">Finish the task and submit proof. Once the admin checks and approves it, the reward will be added to your balance.</p></div>';
    if (!S.proofTasks.length) {
      return head + '<div class="card"><div class="empty"><div class="big">There are no proof tasks yet</div>' +
        'Tasks will appear here as soon as the admin adds them.</div></div>' + proofHistory();
    }
    return head + S.proofTasks.map(function (t) {
      var mine = S.proofSubmissions.filter(function (s) { return s.taskId === t.id; });
      var pending = mine.some(function (s) { return s.status === 'pending'; });
      var approved = mine.some(function (s) { return s.status === 'approved'; });
      var body;
      if (approved) body = '<span class="badge green">Reward received</span>';
      else if (pending) body = '<span class="badge gold">Awaiting verification</span>';
      else {
        body = '<form data-form="proof"><input type="hidden" name="taskId" value="' + t.id + '">' +
          '<label class="field">Write your proof <span class="hint">(e.g. your username or a description)</span>' +
          '<textarea name="proofText" rows="2" maxlength="1000"></textarea></label>' +
          '<label class="field">Proof link <span class="hint">(add a screenshot link if you have one)</span>' +
          '<input type="url" name="proofUrl" placeholder="https://..."></label>' +
          (SUPABASE_MODE ? '<p class="small muted">To send a screenshot, upload the image and put its link above.</p>'
            : '<label class="field">Screenshot <span class="hint">(choose an image)</span>' +
              '<input type="file" class="file-input" name="proofImage" accept="image/*"></label>') +
          '<button class="btn small-btn" type="submit">Submit proof</button></form>';
      }
      return '<div class="card task-card-head" style="padding-right:44px"><img class="task-logo-badge" src="logo-192.png" alt=""><div class="row"><div class="grow">' +
        '<div class="title" style="font-weight:700">' + esc(t.title) + '</div>' +
        '<div class="small muted">' + esc(t.instructions || '') + '</div></div>' +
        '<b>' + money(t.reward) + '</b></div><div class="mt">' + body + '</div></div>';
    }).join('') + proofHistory();
  }
  function proofHistory() {
    if (!S.proofSubmissions.length) return '';
    return '<div class="card"><h3>My submitted proof</h3>' + S.proofSubmissions.map(function (s) {
      var task = S.proofTasks.find(function (t) { return t.id === s.taskId; });
      var badge = s.status === 'approved' ? '<span class="badge green">Approved</span>'
        : s.status === 'rejected' ? '<span class="badge red">Rejected</span>'
        : '<span class="badge gold">Pending</span>';
      return '<div class="list-row"><div class="grow"><div class="title">' +
        esc(s.taskTitle || (task ? task.title : 'Proof task')) + '</div>' +
        '<div class="small muted">' + fmtDate(s.createdAt) +
        (s.adminNote ? ' • ' + esc(s.adminNote) : '') + '</div></div>' + badge + '</div>';
    }).join('') + '</div>';
  }

  function spinView() {
    var s = S.settings;
    var spinLimit = effectiveLimit(s.spinDailyLimit, 'spin');
    var left = Math.max(0, spinLimit - claimsToday('spin').length);
    var colors = ['#E4F1EA', '#FBF2D9', '#FFFFFF', '#E4F1EA', '#FBF2D9', '#FFFFFF', '#FBE9E8', '#FFF3CF'];
    var gradient = 'conic-gradient(from -22.5deg, ' + C.SPIN_SEGMENTS.map(function (seg, i) {
      return colors[i] + ' ' + (i * 45) + 'deg ' + ((i + 1) * 45) + 'deg';
    }).join(', ') + ')';
    var labels = C.SPIN_SEGMENTS.map(function (seg, i) {
      var angle = C.spinLabelAngle(i); // label 0 at top, matching segment 0
      return '<span class="wheel-label" style="transform:rotate(' + angle + 'deg) translate(var(--wheel-label-r,64px),-50%) rotate(90deg)">' +
        '৳' + seg.prize + '</span>';
    }).join('');
    return '<div class="card center task-card-head"><img class="task-logo-badge" src="logo-192.png" alt=""><h2>Spin</h2>' +
      '<p class="muted">Every day ' + plural(spinLimit, 'free spin') + ' — every spin wins <b>' + money(1) + ' to ' + money(10) + '</b>. You have <b>' + plural(left, 'spin') + ' left</b> today.</p>' +
      '<div class="wheel-wrap"><div class="wheel-pointer"></div>' +
      '<div id="wheel" style="background:' + gradient + ';transform:rotate(' + spinRotation + 'deg)">' + labels + '</div>' +
      '<div class="wheel-center">BD<br>INCOME</div></div>' +
      (spinResult ? '<div class="success-box">' + esc(spinResult) + '</div>' : '') +
      '<button class="btn gold" data-action="spin" ' + (left <= 0 || spinBusy ? 'disabled' : '') + '>' +
      (spinBusy ? 'Spinning…' : left <= 0 ? 'No spins left today' : 'Spin now') + '</button>' +
      (left <= 0 ? '<p class="small muted mt">Tomorrow you will get ' + plural(spinLimit, 'spin') + ' again.</p>' : '') +
      '</div>';
  }

  function mysteryView() {
    var s = S.settings;
    var limit = effectiveLimit(s.mysteryDailyLimit == null ? 1 : s.mysteryDailyLimit, 'mystery');
    var left = Math.max(0, limit - claimsToday('mystery').length);
    var maxPrize = s.mysteryMaxPrize == null ? 10 : s.mysteryMaxPrize;
    var boxInner;
    if (mysteryBusy) {
      boxInner = '<div class="mystery-box opening"><span>Opening the box…</span></div>';
    } else if (mysteryResult) {
      boxInner = '<div class="mystery-box revealed"><span class="mystery-prize">' +
        money(mysteryResult.prize) + '</span>' +
        '<span class="small muted">' + (mysteryResult.prize > 0 ? 'Added to your balance' : 'No prize this time') + '</span></div>';
    } else {
      boxInner = '<div class="mystery-box"><span class="mystery-q">?</span>' +
        '<span class="small">Nobody knows what is inside the box!</span></div>';
    }
    return '<div class="card center task-card-head"><img class="task-logo-badge" src="logo-192.png" alt=""><h2>Mystery box</h2>' +
      '<p class="muted">Every day ' + plural(limit, 'free box') + '. You have <b>' + plural(left, 'box') + ' left</b> today. ' +
      'The prize can be ' + money(0) + '–' + money(maxPrize) + '.</p>' +
      boxInner +
      '<button class="btn gold" data-action="mystery" ' + (left <= 0 || mysteryBusy ? 'disabled' : '') + '>' +
      (mysteryBusy ? 'Opening…' : left <= 0 ? 'No boxes left today' : mysteryResult ? 'Open another box' : 'Open box') + '</button>' +
      (left <= 0 ? '<p class="small muted mt">Tomorrow you will get ' + plural(limit, 'box') + ' again.</p>' : '') +
      '</div>';
  }

  function mathView() {
    var s = S.settings;
    var limit = effectiveLimit(s.mathDailyLimit == null ? 10 : s.mathDailyLimit, 'math');
    var left = Math.max(0, limit - claimsToday('math').length);
    var reward = s.mathReward == null ? 0.5 : s.mathReward;
    var head = '<div class="card center task-card-head"><img class="task-logo-badge" src="logo-192.png" alt=""><h2>Math task</h2>' +
      '<p class="muted">Easy addition, subtraction and multiplication — <b>' + money(reward) + '</b> for a correct answer. ' +
      'A wrong answer also uses up one chance. You have <b>' + left + ' left</b>.</p>';
    if (mathSession && mathSession.result) {
      var r = mathSession.result;
      return head + '<div class="' + (r.correct ? 'success-box' : 'error-box') + '">' +
        (r.correct ? 'Correct answer! ' + money(r.reward) + ' has been added to your balance.'
          : 'Wrong answer. The correct answer was ' + r.correctAnswer + '.') + '</div>' +
        (left > 0 ? '<button class="btn" data-action="math-start">Next question</button>' : '') +
        '</div>';
    }
    if (mathSession && mathSession.challengeId) {
      return head + '<div class="math-question">' + esc(mathSession.question) + '</div>' +
        '<form data-form="math-answer" class="copy-row" style="max-width:320px;margin:0 auto">' +
        '<input type="number" name="answer" required inputmode="numeric" placeholder="Write your answer" autofocus>' +
        '<button class="btn" type="submit">Submit</button></form></div>';
    }
    return head + (left > 0
      ? '<button class="btn" data-action="math-start">Get a question</button>'
      : '<p class="badge gold">Today\'s math tasks are finished — come back tomorrow</p>') + '</div>';
  }

  function memoryView() {
    var s = S.settings;
    var limit = effectiveLimit(s.memoryDailyLimit == null ? 3 : s.memoryDailyLimit, 'memory');
    var left = Math.max(0, limit - claimsToday('memory').length);
    var reward = s.memoryReward == null ? 1 : s.memoryReward;
    var head = '<div class="card center task-card-head"><img class="task-logo-badge" src="logo-192.png" alt=""><h2>Memory game</h2>' +
      '<p class="muted">5 numbers will be shown for 4 seconds — remember them and enter them correctly to win <b>' +
      money(reward) + '</b>. A mistake also uses up one chance. You have <b>' + plural(left, 'round') + ' left</b> today.</p>';
    if (memorySession && memorySession.phase === 'done') {
      var r = memorySession.result;
      return head + '<div class="' + (r.correct ? 'success-box' : 'error-box') + '">' +
        (r.correct ? 'Great! You remembered them perfectly. ' + money(r.reward) + ' has been added to your balance.'
          : 'That did not match. Try again!') + '</div>' +
        (left > 0 ? '<button class="btn" data-action="memory-start">Play again</button>' : '') +
        '</div>';
    }
    if (memorySession && memorySession.phase === 'show') {
      return head + '<p class="small muted">Memorize…</p>' +
        '<div class="memory-sequence">' + memorySession.sequence.map(function (d) {
          return '<span>' + d + '</span>';
        }).join('') + '</div></div>';
    }
    if (memorySession && memorySession.phase === 'input') {
      var entered = memorySession.entered || '';
      var slots = [0, 1, 2, 3, 4].map(function (i) {
        return '<span class="' + (entered[i] ? 'filled' : '') + '">' +
          (entered[i] || '·') + '</span>';
      }).join('');
      var pad = [1, 2, 3, 4, 5, 6, 7, 8, 9].map(function (d) {
        return '<button type="button" class="memory-key" data-action="memory-pad" data-digit="' + d + '">' + d + '</button>';
      }).join('');
      return head + '<p class="small muted">Enter the numbers you saw:</p>' +
        '<div class="memory-sequence input" id="memorySlots">' + slots + '</div>' +
        '<div class="memory-entered" id="memoryEntered" aria-live="polite">' +
        (entered ? 'Entered: ' + esc(entered) : 'Entered: —') + '</div>' +
        '<div class="memory-pad">' + pad +
        '<button type="button" class="memory-key plain" data-action="memory-clear">Clear</button>' +
        '<button type="button" class="memory-key plain" data-action="memory-back">←</button>' +
        '</div>' +
        '<button type="button" class="btn mt" id="memorySubmit" ' +
        'data-action="memory-submit" ' +
        (entered.length === 5 ? '' : 'disabled') + '>' +
        (entered.length === 5 ? 'Submit ' + esc(entered) : 'Submit') +
        '</button></div>';
    }
    return head + (left > 0
      ? '<button class="btn" data-action="memory-start">Start game</button>'
      : '<p class="badge gold">Today\'s memory game is finished — come back tomorrow</p>') + '</div>';
  }

  function keepEarningCard(exceptTab) {
    var picks = [['quiz', 'Play quiz'], ['spin', 'Spin & win'], ['puzzle', 'Daily puzzle'],
      ['captcha', 'Captcha task']].filter(function (p) { return p[0] !== exceptTab; }).slice(0, 3);
    return '<div class="card"><h3>Keep earning</h3>' +
      '<p class="muted small">While you wait, finish another task:</p><div class="row">' +
      picks.map(function (p) {
        return '<button class="btn plain small-btn" data-action="earn-tab" data-tab="' + p[0] + '">' + p[1] + '</button>';
      }).join('') + '</div></div>';
  }
  function hourlyInfo() {
    if (S.hourly) return S.hourly;
    var s = S.settings;
    return {
      claimedToday: claimsToday('hourly').length,
      limit: effectiveLimit(s.hourlyDailyLimit == null ? 8 : s.hourlyDailyLimit, 'hourly'),
      reward: s.hourlyBonus == null ? 0.5 : s.hourlyBonus,
      nextAvailableAt: null, canClaim: true
    };
  }
  function hourlyView() {
    var h = hourlyInfo();
    var left = Math.max(0, h.limit - h.claimedToday);
    var body;
    if (left <= 0) {
      body = '<p class="badge gold">Today\'s hourly bonus is finished — come back tomorrow</p>';
    } else if (h.canClaim) {
      body = '<button class="btn gold" data-action="hourly-claim">Claim bonus — ' + money(h.reward) + '</button>';
    } else {
      body = '<p class="muted">Wait for the next bonus:</p>' +
        '<div class="hourly-countdown" id="hourlyCountdown" data-next="' +
        esc(h.nextAvailableAt || '') + '">--:--</div>' +
        '<button class="btn gold" disabled>Please wait…</button>';
    }
    return '<div class="card center task-card-head"><img class="task-logo-badge" src="logo-192.png" alt=""><h2>Hourly bonus</h2>' +
      '<p class="muted">Once every hour, a free bonus of <b>' + money(h.reward) + '</b>. ' +
      'Up to ' + plural(h.limit, 'time') + ' a day — you have claimed ' + h.claimedToday + ' today, with <b>' + left + ' left</b>.</p>' +
      body + '</div>' + keepEarningCard('hourly');
  }

  function ticketStatusBadge(status) {
    return status === 'answered' ? '<span class="badge green">Answered</span>'
      : status === 'closed' ? '<span class="badge">Closed</span>'
      : '<span class="badge gold">Pending</span>';
  }
  function supportView() {
    var tickets = S.tickets || [];
    var open = tickets.filter(function (t) { return t.status !== 'closed'; }).length;
    var html = '<h2 style="margin:2px 2px 12px">Support tickets</h2>' +
      '<div class="card task-card-head" style="position:relative;padding-right:44px"><img class="card-logo-badge" src="logo-192.png" alt=""><h3>Open a new ticket</h3>' +
      '<p class="muted small">Describe your problem and send it — you will get a notification when the admin replies. ' +
      'You can keep at most ' + plural(3, 'ticket') + ' open at once (currently ' + open + ' open).</p>' +
      '<form data-form="ticket-create">' +
      '<label class="field">Subject<input type="text" name="subject" required minlength="3" maxlength="120" ' +
      'placeholder="e.g. I did not receive my withdraw payment"></label>' +
      '<label class="field">Write the details<textarea name="message" required minlength="5" maxlength="1000" rows="4" ' +
      'placeholder="Describe the problem in detail"></textarea></label>' +
      '<button class="btn" type="submit">Send ticket</button></form></div>';
    html += '<div class="card"><h3>My ' + plural(tickets.length, 'ticket') + '</h3>' +
      (tickets.length ? tickets.map(function (t) {
        return '<div class="list-row"><div class="grow">' +
          '<div class="title">' + esc(t.subject) + '</div>' +
          '<div class="small muted">' + esc(t.message) + '</div>' +
          (t.adminReply ? '<div class="ticket-reply"><b>Admin reply:</b> ' + esc(t.adminReply) + '</div>' : '') +
          '<div class="small muted">' + fmtDate(t.createdAt) + '</div></div>' +
          '<div style="text-align:right">' + ticketStatusBadge(t.status) +
          (t.status !== 'closed'
            ? '<div class="mt"><button class="btn plain small-btn" data-action="ticket-close" data-id="' + t.id + '">Close</button></div>'
            : '') + '</div></div>';
      }).join('')
        : '<div class="empty"><div class="big">No tickets</div>If you have a problem, tell us using the form above.</div>') +
      '</div>';
    return html;
  }


  /* ---------- birthday / referral contest cards ---------- */
  function birthdayCard() {
    var b = S.birthday;
    if (!b || !b.isBirthday || b.grantedThisYear) return '';
    return '<div class="card campaign-card" style="position:relative;padding-right:44px">' +
      '<img class="card-logo-badge" src="logo-192.png" alt="">' +
      '<div class="row"><span class="ic gold-bg">' + ICONS.cake + '</span>' +
      '<div class="grow"><h3 style="margin:0">Happy birthday!</h3>' +
      '<div class="small muted">Claim your birthday bonus of <b>' +
      money(b.bonus) + '</b> today.</div></div>' +
      '<button class="btn gold small-btn" data-action="birthday-claim">Claim ' +
      money(b.bonus) + '</button></div></div>';
  }
  function refContestCard() {
    var c = S.refContest;
    if (!c) return '';
    var prizes = c.prizes || [300, 150, 75];
    var rows = (c.standings || []).length ? c.standings.map(function (r) {
      return '<div class="list-row"><span class="rank">' + r.rank + '</span>' +
        '<div class="grow"><div class="title">' + esc(r.name) + '</div></div>' +
        '<b>' + plural(r.count, 'referral') + '</b>' +
        (r.rank <= 3 ? '<span class="badge gold">' + money(prizes[r.rank - 1]) + '</span>' : '') +
        '</div>';
    }).join('') : '<p class="muted small">No paid referrals this week yet — be the first!</p>';
    var prev = (c.previousWinners || []).length
      ? '<hr class="sep"><h4>Last week winners</h4>' + c.previousWinners.map(function (w) {
          return '<div class="list-row"><span class="rank">' + w.rank + '</span>' +
            '<div class="grow"><div class="title">' + esc(w.name) + '</div>' +
            '<div class="small muted">' + plural(w.count, 'referral') + '</div></div>' +
            '<b>' + money(w.amount) + '</b></div>';
        }).join('')
      : '';
    return '<div class="card" style="position:relative;padding-right:44px">' +
      '<img class="card-logo-badge" src="logo-192.png" alt="">' +
      '<div class="row"><span class="ic gold-bg">' + ICONS.trophy + '</span>' +
      '<div class="grow"><h3 style="margin:0">Weekly referral contest</h3>' +
      '<div class="small muted">Mon–Sun (Dhaka time) • Most paid referrals win • ' +
      '1st ' + money(prizes[0]) + ', 2nd ' + money(prizes[1]) + ', 3rd ' +
      money(prizes[2]) + '</div></div></div>' +
      '<p class="small" style="margin:10px 0 4px">Your paid referrals this week: <b>' +
      (c.myCount || 0) + '</b>' +
      (c.myRank ? ' • Rank: <b>' + c.myRank + '</b>' : '') + '</p>' + rows + prev +
      '<p class="small muted mt">A referral counts when the bonus is paid ' +
      '(friend joins Telegram).</p></div>';
  }

  /* ---------- v9: article / share / gift views ---------- */
  function articleView() {
    var head = '<div class="card task-card-head" style="padding-right:44px">' +
      '<img class="task-logo-badge" src="logo-192.png" alt=""><h2>Read articles</h2>' +
      '<p class="muted" style="margin:0">Read the article for the full time, then ' +
      'answer the question. Correct answer = reward.</p></div>';
    if (articleSession) {
      var a = articleSession;
      if (a.result) {
        return head + '<div class="card center"><h3>' +
          (a.result.correct ? 'Correct answer!' : 'Wrong answer') + '</h3>' +
          '<p class="muted">' + (a.result.correct
            ? money(a.result.reward) + ' has been added to your balance.'
            : 'No reward this time. The attempt is counted for today.') + '</p>' +
          '<button class="btn" data-action="article-close">Back to articles</button></div>';
      }
      var remain = Math.ceil(a.seconds - (Date.now() - a.startedAt) / 1000);
      var paras = String(a.body || '').split(/\n+/).map(function (para) {
        return '<p>' + esc(para) + '</p>';
      }).join('');
      return head + '<div class="card"><h3>' + esc(a.title) + '</h3>' + paras +
        '<hr class="sep"><h4>' + esc(a.question) + '</h4>' +
        '<div class="quiz-options">' + (a.options || []).map(function (opt, i) {
          return '<button class="btn plain block" style="margin:6px 0;text-align:left" ' +
            'data-action="article-answer" data-option="' + i + '" ' +
            (remain > 0 ? 'disabled' : '') + '>' + esc(opt) + '</button>';
        }).join('') + '</div>' +
        (remain > 0
          ? '<p class="small muted center" id="articleCountdown" data-ready="' +
            (a.startedAt + a.seconds * 1000) + '">Please read… answers unlock in ' +
            plural(remain, 'second') + '</p>'
          : '<p class="small muted center">Choose the correct answer.</p>') +
        '<p class="center"><button class="btn plain small-btn" data-action="article-close">Cancel</button></p></div>';
    }
    var arts = S.articles || [];
    if (!arts.length) {
      return head + '<div class="card"><div class="empty">' +
        '<div class="big">No articles have been added yet</div>' +
        'Articles will appear here as soon as the admin adds them.</div></div>';
    }
    var todayClaims = claimsToday('article');
    return head + arts.map(function (t) {
      var todayThis = todayClaims.filter(function (c) { return c.refId === t.id; }).length;
      var everThis = (S.claims || []).some(function (c) {
        return c.kind === 'article' && c.refId === t.id;
      });
      var limit = effectiveLimit(Math.max(1, t.dailyLimit || 1));
      var done = t.repeatMode === 'once' ? everThis : todayThis >= limit;
      return '<div class="card task-card-head" style="padding-right:44px">' +
        '<img class="task-logo-badge" src="logo-192.png" alt="">' +
        '<div class="row"><div class="grow">' +
        '<div class="title" style="font-weight:700">' + esc(t.title) + '</div>' +
        '<div class="small muted">' + plural(t.seconds, 'second') + ' read • Reward <b>' +
        money(t.reward) + '</b>' +
        (t.repeatMode === 'once' ? ' • Once only'
          : ' • ' + limit + ' per day (' + todayThis + ' done)') +
        '</div></div>' +
        (done ? '<span class="badge green">' +
            (t.repeatMode === 'once' ? 'Completed' : 'Daily limit reached') + '</span>'
          : '<button class="btn small-btn" data-action="article-start" data-id="' +
            t.id + '">Read article</button>') +
        '</div></div>';
    }).join('');
  }
  function shareView() {
    var s = S.settings;
    var done = claimsToday('share').length > 0;
    var remain = shareRun
      ? Math.max(0, Math.ceil(10 - (Date.now() - shareRun.startedAt) / 1000)) : 0;
    var shareText = 'Earn money with BD INCOME — quiz, tasks and referral bonus! Join with my link:';
    var link = referLink();
    var waHref = 'https://wa.me/?text=' +
      encodeURIComponent(shareText + ' ' + link);
    var fbHref = 'https://www.facebook.com/sharer/sharer.php?u=' +
      encodeURIComponent(link);
    var fallbacks = done ? '' :
      '<div class="share-fallbacks">' +
      '<a class="btn plain small-btn" data-action="share-fallback" href="' +
        esc(waHref) + '" target="_blank" rel="noopener">WhatsApp</a>' +
      '<a class="btn plain small-btn" data-action="share-fallback" href="' +
        esc(fbHref) + '" target="_blank" rel="noopener">Facebook</a>' +
      '<button class="btn plain small-btn" data-action="share-copy">' +
        ICONS.copy + ' Copy link</button></div>';
    return '<div class="card center task-card-head">' +
      '<img class="task-logo-badge" src="logo-192.png" alt="">' +
      '<h2>Daily share task</h2>' +
      '<p class="muted">Share BD INCOME with your friends on Facebook or WhatsApp ' +
      'and earn <b>' + money(s.shareReward == null ? 1 : s.shareReward) +
      '</b> once a day.</p>' +
      (done
        ? '<span class="badge green">Claimed today</span>' +
          '<p class="small muted mt">Come back tomorrow for another share reward.</p>'
        : shareRun
          ? '<button class="btn gold" id="shareClaimBtn" data-action="share-claim" ' +
            (remain > 0 ? 'disabled' : '') + '>' +
            (remain > 0 ? 'Please wait… ' + plural(remain, 'second') : 'Claim reward') +
            '</button>' +
            '<p class="small muted mt">Thanks for sharing! Claim when the wait is over.</p>'
          : '<button class="btn gold" data-action="share-start">' + ICONS.social +
            ' Share now</button>') +
      fallbacks +
      '</div>';
  }
  /* ---------------- wallet / refer / profile ---------------- */
  /* ---------- v10: captcha / word / true-false / picture / typing ---------- */
  var CHALLENGE_UI = {
    captcha: { title: 'Captcha task', rewardKey: 'captchaReward',
      limitKey: 'captchaDailyLimit', limitDefault: 10, rewardDefault: 0.5,
      desc: 'Type the code shown in the picture. Letters and numbers are not case-sensitive.' },
    word: { title: 'Word game', rewardKey: 'wordReward',
      limitKey: 'wordDailyLimit', limitDefault: 5, rewardDefault: 1,
      desc: 'The letters of an English word are mixed up. Use the Bangla meaning hint and write the correct word.' },
    truefalse: { title: 'True / False', rewardKey: 'trueFalseReward',
      limitKey: 'trueFalseDailyLimit', limitDefault: 10, rewardDefault: 0.5,
      desc: 'Read the statement and say if it is true or false.' },
    picture: { title: 'Picture quiz', rewardKey: 'pictureReward',
      limitKey: 'pictureDailyLimit', limitDefault: 5, rewardDefault: 1,
      desc: 'Look at the picture and choose the correct answer.' },
    typing: { title: 'Typing task', rewardKey: 'typingReward',
      limitKey: 'typingDailyLimit', limitDefault: 5, rewardDefault: 1,
      desc: 'Match the sentence shown. Capital and small letters do not matter, punctuation differences are forgiven, and there is no speed test. Type it yourself — pasting is not allowed.' }
  };
  function challengeLeft(kind) {
    var cfg = CHALLENGE_UI[kind];
    var s = S.settings;
    var limit = effectiveLimit(
      s[cfg.limitKey] == null ? cfg.limitDefault : s[cfg.limitKey], kind);
    return { limit: limit,
      left: Math.max(0, limit - claimsToday(kind).length) };
  }
  function captchaSvg(session) {
    var cells = (session.cells || []).map(function (c) {
      return '<rect x="' + c[0] + '" y="' + c[1] +
        '" width="0.92" height="0.92" rx="0.22"/>';
    }).join('');
    var noise = (session.noise || []).map(function (n) {
      return '<circle cx="' + n[0] + '" cy="' + n[1] + '" r="0.13"/>';
    }).join('');
    return '<svg class="captcha-img" viewBox="0 0 ' + session.width + ' ' +
      session.height + '" role="img" aria-label="Captcha code picture">' +
      '<g class="captcha-noise">' + noise + '</g>' +
      '<g class="captcha-cells">' + cells + '</g></svg>';
  }
  function challengeView(kind) {
    var cfg = CHALLENGE_UI[kind];
    var s = S.settings;
    var reward = s[cfg.rewardKey] == null ? cfg.rewardDefault : s[cfg.rewardKey];
    var info = challengeLeft(kind);
    var session = challengeSessions[kind];
    var head = '<div class="card center task-card-head">' +
      '<img class="task-logo-badge" src="logo-192.png" alt="">' +
      '<h2>' + cfg.title + '</h2>' +
      '<p class="muted">' + cfg.desc + ' Correct answer pays <b>' +
      money(reward) + '</b>. A wrong answer also uses up one chance. ' +
      'You have <b>' + info.left + ' left</b> today.</p>';
    if (session && session.result) {
      var r = session.result;
      return head + '<div class="' + (r.correct ? 'success-box' : 'error-box') + '">' +
        (r.correct
          ? 'Correct! ' + money(r.reward) + ' has been added to your balance.'
          : 'Wrong answer. The correct answer was: <b>' +
            esc(r.correctAnswer || '') + '</b>') + '</div>' +
        (info.left > 0
          ? '<button class="btn" data-action="challenge-start" data-kind="' +
            kind + '">Next round</button>'
          : '<p class="badge gold">Today\'s ' + cfg.title.toLowerCase() +
            ' ' + (info.left === 1 ? 'round is' : 'rounds are') + ' finished — come back tomorrow</p>') + '</div>';
    }
    if (session && session.challengeId) {
      var body = '';
      if (kind === 'captcha') {
        body = captchaSvg(session) +
          '<form data-form="challenge-answer" class="copy-row challenge-form">' +
          '<input type="hidden" name="kind" value="captcha">' +
          '<input type="text" name="answer" required autocomplete="off" ' +
          'autocapitalize="characters" spellcheck="false" maxlength="8" ' +
          'placeholder="Type the code" aria-label="Captcha code">' +
          '<button class="btn" type="submit">Submit</button></form>' +
          '<p class="center"><button class="btn plain small-btn" ' +
          'data-action="challenge-start" data-kind="captcha">' +
          'New code</button></p>';
      } else if (kind === 'word') {
        body = '<div class="word-scrambled">' +
          esc(session.scrambled || '').split('').map(function (ch) {
            return '<span>' + esc(ch) + '</span>';
          }).join('') + '</div>' +
          '<p class="muted word-hint-line">Meaning hint: ' +
          '<b class="word-hint" lang="bn">' + esc(session.hint || '') +
          '</b> (' + plural(session.length || 0, 'letter') + ')</p>' +
          '<form data-form="challenge-answer" class="copy-row challenge-form">' +
          '<input type="hidden" name="kind" value="word">' +
          '<input type="text" name="answer" required autocomplete="off" ' +
          'autocapitalize="none" spellcheck="false" ' +
          'placeholder="Write the word" aria-label="Your word">' +
          '<button class="btn" type="submit">Submit</button></form>';
      } else if (kind === 'truefalse') {
        body = '<div class="tf-statement">' + esc(session.statement || '') +
          '</div><div class="tf-buttons">' +
          '<button class="btn" data-action="challenge-answer-btn" ' +
          'data-kind="truefalse" data-value="true">True</button>' +
          '<button class="btn gold" data-action="challenge-answer-btn" ' +
          'data-kind="truefalse" data-value="false">False</button></div>';
      } else if (kind === 'picture') {
        body = '<div class="picture-visual" aria-hidden="true">' +
          esc(session.visual || '') + '</div>' +
          '<p class="tf-statement">' + esc(session.question || '') + '</p>' +
          '<div class="quiz-options picture-options">' +
          (session.options || []).map(function (opt, i) {
            return '<button class="quiz-option" ' +
              'data-action="challenge-answer-btn" data-kind="picture" ' +
              'data-value="' + i + '">' + esc(opt) + '</button>';
          }).join('') + '</div>';
      } else { // typing
        body = '<div class="typing-sentence">' +
          esc(session.sentence || '') + '</div>' +
          '<form data-form="challenge-answer" class="challenge-form">' +
          '<input type="hidden" name="kind" value="typing">' +
          '<textarea name="answer" class="typing-input" required rows="3" autocomplete="off" ' +
          'autocapitalize="none" spellcheck="false" ' +
          'placeholder="Type the sentence here" ' +
          'aria-label="Type the sentence"></textarea>' +
          '<button class="btn block mt" type="submit">Submit</button></form>';
      }
      return head + body + '</div>';
    }
    return head + (info.left > 0
      ? '<button class="btn" data-action="challenge-start" data-kind="' +
        kind + '">Start</button>'
      : '<p class="badge gold">Today\'s ' + cfg.title.toLowerCase() +
        ' ' + (info.left === 1 ? 'round is' : 'rounds are') + ' finished — come back tomorrow</p>') + '</div>';
  }

  /* ---------- v10: daily puzzle ---------- */
  function puzzleView() {
    var p = S.puzzle;
    var head = '<div class="card center task-card-head">' +
      '<img class="task-logo-badge" src="logo-192.png" alt="">' +
      '<h2>Daily puzzle</h2>';
    if (!p) {
      return head + '<p class="muted">Today\'s puzzle is loading. ' +
        'Please refresh the page.</p></div>';
    }
    var html = head +
      '<p class="muted">One puzzle for everyone, every day. Solve it to win <b>' +
      money(p.reward) + '</b>. You have <b>' +
      plural(p.attemptsLeft, 'attempt') + ' left</b> today.</p>' +
      '<div class="puzzle-question">' + esc(p.question) + '</div>';
    if (puzzleResult) {
      html += '<div class="' +
        (puzzleResult.correct ? 'success-box' : 'error-box') + '">' +
        (puzzleResult.correct
          ? 'Correct! ' + money(puzzleResult.reward) +
            ' has been added to your balance.'
          : 'That is not the answer.' +
            (puzzleResult.correctAnswer
              ? ' The answer was: <b>' + esc(puzzleResult.correctAnswer) + '</b>'
              : ' Try again — ' + plural(puzzleResult.attemptsLeft, 'attempt') +
                ' left.')) + '</div>';
    }
    if (p.solved) {
      html += '<p class="badge green">Solved today — a new puzzle comes tomorrow</p>';
    } else if (p.attemptsLeft > 0) {
      html += '<form data-form="puzzle-answer" class="copy-row challenge-form">' +
        '<input type="text" name="answer" required autocomplete="off" ' +
        'placeholder="Write your answer" aria-label="Puzzle answer">' +
        '<button class="btn" type="submit">Submit</button></form>';
    } else {
      html += '<p class="badge gold">No attempts left today — come back tomorrow</p>';
    }
    if (p.yesterday) {
      html += '<hr class="sep"><p class="small muted" style="margin:0">' +
        'Yesterday\'s puzzle: ' + esc(p.yesterday.question) + '<br>' +
        'Answer: <b>' + esc(p.yesterday.answer) + '</b></p>';
    }
    return html + '</div>';
  }

  /* ---------- v10: poll / vote task ---------- */
  function pollView() {
    var s = S.settings;
    var limit = effectiveLimit(s.pollDailyLimit == null ? 10 : s.pollDailyLimit, 'poll');
    var left = Math.max(0, limit - claimsToday('poll').length);
    var head = '<div class="card task-card-head" style="padding-right:44px">' +
      '<img class="task-logo-badge" src="logo-192.png" alt="">' +
      '<h2>Poll</h2>' +
      '<p class="muted" style="margin:0">Vote in a poll to earn the reward. ' +
      'One vote per poll. You can vote in <b>' + plural(left, 'more poll') +
      '</b> today.</p></div>';
    var polls = S.polls || [];
    if (!polls.length) {
      return head + '<div class="card"><div class="empty">' +
        '<div class="big">No polls have been added yet</div>' +
        'Polls will appear here as soon as the admin creates them. ' +
        'Until then, earn with quizzes and spins.</div></div>';
    }
    return head + polls.map(function (p) {
      var body;
      if (p.voted || p.ended) {
        body = '<div class="poll-results">' + p.options.map(function (opt, i) {
          var pct = p.percents ? p.percents[i] : 0;
          var count = p.counts ? p.counts[i] : 0;
          return '<div class="poll-result' +
            (p.myOption === i ? ' mine' : '') + '">' +
            '<div class="row"><span class="grow">' + esc(opt) +
            (p.myOption === i ? ' ✓' : '') + '</span>' +
            '<b>' + pct + '%</b> <span class="small muted">(' + count +
            ')</span></div>' +
            '<div class="poll-bar"><span style="width:' + pct +
            '%"></span></div></div>';
        }).join('') + '</div>' +
        '<p class="small muted" style="margin:8px 0 0">' +
        plural(p.totalVotes || 0, 'vote') + ' in total' +
        (p.ended && !p.voted ? ' • This poll has ended' : '') + '</p>';
      } else {
        body = '<div class="quiz-options picture-options">' +
          p.options.map(function (opt, i) {
            return '<button class="quiz-option" data-action="poll-vote" ' +
              'data-id="' + p.id + '" data-option="' + i + '"' +
              (left <= 0 ? ' disabled' : '') + '>' + esc(opt) + '</button>';
          }).join('') + '</div>' +
          (left <= 0
            ? '<p class="small muted mt">Today\'s poll voting limit is ' +
              'reached — come back tomorrow.</p>' : '');
      }
      return '<div class="card task-card-head" style="padding-right:44px">' +
        '<img class="task-logo-badge" src="logo-192.png" alt="">' +
        '<div class="title" style="font-weight:700">' + esc(p.question) +
        '</div><div class="small muted" style="margin-bottom:10px">' +
        'Reward <b>' + money(p.reward) + '</b>' +
        (p.endsAt ? ' • Ends ' + fmtDate(p.endsAt) : '') + '</div>' +
        body + '</div>';
    }).join('');
  }

  /* ---------- v10 admin: polls + daily puzzle ---------- */
  function adminPolls() {
    var polls = (S.admin && S.admin.polls) || [];
    var editing = editingPollId
      ? polls.find(function (p) { return p.id === editingPollId; }) : null;
    var s = S.settings;
    var html = '<div class="card"><h3>' +
      (editing ? 'Edit poll' : 'New poll') + '</h3>' +
      '<p class="muted small">Users vote once per poll and get the reward. ' +
      'Results (%) show after voting. Options cannot be changed after ' +
      'votes have been cast. No polls are seeded — create real ones here.</p>' +
      '<form data-form="poll-admin">' +
      '<input type="hidden" name="id" value="' + (editing ? editing.id : '') + '">' +
      '<label class="field">Question<input type="text" name="question" required ' +
      'maxlength="300" value="' + esc(editing ? editing.question : '') + '"></label>' +
      '<div class="form-grid">' +
      [0, 1, 2, 3].map(function (i) {
        return '<label class="field">Option ' + (i + 1) +
          (i > 1 ? ' (optional)' : '') +
          '<input type="text" name="opt' + i + '" maxlength="80" value="' +
          esc(editing && editing.options[i] ? editing.options[i] : '') +
          '"></label>';
      }).join('') + '</div>' +
      '<div class="form-grid">' +
      '<label class="field">Reward (৳)<input type="number" name="reward" ' +
      'required min="0" step="any" value="' +
      (editing ? editing.reward : (s.pollReward == null ? 0.5 : s.pollReward)) +
      '"></label>' +
      '<label class="field">Ends at (optional)<input type="datetime-local" ' +
      'name="endsAt" value="' +
      (editing && editing.endsAt
        ? localDateTimeValue(editing.endsAt) : '') + '"></label>' +
      '<label class="field">Status<select name="active">' +
      '<option value="1"' + (!editing || editing.active ? ' selected' : '') +
      '>On</option><option value="0"' +
      (editing && !editing.active ? ' selected' : '') +
      '>Off</option></select></label></div>' +
      '<div class="row"><button class="btn small-btn" type="submit">' +
      (editing ? 'Save' : 'Add poll') + '</button>' +
      (editing ? '<button class="btn plain small-btn" type="button" ' +
        'data-action="poll-edit-cancel">Cancel</button>' : '') +
      '</div></form></div>';
    html += '<div class="card"><h3>All polls (' + polls.length + ')</h3>' +
      (polls.length ? polls.map(function (p) {
        var results = p.options.map(function (opt, i) {
          return esc(opt) + ': ' + ((p.counts && p.counts[i]) || 0);
        }).join(' • ');
        return '<div class="list-row"><div class="grow">' +
          '<div class="title">' + esc(p.question) + '</div>' +
          '<div class="small muted">' + results + '<br>' +
          plural(p.totalVotes || 0, 'vote') + ' • Reward ' + money(p.reward) +
          (p.endsAt ? ' • Ends ' + fmtDate(p.endsAt) : '') +
          (p.active ? '' : ' • Off') + '</div></div>' +
          '<div class="row"><button class="btn plain small-btn" ' +
          'data-action="poll-edit" data-id="' + p.id + '">Edit</button>' +
          '<button class="btn danger small-btn" data-action="poll-delete" ' +
          'data-id="' + p.id + '">Delete</button></div></div>';
      }).join('')
      : '<div class="empty"><div class="big">No polls yet</div>' +
        'Add the first poll using the form above.</div>') + '</div>';
    return html;
  }
  function adminPuzzle() {
    var override = S.admin && S.admin.puzzleOverride;
    var today = S.admin && S.admin.puzzleToday;
    var html = '<div class="card"><h3>Daily puzzle</h3>' +
      '<p class="muted small">Every day one riddle from the built-in bank ' +
      'is shown to all users (same for everyone, picked by date). ' +
      'Correct answer pays the puzzle reward from Settings, once per ' +
      'day. You can override today\'s puzzle below.</p>';
    if (today) {
      html += '<p class="small">Today\'s puzzle: <b>' +
        esc(today.question) + '</b><br>Accepted answer(s): ' +
        esc((today.answers || []).join(', ')) +
        (today.overridden ? ' <span class="badge gold">Admin override</span>' : '') +
        '</p>';
    }
    html += '<form data-form="puzzle-admin">' +
      '<label class="field">Override question for today' +
      '<input type="text" name="question" required maxlength="500" value="' +
      esc(override ? override.question : '') + '"></label>' +
      '<label class="field">Accepted answers ' +
      '<span class="hint">(comma separated, e.g. clock, a clock)</span>' +
      '<input type="text" name="answers" required value="' +
      esc(override ? (override.answers || []).join(', ') : '') + '"></label>' +
      '<div class="row"><button class="btn small-btn" type="submit">' +
      'Set today\'s puzzle</button>' +
      (override ? '<button class="btn plain small-btn" type="button" ' +
        'data-action="puzzle-clear">Remove override</button>' : '') +
      '</div></form></div>';
    return html;
  }

  function walletView() {
    var u = S.user;
    var html = '<h2 style="margin:2px 2px 12px">Wallet</h2>' +
      '<div class="card wallet-card ' + planThemeClass(currentPlan() && currentPlan().plan) +
      '"><div class="label">Current balance ' + planBadge() + '</div>' +
      '<div class="amount">' + money(u.balance) + '</div>' +
      '<div class="wallet-stats wallet-stats-2"><div><div class="n">' + money(u.totalEarned) + '</div><div class="t">Total earned</div></div>' +
      '<div><div class="n">' + money(u.totalWithdrawn) + '</div><div class="t">Total withdrawn</div></div></div>' +
      '<div class="wallet-stats wallet-stats-2"><div><div class="n">' +
      money(S.referralBalance || 0) + '</div><div class="t">Referral balance</div></div>' +
      '<div><div class="n">' + money(S.workBalance || 0) +
      '</div><div class="t">Plan / work balance</div></div></div></div>';
    // v61: no rule explanations on the page. The form is
    // always usable; if a submit is blocked, the server/core
    // error toast explains (buy a plan / exact amount needed).
    html += '<div class="card" style="position:relative"><img class="card-logo-badge" src="logo-192.png" alt=""><h3>Withdraw money</h3>' +
      '<form data-form="withdraw" novalidate>' +
      '<div class="field"><span class="field-label">Method</span>' +
      '<div class="wd-methods" role="radiogroup" aria-label="Withdraw method">' +
      '<label class="wd-method wd-method-recharge wd-method-main"><input type="radio" name="method" value="recharge" checked>' +
      '<span class="wd-method-name">Mobile Recharge</span><span class="wd-method-sub">All operators</span></label>' +
      '</div>' +
      '<button type="button" class="btn plain small-btn wd-more-btn" data-action="wd-more" aria-expanded="false">More payment options (bKash / Nagad) ▾</button>' +
      '<div class="wd-methods wd-more-methods" id="wdMoreMethods" hidden>' +
      '<label class="wd-method wd-method-bkash"><input type="radio" name="method" value="bKash">' +
      '<span class="wd-method-name">bKash</span><span class="wd-method-sub">Send money</span></label>' +
      '<label class="wd-method wd-method-nagad"><input type="radio" name="method" value="Nagad">' +
      '<span class="wd-method-name">Nagad</span><span class="wd-method-sub">Send money</span></label>' +
      '</div></div><div class="form-grid">' +
      '<label class="field" id="wdOperatorWrap">Operator<select name="operator" id="wdOperator">' +
      C.RECHARGE_OPERATORS.map(function (op) { return '<option value="' + op + '">' + op + '</option>'; }).join('') +
      '</select></label>' +
      '<label class="field">Number<input type="tel" name="number" maxlength="11" placeholder="01XXXXXXXXX"></label>' +
      '<label class="field">Amount (৳)<input type="number" name="amount" id="wdAmount" step="any" inputmode="decimal">' +
      '<span class="hint" style="display:block;margin-top:5px">Enter how much you want to withdraw.</span></label>' +
      '</div><button class="btn" type="submit">Send withdraw request</button></form></div>';
    if (S.withdraws.length) {
      html += '<div class="card"><h3>Withdraw history</h3>' + S.withdraws.map(function (w) {
        var badge = w.status === 'paid' ? '<span class="badge green">Paid</span>'
          : w.status === 'rejected' ? '<span class="badge red">Rejected</span>'
          : '<span class="badge gold">Pending</span>';
        return '<div class="list-row"><div class="grow"><div class="title">' +
          esc(w.method === 'recharge' ? 'Mobile recharge (' + (w.operator || '') + ')' : w.method) +
          ' • ' + esc(w.number) + '</div>' +
          '<div class="small muted">' + fmtDate(w.createdAt) +
          ((w.referralAmount || w.workAmount)
            ? ' • Referral ' + money(w.referralAmount || 0) +
              ' / Plan-work ' + money(w.workAmount || 0) : '') +
          (w.note ? ' • ' + esc(w.note) : '') + '</div></div>' +
          '<div style="text-align:right"><div style="font-weight:700">' + money(w.amount) + '</div>' + badge + '</div></div>';
      }).join('') + '</div>';
    }
    html += '<div class="card"><h3>All transactions</h3>' +
      (S.ledger.length ? S.ledger.map(ledgerRow).join('')
        : '<div class="empty"><div class="big">No transactions yet</div>Start earning with a quiz or a spin.</div>') +
      '</div>';
    return html;
  }

  function referView() {
    var s = S.settings;
    var paid = S.referrals.filter(function (r) { return r.status !== 'pending'; });
    var pending = S.referrals.filter(function (r) { return r.status === 'pending'; });
    var totalRefEarn = paid.reduce(function (sum, r) { return sum + r.amount; }, 0);
    var pendingAmount = pending.reduce(function (sum, r) { return sum + r.amount; }, 0);
    var html = '<h2 style="margin:2px 2px 12px">Earn by referring</h2>' +
      '<div class="card center"><p class="muted" style="margin-top:0">When a friend opens an account with your code, joins Telegram, <b style="font-size:20px;color:var(--green-ink)">' + money(s.referralBonus) + '</b><br>' +
      'will be added to your balance. Until then, the bonus stays pending.</p>' +
      '<div class="refer-code">' + esc(S.user.referralCode) + '</div>' +
      '<p><button class="btn plain small-btn" data-action="copy" data-text="' + esc(S.user.referralCode) + '">' + ICONS.copy + ' Copy code</button></p>' +
      '<div class="copy-row"><input type="text" readonly value="' + esc(referLink()) + '" id="referLinkInput">' +
      '<button class="btn" data-action="copy" data-text="' + esc(referLink()) + '">Copy link</button></div>' +
      '<p class="small muted">Send the link to your friends — if they open an account from the link, the code will be filled in automatically.</p>' +
      '<p class="small" style="margin:8px 0 0"><b>Unlimited referrals</b> — refer as many people as you want, with a plan or without a plan. Referral bonus and commission always work. ' +
      'When your referred friend buys a plan for the first time, you also get <b>' +
      money(s.refPlanBonus == null ? 30 : s.refPlanBonus) +
      ' referral plan bonus</b>. Referral withdraw minimum is ' + money(200) + ' and a package is required to withdraw. ' +
      'bKash/Nagad minimum is ' + money(50) +
      ', mobile recharge minimum is ' + money(20) + '.</p>' +
      '<hr class="sep"><p style="margin:0">On top of that, you will earn <b>' +
      (s.referralCommissionPercent == null ? 5 : s.referralCommissionPercent) +
      '% commission</b> on every earning of a friend you referred.<br>Total commission earned so far <b>' +
      money(S.commissionTotal || 0) + '</b>.</p>' +
      '<p class="small muted" style="margin:8px 0 0">And from the people your referred friends refer, ' +
      'you will also earn <b>' + (s.referralCommission2Percent == null ? 2 : s.referralCommission2Percent) +
      '% level 2 commission</b> on their earnings too. Level 2 commission earned so far <b>' +
      money(S.commission2Total || 0) + '</b>.</p></div>';
    html += '<div class="card"><h3>Your referrals (' + plural(S.referrals.length, 'person') + ' • earned ' + money(totalRefEarn) +
      (pending.length ? ' • pending ' + money(pendingAmount) : '') + ')</h3>' +
      (S.referrals.length ? S.referrals.map(function (r) {
        var isPending = r.status === 'pending';
        return '<div class="list-row"><div class="grow"><div class="title">' + esc(r.referredName || 'New user') +
          ' ' + planChip(r.referredPlan) + '</div>' +
          '<div class="small muted">' + fmtDate(r.createdAt) +
          (isPending ? ' • Waiting for Telegram join' : '') +
          (r.commissionEarned ? ' • Commission earned ' + money(r.commissionEarned) : '') + '</div></div>' +
          (isPending
            ? '<span class="badge gold">Pending ' + money(r.amount) + '</span>'
            : '<span class="amount-plus">+' + money(r.amount).replace('৳ ', '৳') + '</span>') + '</div>';
      }).join('') : '<div class="empty"><div class="big">No one has joined with your code yet</div>Share your link to get your first referral bonus.</div>') +
      '</div>';
    html += refContestCard();
    return html;
  }

  function pushProfileRow() {
    var note, btn = '';
    if (isInApk()) {
      note = nativeFcmToken()
        ? 'On — admin updates reach this phone.'
        : 'Allow notifications for BD INCOME in phone settings.';
    } else if (!pushSupported()) {
      note = 'Not available in this app — open amar-jersey.com in Chrome to turn it on.';
    } else if (typeof Notification !== 'undefined' && Notification.permission === 'denied') {
      note = 'Blocked — allow notifications for this site in your browser settings.';
    } else if (S.pushSubscribed) {
      note = 'On — admin updates reach this phone.';
      btn = '<button class="btn plain small-btn" data-action="push-disable">Turn off</button>';
    } else {
      note = 'Get payment and new-task updates on your phone.';
      btn = '<button class="btn gold small-btn" data-action="push-enable">' + ICONS.bell + ' Enable</button>';
    }
    return '<div class="list-row"><div class="grow"><div class="title">Push notifications</div>' +
      '<div class="small muted">' + note + '</div></div>' + btn + '</div>';
  }
  function profileView() {
    var u = S.user;
    return '<h2 style="margin:2px 2px 12px">Profile</h2><div class="card profile-head-card ' +
      planThemeClass(currentPlan() && currentPlan().plan) + '">' +
      '<div class="row"><span class="profile-avatar"><img src="logo-192.png" alt=""></span>' +
      '<div class="grow"><div style="font-weight:700;font-size:19px">' + esc(u.name) +
      ' ' + planBadge() + '</div>' +
      '<div class="small muted">' + esc(u.email) + ' • ' + esc(u.phone) + '</div>' +
      '<div class="small muted">Joined ' + fmtDate(u.createdAt) + '</div></div></div></div>' +
      '<div class="card">' +
      '<div class="list-row"><div class="grow"><div class="title">Balance</div>' +
        '<div class="small muted">Referral ' + money(S.referralBalance || 0) +
        ' • Plan / work ' + money(S.workBalance || 0) + '</div></div><b>' + money(u.balance) + '</b></div>' +
      '<div class="list-row"><div class="grow"><div class="title">Your level</div>' +
        '<div class="small muted">Your level rises as your referrals and total earnings grow, with a bonus of ' + money(S.settings.levelBonus || 10) + ' per level</div></div>' +
        levelBadge(u) + '</div>' +
      '<div class="list-row"><div class="grow"><div class="title">Your plan</div>' +
        '<div class="small muted"><b>' + currentPlanText() + '</b>' +
        (currentPlan() ? '' : '<br>Get an extra bonus on every earning with a plan') +
        '</div></div>' + planBadge() + ' ' +
        '<button class="btn gold small-btn" data-action="go" data-view="plans">' + ICONS.crown + ' Plans</button></div>' +
      '<div class="list-row"><div class="grow"><div class="title">Referral code</div></div><b>' + esc(u.referralCode) + '</b></div>' +
      '<div class="list-row"><div class="grow"><div class="title">Telegram join</div></div>' +
        (u.telegramJoined ? '<span class="badge green">Joined</span>' : '<span class="badge red">Not joined</span>') + '</div>' +
      (pushPublicKey() ? pushProfileRow() : '') +
      '<div class="list-row dob-row"><div class="grow"><div class="title">Date of birth</div>' +
        '<div class="small muted">' + (((S.birthday && S.birthday.dateOfBirth) || u.dateOfBirth)
          ? 'Set — birthday bonus ' + money((S.birthday && S.birthday.bonus) != null ? S.birthday.bonus : (S.settings.birthdayBonus == null ? 10 : S.settings.birthdayBonus)) + ' every year'
          : 'Set it once (it can only be set once) and get a ' + money(S.settings.birthdayBonus == null ? 10 : S.settings.birthdayBonus) + ' bonus on your birthday') +
        '</div></div>' +
        (((S.birthday && S.birthday.dateOfBirth) || u.dateOfBirth)
          ? '<span class="badge green">' + esc((S.birthday && S.birthday.dateOfBirth) || u.dateOfBirth) + '</span>'
          : '<form data-form="dob" class="copy-row dob-form">' +
            '<input type="date" name="dob" required max="' +
            (function () { var d = new Date();
              return d.getFullYear() + '-' +
                ('0' + (d.getMonth() + 1)).slice(-2) + '-' +
                ('0' + d.getDate()).slice(-2); })() +
            '" aria-label="Date of birth">' +
            '<button class="btn gold small-btn" type="submit">Save</button></form>') +
        '</div>' +
      '<div class="list-row"><div class="grow"><div class="title">Dark mode</div>' +
        '<div class="small muted">A dark theme that is easy on the eyes</div></div>' +
        '<button class="btn plain small-btn" data-action="theme-toggle">' +
        (currentTheme() === 'dark' ? ICONS.sun + ' Light mode' : ICONS.moon + ' Dark mode') + '</button></div>' +
      '<div class="list-row"><div class="grow"><div class="title">Support ticket</div>' +
        '<div class="small muted">Report a problem and the admin will reply</div></div>' +
        '<button class="btn plain small-btn" data-action="go" data-view="support">' +
        ICONS.support + ' Open ticket</button></div>' +
      '<div class="list-row"><div class="grow"><div class="title">Telegram channel</div>' +
        '<div class="small muted">' + esc(telegramHandle()) + ' — join for updates and payment news</div></div>' +
        '<a class="btn gold small-btn" href="' + esc(telegramLink()) + '" target="_blank" rel="noopener">' +
        ICONS.telegram + ' Join</a></div>' +
      '</div>' + apkDownloadCard() + supportCard() +
      '<button class="btn danger block" data-action="logout">Log out</button>';
  }

  function notificationsView() {
    var list = S.notifications || [];
    return '<h2 style="margin:2px 2px 12px">Notifications</h2>' +
      (S.unreadNotifications > 0
        ? '<p><button class="btn plain small-btn" data-action="mark-read">Mark all as read (' +
          S.unreadNotifications + ' new)</button></p>' : '') +
      '<div class="card">' +
      (list.length ? list.map(function (n) {
        return '<div class="list-row' + (n.read ? '' : ' notif-unread') + '">' +
          '<span class="ic">' + ICONS.bell + '</span>' +
          '<div class="grow"><div class="title">' + esc(n.title) +
          (n.read ? '' : ' <span class="badge gold">New</span>') + '</div>' +
          '<div class="small muted">' + esc(n.body) + '</div>' +
          '<div class="small muted">' + fmtDate(n.createdAt) + '</div></div></div>';
      }).join('')
        : '<div class="empty"><div class="big">No notifications</div>New updates will appear here.</div>') +
      '</div>';
  }

  /* ---------------- admin views ---------------- */
  function adminGateView() {
    if (SUPABASE_MODE) {
      if (!S.user) {
        return '<div class="auth-wrap"><div class="card center">' +
          '<img class="auth-logo" src="logo-512.png" alt="">' +
          '<h2>Admin panel</h2><p class="muted">Log in with an admin account first, then come to this page.</p>' +
          '<a class="btn block" href="#" data-action="go" data-view="home">Go to the login page</a></div></div>';
      }
      return '<div class="auth-wrap"><div class="card center">' +
        '<img class="auth-logo" src="logo-512.png" alt="">' +
        '<h2>No admin permission</h2><p class="muted">This account (' + esc(S.user.email) + ') is not an admin. ' +
        'Run the command below in the SQL Editor of the Supabase dashboard to make yourself an admin:</p>' +
        '<div class="refer-code" style="font-size:13px;letter-spacing:0;text-align:left;word-break:break-all">' +
        'update public.profiles set is_admin = true where email = \'' + esc(S.user.email) + '\';</div>' +
        '<p class="mt"><button class="btn" data-action="reload">Done, check again</button></p></div></div>';
    }
    return '<div class="auth-wrap"><div class="card center">' +
      '<img class="auth-logo" src="logo-512.png" alt="">' +
      '<h2>Admin panel</h2><p class="muted">Enter the admin password.</p>' +
      (authError ? '<div class="error-box">' + esc(authError) + '</div>' : '') +
      '<form data-form="admin-login"><label class="field" style="text-align:left">Password' +
      '<input type="password" name="password" required autocomplete="current-password" placeholder="••••••••"></label>' +
      '<button class="btn block" type="submit">Enter panel</button></form></div></div>';
  }

  function adminView() {
    if (!S.admin) return adminGateView();
    var tabs = [['dashboard', 'Dashboard'], ['withdraws', 'Withdraws'], ['users', 'Users'],
      ['quiz', 'Quiz'], ['ad', 'Ad Tasks'], ['youtube', 'YouTube Tasks'],
      ['social', 'Social Tasks'], ['video', 'Video Tasks'], ['proof', 'Proof Tasks'],
      ['visit', 'Website Visit'], ['article', 'Articles'], ['gift', 'Gift Shop'],
      ['search', 'Search Tasks'], ['polls', 'Polls'], ['puzzle', 'Daily Puzzle'],
      ['refcontest', 'Referral Contest'],
      ['promo', 'Promo Codes'], ['contest', 'Quiz Contest'],
      ['luckydraw', 'Lucky Draw'], ['tickets', 'Support Tickets'],
      ['plans', 'Plan Orders'],
      ['notifications', 'Notifications'], ['reports', 'Reports'],
      ['settings', 'Settings'], ['ledger', 'Ledger and Backup']];
    var html = '<div class="admin-panel"><div class="admin-head"><img src="logo-192.png" alt="">' +
      '<div class="grow"><h1>Admin panel</h1><div class="small muted">' +
      (SUPABASE_MODE ? 'Supabase database connected — all user data is here.'
        : 'Local preview mode — data is only in this browser. To go live for everyone, add Supabase following the README.') +
      '</div></div>' +
      (SUPABASE_MODE ? '' : '<button class="btn plain small-btn" data-action="admin-logout">Leave panel</button>') +
      '</div>';
    function tabBadge(t) {
      if (t[0] === 'withdraws' && S.admin.stats.pendingWithdraws) return ' (' + S.admin.stats.pendingWithdraws + ')';
      if (t[0] === 'proof' && S.admin.stats.pendingProofs) return ' (' + S.admin.stats.pendingProofs + ')';
      if (t[0] === 'tickets' && S.admin.stats.openTickets) return ' (' + S.admin.stats.openTickets + ')';
      if (t[0] === 'plans' && S.admin.stats.pendingPlanOrders) return ' (' + S.admin.stats.pendingPlanOrders + ')';
      if (t[0] === 'gift' && S.admin.stats.pendingGiftOrders) return ' (' + S.admin.stats.pendingGiftOrders + ')';
      return '';
    }
    html += '<div class="admin-tabs-wrap"><div class="admin-tabs-bar">' +
      '<div class="chips admin-tabs" role="tablist" aria-label="Admin sections">' +
      tabs.map(function (t) {
        return '<button class="chip' + (adminTab === t[0] ? ' active' : '') +
          '" role="tab" aria-selected="' + (adminTab === t[0] ? 'true' : 'false') +
          '" data-action="admin-tab" data-tab="' + t[0] + '">' + t[1] + tabBadge(t) + '</button>';
      }).join('') + '</div>' +
      '<button class="admin-sections-btn" data-action="admin-menu" aria-haspopup="menu" ' +
      'aria-expanded="' + (adminMenuOpen ? 'true' : 'false') + '" ' +
      'aria-label="All admin sections" title="All sections">' +
      '<span class="admin-sections-grid" aria-hidden="true">' +
      '<i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i></span>' +
      '<span class="admin-sections-label">All sections</span></button></div>' +
      (adminMenuOpen
        ? '<div class="admin-sections-menu" role="menu" aria-label="All admin sections">' +
          tabs.map(function (t) {
            return '<button class="admin-sections-item' + (adminTab === t[0] ? ' active' : '') +
              '" role="menuitem" data-action="admin-tab" data-tab="' + t[0] + '">' +
              '<span>' + t[1] + tabBadge(t) + '</span>' +
              (adminTab === t[0] ? '<span class="admin-sections-check">' + ICONS.check + '</span>' : '') +
              '</button>';
          }).join('') + '</div>'
        : '') + '</div>';
    if (adminTab === 'dashboard') html += adminDashboard();
    else if (adminTab === 'withdraws') html += adminWithdraws();
    else if (adminTab === 'users') html += adminUsers();
    else if (adminTab === 'quiz') html += adminQuiz();
    else if (adminTab === 'ad') html += adminTasks('ad');
    else if (adminTab === 'youtube') html += adminTasks('youtube');
    else if (adminTab === 'social') html += adminExtraTasks('social');
    else if (adminTab === 'video') html += adminExtraTasks('video');
    else if (adminTab === 'proof') html += adminProof();
    else if (adminTab === 'visit') html += adminExtraTasks('visit');
    else if (adminTab === 'article') html += adminArticles();
    else if (adminTab === 'gift') html += adminGifts();
    else if (adminTab === 'search') html += adminExtraTasks('search');
    else if (adminTab === 'polls') html += adminPolls();
    else if (adminTab === 'puzzle') html += adminPuzzle();
    else if (adminTab === 'refcontest') html += adminRefContest();
    else if (adminTab === 'promo') html += adminPromo();
    else if (adminTab === 'contest') html += adminContest();
    else if (adminTab === 'luckydraw') html += adminLuckyDraw();
    else if (adminTab === 'tickets') html += adminTickets();
    else if (adminTab === 'plans') html += adminPlans();
    else if (adminTab === 'notifications') html += adminNotifications();
    else if (adminTab === 'reports') html += adminReports();
    else if (adminTab === 'settings') html += adminSettings();
    else if (adminTab === 'ledger') html += adminLedger();
    return html + '</div>';
  }

  function statCard(n, t) {
    return '<div class="stat-card"><div class="n">' + n + '</div><div class="t">' + t + '</div></div>';
  }
  function adminDashboard() {
    var st = S.admin.stats;
    var html = '<div class="stat-grid">' +
      statCard(st.totalUsers, 'Total users') +
      statCard(money(st.totalBalance), 'Total user balance (liability)') +
      statCard(money(st.totalEarned), 'Total earnings paid out') +
      statCard(money(st.totalWithdrawn), 'Total payments made') +
      statCard(st.pendingWithdraws, 'Pending withdraws (' + money(st.pendingAmount) + ')') +
      statCard(st.todayClaims, 'Tasks completed today') +
      statCard(money(st.todayEarned), 'Rewards paid today') +
      statCard((st.pendingProofs || 0), 'Proofs awaiting review') +
      statCard((st.pendingReferrals || 0), 'Pending referral bonuses') +
      statCard((st.openTickets || 0), 'Open support tickets') +
      statCard((st.drawTicketsThisWeek || 0), 'Lucky draw tickets this week') +
      statCard((st.pendingPlanOrders || 0), 'Pending plan orders') +
      statCard((st.pendingGiftOrders || 0), 'Pending gift orders') +
      statCard((st.activePlans || 0), 'Active plans') +
      statCard(SUPABASE_MODE ? 'Supabase' : 'Local', 'Database mode') +
      '</div>';
    var pending = S.admin.withdraws.filter(function (w) { return w.status === 'pending'; });
    html += '<div class="card"><h3>Pending withdraws</h3>' +
      (pending.length ? pending.slice(0, 5).map(adminWithdrawRow).join('')
        : '<p class="muted">No withdraws are pending.</p>') + '</div>';
    html += '<div class="card"><h3>Recent users</h3>' +
      (S.admin.users.length ? S.admin.users.slice(0, 5).map(function (u) {
        return '<div class="list-row"><div class="grow"><div class="title">' + esc(u.name) + '</div>' +
          '<div class="small muted">' + esc(u.phone) + ' • ' + fmtDate(u.createdAt) + '</div></div><b>' + money(u.balance) + '</b></div>';
      }).join('') : '<p class="muted">There are no users yet.</p>') + '</div>';
    return html;
  }
  function adminWithdrawRow(w) {
    var badge = w.status === 'paid' ? '<span class="badge green">Paid</span>'
      : w.status === 'rejected' ? '<span class="badge red">Rejected</span>' : '<span class="badge gold">Pending</span>';
    var actions = w.status === 'pending'
      ? '<div class="row"><button class="btn small-btn" data-action="wd-approve" data-id="' + w.id + '">Mark paid</button>' +
        '<button class="btn danger small-btn" data-action="wd-reject" data-id="' + w.id + '">Reject (refund)</button></div>' : '';
    return '<div class="list-row"><div class="grow"><div class="title">' + esc(w.userName || '') + ' — ' + money(w.amount) + '</div>' +
      '<div class="small muted">' +
      esc(w.method === 'recharge' ? 'Mobile recharge (' + (w.operator || '') + ')' : w.method) +
      ' ' + esc(w.number) + ' • ' + fmtDate(w.createdAt) +
      (w.note ? ' • ' + esc(w.note) : '') + '</div>' +
      '<div class="small"><span class="badge green">Referral ' +
      money(w.referralAmount || 0) + '</span> <span class="badge gold">Plan-work ' +
      money(w.workAmount == null ? w.amount : w.workAmount) +
      '</span></div></div>' + badge + actions + '</div>';
  }
  function adminWithdraws() {
    return '<div class="card"><h3>All withdraw requests</h3>' +
      '<p class="muted small">First send the money from your own bKash/Nagad (for recharge, recharge the operator number), then tap “Mark paid”. Rejecting returns the money to the user balance.</p>' +
      (S.admin.withdraws.length ? S.admin.withdraws.map(adminWithdrawRow).join('')
        : '<div class="empty"><div class="big">No withdraw requests</div></div>') + '</div>';
  }
  function adminPlans() {
    var orders = S.admin.planOrders || [];
    var pending = orders.filter(function (o) { return o.status === 'pending'; });
    function row(o) {
      var badge = o.status === 'approved' ? '<span class="badge green">Activated</span>'
        : o.status === 'rejected' ? '<span class="badge red">Rejected</span>'
        : '<span class="badge gold">Pending</span>';
      var actions = o.status === 'pending'
        ? '<div class="row"><button class="btn small-btn" data-action="plan-approve" data-id="' + o.id + '">Approve</button>' +
          '<button class="btn danger small-btn" data-action="plan-reject" data-id="' + o.id + '">Reject</button></div>' : '';
      return '<div class="list-row"><div class="grow"><div class="title">' +
        esc(o.userName || '') + ' — ' + planName(o.plan) + ' plan, ' + money(o.amount) +
        ' ' + planChip(o.plan) + '</div>' +
        '<div class="small muted">Paid via <b>' + esc(o.method || 'bKash') +
        '</b> • Sent from: ' + esc(o.senderNumber) + ' • TrxID: <b>' + esc(o.trxId) +
        '</b> • ' + fmtDate(o.createdAt) + '</div></div>' + badge + actions + '</div>';
    }
    return '<div class="card"><h3>Plan orders (' + pending.length + ' pending)</h3>' +
      '<p class="muted small">First check your own bKash/Nagad app (the method is ' +
      'shown on each order) to match the TrxID and confirm the money arrived, ' +
      'then approve — the plan will start immediately.</p>' +
      (orders.length ? orders.map(row).join('')
        : '<div class="empty"><div class="big">No plan orders</div></div>') + '</div>';
  }
  // A user's effective daily earning limit: admin override when
  // set, else the plan daily cap.
  function userDailyCap(u) {
    if (u.dailyCapOverride != null && Number(u.dailyCapOverride) > 0) {
      return Number(u.dailyCapOverride);
    }
    var active = u.plan && u.plan !== 'free' && u.planExpiresAt &&
      new Date(u.planExpiresAt) > new Date();
    return planDailyCap(active ? u.plan : 'free');
  }
  function adminUsers() {
    var q = adminUserSearch.toLowerCase();
    var users = S.admin.users.filter(function (u) {
      return !q || u.name.toLowerCase().indexOf(q) > -1 || u.phone.indexOf(q) > -1 || u.email.indexOf(q) > -1;
    });
    var html = '<div class="card"><h3>Users (' + S.admin.users.length + ')</h3>' +
      '<input type="text" id="userSearch" placeholder="Search by name, number or email" value="' + esc(adminUserSearch) + '">';
    if (adminAdjustUserId) {
      var target = S.admin.users.find(function (u) { return u.id === adminAdjustUserId; });
      if (target) {
        html += '<form data-form="adjust" class="mt"><div class="notice-box" style="margin-bottom:10px">' +
          esc(target.name) + ' — current balance ' + money(target.balance) +
          '. Enter a positive number to add, a negative number to deduct (e.g. -20).</div>' +
          '<input type="hidden" name="userId" value="' + target.id + '">' +
          '<div class="form-grid"><label class="field">Amount (৳)<input type="number" name="amount" required step="any" placeholder="50"></label>' +
          '<label class="field">Reason<input type="text" name="reason" placeholder="e.g. Festival bonus"></label></div>' +
          '<div class="row"><button class="btn small-btn" type="submit">Update balance</button>' +
          '<button class="btn plain small-btn" type="button" data-action="adjust-cancel">Cancel</button></div></form>';
      }
    }
    if (adminResetPwUserId) {
      var pwTarget = S.admin.users.find(function (u) { return u.id === adminResetPwUserId; });
      if (pwTarget) {
        html += '<form data-form="reset-password" class="mt"><div class="notice-box" style="margin-bottom:10px">' +
          'Set a new password for <b>' + esc(pwTarget.name) + '</b> (' + esc(pwTarget.email) + '). ' +
          'The old password cannot be shown. Tell the user their new password after saving.</div>' +
          '<input type="hidden" name="userId" value="' + pwTarget.id + '">' +
          '<div class="form-grid"><label class="field">New password<input type="password" name="newPassword" required minlength="6" autocomplete="new-password" placeholder="At least 6 characters"></label>' +
          '<label class="field">Confirm new password<input type="password" name="confirmPassword" required minlength="6" autocomplete="new-password" placeholder="Type it again"></label></div>' +
          '<div class="row"><button class="btn small-btn" type="submit">Reset password</button>' +
          '<button class="btn plain small-btn" type="button" data-action="reset-pw-cancel">Cancel</button></div></form>';
      }
    }
    html += '<div class="table-scroll mt"><table class="admin-table admin-table-cards"><thead><tr>' +
      '<th>Name</th><th>Contact</th><th>Balance</th><th>Total earned</th><th>Referral code</th><th>Plan</th><th>Daily limit</th><th>Status</th><th>Action</th>' +
      '</tr></thead><tbody>' +
      users.map(function (u) {
        return '<tr><td data-label="Name"><b>' + esc(u.name) + '</b><br><span class="small muted">' + fmtDate(u.createdAt) + '</span></td>' +
          '<td data-label="Contact">' + esc(u.phone) + '<br><span class="small muted">' + esc(u.email) + '</span></td>' +
          '<td data-label="Balance"><b>' + money(u.balance) + '</b></td><td data-label="Total earned">' + money(u.totalEarned) + '</td>' +
          '<td data-label="Referral code">' + esc(u.referralCode) + '</td>' +
          '<td data-label="Plan">' + (u.plan && u.plan !== 'free' && u.planExpiresAt && new Date(u.planExpiresAt) > new Date()
            ? planChip(u.plan) + '<br><span class="small muted">' +
              fmtDate(u.planExpiresAt) + '</span>'
            : '<span class="badge">Free</span>') +
          '<div class="row" style="margin-top:6px"><select id="planSet-' + u.id + '">' +
          '<option value="free">Free</option>' +
          PLAN_DEFS.map(function (d) {
            return '<option value="' + d.id + '"' + (u.plan === d.id ? ' selected' : '') + '>' + d.name + '</option>';
          }).join('') + '</select>' +
          '<button class="btn plain small-btn" data-action="plan-set" data-id="' + u.id + '">Set</button></div></td>' +
          '<td data-label="Daily limit"><b class="cap-value">' + money(userDailyCap(u)) + '/day</b>' +
          (u.dailyCapOverride != null && Number(u.dailyCapOverride) > 0
            ? '<br><span class="badge gold">Custom</span>' : '') +
          '<div class="row" style="margin-top:6px">' +
          '<input type="number" id="capSet-' + u.id + '" min="0" max="100000" step="any" ' +
          'placeholder="e.g. 500" style="width:90px" value="' +
          (u.dailyCapOverride != null ? u.dailyCapOverride : '') + '">' +
          '<button class="btn plain small-btn" data-action="cap-set" data-id="' + u.id + '">Set</button>' +
          '<button class="btn plain small-btn" data-action="cap-reset" data-id="' + u.id + '">Reset</button>' +
          '</div></td>' +
          '<td data-label="Status">' + (u.banned ? '<span class="badge red">Banned</span>' : '<span class="badge green">Active</span>') +
          (u.telegramJoined ? '' : '<br><span class="badge gold">Telegram pending</span>') +
          (u.sameNetwork ? '<br><span class="badge red">Same network</span>' : '') +
          (u.sameDevice ? '<br><span class="badge red">Same device</span>' : '') + '</td>' +
          '<td data-label="Action"><div class="row">' +
          '<button class="btn plain small-btn" data-action="adjust-open" data-id="' + u.id + '">Balance</button>' +
          '<button class="btn plain small-btn" data-action="reset-pw-open" data-id="' + u.id + '">Reset password</button>' +
          '<button class="btn ' + (u.banned ? 'plain' : 'danger') + ' small-btn" data-action="ban-toggle" data-id="' + u.id + '" data-banned="' + (u.banned ? '1' : '0') + '">' +
          (u.banned ? 'Unban' : 'Ban') + '</button>' +
          (u.dateOfBirth ? '<button class="btn plain small-btn" data-action="dob-reset" data-id="' + u.id + '">Reset DOB</button>' : '') +
          '</div></td></tr>';
      }).join('') + '</tbody></table></div>' +
      (users.length ? '' : '<div class="empty">No users found.</div>') + '</div>';
    return html;
  }
  function adminQuiz() {
    var editing = editingQuizId ? S.admin.quizQuestions.find(function (q) { return q.id === editingQuizId; }) : null;
    var html = '<div class="card"><h3>' + (editing ? 'Edit question' : 'Add a new question') + '</h3>' +
      '<form data-form="quiz"><input type="hidden" name="id" value="' + (editing ? editing.id : '') + '">' +
      '<label class="field">Question<input type="text" name="question" required value="' + esc(editing ? editing.question : '') + '"></label>' +
      '<div class="form-grid">' + [0, 1, 2, 3].map(function (i) {
        return '<label class="field">Option ' + ['A', 'B', 'C', 'D'][i] +
          '<input type="text" name="opt' + i + '" required value="' + esc(editing ? editing.options[i] : '') + '"></label>';
      }).join('') + '</div>' +
      '<div class="form-grid"><label class="field">Correct answer<select name="answer">' +
      [0, 1, 2, 3].map(function (i) {
        return '<option value="' + i + '"' + (editing && editing.answer === i ? ' selected' : '') + '>Option ' + ['A', 'B', 'C', 'D'][i] + '</option>';
      }).join('') + '</select></label>' +
      '<label class="field">Difficulty<select name="difficulty">' +
      ['easy', 'medium', 'hard'].map(function (d) {
        var cur = quizNormTier(editing && editing.difficulty) || 'easy';
        return '<option value="' + d + '"' + (cur === d ? ' selected' : '') + '>' +
          quizTierLabel(d) + '</option>';
      }).join('') + '</select></label>' +
      '<label class="field">Status<select name="active"><option value="1"' + (!editing || editing.active ? ' selected' : '') + '>On</option>' +
      '<option value="0"' + (editing && !editing.active ? ' selected' : '') + '>Off</option></select></label></div>' +
      '<div class="row"><button class="btn small-btn" type="submit">' + (editing ? 'Save' : 'Add question') + '</button>' +
      (editing ? '<button class="btn plain small-btn" type="button" data-action="quiz-edit-cancel">Cancel</button>' : '') +
      '</div></form></div>';
    var quizFilterCounts = { all: S.admin.quizQuestions.length, easy: 0, medium: 0, hard: 0 };
    S.admin.quizQuestions.forEach(function (q) {
      quizFilterCounts[quizNormTier(q.difficulty) || 'easy']++;
    });
    var shownQuiz = S.admin.quizQuestions.filter(function (q) {
      return adminQuizFilter === 'all' ||
        (quizNormTier(q.difficulty) || 'easy') === adminQuizFilter;
    });
    html += '<div class="card"><h3>All questions (' + shownQuiz.length +
      (adminQuizFilter === 'all' ? '' : ' of ' + S.admin.quizQuestions.length) + ')</h3>' +
      '<div class="chips">' + ['all', 'easy', 'medium', 'hard'].map(function (f) {
        return '<button class="chip' + (adminQuizFilter === f ? ' active' : '') +
          '" data-action="admin-quiz-filter" data-filter="' + f + '">' +
          (f === 'all' ? 'All' : quizTierLabel(f)) + ' (' + quizFilterCounts[f] + ')</button>';
      }).join('') + '</div>' +
      (shownQuiz.length ? shownQuiz.map(function (q) {
        return '<div class="list-row"><div class="grow"><div class="title">' + esc(q.question) + '</div>' +
          '<div class="small muted"><span class="badge gold">' +
          quizTierLabel(quizNormTier(q.difficulty) || 'easy') + '</span> Correct: ' +
          esc(q.options[q.answer]) + (q.active ? '' : ' • Off') + '</div></div>' +
          '<div class="row"><button class="btn plain small-btn" data-action="quiz-edit" data-id="' + q.id + '">Edit</button>' +
          '<button class="btn danger small-btn" data-action="quiz-delete" data-id="' + q.id + '">Delete</button></div></div>';
      }).join('') : '<div class="empty"><div class="big">No ' +
        quizTierLabel(adminQuizFilter) + ' questions</div>Add one using the form above.</div>') + '</div>';
    return html;
  }
  function adminTasks(kind) {
    var isAd = kind === 'ad';
    var tasks = isAd ? S.admin.adTasks : S.admin.ytTasks;
    var editing = editingTask && editingTask.kind === kind
      ? tasks.find(function (t) { return t.id === editingTask.id; }) : null;
    var html = '<div class="card"><h3>' + (editing ? 'Edit task' : (isAd ? 'New ad task' : 'New YouTube task')) + '</h3>' +
      '<p class="muted small">' + (isAd
        ? 'Enter your real ad link. The user will open the link, wait for the set time and claim the reward.'
        : 'Enter your channel link. Warning: paying for subscribes may go against YouTube policy — the responsibility is yours.') + '</p>' +
      '<form data-form="task"><input type="hidden" name="kind" value="' + kind + '">' +
      '<input type="hidden" name="id" value="' + (editing ? editing.id : '') + '">' +
      '<label class="field">' + (isAd ? 'Ad title' : 'Channel name') +
      '<input type="text" name="title" required value="' + esc(editing ? editing.title : '') + '" placeholder="' +
      (isAd ? 'e.g. Today\'s special offer' : 'e.g. BD Income Official') + '"></label>' +
      '<label class="field">Link<input type="url" name="url" required value="' + esc(editing ? editing.url : '') + '" placeholder="https://..."></label>' +
      '<div class="form-grid">' +
      '<label class="field">Wait time (seconds)<input type="number" name="seconds" required min="3" max="600" value="' + (editing ? editing.seconds : (isAd ? 30 : 20)) + '"></label>' +
      '<label class="field">Reward (৳)<input type="number" name="reward" required min="0.5" step="any" value="' + (editing ? editing.reward : (isAd ? 1 : 5)) + '"></label>' +
      '<label class="field">Status<select name="active"><option value="1"' + (!editing || editing.active ? ' selected' : '') + '>On</option>' +
      '<option value="0"' + (editing && !editing.active ? ' selected' : '') + '>Off</option></select></label></div>' +
      '<div class="row"><button class="btn small-btn" type="submit">' + (editing ? 'Save' : 'Add task') + '</button>' +
      (editing ? '<button class="btn plain small-btn" type="button" data-action="task-edit-cancel">Cancel</button>' : '') +
      '</div></form></div>';
    html += '<div class="card"><h3>All tasks (' + tasks.length + ')</h3>' +
      (tasks.length ? tasks.map(function (t) {
        return '<div class="list-row"><div class="grow"><div class="title">' + esc(t.title) + '</div>' +
          '<div class="small muted">' + esc(t.url) + '<br>' + plural(t.seconds, 'second') + ' • ' + money(t.reward) + (t.active ? '' : ' • Off') + '</div></div>' +
          '<div class="row"><button class="btn plain small-btn" data-action="task-edit" data-kind="' + kind + '" data-id="' + t.id + '">Edit</button>' +
          '<button class="btn danger small-btn" data-action="task-delete" data-kind="' + kind + '" data-id="' + t.id + '">Delete</button></div></div>';
      }).join('') : '<div class="empty"><div class="big">No tasks yet</div>Add the first task using the form above.</div>') + '</div>';
    return html;
  }
  function adminExtraTasks(kind) {
    var isSocial = kind === 'social';
    var isVisit = kind === 'visit';
    var isSearch = kind === 'search';
    var tasks = isSocial ? (S.admin.socialTasks || [])
      : isVisit ? (S.admin.visitTasks || [])
      : isSearch ? (S.admin.searchTasks || []) : (S.admin.videoTasks || []);
    var editing = editingTask && editingTask.kind === kind
      ? tasks.find(function (t) { return t.id === editingTask.id; }) : null;
    var html = '<div class="card"><h3>' + (editing ? 'Edit task' : (isSocial ? 'New social task' : isVisit ? 'New website visit task' : isSearch ? 'New search task' : 'New video task')) + '</h3>' +
      '<p class="muted small">' + (isSocial
        ? 'Facebook page follow, Telegram group join — enter any link.'
        : isVisit
          ? 'Enter your real website link. The user will visit for the set time and claim the reward. Plan users get a higher daily limit.'
          : isSearch
            ? 'Enter a keyword and your target website link. The user opens a Google search for the keyword, waits for the set time and claims. Note: the app cannot verify the actual search — only the wait time and daily limit are enforced. Plan users get a higher daily limit.'
            : 'Enter the video link. The user will watch for the set time and claim the reward.') + '</p>' +
      '<form data-form="extra-task"><input type="hidden" name="kind" value="' + kind + '">' +
      '<input type="hidden" name="id" value="' + (editing ? editing.id : '') + '">' +
      (isSocial ? '<label class="field">Platform<input type="text" name="platform" value="' +
        esc(editing ? editing.platform : '') + '" placeholder="e.g. Facebook / Telegram / Website"></label>' : '') +
      (isSearch ? '<label class="field">Search keyword<input type="text" name="platform" required maxlength="50" value="' +
        esc(editing ? editing.platform : '') + '" placeholder="e.g. best earning app bangladesh"></label>' : '') +
      '<label class="field">Title<input type="text" name="title" required value="' + esc(editing ? editing.title : '') + '"></label>' +
      '<label class="field">' + (isSearch ? 'Target website link' : 'Link') + '<input type="url" name="url" required value="' + esc(editing ? editing.url : '') + '" placeholder="https://..."></label>' +
      '<div class="form-grid">' +
      '<label class="field">Wait time (seconds)<input type="number" name="seconds" required min="3" max="600" value="' + (editing ? editing.seconds : 20) + '"></label>' +
      '<label class="field">Reward (৳)<input type="number" name="reward" required min="0.5" step="any" value="' + (editing ? editing.reward : 2) + '"></label>' +
      (isSocial
        ? '<label class="field">How often can it be claimed<select name="repeatMode">' +
          '<option value="once"' + (editing && editing.repeatMode === 'once' ? ' selected' : '') + '>Once only</option>' +
          '<option value="daily"' + (!editing || editing.repeatMode !== 'once' ? ' selected' : '') + '>Daily</option></select></label>'
        : '<label class="field">Max times per day<input type="number" name="dailyLimit" required min="1" max="50" value="' + (editing ? editing.dailyLimit : 1) + '"></label>') +
      '<label class="field">Status<select name="active"><option value="1"' + (!editing || editing.active ? ' selected' : '') + '>On</option>' +
      '<option value="0"' + (editing && !editing.active ? ' selected' : '') + '>Off</option></select></label></div>' +
      '<div class="row"><button class="btn small-btn" type="submit">' + (editing ? 'Save' : 'Add task') + '</button>' +
      (editing ? '<button class="btn plain small-btn" type="button" data-action="task-edit-cancel">Cancel</button>' : '') +
      '</div></form></div>';
    html += '<div class="card"><h3>All tasks (' + tasks.length + ')</h3>' +
      (tasks.length ? tasks.map(function (t) {
        return '<div class="list-row"><div class="grow"><div class="title">' +
          (t.platform ? esc(t.platform) + ' — ' : '') + esc(t.title) + '</div>' +
          '<div class="small muted">' + esc(t.url) + '<br>' + plural(t.seconds, 'second') + ' • ' + money(t.reward) +
          (isSocial ? (t.repeatMode === 'once' ? ' • Once only' : ' • Daily') : ' • ' + (t.dailyLimit || 1) + ' per day') +
          (t.active ? '' : ' • Off') + '</div></div>' +
          '<div class="row"><button class="btn plain small-btn" data-action="task-edit" data-kind="' + kind + '" data-id="' + t.id + '">Edit</button>' +
          '<button class="btn danger small-btn" data-action="extra-task-delete" data-kind="' + kind + '" data-id="' + t.id + '">Delete</button></div></div>';
      }).join('') : '<div class="empty"><div class="big">No tasks yet</div>Add the first task using the form above.</div>') + '</div>';
    return html;
  }

  function adminArticles() {
    var arts = S.admin.articles || [];
    var editing = editingArticleId
      ? arts.find(function (a) { return a.id === editingArticleId; }) : null;
    var html = '<div class="card"><h3>' + (editing ? 'Edit article' : 'New article') + '</h3>' +
      '<p class="muted small">The user reads the article in the app for the set time, ' +
      'then answers the question. Correct answer = reward; the answer is never sent ' +
      'to the user device before answering.</p>' +
      '<form data-form="article-admin"><input type="hidden" name="id" value="' +
      (editing ? editing.id : '') + '">' +
      '<label class="field">Title<input type="text" name="title" required value="' +
      esc(editing ? editing.title : '') + '"></label>' +
      '<label class="field">Article text<textarea name="body" required rows="6" maxlength="20000">' +
      esc(editing ? editing.body : '') + '</textarea></label>' +
      '<label class="field">Question<input type="text" name="question" required value="' +
      esc(editing ? editing.question : '') + '"></label>' +
      '<div class="form-grid">' + [0, 1, 2, 3].map(function (i) {
        return '<label class="field">Option ' + (i + 1) +
          '<input type="text" name="opt' + i + '" required value="' +
          esc(editing && editing.options ? editing.options[i] : '') + '"></label>';
      }).join('') + '</div>' +
      '<div class="form-grid">' +
      '<label class="field">Correct answer<select name="answer">' +
      [0, 1, 2, 3].map(function (i) {
        return '<option value="' + i + '"' +
          (editing && editing.answer === i ? ' selected' : '') +
          '>Option ' + (i + 1) + '</option>';
      }).join('') + '</select></label>' +
      '<label class="field">Reading time (seconds)<input type="number" name="seconds" required min="3" max="600" value="' +
      (editing ? editing.seconds : 30) + '"></label>' +
      '<label class="field">Reward (৳)<input type="number" name="reward" required min="0.5" step="any" value="' +
      (editing ? editing.reward : 2) + '"></label>' +
      '<label class="field">How often<select name="repeatMode">' +
      '<option value="daily"' + (!editing || editing.repeatMode !== 'once' ? ' selected' : '') + '>Daily</option>' +
      '<option value="once"' + (editing && editing.repeatMode === 'once' ? ' selected' : '') + '>Once only</option></select></label>' +
      '<label class="field">Max times per day<input type="number" name="dailyLimit" required min="1" max="50" value="' +
      (editing ? editing.dailyLimit : 1) + '"></label>' +
      '<label class="field">Status<select name="active"><option value="1"' +
      (!editing || editing.active ? ' selected' : '') + '>On</option>' +
      '<option value="0"' + (editing && !editing.active ? ' selected' : '') + '>Off</option></select></label></div>' +
      '<div class="row"><button class="btn small-btn" type="submit">' +
      (editing ? 'Save' : 'Add article') + '</button>' +
      (editing ? '<button class="btn plain small-btn" type="button" data-action="article-edit-cancel">Cancel</button>' : '') +
      '</div></form></div>';
    html += '<div class="card"><h3>All articles (' + arts.length + ')</h3>' +
      (arts.length ? arts.map(function (a) {
        return '<div class="list-row"><div class="grow"><div class="title">' +
          esc(a.title) + '</div><div class="small muted">' +
          plural(a.seconds, 'second') + ' • ' + money(a.reward) +
          (a.repeatMode === 'once' ? ' • Once only' : ' • ' + (a.dailyLimit || 1) + ' per day') +
          (a.active ? '' : ' • Off') + '</div></div>' +
          '<div class="row"><button class="btn plain small-btn" data-action="article-edit" data-id="' + a.id + '">Edit</button>' +
          '<button class="btn danger small-btn" data-action="article-delete" data-id="' + a.id + '">Delete</button></div></div>';
      }).join('') : '<div class="empty"><div class="big">No articles yet</div>Add the first article using the form above.</div>') + '</div>';
    return html;
  }
  function adminRefContest() {
    var c = S.admin.refContest || {};
    var cur = c.current || {};
    var prev = c.previousStandings || { standings: [] };
    function rows(list) {
      return list && list.length ? list.map(function (r) {
        return '<div class="list-row"><span class="rank">' + r.rank + '</span>' +
          '<div class="grow"><div class="title">' + esc(r.name) + '</div></div>' +
          '<b>' + r.count + ' referrals</b></div>';
      }).join('') : '<p class="muted">No paid referrals.</p>';
    }
    var html = '<div class="card"><h3>Weekly referral contest</h3>' +
      '<p class="muted small">Mon–Sun (Dhaka time), ranked by paid referrals. ' +
      'Prizes: 1st ' + money(S.settings.refContestPrize1 == null ? 300 : S.settings.refContestPrize1) +
      ', 2nd ' + money(S.settings.refContestPrize2 == null ? 150 : S.settings.refContestPrize2) +
      ', 3rd ' + money(S.settings.refContestPrize3 == null ? 75 : S.settings.refContestPrize3) +
      ' (can be changed in Settings).</p>' +
      '<h4>Current week (from ' + esc(cur.weekStart || '') + ')</h4>' + rows(cur.standings) +
      '<hr class="sep"><h4>Last week (from ' + esc(cur.previousWeekStart || '') + ')</h4>' +
      rows(prev.standings) +
      (cur.previousAwarded
        ? '<p><span class="badge green">Last week prizes have been awarded</span></p>'
        : '<p><button class="btn gold" data-action="refcontest-award">Award last week prizes</button></p>' +
          '<p class="small muted">Tapping the button sends the prizes to the top 3 balances and they will get a notification. ' +
          'Prizes cannot be awarded twice for the same week.</p>') +
      '</div>';
    if (c.awards && c.awards.length) {
      html += '<div class="card"><h3>Awarded prizes</h3>' + c.awards.map(function (a) {
        return '<div class="list-row"><div class="grow"><div class="title">' +
          esc(a.userName || '') + ' — ' + a.rank + '</div>' +
          '<div class="small muted">Week ' + esc(a.weekStart) + ' • ' + a.count +
          ' referrals • ' + fmtDate(a.createdAt) + '</div></div>' +
          '<b>' + money(a.amount) + '</b></div>';
      }).join('') + '</div>';
    }
    return html;
  }
  function adminGifts() {
    var items = S.admin.giftItems || [];
    var orders = S.admin.giftOrders || [];
    var editing = editingGiftId
      ? items.find(function (x) { return x.id === editingGiftId; }) : null;
    var html = '<div class="card"><h3>' + (editing ? 'Edit gift' : 'New gift') + '</h3>' +
      '<p class="muted small">Users buy gifts with their balance. Deliver the gift ' +
      '(e.g. send the recharge), then mark the order delivered. Rejecting refunds ' +
      'the price and restores stock.</p>' +
      '<form data-form="gift-admin"><input type="hidden" name="id" value="' +
      (editing ? editing.id : '') + '">' +
      '<label class="field">Gift name<input type="text" name="name" required value="' +
      esc(editing ? editing.name : '') + '" placeholder="e.g. ৳ 20 mobile recharge"></label>' +
      '<label class="field">Description<textarea name="description" rows="2" maxlength="1000">' +
      esc(editing ? editing.description : '') + '</textarea></label>' +
      '<div class="form-grid">' +
      '<label class="field">Price (৳)<input type="number" name="price" required min="0.5" step="any" value="' +
      (editing ? editing.price : 25) + '"></label>' +
      '<label class="field">Stock<input type="number" name="stock" required min="0" value="' +
      (editing ? editing.stock : 10) + '"></label>' +
      '<label class="field">Status<select name="active"><option value="1"' +
      (!editing || editing.active ? ' selected' : '') + '>On</option>' +
      '<option value="0"' + (editing && !editing.active ? ' selected' : '') + '>Off</option></select></label></div>' +
      '<div class="row"><button class="btn small-btn" type="submit">' +
      (editing ? 'Save' : 'Add gift') + '</button>' +
      (editing ? '<button class="btn plain small-btn" type="button" data-action="gift-edit-cancel">Cancel</button>' : '') +
      '</div></form></div>';
    html += '<div class="card"><h3>All gifts (' + items.length + ')</h3>' +
      (items.length ? items.map(function (x) {
        return '<div class="list-row"><div class="grow"><div class="title">' +
          esc(x.name) + ' — ' + money(x.price) + '</div>' +
          '<div class="small muted">' + esc(x.description || '') +
          '<br>Stock: ' + (x.stock || 0) + (x.active ? '' : ' • Off') + '</div></div>' +
          '<div class="row"><button class="btn plain small-btn" data-action="gift-edit" data-id="' + x.id + '">Edit</button>' +
          '<button class="btn danger small-btn" data-action="gift-delete" data-id="' + x.id + '">Delete</button></div></div>';
      }).join('') : '<div class="empty"><div class="big">No gifts yet</div>Add the first gift using the form above.</div>') + '</div>';
    html += '<div class="card"><h3>Gift orders (' + orders.length + ')</h3>' +
      (orders.length ? orders.map(function (o) {
        var badge = o.status === 'fulfilled' ? '<span class="badge green">Delivered</span>'
          : o.status === 'rejected' ? '<span class="badge red">Cancelled</span>'
          : '<span class="badge gold">Pending</span>';
        var actions = o.status === 'pending'
          ? '<div class="row"><button class="btn small-btn" data-action="gift-fulfill" data-id="' + o.id + '">Mark delivered</button>' +
            '<button class="btn danger small-btn" data-action="gift-reject" data-id="' + o.id + '">Reject &amp; refund</button></div>' : '';
        return '<div class="list-row"><div class="grow"><div class="title">' +
          esc(o.userName || '') + ' — ' + esc(o.itemName || 'Gift') + '</div>' +
          '<div class="small muted">' + esc(o.userPhone || '') + ' • ' +
          fmtDate(o.createdAt) + '</div></div>' +
          '<b>' + money(o.price) + '</b>' + badge + actions + '</div>';
      }).join('') : '<div class="empty"><div class="big">No gift orders yet</div></div>') + '</div>';
    return html;
  }

  function adminPromo() {
    var promos = S.admin.promoCodes || [];
    var editing = editingPromoId ? promos.find(function (p) { return p.id === editingPromoId; }) : null;
    var html = '<div class="card"><h3>' + (editing ? 'Edit promo code' : 'New promo code') + '</h3>' +
      '<p class="muted small">Users enter the code on the home page to get the bonus. Each user can use a code only once.</p>' +
      '<form data-form="promo-admin"><input type="hidden" name="id" value="' + (editing ? editing.id : '') + '">' +
      '<div class="form-grid">' +
      '<label class="field">Code<input type="text" name="code" required value="' + esc(editing ? editing.code : '') +
      '" placeholder="e.g. WELCOME50" style="text-transform:uppercase"></label>' +
      '<label class="field">Bonus (৳)<input type="number" name="amount" required min="0.5" step="any" value="' + (editing ? editing.amount : 5) + '"></label>' +
      '<label class="field">Maximum uses <span class="hint">(0 = unlimited)</span>' +
      '<input type="number" name="maxUses" required min="0" value="' + (editing ? editing.maxUses : 100) + '"></label>' +
      '<label class="field">Expiry date <span class="hint">(blank = no expiry)</span>' +
      '<input type="date" name="expiresAt" value="' + esc(editing && editing.expiresAt ? String(editing.expiresAt).slice(0, 10) : '') + '"></label>' +
      '<label class="field">Status<select name="active"><option value="1"' + (!editing || editing.active ? ' selected' : '') + '>On</option>' +
      '<option value="0"' + (editing && !editing.active ? ' selected' : '') + '>Off</option></select></label></div>' +
      '<div class="row"><button class="btn small-btn" type="submit">' + (editing ? 'Save' : 'Create code') + '</button>' +
      (editing ? '<button class="btn plain small-btn" type="button" data-action="promo-edit-cancel">Cancel</button>' : '') +
      '</div></form></div>';
    html += '<div class="card"><h3>All promo codes (' + promos.length + ')</h3>' +
      (promos.length ? promos.map(function (p) {
        return '<div class="list-row promo-row"><div class="grow"><div class="title">' + esc(p.code) + ' — ' + money(p.amount) + '</div>' +
          '<div class="small muted">Used ' + (p.usedCount || 0) + (p.maxUses ? ' / ' + p.maxUses : ' times (unlimited)') +
          (p.expiresAt ? ' • Expires ' + esc(String(p.expiresAt).slice(0, 10)) : '') +
          (p.active ? '' : ' • Off') + '</div></div>' +
          '<div class="row"><button class="btn plain small-btn" data-action="promo-edit" data-id="' + p.id + '">Edit</button>' +
          '<button class="btn danger small-btn" data-action="promo-delete" data-id="' + p.id + '">Delete</button></div></div>';
      }).join('') : '<div class="empty"><div class="big">No promo codes</div></div>') + '</div>';
    return html;
  }
  function adminProof() {
    var tasks = S.admin.proofTasks || [];
    var subs = S.admin.proofSubmissions || [];
    var editing = editingProofId ? tasks.find(function (t) { return t.id === editingProofId; }) : null;
    var html = '<div class="card"><h3>' + (editing ? 'Edit proof task' : 'New proof task') + '</h3>' +
      '<p class="muted small">The user finishes the task and submits proof. The reward is sent once you check and approve it.</p>' +
      '<form data-form="proof-admin"><input type="hidden" name="id" value="' + (editing ? editing.id : '') + '">' +
      '<label class="field">Title<input type="text" name="title" required value="' + esc(editing ? editing.title : '') +
      '" placeholder="e.g. Install the app and send a screenshot"></label>' +
      '<label class="field">Instructions<textarea name="instructions" rows="2" maxlength="1000">' +
      esc(editing ? editing.instructions : '') + '</textarea></label>' +
      '<div class="form-grid">' +
      '<label class="field">Reward (৳)<input type="number" name="reward" required min="0.5" step="any" value="' + (editing ? editing.reward : 10) + '"></label>' +
      '<label class="field">Status<select name="active"><option value="1"' + (!editing || editing.active ? ' selected' : '') + '>On</option>' +
      '<option value="0"' + (editing && !editing.active ? ' selected' : '') + '>Off</option></select></label></div>' +
      '<div class="row"><button class="btn small-btn" type="submit">' + (editing ? 'Save' : 'Add task') + '</button>' +
      (editing ? '<button class="btn plain small-btn" type="button" data-action="proof-edit-cancel">Cancel</button>' : '') +
      '</div></form></div>';
    html += '<div class="card"><h3>All proof tasks (' + tasks.length + ')</h3>' +
      (tasks.length ? tasks.map(function (t) {
        return '<div class="list-row"><div class="grow"><div class="title">' + esc(t.title) + '</div>' +
          '<div class="small muted">' + esc(t.instructions || '') + '<br>Reward ' + money(t.reward) +
          (t.active ? '' : ' • Off') + '</div></div>' +
          '<div class="row"><button class="btn plain small-btn" data-action="proof-edit" data-id="' + t.id + '">Edit</button>' +
          '<button class="btn danger small-btn" data-action="proof-delete" data-id="' + t.id + '">Delete</button></div></div>';
      }).join('') : '<div class="empty"><div class="big">No proof tasks</div></div>') + '</div>';
    html += '<div class="card"><h3>Submitted proof (' + subs.length + ')</h3>' +
      (subs.length ? subs.map(function (s) {
        var badge = s.status === 'approved' ? '<span class="badge green">Approved</span>'
          : s.status === 'rejected' ? '<span class="badge red">Rejected</span>'
          : '<span class="badge gold">Pending</span>';
        var actions = s.status === 'pending'
          ? '<div class="row"><button class="btn small-btn" data-action="proof-approve" data-id="' + s.id + '">Approve (' + money(s.reward || 0) + ')</button>' +
            '<button class="btn danger small-btn" data-action="proof-reject" data-id="' + s.id + '">Reject</button></div>' : '';
        return '<div class="list-row"><div class="grow"><div class="title">' +
          esc(s.userName || '') + ' — ' + esc(s.taskTitle || 'Proof task') + '</div>' +
          '<div class="small muted">' + esc(s.userPhone || '') + ' • ' + fmtDate(s.createdAt) + '</div>' +
          (s.proofText ? '<div class="small">' + esc(s.proofText) + '</div>' : '') +
          (s.proofUrl ? '<div class="small"><a href="' + esc(s.proofUrl) + '" target="_blank" rel="noopener">Open proof link</a></div>' : '') +
          (s.proofImage &&
            /^data:image\/(png|jpe?g|gif|webp);base64,[A-Za-z0-9+/=]+$/.test(s.proofImage)
            ? '<div><img src="' + esc(s.proofImage) +
              '" alt="Proof screenshot" class="proof-img"></div>' : '') +
          (s.adminNote ? '<div class="small muted">Note: ' + esc(s.adminNote) + '</div>' : '') +
          '</div>' + badge + actions + '</div>';
      }).join('') : '<div class="empty"><div class="big">No one has submitted proof yet</div></div>') + '</div>';
    return html;
  }
  function adminContest() {
    var c = S.admin.contest || {};
    var cur = c.current || {};
    var prev = c.previousStandings || { standings: [] };
    function rows(list) {
      return list && list.length ? list.map(function (r) {
        return '<div class="list-row"><span class="rank">' + r.rank + '</span>' +
          '<div class="grow"><div class="title">' + esc(r.name) + '</div></div>' +
          '<b>' + plural(r.points, 'point') + '</b></div>';
      }).join('') : '<p class="muted">No one answered correctly.</p>';
    }
    var html = '<div class="card"><h3>Weekly quiz contest</h3>' +
      '<p class="muted small">Mon–Sun (Dhaka time), correct answer = ' + plural(1, 'point') + '. On equal points, the user who got there first ranks higher. ' +
      'Prizes: 1st ' + money(S.settings.contestPrize1) + ', 2nd ' + money(S.settings.contestPrize2) +
      ', 3rd ' + money(S.settings.contestPrize3) + ' (can be changed in Settings).</p>' +
      '<h4>Current week (from ' + esc(cur.weekStart || '') + ')</h4>' + rows(cur.standings) +
      '<hr class="sep"><h4>Last week (from ' + esc(cur.previousWeekStart || '') + ')</h4>' +
      rows(prev.standings) +
      (cur.previousAwarded
        ? '<p><span class="badge green">Last week prizes have been awarded</span></p>'
        : '<p><button class="btn gold" data-action="contest-award">Award last week prizes</button></p>' +
          '<p class="small muted">Tapping the button sends the prizes to the top 3 balances and they will get a notification. ' +
          'Prizes cannot be awarded twice for the same week.</p>') +
      '</div>';
    if (c.awards && c.awards.length) {
      html += '<div class="card"><h3>Awarded prizes</h3>' + c.awards.map(function (a) {
        return '<div class="list-row"><div class="grow"><div class="title">' + esc(a.userName || '') +
          ' — ' + a.rank + '</div><div class="small muted">Week ' + esc(a.weekStart) +
          ' • ' + plural(a.points, 'point') + ' • ' + fmtDate(a.createdAt) + '</div></div>' +
          '<b>' + money(a.amount) + '</b></div>';
      }).join('') + '</div>';
    }
    return html;
  }
  function adminTickets() {
    var tickets = S.admin.tickets || [];
    return '<div class="card"><h3>Support tickets (' + tickets.length + ')</h3>' +
      '<p class="muted small">Read the user problem and reply — the user will get a notification when the reply is sent. ' +
      'Close the ticket once it is resolved.</p>' +
      (tickets.length ? tickets.map(function (t) {
        return '<div class="list-row"><div class="grow">' +
          '<div class="title">' + esc(t.userName || '') + ' — ' + esc(t.subject) + '</div>' +
          '<div class="small muted">' + esc(t.userPhone || '') + ' • ' + fmtDate(t.createdAt) + '</div>' +
          '<div class="small">' + esc(t.message) + '</div>' +
          (t.adminReply ? '<div class="ticket-reply"><b>Your reply:</b> ' + esc(t.adminReply) + '</div>' : '') +
          (t.status !== 'closed'
            ? '<form data-form="ticket-reply" class="mt"><input type="hidden" name="id" value="' + t.id + '">' +
              '<label class="field">Write a reply<textarea name="reply" required maxlength="1000" rows="2" ' +
              'placeholder="Reply to the user"></textarea></label>' +
              '<div class="row"><button class="btn small-btn" type="submit">Send reply</button>' +
              '<button class="btn plain small-btn" type="button" data-action="admin-ticket-close" data-id="' + t.id + '">Close ticket</button></div></form>'
            : '') +
          '</div>' + ticketStatusBadge(t.status) + '</div>';
      }).join('')
        : '<div class="empty"><div class="big">No support tickets</div></div>') + '</div>';
  }
  function adminLuckyDraw() {
    var ld = S.admin.luckyDraw || { current: null, draws: [] };
    var c = ld.current || {};
    var html = '<div class="card"><h3>Weekly lucky draw</h3>' +
      '<p class="muted small">Tickets: 1 for the daily check-in, 1 for every 5 correct quiz answers (Mon–Sun, Dhaka time). ' +
      'Prize <b>' + money(c.prize == null ? 200 : c.prize) + '</b> — can be changed in Settings. ' +
      'One winner is chosen in proportion to tickets.</p>' +
      '<div class="stat-grid">' +
      statCard((c.totalTickets || 0), 'Tickets this week') +
      statCard((c.participants || 0), 'Participants this week') +
      statCard((c.previousTotalTickets || 0), 'Tickets last week') +
      statCard((c.previousParticipants || 0), 'Participants last week') +
      '</div>' +
      (c.previousDrawn && c.previousWinner
        ? '<p><span class="badge green">Last week draw is done</span> Winner: <b>' +
          esc(c.previousWinner.name) + '</b> — ' + money(c.previousWinner.amount) + '</p>'
        : (c.previousTotalTickets > 0
          ? '<p><button class="btn gold" data-action="lucky-draw">Run last week draw</button></p>' +
            '<p class="small muted">Tapping the button sends the prize to the winner balance and they will get a notification. ' +
            'The draw cannot be run twice for the same week.</p>'
          : '<p class="muted">No one had tickets last week — there is nothing to draw.</p>')) +
      '</div>';
    if (ld.draws && ld.draws.length) {
      html += '<div class="card"><h3>Previous draws</h3>' + ld.draws.map(function (d) {
        return '<div class="list-row lucky-row"><div class="grow"><div class="title">' +
          esc(d.userName || '') + '</div><div class="small muted">Week ' +
          esc(d.weekStart) + ' • ' + d.tickets + '/' + plural(d.totalTickets, 'ticket') + ' • ' +
          fmtDate(d.createdAt) + '</div></div><b>' + money(d.amount) + '</b></div>';
      }).join('') + '</div>';
    }
    return html;
  }
  function adminNotifications() {
    var list = S.admin.notifications || [];
    var pushCount = S.admin.pushSubscriberCount;
    return '<div class="card"><h3>Send a notification to all users</h3>' +
      '<p class="muted small">This update will appear under the bell icon in every user app' +
      (pushCount != null
        ? ' and as a push notification to ' + pushCount + ' subscribed device(s).'
        : '.') + '</p>' +
      '<form data-form="broadcast">' +
      '<label class="field">Title<input type="text" name="title" required maxlength="200" ' +
      'placeholder="e.g. Payments will be sent tonight at 9"></label>' +
      '<label class="field">Message<textarea name="body" required rows="3" maxlength="1000" ' +
      'placeholder="Write the details"></textarea></label>' +
      '<button class="btn" type="submit">Send notification</button></form></div>' +
      '<div class="card"><h3>Recent notifications</h3>' +
      (list.length ? list.map(function (n) {
        return '<div class="list-row"><div class="grow"><div class="title">' + esc(n.title) + '</div>' +
          '<div class="small muted">' + esc(n.body) + '</div>' +
          '<div class="small muted">' + esc(n.userName || 'All users') + ' • ' + fmtDate(n.createdAt) + '</div></div></div>';
      }).join('') : '<div class="empty"><div class="big">No notifications have been sent</div></div>') +
      '</div>';
  }
  function adminReports() {
    var rows = S.admin.report7 || [];
    var maxVal = 1;
    rows.forEach(function (r) {
      maxVal = Math.max(maxVal, r.newUsers, r.earned, r.withdrawn);
    });
    var W = 640, H = 244, pad = 34, groupW = (W - pad * 2) / Math.max(1, rows.length);
    var barW = Math.min(16, groupW / 4);
    var series = [
      ['newUsers', '#1F9D74', 'New users'],
      ['earned', '#C9A227', 'Rewards paid (৳)'],
      ['withdrawn', '#B03A2E', 'Payments (৳)']
    ];
    var svg = '<svg viewBox="0 0 ' + W + ' ' + H + '" class="report-chart" role="img" aria-label="Report chart for the last 7 days">';
    svg += '<line x1="' + pad + '" y1="' + (H - 52) + '" x2="' + (W - pad) + '" y2="' + (H - 52) + '" style="stroke:var(--line)"/>';
    rows.forEach(function (r, i) {
      var gx = pad + i * groupW + groupW / 2;
      series.forEach(function (s, j) {
        var v = Number(r[s[0]]) || 0;
        var h = Math.round((v / maxVal) * (H - 94));
        var x = gx + (j - 1) * (barW + 3) - barW / 2;
        svg += '<rect x="' + x + '" y="' + (H - 52 - h) + '" width="' + barW + '" height="' + h +
          '" rx="3" fill="' + s[1] + '"><title>' + r.date + ' • ' + s[2] + ': ' + v + '</title></rect>';
      });
      // Phone-width chart: thin the date labels (every 2nd day)
      // and angle them so they never collide.
      if (i % 2 === 0 || i === rows.length - 1) {
        svg += '<text class="report-date-label" x="' + gx + '" y="' + (H - 38) +
          '" text-anchor="end" font-size="10.5" transform="rotate(-35 ' + gx + ' ' +
          (H - 38) + ')" style="fill:var(--muted)">' +
          esc(String(r.date).slice(5)) + '</text>';
      }
    });
    svg += '</svg>';
    var legend = series.map(function (s) {
      return '<span class="legend-item"><span class="legend-dot" style="background:' + s[1] + '"></span>' + s[2] + '</span>';
    }).join('');
    return '<div class="card"><h3>Report for the last 7 days</h3>' + svg +
      '<div class="legend">' + legend + '</div>' +
      '<div class="table-scroll mt"><table class="admin-table admin-table-cards"><thead><tr>' +
      '<th>Date</th><th>New users</th><th>Rewards paid</th><th>Payments</th></tr></thead><tbody>' +
      rows.map(function (r) {
        return '<tr><td data-label="Date">' + esc(r.date) + '</td><td data-label="New users">' + r.newUsers + '</td><td data-label="Rewards paid">' +
          money(r.earned) + '</td><td data-label="Payments">' + money(r.withdrawn) + '</td></tr>';
      }).join('') + '</tbody></table></div></div>' +
      '<div class="card"><h3>CSV download</h3>' +
      '<p class="muted small">Download files that can be opened in Excel or Google Sheets.</p>' +
      '<div class="row">' +
      '<button class="btn plain small-btn" data-action="csv" data-kind="users">Users CSV</button>' +
      '<button class="btn plain small-btn" data-action="csv" data-kind="withdraws">Withdraws CSV</button>' +
      '<button class="btn plain small-btn" data-action="csv" data-kind="ledger">Ledger CSV</button>' +
      '</div></div>';
  }
  function adminSettings() {
    var s = S.settings;
    var FIELD_LIMITS = { quizDailyFree: [1, 50], quizDailyPlus: [1, 50],
      quizDailyPro: [1, 50], quizDailyPremium: [1, 50],
      quizDailyUltra: [1, 50], quizDailyProUltra: [1, 50],
      quizDailyProUltraXd: [1, 50], referralCommissionPercent: [0, 50],
      referralCommission2Percent: [0, 20], campaignBonusPercent: [0, 100],
      planPlusBonusPercent: [0, 200], planProBonusPercent: [0, 200],
      planPremiumBonusPercent: [0, 200], planUltraBonusPercent: [0, 200],
      planProUltraBonusPercent: [0, 200], planProUltraXdBonusPercent: [0, 200],
      planDurationDays: [1, 3650],
      missionQuizTarget: [0, 50] };
    function numField(name, label, val, step) {
      var lim = FIELD_LIMITS[name] || [0, null];
      return '<label class="field">' + label +
        '<input type="number" name="' + name + '" value="' +
        (val == null || isNaN(Number(val)) ? 0 : val) +
        '" min="' + lim[0] + '"' +
        (lim[1] != null ? ' max="' + lim[1] + '"' : '') +
        ' step="' + (step || 'any') + '" required></label>';
    }
    return '<div class="card admin-settings"><h3>App settings</h3>' +
      '<p class="muted small">Daily task limits below are the Free-plan (base) values — plan users get more (Plus x1.5, Pro and above x3, rounded up). Quiz has per-plan values below; Watch Ads cap is exact for everyone; the daily earning cap fields below are plan-wise (Free 50, Plus 190, Pro 390, Premium 990, Ultra 1990, Pro Ultra 3990) and shown to users; they include plan/campaign bonus; withdraw maximum per plan is separate.</p>' +
      '<form data-form="settings">' +
      '<details class="admin-settings-section" open>' +
      '<summary>Rewards, limits, contests and plan prices</summary>' +
      '<div class="form-grid">' +
      numField('referralBonus', 'Referral bonus (৳)', s.referralBonus) +
      numField('refPlanBonus', 'Referral plan bonus (৳) — referred user first plan buy', s.refPlanBonus == null ? 30 : s.refPlanBonus) +
      numField('telegramBonusMin', 'Telegram join bonus minimum (৳)', s.telegramBonusMin == null ? 7 : s.telegramBonusMin, '1') +
      numField('telegramBonusMax', 'Telegram join bonus maximum (৳)', s.telegramBonusMax == null ? 10 : s.telegramBonusMax, '1') +
      numField('minWithdraw', 'Referral withdraw minimum — package required (৳)', s.minWithdraw == null ? 200 : s.minWithdraw) +
      numField('quizReward', 'Quiz per correct answer (৳)', s.quizReward) +
      numField('quizDailyFree', 'Daily quizzes — Free plan', s.quizDailyFree == null ? 10 : s.quizDailyFree, '1') +
      numField('quizDailyPlus', 'Daily quizzes — Plus plan', s.quizDailyPlus == null ? 15 : s.quizDailyPlus, '1') +
      numField('quizDailyPro', 'Daily quizzes — Pro plan', s.quizDailyPro == null ? 20 : s.quizDailyPro, '1') +
      numField('quizDailyPremium', 'Daily quizzes — Premium plan', s.quizDailyPremium == null ? 25 : s.quizDailyPremium, '1') +
      numField('quizDailyUltra', 'Daily quizzes — Ultra plan', s.quizDailyUltra == null ? 30 : s.quizDailyUltra, '1') +
      numField('quizDailyProUltra', 'Daily quizzes — Pro Ultra plan', s.quizDailyProUltra == null ? 35 : s.quizDailyProUltra, '1') +
      numField('quizDailyProUltraXd', 'Daily quizzes — Pro Ultra XD plan', s.quizDailyProUltraXd == null ? 40 : s.quizDailyProUltraXd, '1') +
      (s.quizRewardMedium != null
        ? numField('quizRewardMedium', 'Quiz Medium reward (৳)', s.quizRewardMedium) : '') +
      (s.quizRewardHard != null
        ? numField('quizRewardHard', 'Quiz Hard reward (৳)', s.quizRewardHard) : '') +
      numField('adDailyLimit', 'Max ads per day', s.adDailyLimit, '1') +
      numField('adRewardMin', 'Watch ad reward minimum (৳)', s.adRewardMin == null ? 1 : s.adRewardMin) +
      numField('adRewardMax', 'Watch ad reward maximum (৳)', s.adRewardMax == null ? 2 : s.adRewardMax) +
      numField('spinDailyLimit', 'Max spins per day', s.spinDailyLimit, '1') +
      numField('checkinReward', 'Daily check-in (৳)', s.checkinReward) +
      numField('checkinStreakBonus', '7-day check-in streak bonus (৳)', s.checkinStreakBonus) +
      numField('missionBonus', 'Daily mission bonus (৳)', s.missionBonus) +
      numField('missionQuizTarget', 'Mission quiz target', s.missionQuizTarget, '1') +
      numField('missionSpinTarget', 'Mission spin target', s.missionSpinTarget, '1') +
      numField('scratchDailyLimit', 'Scratch cards per day', s.scratchDailyLimit, '1') +
      numField('levelBonus', 'Bonus per level (৳)', s.levelBonus) +
      numField('referralCommissionPercent', 'Referral commission (%) — max 50', s.referralCommissionPercent) +
      numField('contestPrize1', 'Quiz contest 1st prize (৳)', s.contestPrize1) +
      numField('contestPrize2', 'Quiz contest 2nd prize (৳)', s.contestPrize2) +
      numField('contestPrize3', 'Quiz contest 3rd prize (৳)', s.contestPrize3) +
      numField('referralCommission2Percent', 'Level 2 referral commission (%) — max 20', s.referralCommission2Percent == null ? 2 : s.referralCommission2Percent) +
      numField('luckyDrawPrize', 'Lucky draw prize (৳)', s.luckyDrawPrize == null ? 200 : s.luckyDrawPrize) +
      numField('mysteryDailyLimit', 'Mystery boxes per day', s.mysteryDailyLimit == null ? 1 : s.mysteryDailyLimit, '1') +
      numField('mysteryMaxPrize', 'Mystery box top prize (৳)', s.mysteryMaxPrize == null ? 10 : s.mysteryMaxPrize) +
      numField('mathReward', 'Math task reward (৳)', s.mathReward == null ? 0.5 : s.mathReward) +
      numField('mathDailyLimit', 'Math tasks per day', s.mathDailyLimit == null ? 10 : s.mathDailyLimit, '1') +
      numField('hourlyBonus', 'Hourly bonus (৳)', s.hourlyBonus == null ? 0.5 : s.hourlyBonus) +
      numField('hourlyDailyLimit', 'Max hourly bonuses per day', s.hourlyDailyLimit == null ? 8 : s.hourlyDailyLimit, '1') +
      numField('memoryReward', 'Memory game reward (৳)', s.memoryReward == null ? 1 : s.memoryReward) +
      numField('memoryDailyLimit', 'Memory games per day', s.memoryDailyLimit == null ? 3 : s.memoryDailyLimit, '1') +
      numField('campaignBonusPercent', 'Campaign extra bonus (%) — max 100', s.campaignBonusPercent == null ? 10 : s.campaignBonusPercent) +
      numField('planPlusPrice', 'Plus plan price (৳)', s.planPlusPrice == null ? 100 : s.planPlusPrice) +
      numField('planPlusBonusPercent', 'Plus plan bonus (%)', s.planPlusBonusPercent == null ? 10 : s.planPlusBonusPercent) +
      numField('planProPrice', 'Pro plan price (৳)', s.planProPrice == null ? 200 : s.planProPrice) +
      numField('planProBonusPercent', 'Pro plan bonus (%)', s.planProBonusPercent == null ? 25 : s.planProBonusPercent) +
      numField('planPremiumPrice', 'Premium plan price (৳)', s.planPremiumPrice == null ? 500 : s.planPremiumPrice) +
      numField('planPremiumBonusPercent', 'Premium plan bonus (%)', s.planPremiumBonusPercent == null ? 50 : s.planPremiumBonusPercent) +
      numField('planUltraPrice', 'Ultra plan price (৳)', s.planUltraPrice == null ? 1000 : s.planUltraPrice) +
      numField('planUltraBonusPercent', 'Ultra plan bonus (%)', s.planUltraBonusPercent == null ? 100 : s.planUltraBonusPercent) +
      numField('planProUltraPrice', 'Pro Ultra plan price (৳)', s.planProUltraPrice == null ? 2000 : s.planProUltraPrice) +
      numField('planProUltraBonusPercent', 'Pro Ultra plan bonus (%)', s.planProUltraBonusPercent == null ? 150 : s.planProUltraBonusPercent) +
      numField('planProUltraXdPrice', 'Pro Ultra XD plan price (৳)', s.planProUltraXdPrice == null ? 5000 : s.planProUltraXdPrice) +
      numField('planProUltraXdBonusPercent', 'Pro Ultra XD plan bonus (%)', s.planProUltraXdBonusPercent == null ? 200 : s.planProUltraXdBonusPercent) +
      numField('dailyCapPlus', 'Daily earning limit — Plus (৳/day)', s.dailyCapPlus == null ? 190 : s.dailyCapPlus) +
      numField('dailyCapPro', 'Daily earning limit — Pro (৳/day)', s.dailyCapPro == null ? 390 : s.dailyCapPro) +
      numField('dailyCapPremium', 'Daily earning limit — Premium (৳/day)', s.dailyCapPremium == null ? 990 : s.dailyCapPremium) +
      numField('dailyCapUltra', 'Daily earning limit — Ultra (৳/day)', s.dailyCapUltra == null ? 1990 : s.dailyCapUltra) +
      numField('dailyCapProUltra', 'Daily earning limit — Pro Ultra (৳/day)', s.dailyCapProUltra == null ? 3990 : s.dailyCapProUltra) +
      numField('dailyCapProUltraXd', 'Daily earning limit — Pro Ultra XD (৳/day)', s.dailyCapProUltraXd == null ? 8500 : s.dailyCapProUltraXd) +
      numField('withdrawMaxPlus', 'Maximum withdraw — Plus (৳)', s.withdrawMaxPlus == null ? 190 : s.withdrawMaxPlus) +
      numField('withdrawMaxPro', 'Maximum withdraw — Pro (৳)', s.withdrawMaxPro == null ? 390 : s.withdrawMaxPro) +
      numField('withdrawMaxPremium', 'Maximum withdraw — Premium (৳)', s.withdrawMaxPremium == null ? 990 : s.withdrawMaxPremium) +
      numField('withdrawMaxUltra', 'Maximum withdraw — Ultra (৳)', s.withdrawMaxUltra == null ? 1990 : s.withdrawMaxUltra) +
      numField('withdrawMaxProUltra', 'Maximum withdraw — Pro Ultra (৳)', s.withdrawMaxProUltra == null ? 3990 : s.withdrawMaxProUltra) +
      numField('withdrawMaxProUltraXd', 'Maximum withdraw — Pro Ultra XD (৳)', s.withdrawMaxProUltraXd == null ? 8500 : s.withdrawMaxProUltraXd) +
      numField('withdrawWaitDays', 'Withdraw wait after registration (days)', s.withdrawWaitDays == null ? 0 : s.withdrawWaitDays, '1') +
      '<label class="field">Email OTP forgot password <span class="hint">(turn on only after the Resend key and send-otp function are set up — see README-BN.md)</span>' +
      '<select name="otpEnabled">' +
      '<option value="0"' + (s.otpEnabled ? '' : ' selected') + '>Off — not set up yet</option>' +
      '<option value="1"' + (s.otpEnabled ? ' selected' : '') + '>On — send OTP by email</option></select></label>' +
      numField('planDurationDays', 'Plan duration (days)', s.planDurationDays == null ? 30 : s.planDurationDays, '1') +
      numField('dailyEarningCap', 'Daily earning limit — Free (৳/day) — 0 means no cap', s.dailyEarningCap == null ? 50 : s.dailyEarningCap) +
      numField('taskCooldownSeconds', 'Gap between tasks (seconds) — 0 turns off', s.taskCooldownSeconds == null ? 10 : s.taskCooldownSeconds, '1') +
      numField('quizWrongLimit', 'Max wrong quiz answers per day — 0 turns off', s.quizWrongLimit == null ? 3 : s.quizWrongLimit, '1') +
      numField('refContestPrize1', 'Referral contest 1st prize (৳)', s.refContestPrize1 == null ? 300 : s.refContestPrize1) +
      numField('refContestPrize2', 'Referral contest 2nd prize (৳)', s.refContestPrize2 == null ? 150 : s.refContestPrize2) +
      numField('refContestPrize3', 'Referral contest 3rd prize (৳)', s.refContestPrize3 == null ? 75 : s.refContestPrize3) +
      numField('shareReward', 'Daily share reward (৳)', s.shareReward == null ? 1 : s.shareReward) +
      numField('birthdayBonus', 'Birthday bonus (৳)', s.birthdayBonus == null ? 10 : s.birthdayBonus) +
      numField('captchaReward', 'Captcha task reward (৳)', s.captchaReward == null ? 0.5 : s.captchaReward) +
      numField('captchaDailyLimit', 'Captcha tasks per day', s.captchaDailyLimit == null ? 10 : s.captchaDailyLimit, '1') +
      numField('wordReward', 'Word game reward (৳)', s.wordReward == null ? 1 : s.wordReward) +
      numField('wordDailyLimit', 'Word games per day', s.wordDailyLimit == null ? 5 : s.wordDailyLimit, '1') +
      numField('trueFalseReward', 'True / False reward (৳)', s.trueFalseReward == null ? 0.5 : s.trueFalseReward) +
      numField('trueFalseDailyLimit', 'True / False per day', s.trueFalseDailyLimit == null ? 10 : s.trueFalseDailyLimit, '1') +
      numField('pictureReward', 'Picture quiz reward (৳)', s.pictureReward == null ? 1 : s.pictureReward) +
      numField('pictureDailyLimit', 'Picture quizzes per day', s.pictureDailyLimit == null ? 5 : s.pictureDailyLimit, '1') +
      numField('typingReward', 'Typing task reward (৳)', s.typingReward == null ? 1 : s.typingReward) +
      numField('typingDailyLimit', 'Typing tasks per day', s.typingDailyLimit == null ? 5 : s.typingDailyLimit, '1') +
      numField('puzzleReward', 'Daily puzzle reward (৳)', s.puzzleReward == null ? 5 : s.puzzleReward) +
      numField('puzzleDailyAttempts', 'Daily puzzle attempts', s.puzzleDailyAttempts == null ? 3 : s.puzzleDailyAttempts, '1') +
      numField('pollReward', 'Poll reward default (৳)', s.pollReward == null ? 0.5 : s.pollReward) +
      numField('pollDailyLimit', 'Poll votes per day', s.pollDailyLimit == null ? 10 : s.pollDailyLimit, '1') +
      '</div></details>' +
      '<details class="admin-settings-section" open>' +
      '<summary>Plan payment, campaign, ticker and support</summary>' +
      '<div class="form-grid">' +
      '<label class="field">Plan payment — bKash number <span class="hint">(users send plan money here; leave blank to turn bKash plan payment off)</span>' +
      '<input type="tel" name="planBkashNumber" maxlength="11" inputmode="numeric" value="' +
      esc(planPayNumbers().bKash) + '" placeholder="01XXXXXXXXX"></label>' +
      '<label class="field">Plan payment — Nagad number <span class="hint">(leave blank to turn Nagad plan payment off; both blank = plan purchases off)</span>' +
      '<input type="tel" name="planNagadNumber" maxlength="11" inputmode="numeric" value="' +
      esc(planPayNumbers().Nagad) + '" placeholder="01XXXXXXXXX"></label></div>' +
      '<div class="form-grid">' +
      '<label class="field">Special campaign<select name="campaignEnabled">' +
      '<option value="0"' + (s.campaignEnabled ? '' : ' selected') + '>Off</option>' +
      '<option value="1"' + (s.campaignEnabled ? ' selected' : '') + '>On</option></select></label>' +
      '<label class="field">Campaign name<input type="text" name="campaignTitle" maxlength="120" value="' +
      esc(s.campaignTitle || '') + '" placeholder="e.g. Eid special campaign"></label></div>' +
      '<label class="field">Campaign text <span class="hint">(shown in a banner on the home page)</span>' +
      '<textarea name="campaignText" rows="2" maxlength="500" placeholder="e.g. Extra bonus on every earning for Eid!">' +
      esc(s.campaignText || '') + '</textarea></label>' +
      '<div class="form-grid">' +
      '<label class="field">Headline ticker under the logo<select name="tickerEnabled">' +
      '<option value="1"' + (s.tickerEnabled === false || s.tickerEnabled === 0 || s.tickerEnabled === '0' || s.tickerEnabled === 'false' ? '' : ' selected') + '>On</option>' +
      '<option value="0"' + (s.tickerEnabled === false || s.tickerEnabled === 0 || s.tickerEnabled === '0' || s.tickerEnabled === 'false' ? ' selected' : '') + '>Off</option></select></label>' +
      '<label class="field">Ticker speed (seconds per loop)<input type="number" name="tickerSpeed" min="8" max="120" step="1" required value="' +
      (s.tickerSpeed == null ? 24 : s.tickerSpeed) + '"></label></div>' +
      '<label class="field">Ticker headline text <span class="hint">(scrolls below the logo on user and login screens; leave blank to hide)</span>' +
      '<textarea name="tickerText" rows="2" maxlength="300" placeholder="e.g. Welcome to BD INCOME — complete tasks, refer friends and earn every day!">' +
      esc(s.tickerText == null ? 'Welcome to BD INCOME — complete tasks, refer friends and earn every day!' : s.tickerText) +
      '</textarea></label>' +
      '<label class="field">Telegram bot username <span class="hint">(enter once the bot is live, e.g. bd_income_bot; leave blank to hide the bot button)</span>' +
      '<input type="text" name="telegramBotUsername" value="' + esc(s.telegramBotUsername || '') + '" placeholder="bd_income_bot"></label>' +
      '<label class="field">Telegram channel link (joining is mandatory)' +
      '<input type="url" name="telegramUrl" required value="' + esc(s.telegramUrl) + '"></label>' +
      '<label class="field">Home page notice <span class="hint">(leave blank to hide)</span>' +
      '<textarea name="notice" rows="2" maxlength="500" placeholder="e.g. Payments will be sent tonight at 9">' + esc(s.notice || '') + '</textarea></label>' +
      '<div class="form-grid">' +
      '<label class="field">Support WhatsApp number/link <span class="hint">(leave blank to hide the button)</span>' +
      '<input type="text" name="supportWhatsapp" value="' + esc(s.supportWhatsapp || '') + '" placeholder="8801XXXXXXXXX"></label>' +
      '<label class="field">Support Telegram link <span class="hint">(leave blank and the button will show the main channel link above)</span>' +
      '<input type="url" name="supportTelegram" value="' + esc(s.supportTelegram || '') + '" placeholder="https://t.me/..."></label></div>' +
      (SUPABASE_MODE ? '' :
        '<label class="field">New admin password <span class="hint">(leave blank if you do not want to change it)</span>' +
        '<input type="password" name="newAdminPassword" autocomplete="new-password" placeholder="••••••••"></label>') +
      '</details><div class="admin-save-bar"><button class="btn admin-save-btn" type="submit">Save settings</button></div></form>' +
      '<p class="small muted mt">Database mode: <b>' + (SUPABASE_MODE ? 'Supabase connected' : 'Local preview') + '</b>' +
      (SUPABASE_MODE ? '' : ' — to go live for everyone, put the Supabase URL and anon key in config.js (see README-BN.md).') + '</p></div>';
  }
  function adminLedger() {
    var html = '<div class="card"><h3>Recent ledger</h3><div class="table-scroll">' +
      '<table class="admin-table admin-table-cards"><thead><tr><th>User</th><th>Type</th><th>Amount</th><th>Note</th><th>Time</th></tr></thead><tbody>' +
      S.admin.ledger.map(function (l) {
        return '<tr><td data-label="User">' + esc(l.userName || '') + '</td><td data-label="Type">' + esc(LEDGER_LABELS[l.type] || l.type) + '</td>' +
          '<td data-label="Amount" class="' + (l.amount >= 0 ? 'amount-plus' : 'amount-minus') + '">' + (l.amount >= 0 ? '+' : '−') +
          money(Math.abs(l.amount)).replace('৳ ', '৳') + '</td><td data-label="Note">' + esc(l.note || '') + '</td><td data-label="Time">' + fmtDate(l.createdAt) + '</td></tr>';
      }).join('') + '</tbody></table></div>' +
      (S.admin.ledger.length ? '' : '<div class="empty">No transactions.</div>') + '</div>';
    if (!SUPABASE_MODE) {
      html += '<div class="card"><h3>Backup (local mode)</h3>' +
        '<p class="muted small">Download all data as a JSON file. Importing that file in another browser will restore the data.</p>' +
        '<div class="row"><button class="btn plain small-btn" data-action="export-db">Download backup</button>' +
        '<label class="btn plain small-btn" style="margin:0">Import backup' +
        '<input type="file" id="importFile" accept="application/json" hidden></label></div></div>';
    }
    return html;
  }

  /* ---------------- render root ---------------- */
  function render() {
    if (apkUpgradeBlocked()) {
      $('#topbar').innerHTML = '';
      $('#bottomNav').hidden = true;
      $('#app').className = '';
      $('#app').innerHTML = upgradeView();
      return;
    }
    renderTopbar();
    renderBottomNav();
    var app = $('#app');
    var isAdmin = location.hash.indexOf('#admin') === 0;
    app.className = isAdmin && S.admin ? 'wide' : '';
    if (isAdmin) { app.innerHTML = adminView(); bindAdminExtras(); return; }
    if (!S.user) { app.innerHTML = authView(); return; }
    if (!S.user.telegramJoined) { app.innerHTML = telegramGateView(); return; }
    if (view === 'earn') app.innerHTML = earnView();
    else if (view === 'wallet') app.innerHTML = walletView();
    else if (view === 'refer') app.innerHTML = referView();
    else if (view === 'profile') app.innerHTML = profileView();
    else if (view === 'notifications') app.innerHTML = notificationsView();
    else if (view === 'support') app.innerHTML = supportView();
    else if (view === 'plans') app.innerHTML = plansView();
    else app.innerHTML = homeView();
    if (doubleRun) app.innerHTML += doubleBoxHtml();
    if (view === 'earn' && earnTab === 'scratch') initScratchCanvas();
    initAdSlots();
    startCountdownTicker();
  }
  function bindAdminExtras() {
    // Keep the active admin tab visible in the scroll row without
    // moving the page itself.
    var tabRow = document.querySelector('.admin-tabs');
    var activeChip = tabRow && tabRow.querySelector('.chip.active');
    if (tabRow && activeChip) {
      tabRow.scrollLeft = Math.max(0, activeChip.offsetLeft -
        (tabRow.clientWidth - activeChip.offsetWidth) / 2);
    }
    var search = $('#userSearch');
    if (search) search.addEventListener('input', function () {
      adminUserSearch = search.value;
      var pos = search.selectionStart;
      render();
      var again = $('#userSearch');
      if (again) { again.focus(); again.setSelectionRange(pos, pos); }
    });
    var importFile = $('#importFile');
    if (importFile) importFile.addEventListener('change', function () {
      var file = importFile.files[0];
      if (!file) return;
      file.text().then(function (text) {
        var parsed = C.migrateDb(JSON.parse(text));
        if (!C.validateDb(parsed)) { toast('This file is not a valid backup.'); return; }
        if (!confirm('All current data will be erased and replaced with the backup data. Are you sure?')) return;
        db = parsed; saveLocalDb();
        toast('Backup imported.');
        refreshAndRender();
      }).catch(function () { toast('The file could not be read.'); });
    });
  }

  /* ---------------- countdowns ---------------- */
  function startCountdownTicker() {
    clearInterval(countdownTimer);
    var hourlyEl = document.getElementById('hourlyCountdown');
    var articleEl = document.getElementById('articleCountdown');
    var shareBtn = document.getElementById('shareClaimBtn');
    if (!Object.keys(taskRuns).length && !hourlyEl && !articleEl && !shareBtn) return;
    var tickHourly = function () {
      var el = document.getElementById('hourlyCountdown');
      if (!el) return true;
      var next = new Date(el.getAttribute('data-next')).getTime();
      var remain = Math.ceil((next - Date.now()) / 1000);
      if (isNaN(next) || remain <= 0) { refreshAndRender(); return false; }
      var mm = Math.floor(remain / 60), ss = remain % 60;
      el.textContent = mm + ':' + (ss < 10 ? '0' : '') + ss;
      return true;
    };
    if (hourlyEl) tickHourly();
    var paintShareNow = function () {
      var b = document.getElementById('shareClaimBtn');
      if (b && shareRun) {
        var r = Math.ceil(10 - (Date.now() - shareRun.startedAt) / 1000);
        if (r <= 0) { b.disabled = false; b.textContent = 'Claim reward'; }
        else { b.disabled = true; b.textContent = 'Please wait… ' + plural(r, 'second'); }
      }
    };
    paintShareNow();
    countdownTimer = setInterval(function () {
      if (!tickHourly()) { clearInterval(countdownTimer); return; }
      var pending = !!document.getElementById('hourlyCountdown');
      var aEl = document.getElementById('articleCountdown');
      if (aEl) {
        var aRemain = Math.ceil((Number(aEl.getAttribute('data-ready')) - Date.now()) / 1000);
        if (aRemain <= 0) { clearInterval(countdownTimer); render(); return; }
        pending = true;
        aEl.textContent = 'Please read… answers unlock in ' + plural(aRemain, 'second');
      }
      var sBtn = document.getElementById('shareClaimBtn');
      if (sBtn && shareRun) {
        var sRemain = Math.ceil(10 - (Date.now() - shareRun.startedAt) / 1000);
        if (sRemain <= 0) {
          sBtn.disabled = false; sBtn.textContent = 'Claim reward';
        } else {
          pending = true;
          sBtn.disabled = true;
          sBtn.textContent = 'Please wait… ' + plural(sRemain, 'second');
        }
      }
      var anyLeft = false;
      Object.keys(taskRuns).forEach(function (taskId) {
        var run = taskRuns[taskId];
        var btn = document.getElementById('claim-' + taskId);
        var remain = Math.ceil(run.seconds - (Date.now() - run.startedAt) / 1000);
        if (remain > 0) {
          anyLeft = true;
          if (btn) { btn.disabled = true; btn.textContent = 'Please wait… ' + plural(remain, 'second'); }
        } else if (btn) {
          btn.disabled = false; btn.textContent = 'Claim reward';
        }
      });
      if (!anyLeft && !pending) clearInterval(countdownTimer);
    }, 500);
  }

  /* ---------------- quiz logic ---------------- */
  function startQuiz() {
    clearTimeout(quizAdvanceTimer); quizAdvanceTimer = null;
    var doneIds = claimsToday('quiz').map(function (c) { return c.refId; });
    var pool = S.quizQuestions.filter(function (q) { return doneIds.indexOf(q.id) === -1; });
    var tierPool = pool.filter(function (q) {
      return (quizNormTier(q.difficulty) || 'easy') === quizTierInfo().tier;
    });
    if (tierPool.length) pool = tierPool;
    for (var i = pool.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var tmp = pool[i]; pool[i] = pool[j]; pool[j] = tmp;
    }
    var left = quizDailyInfo().left;
    var queue = pool.slice(0, left).map(function (q) { return q.id; });
    if (!queue.length) { toast('All of today\'s questions are finished. Come back tomorrow.'); quizSession = null; render(); return; }
    quizSession = { queue: queue, index: 0, picked: null, correctOption: null,
      lastCorrect: false, lastReward: 0, correctCount: 0, earned: 0, busy: false };
    render();
    startQuizClock();
  }
  function stopQuizClock() {
    clearInterval(quizTimer); quizTimer = null;
    clearTimeout(quizAdvanceTimer); quizAdvanceTimer = null;
  }
  function startQuizClock() {
    clearInterval(quizTimer); quizTimer = null;
    if (!quizSession || quizSession.picked !== null || quizSession.busy ||
        quizSession.index >= quizSession.queue.length) return;
    var session = quizSession;
    var idx = session.index;
    var deadline = Date.now() + 30000;
    var paint = function () {
      var remain = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
      var el = document.getElementById('quizClock');
      if (el) el.textContent = plural(remain, 'second');
      return remain;
    };
    paint();
    quizTimer = setInterval(function () {
      if (quizSession !== session || session.index !== idx ||
          view !== 'earn' || earnTab !== 'quiz') {
        clearInterval(quizTimer); quizTimer = null; return;
      }
      if (paint() <= 0) {
        clearInterval(quizTimer); quizTimer = null;
        answerQuiz(-1); // timeout counts as an answer, then feedback
      }
    }, 250);
  }
  /* One advance path for the Next button and the auto-advance timer.
     The expected index is the token: whichever fires first advances,
     the other sees a different index (or picked===null) and no-ops,
     so a question can never be skipped or double-advanced. */
  function advanceQuiz(expectedIndex) {
    if (!quizSession || quizSession.picked === null || quizSession.busy) return;
    if (expectedIndex !== undefined && quizSession.index !== expectedIndex) return;
    clearTimeout(quizAdvanceTimer); quizAdvanceTimer = null;
    quizSession.index++;
    quizSession.picked = null;
    quizSession.correctOption = null;
    quizSession.lastCorrect = false;
    quizSession.lastReward = 0;
    quizSession.busy = false;
    render();
    startQuizClock(); // fresh 30s clock (no-op when finished)
  }
  function answerQuiz(option) {
    if (!quizSession || quizSession.picked !== null || quizSession.busy) return;
    var session = quizSession;
    var idx = session.index;
    var qid = session.queue[idx];
    session.busy = true;
    clearInterval(quizTimer); quizTimer = null;
    render(); // options disabled while the answer is in flight
    var done = function (res) {
      if (quizSession !== session || session.index !== idx) return;
      session.busy = false;
      session.picked = option;
      session.correctOption = res.correctOption;
      session.lastCorrect = !!res.correct;
      session.lastReward = res.reward || 0;
      if (res.correct) {
        session.correctCount++; session.earned += res.reward || 0;
      }
      applyResultBalance(res, res.correct ? res.reward : 0);
      render(); // feedback first
      clearTimeout(quizAdvanceTimer);
      if (res.correct && res.reward > 0) {
        // v67: double-reward offer; Next button continues.
        offerDouble(res.reward, res.doubleToken);
      } else {
        quizAdvanceTimer = setTimeout(function () {
          advanceQuiz(idx);
        }, 2500);
      }
      refresh().then(function () {
        if (quizSession === session && session.index === idx &&
            session.picked !== null) render();
      }).catch(function () {
        if (quizSession === session && session.index === idx &&
            session.picked !== null) render();
      });
    };
    var fail = function (err) {
      // Never lose the question on an RPC/cooldown error: keep it
      // unanswered, restart the full clock, and let the user retry.
      if (quizSession !== session) return;
      session.busy = false;
      session.picked = null;
      session.correctOption = null;
      session.lastCorrect = false;
      session.lastReward = 0;
      toast(err && err.message ? err.message : 'Could not submit your answer. Please try again.');
      if (session.index === idx) { render(); startQuizClock(); }
    };
    if (SUPABASE_MODE) {
      sbRpc('bd_answer_quiz', { p_question_id: qid, p_option: option })
        .then(done).catch(fail);
    } else {
      var res = C.answerQuiz(db, S.user.id, qid, option);
      if (!res.ok) { fail(new Error(res.error)); return; }
      saveLocalDb(); done(res);
    }
  }

  /* ---------------- actions ---------------- */
  function copyText(text, msg) {
    function fallback() {
      var ta = document.createElement('textarea');
      ta.value = text; document.body.appendChild(ta); ta.select();
      try { document.execCommand('copy'); toast(msg || 'Copied.'); }
      catch (e) { toast('Copy failed — please copy the text yourself.'); }
      ta.remove();
    }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () { toast(msg || 'Copied.'); }, fallback);
    } else fallback();
  }

  function doSpin() {
    if (spinBusy) return;
    spinBusy = true; spinResult = ''; render();
    var apply = function (res) {
      applyResultBalance(res, res.prize);
      var jitter = Math.floor(Math.random() * 25) - 12;
      spinRotation = C.spinFinalRotation(spinRotation, res.segmentIndex, jitter);
      var wheel = document.getElementById('wheel');
      if (wheel) wheel.style.transform = 'rotate(' + spinRotation + 'deg)';
      setTimeout(function () {
        spinBusy = false;
        spinResult = 'Congratulations! ' + money(res.prize) + ' has been added to your balance.';
        if (view === 'earn' && earnTab === 'spin') refreshAndRender();
        else refresh();
        offerDouble(res.prize, res.doubleToken);
      }, 4400);
    };
    if (SUPABASE_MODE) {
      sbRpc('bd_spin', {}).then(apply).catch(function (e) {
        spinBusy = false; toast(e.message); refreshAndRender();
      });
    } else {
      var res = C.spin(db, S.user.id);
      if (!res.ok) { spinBusy = false; toast(res.error); render(); return; }
      saveLocalDb();
      // refresh claims/balance silently without resetting the wheel
      buildLocalState(); renderTopbar();
      apply(res);
    }
  }


  function startAdRewardUi() {
    if (adRun || !guard('ad-reward-start')) return;
    var begin = function (res) {
      unguard('ad-reward-start');
      if (!res || !res.sessionId) {
        toast('Ad could not start. Please try again.'); return;
      }
      adRun = { sessionId: res.sessionId, startedAt: Date.now(),
        seconds: res.seconds || 30 };
      taskRuns['ad-reward'] = { startedAt: adRun.startedAt,
        seconds: adRun.seconds, kind: 'ad', sessionId: res.sessionId };
      render();
      toast('Watch the ad for 30 seconds, then claim.');
    };
    var failStart = function (e) { unguard('ad-reward-start'); toast(e.message); };
    if (SUPABASE_MODE) {
      sbRpc('bd_ad_reward', { p_session_id: null }).then(begin).catch(failStart);
    } else {
      var res = C.startAdReward(db, S.user.id);
      if (!res.ok) { failStart(new Error(res.error)); return; }
      saveLocalDb(); begin(res);
    }
  }
  function claimAdRewardUi() {
    if (!adRun) { toast('Start the ad first.'); return; }
    if (!guard('ad-reward-claim')) return;
    var finish = function (res) {
      unguard('ad-reward-claim');
      adRun = null; delete taskRuns['ad-reward'];
      applyResultBalance(res, res && res.reward);
      toast('Congratulations! ' + money(res.reward) + ' has been added to your balance.');
      refreshAndRender();
    };
    var failClaim = function (e) {
      unguard('ad-reward-claim'); toast(e.message);
      // v64: a dead session must not trap the user on a Claim
      // button that can never succeed - reset to Watch ad.
      if (/session not found|session expired/i.test(e.message || '')) {
        adRun = null; delete taskRuns['ad-reward'];
        refreshAndRender(); return;
      }
      var cb = document.getElementById('claim-ad-reward');
      if (cb) { cb.disabled = false; cb.classList.remove('is-busy'); cb.textContent = 'Claim reward'; }
    };
    if (SUPABASE_MODE) {
      sbRpc('bd_ad_reward', { p_session_id: adRun.sessionId })
        .then(finish).catch(failClaim);
    } else {
      var res = C.claimAdReward(db, S.user.id, adRun.sessionId);
      if (!res.ok) { failClaim(new Error(res.error)); return; }
      saveLocalDb(); finish(res);
    }
  }

  /* ---------------- v67 double reward (2 ads) ----------------
     After check-in / spin / mystery / quiz reward, offer box:
     "আপনার reward ডবল করতে ad দেখুন" - watch 2 ads (15s
     each, sequential server sessions), same amount again. */
  function offerDouble(amount, token) {
    if (!(amount > 0) || doubleRun) return;
    doubleRun = { amount: amount, token: token || null,
      sessionId: null, step: 0, startedAt: 0, phase: 'offer' };
    render();
  }
  function doubleBoxHtml() {
    if (!doubleRun) return '';
    var d = doubleRun;
    var inner = '';
    if (d.phase === 'offer') {
      inner = '<h3>আপনার reward ডবল করতে ad দেখুন</h3>' +
        '<p class="muted">২টা ad দেখলেই আরো <b>' + money(d.amount) +
        '</b> আপনার account-এ যোগ হবে।</p>' +
        '<button class="btn gold block" data-action="double-start">Watch 2 ads</button>' +
        '<button class="btn plain block" data-action="double-close">No thanks</button>';
    } else {
      var remain = Math.ceil(15 - (Date.now() - d.startedAt) / 1000);
      inner = '<h3>আপনার reward ডবল করতে ad দেখুন</h3>' +
        '<p class="muted">Ad ' + d.step + ' / 2 — আরো <b>' +
        money(d.amount) + '</b> পাবেন।</p>' +
        adSlot('b468') + adSlot('native') +
        '<button class="btn block" data-action="double-next" id="doubleNextBtn"' +
        (remain > 0 ? ' disabled>Please wait… ' + plural(remain, 'second')
          : (d.step >= 2 ? '>Claim double reward' : '>Next ad (2 / 2)')) +
        '</button>' +
        '<button class="btn plain block" data-action="double-close">Close</button>';
    }
    return '<div class="double-overlay"><div class="card double-box">' +
      inner + '</div></div>';
  }
  function paintDoubleBtn() {
    var btn = document.getElementById('doubleNextBtn');
    if (!btn || !doubleRun || doubleRun.phase !== 'watching') return;
    var remain = Math.ceil(15 - (Date.now() - doubleRun.startedAt) / 1000);
    if (remain > 0) {
      btn.disabled = true;
      btn.textContent = 'Please wait… ' + plural(remain, 'second');
    } else {
      btn.disabled = false;
      btn.textContent = doubleRun.step >= 2
        ? 'Claim double reward' : 'Next ad (2 / 2)';
      clearInterval(doubleTimer); doubleTimer = null;
    }
  }
  function doubleCall(token, sessionId) {
    if (SUPABASE_MODE) {
      return sbRpc('bd_double_reward',
        { p_token: token || null, p_session_id: sessionId || null });
    }
    var res = C.doubleReward(db, S.user.id, token || null,
      sessionId || null);
    if (!res.ok) return Promise.reject(new Error(res.error));
    saveLocalDb();
    return Promise.resolve(res);
  }
  function startDoubleAd() {
    if (!doubleRun || !guard('double-start')) return;
    doubleCall(doubleRun.token, null).then(function (res) {
      unguard('double-start');
      if (!doubleRun) return;
      if (res.doubled) { finishDouble(res); return; }
      doubleRun.token = res.doubleToken || doubleRun.token;
      if (res.amount) doubleRun.amount = res.amount;
      doubleRun.sessionId = res.sessionId;
      doubleRun.step = res.step || 1;
      doubleRun.startedAt = Date.now();
      doubleRun.phase = 'watching';
      render();
      clearInterval(doubleTimer);
      doubleTimer = setInterval(paintDoubleBtn, 500);
    }).catch(function (e) {
      unguard('double-start'); toast(e.message); closeDouble();
    });
  }
  function nextDoubleAd() {
    if (!doubleRun || doubleRun.phase !== 'watching' ||
        !guard('double-next')) return;
    doubleCall(doubleRun.token, doubleRun.sessionId).then(function (res) {
      unguard('double-next');
      if (!doubleRun) return;
      if (res.doubled) { finishDouble(res); return; }
      // First ad done: start the second one right away.
      doubleRun.phase = 'offer';
      startDoubleAd();
    }).catch(function (e) {
      unguard('double-next'); toast(e.message);
      if (/no longer|not found|expired/i.test(e.message || '')) closeDouble();
      else paintDoubleBtn();
    });
  }
  function finishDouble(res) {
    applyResultBalance(res, res.reward);
    toast('Congratulations! ' + money(res.reward) +
      ' double reward has been added to your balance.');
    closeDouble();
    refreshAndRender();
  }
  function closeDouble() {
    doubleRun = null;
    clearInterval(doubleTimer); doubleTimer = null;
    render();
  }

  function startTask(kind, taskId) {
    var tasks = { ad: S.adTasks, youtube: S.ytTasks, social: S.socialTasks, video: S.videoTasks, visit: S.visitTasks || [], search: S.searchTasks || [] }[kind] || [];
    var task = tasks.find(function (t) { return t.id === taskId; });
    if (!task) return;
    var openUrl = kind === 'search'
      ? 'https://www.google.com/search?q=' +
        encodeURIComponent(task.platform || task.title)
      : task.url;
    if (!guard('task-start-' + taskId)) return;
    var win = window.open('', '_blank');
    var begin = function (sessionId) {
      unguard('task-start-' + taskId);
      if (win) {
        try { win.opener = null; win.location = openUrl; }
        catch (e) { /* ignore */ }
      } else window.open(openUrl, '_blank', 'noopener');
      taskRuns[taskId] = { startedAt: Date.now(), seconds: task.seconds,
        kind: kind, sessionId: sessionId || null };
      render();
      toast('Wait ' + plural(task.seconds, 'second') + ', then claim.');
    };
    var failStart = function (e) {
      unguard('task-start-' + taskId);
      if (win) { try { win.close(); } catch (err) { /* ignore */ } }
      toast(e.message);
    };
    if (SUPABASE_MODE) {
      sbRpc('bd_start_task', { p_kind: kind, p_task_id: taskId })
        .then(function (res) { begin(res.sessionId); })
        .catch(failStart);
    } else {
      var chk = C.canStartTimedTask
        ? C.canStartTimedTask(db, S.user.id, kind, taskId) : { ok: true };
      if (!chk.ok) { failStart(new Error(chk.error)); return; }
      begin(null);
    }
  }
  function claimTask(kind, taskId) {
    var run = taskRuns[taskId];
    if (!run) { toast('Start the task first.'); return; }
    if (!guard('task-claim-' + taskId)) return;
    var finish = function (res) {
      var reward = res && res.reward !== undefined ? res.reward : res;
      unguard('task-claim-' + taskId);
      delete taskRuns[taskId];
      applyResultBalance(res, reward);
      toast('Congratulations! ' + money(reward) + ' has been added to your balance.');
      refreshAndRender();
    };
    if (SUPABASE_MODE) {
      sbRpc('bd_claim_task', { p_session_id: run.sessionId })
        .then(function (res) { finish(res); })
        .catch(function (e) {
          unguard('task-claim-' + taskId); toast(e.message);
          var cb = document.getElementById('claim-' + taskId);
          if (cb) { cb.disabled = false; cb.classList.remove('is-busy'); cb.textContent = 'Claim reward'; }
        });
    } else {
      var res = C.claimTimedTask(db, S.user.id, kind, taskId, run.startedAt);
      if (!res.ok) {
        unguard('task-claim-' + taskId); toast(res.error);
        var cb2 = document.getElementById('claim-' + taskId);
        if (cb2) { cb2.disabled = false; cb2.classList.remove('is-busy'); cb2.textContent = 'Claim reward'; }
        return;
      }
      saveLocalDb(); finish(res);
    }
  }

  function simpleEarn(rpcName, localFn, successMsg, onSuccess) {
    if (!guard('earn-' + rpcName)) return;
    var settle = function () { unguard('earn-' + rpcName); };
    if (SUPABASE_MODE) {
      sbRpc(rpcName, {}).then(function (res) {
        settle();
        applyResultBalance(res, res && res.reward);
        toast(typeof successMsg === 'function' ? successMsg(res) : successMsg);
        refreshAndRender();
        if (onSuccess) onSuccess(res);
      }).catch(function (e) {
        settle(); toast(e.message); refreshAndRender();
      });
    } else {
      var res = localFn();
      settle();
      if (!res.ok) { toast(res.error); refreshAndRender(); return; }
      saveLocalDb();
      applyResultBalance(res, res.reward);
      toast(typeof successMsg === 'function' ? successMsg(res) : successMsg);
      refreshAndRender();
      if (onSuccess) onSuccess(res);
    }
  }
  function resetScratch() {
    scratchBusy = false; scratchResult = null;
    scratchRevealed = false; scratchRevealOnReady = false;
  }
  function revealScratch() {
    if (!scratchResult || scratchRevealed) return;
    scratchRevealed = true;
    toast(scratchResult.prize > 0
      ? 'Congratulations! ' + money(scratchResult.prize) + ' has been added to your balance.'
      : 'No prize this time.');
    render();
  }
  function startScratchClaim(revealOnReady) {
    if (scratchBusy || scratchResult) return;
    scratchBusy = true; scratchRevealed = false;
    scratchRevealOnReady = !!revealOnReady;
    var apply = function (res) {
      scratchBusy = false;
      scratchResult = { prize: res.prize };
      applyResultBalance(res, res.prize);
      // Update the prize layer in place so any cover already
      // scratched off stays scratched; refresh state silently.
      var prizeEl = document.getElementById('scratchPrize');
      var subEl = document.getElementById('scratchPrizeSub');
      if (prizeEl) prizeEl.textContent = money(res.prize);
      if (subEl) subEl.textContent = res.prize > 0
        ? 'Added to your balance' : 'No prize this time';
      refresh().then(function () { renderTopbar(); }).catch(function () {});
      if (scratchRevealOnReady) revealScratch();
      else {
        var btn = document.querySelector('[data-action="scratch"]');
        if (btn) { btn.disabled = false; btn.textContent = 'Reveal prize'; }
      }
    };
    var fail = function (err) {
      // Reset the overlay so the user can try again.
      resetScratch();
      toast(err && err.message ? err.message : 'Scratch failed. Please try again.');
      render();
    };
    if (SUPABASE_MODE) {
      sbRpc('bd_scratch', {}).then(apply).catch(fail);
    } else {
      var res = C.scratch(db, S.user.id);
      if (!res.ok) { fail(new Error(res.error)); return; }
      saveLocalDb(); apply(res);
    }
  }
  function doScratch() {
    // Button fallback (accessibility / no canvas): claim + reveal.
    if (scratchResult && !scratchRevealed) { revealScratch(); return; }
    if (scratchBusy) { scratchRevealOnReady = true; render(); return; }
    if (scratchResult && scratchRevealed) resetScratch();
    render(); // fresh cover, then claim under it
    startScratchClaim(true);
  }
  function initScratchCanvas() {
    var canvas = document.getElementById('scratchCanvas');
    if (!canvas || canvas.dataset.bound) return;
    var ctx = null;
    try { ctx = canvas.getContext('2d'); } catch (e) { ctx = null; }
    if (!ctx) { canvas.style.display = 'none'; return; }
    canvas.dataset.bound = '1';
    var W = canvas.width, H = canvas.height;
    var grad = ctx.createLinearGradient(0, 0, W, H);
    grad.addColorStop(0, '#D99A06'); grad.addColorStop(0.55, '#B98200');
    grad.addColorStop(1, '#8A6200');
    ctx.fillStyle = grad; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = 'rgba(255,255,255,.18)';
    for (var x = 24; x < W; x += 48) {
      for (var y = 24; y < H; y += 48) {
        ctx.beginPath(); ctx.arc(x, y, 5, 0, Math.PI * 2); ctx.fill();
      }
    }
    ctx.fillStyle = '#FFF7DE';
    ctx.font = '700 44px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('BD INCOME', W / 2, H / 2 - 8);
    ctx.font = '600 30px sans-serif';
    ctx.fillText('Scratch here', W / 2, H / 2 + 42);
    var drawing = false, last = null, checks = 0;
    function pos(ev) {
      var r = canvas.getBoundingClientRect();
      return {
        x: (ev.clientX - r.left) * (W / Math.max(1, r.width)),
        y: (ev.clientY - r.top) * (H / Math.max(1, r.height))
      };
    }
    function erasedPercent() {
      try {
        var data = ctx.getImageData(0, 0, W, H).data;
        var clear = 0, total = 0;
        for (var i = 3; i < data.length; i += 64) {
          total++;
          if (data[i] < 128) clear++;
        }
        return total ? (clear / total) * 100 : 0;
      } catch (e) { return 0; }
    }
    function maybeReveal() {
      if (scratchResult && erasedPercent() >= 45) revealScratch();
    }
    canvas.addEventListener('pointerdown', function (ev) {
      ev.preventDefault();
      drawing = true; last = pos(ev);
      try { canvas.setPointerCapture(ev.pointerId); } catch (e) {}
      if (!scratchBusy && !scratchResult) startScratchClaim(false);
      scratchAt(last);
    });
    canvas.addEventListener('pointermove', function (ev) {
      if (!drawing) return;
      ev.preventDefault();
      var p = pos(ev);
      ctx.globalCompositeOperation = 'destination-out';
      ctx.lineWidth = 52; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(last.x, last.y); ctx.lineTo(p.x, p.y); ctx.stroke();
      last = p;
      if (++checks % 6 === 0) maybeReveal();
    });
    function endStroke(ev) {
      if (!drawing) return;
      drawing = false; last = null;
      maybeReveal();
    }
    canvas.addEventListener('pointerup', endStroke);
    canvas.addEventListener('pointercancel', endStroke);
    function scratchAt(p) {
      ctx.globalCompositeOperation = 'destination-out';
      ctx.beginPath(); ctx.arc(p.x, p.y, 30, 0, Math.PI * 2); ctx.fill();
    }
  }
  function doMystery() {
    if (mysteryBusy) return;
    mysteryBusy = true; mysteryResult = null; render();
    var apply = function (res) {
      applyResultBalance(res, res.prize);
      setTimeout(function () {
        mysteryBusy = false;
        mysteryResult = { prize: res.prize };
        toast(res.prize > 0 ? 'Congratulations! ' + money(res.prize) + ' has been added to your balance.'
          : 'No prize this time.');
        if (view === 'earn' && earnTab === 'mystery') refreshAndRender();
        else refresh();
        if (res.prize > 0) offerDouble(res.prize, res.doubleToken);
      }, 900);
    };
    if (SUPABASE_MODE) {
      sbRpc('bd_mystery_box', {}).then(apply).catch(function (e) {
        mysteryBusy = false; toast(e.message); refreshAndRender();
      });
    } else {
      var res = C.mysteryBox(db, S.user.id);
      if (!res.ok) { mysteryBusy = false; toast(res.error); render(); return; }
      saveLocalDb(); buildLocalState(); renderTopbar();
      apply(res);
    }
  }
  function startMathUi() {
    var apply = function (res) {
      mathSession = { challengeId: res.challengeId, question: res.question, result: null };
      render();
    };
    if (SUPABASE_MODE) {
      sbRpc('bd_start_math', {}).then(apply).catch(function (e) { toast(e.message); });
    } else {
      var res = C.startMath(db, S.user.id);
      if (!res.ok) { toast(res.error); return; }
      saveLocalDb(); apply(res);
    }
  }
  function answerMathUi(answer) {
    if (!mathSession || !mathSession.challengeId) return;
    var apply = function (res) {
      mathSession = { result: res };
      applyResultBalance(res, res.correct ? res.reward : 0);
      toast(res.correct ? 'Correct answer! ' + money(res.reward) + ' added.' : 'Wrong answer.');
      refreshAndRender();
    };
    if (SUPABASE_MODE) {
      sbRpc('bd_answer_math', { p_challenge_id: mathSession.challengeId, p_answer: answer })
        .then(apply).catch(function (e) { toast(e.message); mathSession = null; refreshAndRender(); });
    } else {
      var res = C.answerMath(db, S.user.id, mathSession.challengeId, answer);
      if (!res.ok) { toast(res.error); mathSession = null; refreshAndRender(); return; }
      saveLocalDb(); apply(res);
    }
  }
  function startMemoryUi() {
    clearTimeout(memoryTimer);
    var apply = function (res) {
      memorySession = { challengeId: res.challengeId, sequence: res.sequence,
        phase: 'show', entered: '', result: null, submitting: false };
      render();
      memoryTimer = setTimeout(function () {
        if (memorySession && memorySession.phase === 'show') {
          memorySession.phase = 'input';
          if (view === 'earn' && earnTab === 'memory') render();
        }
      }, 4000);
    };
    if (SUPABASE_MODE) {
      sbRpc('bd_start_memory', {}).then(apply).catch(function (e) { toast(e.message); });
    } else {
      var res = C.startMemory(db, S.user.id);
      if (!res.ok) { toast(res.error); return; }
      saveLocalDb(); apply(res);
    }
  }
  /* Update the entered digits in place. A full render() per tap
     replaced the pad DOM, so rapid taps landed on removed nodes
     and digits were dropped. */
  function paintMemoryEntered() {
    if (!memorySession) return;
    var entered = memorySession.entered || '';
    var slots = document.querySelectorAll('#memorySlots span');
    for (var i = 0; i < slots.length; i++) {
      slots[i].textContent = entered[i] || '·';
      slots[i].className = entered[i] ? 'filled' : '';
    }
    var label = document.getElementById('memoryEntered');
    if (label) label.textContent = entered ? 'Entered: ' + entered : 'Entered: —';
    var submit = document.getElementById('memorySubmit');
    if (submit) {
      submit.disabled = entered.length !== 5 || !!memorySession.submitting;
      submit.textContent = memorySession.submitting
        ? 'Checking…' : entered.length === 5
          ? 'Submit ' + entered : 'Submit';
    }
  }
  function scheduleMemorySubmit() {
    clearTimeout(memoryTimer);
    // Show the full 5-digit sequence briefly before auto-submit;
    // Back/Clear within this window cancels it (see handlers).
    memoryTimer = setTimeout(function () { submitMemoryUi(); }, 600);
  }
  function submitMemoryUi() {
    if (!memorySession || memorySession.phase !== 'input' ||
        memorySession.submitting || (memorySession.entered || '').length !== 5) return;
    clearTimeout(memoryTimer);
    var session = memorySession;
    session.submitting = true;
    paintMemoryEntered();
    var entered = session.entered;
    var challengeId = session.challengeId;
    var apply = function (res) {
      if (memorySession !== session) return;
      memorySession = { phase: 'done', result: res };
      applyResultBalance(res, res.correct ? res.reward : 0);
      toast(res.correct ? 'Great! ' + money(res.reward) + ' added.' : 'That did not match.');
      refreshAndRender();
    };
    var fail = function (err) {
      if (memorySession !== session) return;
      session.submitting = false;
      toast(err && err.message ? err.message : 'Could not submit. Please try again.');
      render(); // keep the entered digits; user can retry or clear
    };
    if (SUPABASE_MODE) {
      sbRpc('bd_answer_memory', { p_challenge_id: challengeId, p_answer: entered })
        .then(apply).catch(fail);
    } else {
      var res = C.answerMemory(db, S.user.id, challengeId, entered);
      if (!res.ok) { fail(new Error(res.error)); return; }
      saveLocalDb(); apply(res);
    }
  }
  function startChallengeUi(kind) {
    var apply = function (res) {
      challengeSessions[kind] = Object.assign({}, res, { result: null });
      render();
    };
    if (SUPABASE_MODE) {
      sbRpc('bd_start_challenge', { p_kind: kind }).then(apply)
        .catch(function (e) { toast(e.message); });
    } else {
      var res = C.startChallenge(db, S.user.id, kind);
      if (!res.ok) { toast(res.error); return; }
      saveLocalDb(); apply(res);
    }
  }
  function answerChallengeUi(kind, value) {
    var session = challengeSessions[kind];
    if (!session || !session.challengeId || session.busy) return;
    session.busy = true;
    var apply = function (res) {
      challengeSessions[kind] = { result: res };
      applyResultBalance(res, res.correct ? res.reward : 0);
      toast(res.correct ? 'Correct! ' + money(res.reward) + ' added.'
        : 'Wrong answer.');
      refreshAndRender();
    };
    if (SUPABASE_MODE) {
      sbRpc('bd_answer_challenge', { p_kind: kind,
        p_challenge_id: session.challengeId, p_answer: String(value) })
        .then(apply)
        .catch(function (e) {
          toast(e.message); challengeSessions[kind] = null;
          refreshAndRender();
        });
    } else {
      var res = C.answerChallenge(db, S.user.id, kind,
        session.challengeId, value);
      if (!res.ok) {
        toast(res.error); challengeSessions[kind] = null;
        refreshAndRender(); return;
      }
      saveLocalDb(); apply(res);
    }
  }
  function answerPuzzleUi(value) {
    if (!guard('puzzle-answer')) return;
    var apply = function (res) {
      puzzleResult = res;
      applyResultBalance(res, res.correct ? res.reward : 0);
      toast(res.correct ? 'Correct! ' + money(res.reward) + ' added.'
        : 'That is not the answer.');
      refreshAndRender();
    };
    if (SUPABASE_MODE) {
      sbRpc('bd_answer_puzzle', { p_answer: String(value) })
        .then(function (res) { unguard('puzzle-answer'); apply(res); })
        .catch(function (e) {
          unguard('puzzle-answer'); toast(e.message); refreshAndRender();
        });
    } else {
      var res = C.answerPuzzle(db, S.user.id, value);
      unguard('puzzle-answer');
      if (!res.ok) { toast(res.error); refreshAndRender(); return; }
      saveLocalDb(); apply(res);
    }
  }
  function votePollUi(pollId, optionIndex) {
    if (!guard('poll-' + pollId)) return;
    var apply = function (res) {
      applyResultBalance(res, res.reward);
      toast('Vote counted! ' + money(res.reward) + ' added.');
      refreshAndRender();
    };
    if (SUPABASE_MODE) {
      sbRpc('bd_vote_poll', { p_poll_id: pollId, p_option: optionIndex })
        .then(function (res) { unguard('poll-' + pollId); apply(res); })
        .catch(function (e) {
          unguard('poll-' + pollId); toast(e.message); refreshAndRender();
        });
    } else {
      var res = C.votePoll(db, S.user.id, pollId, optionIndex);
      unguard('poll-' + pollId);
      if (!res.ok) { toast(res.error); refreshAndRender(); return; }
      saveLocalDb(); apply(res);
    }
  }
  function downloadCsv(kind) {
    var rows = [], name = 'bd-income-' + kind + '-' + C.dhakaDate() + '.csv';
    function cell(v) {
      var s = String(v == null ? '' : v);
      if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
      return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
    }
    if (kind === 'users') {
      rows.push(['Name', 'Mobile', 'Email', 'Balance', 'Total earned', 'Total withdrawn', 'Level', 'Referral code', 'Status', 'Joined']);
      S.admin.users.forEach(function (u) {
        rows.push([u.name, u.phone, u.email, u.balance, u.totalEarned, u.totalWithdrawn,
          u.level || 1, u.referralCode, u.banned ? 'Banned' : 'Active', u.createdAt]);
      });
    } else if (kind === 'withdraws') {
      rows.push(['User', 'Method', 'Operator', 'Number', 'Amount', 'Status', 'Date']);
      S.admin.withdraws.forEach(function (w) {
        rows.push([w.userName, w.method, w.operator || '', w.number, w.amount, w.status, w.createdAt]);
      });
    } else {
      rows.push(['User', 'Type', 'Amount', 'Note', 'Time']);
      S.admin.ledger.forEach(function (l) {
        rows.push([l.userName, LEDGER_LABELS[l.type] || l.type, l.amount, l.note, l.createdAt]);
      });
    }
    var csv = '\uFEFF' + rows.map(function (r) { return r.map(cell).join(','); }).join('\n');
    var blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    a.click(); URL.revokeObjectURL(a.href);
    toast('CSV downloaded.');
  }

  document.addEventListener('click', function (ev) {
    var el = ev.target.closest('[data-action]');
    if (!el) {
      if (earnMenuOpen && !ev.target.closest('.earn-bar-wrap')) {
        earnMenuOpen = false; render();
      }
      if (adminMenuOpen && !ev.target.closest('.admin-tabs-wrap')) {
        adminMenuOpen = false; render();
      }
      return;
    }
    var action = el.getAttribute('data-action');
    var claimActions = ['checkin', 'mission-claim', 'hourly-claim',
      'birthday-claim', 'task-claim', 'spin', 'mystery',
      'poll-vote', 'challenge-answer-btn', 'article-answer'];
    if (claimActions.indexOf(action) !== -1 && !el.disabled) {
      el.disabled = true; el.classList.add('is-busy');
    }
    if (action === 'wd-more') {
      var more = document.getElementById('wdMoreMethods');
      if (more) {
        more.hidden = !more.hidden;
        el.setAttribute('aria-expanded', more.hidden ? 'false' : 'true');
        el.textContent = more.hidden
          ? 'More payment options (bKash / Nagad) ▾' : 'Hide payment options ▴';
      }
    } else if (action === 'earn-menu') {
      earnMenuOpen = !earnMenuOpen; render();
    } else if (action === 'go') {
      earnMenuOpen = false;
      ev.preventDefault();
      if (location.hash.indexOf('#admin') === 0) { history.pushState(null, '', location.pathname + location.search); }
      view = el.getAttribute('data-view') || 'home';
      stopQuizClock(); quizSession = null;
      clearTimeout(memoryTimer); memorySession = null; articleSession = null;
      render(); window.scrollTo(0, 0);
    } else if (action === 'go-earn') {
      view = 'earn'; earnTab = el.getAttribute('data-tab'); earnMenuOpen = false;
      stopQuizClock(); quizSession = null;
      clearTimeout(memoryTimer); memorySession = null; articleSession = null;
      puzzleResult = null; shareRun = null;
      render(); window.scrollTo(0, 0);
    } else if (action === 'earn-tab') {
      earnTab = el.getAttribute('data-tab'); earnMenuOpen = false;
      stopQuizClock(); quizSession = null; spinResult = '';
      resetScratch(); mysteryResult = null; mathSession = null;
      puzzleResult = null; articleSession = null; shareRun = null;
      challengeSessions = {};
      clearTimeout(memoryTimer); memorySession = null; render();
      window.scrollTo(0, 0);
    } else if (action === 'theme-toggle') toggleTheme(); else if (action === 'auth-tab') {
      authTab = el.getAttribute('data-tab'); authError = '';
      if (authTab === 'forgot') forgotStep = 'email';
      if (authTab === 'register') registerStep = 'form';
      render();
    } else if (action === 'signup-again') {
      if (pendingRegister) {
        requestSignupCode(pendingRegister).catch(function (e) {
          authError = e.message; authNotice = ''; render();
        });
      }
    } else if (action === 'signup-back') {
      registerStep = 'form'; authError = ''; authNotice = ''; render();
    } else if (action === 'forgot-again') {
      requestForgotCode(forgotEmail).catch(function (e) {
        authError = e.message; authNotice = ''; render();
      });
    } else if (action === 'ref-download') {
      copyText(el.getAttribute('data-text') || storedRefCode(),
        'Referral code copied - paste it in the app');
    } else if (action === 'paste-ref') {
      var input = document.querySelector('input[name="referralCode"]');
      var fill = function (t) {
        var m = String(t || '').match(/[?&]ref=([A-Za-z0-9]+)/);
        var code = cleanRefCode(m ? m[1] : t);
        if (code && input) { input.value = code; toast('Referral code pasted.'); }
        else toast('No referral code found - paste it yourself.');
      };
      if (navigator.clipboard && navigator.clipboard.readText) {
        navigator.clipboard.readText().then(fill, function () {
          toast('Clipboard blocked - long-press the box and tap Paste.');
          if (input) input.focus();
        });
      } else { toast('Long-press the box and tap Paste.'); if (input) input.focus(); }
    } else if (action === 'ref-continue') {
      refLandingDismissed = true; authTab = 'register'; render(); window.scrollTo(0, 0);
    } else if (action === 'logout') {
      localStorage.removeItem(SESSION_KEY); localStorage.removeItem(SB_SESSION_KEY);
      authError = ''; authNotice = '';
      if (SUPABASE_MODE) dbConnected = null;
      view = 'home'; stopQuizClock(); quizSession = null; taskRuns = {}; adRun = null;
      clearTimeout(memoryTimer); memorySession = null;
      shareRun = null; resetScratch();
      refreshAndRender();
      window.scrollTo(0, 0);
    } else if (action === 'telegram-confirm') {
      if (SUPABASE_MODE) {
        sbRpc('bd_confirm_telegram', {}).then(function () {
          toast('Thank you! You can start earning now.'); refreshAndRender();
        }).catch(function (e) { toast(e.message); });
      } else {
        C.confirmTelegram(db, S.user.id); saveLocalDb();
        toast('Thank you! You can start earning now.'); refreshAndRender();
      }
    } else if (action === 'quiz-start') startQuiz();
    else if (action === 'quiz-answer') answerQuiz(Number(el.getAttribute('data-option')));
    else if (action === 'quiz-next') {
      if (quizSession) advanceQuiz(quizSession.index);
    } else if (action === 'quiz-close') { stopQuizClock(); quizSession = null; render(); }
    else if (action === 'ad-reward-start') startAdRewardUi();
    else if (action === 'ad-reward-claim') claimAdRewardUi();
    else if (action === 'double-start') startDoubleAd();
    else if (action === 'double-next') nextDoubleAd();
    else if (action === 'double-close') closeDouble();
    else if (action === 'task-start') startTask(el.getAttribute('data-kind'), el.getAttribute('data-id'));
    else if (action === 'task-claim') claimTask(el.getAttribute('data-kind'), el.getAttribute('data-id'));
    else if (action === 'spin') doSpin();
    else if (action === 'scratch') doScratch();
    else if (action === 'mystery') doMystery();
    else if (action === 'math-start') startMathUi();
    else if (action === 'memory-start') startMemoryUi();
    else if (action === 'memory-pad') {
      if (memorySession && memorySession.phase === 'input' &&
          !memorySession.submitting && memorySession.entered.length < 5) {
        memorySession.entered += el.getAttribute('data-digit');
        paintMemoryEntered(); // in place: fast taps all register
        if (memorySession.entered.length === 5) scheduleMemorySubmit();
      }
    }
    else if (action === 'memory-submit') submitMemoryUi();
    else if (action === 'memory-back') {
      if (memorySession && memorySession.phase === 'input' &&
          !memorySession.submitting) {
        clearTimeout(memoryTimer); // cancel pending auto-submit
        memorySession.entered = memorySession.entered.slice(0, -1);
        paintMemoryEntered();
      }
    }
    else if (action === 'memory-clear') {
      if (memorySession && memorySession.phase === 'input' &&
          !memorySession.submitting) {
        clearTimeout(memoryTimer);
        memorySession.entered = '';
        paintMemoryEntered();
      }
    }
    else if (action === 'challenge-start') startChallengeUi(el.getAttribute('data-kind'));
    else if (action === 'challenge-answer-btn') answerChallengeUi(el.getAttribute('data-kind'), el.getAttribute('data-value'));
    else if (action === 'poll-vote') votePollUi(el.getAttribute('data-id'), Number(el.getAttribute('data-option')));
    else if (action === 'poll-edit') { editingPollId = el.getAttribute('data-id'); render(); window.scrollTo(0, 0); }
    else if (action === 'poll-edit-cancel') { editingPollId = null; render(); }
    else if (action === 'poll-delete') {
      if (!confirm('Delete this poll? Its votes will also be deleted.')) return;
      adminCall('bd_admin_delete_poll', { p_id: el.getAttribute('data-id') },
        function () { return C.deletePoll(db, el.getAttribute('data-id')); }, 'Poll deleted.');
    }
    else if (action === 'puzzle-clear') {
      if (!confirm('Remove today\'s puzzle override?')) return;
      adminCall('bd_admin_clear_puzzle', {},
        function () { return C.clearPuzzleOverride(db); }, 'Puzzle override removed.');
    }
    else if (action === 'hourly-claim') {
      simpleEarn('bd_claim_hourly', function () { return C.claimHourly(db, S.user.id); },
        function (res) { return 'Hourly bonus ' + money(res.reward) + ' has been added to your balance.'; });
    }
    else if (action === 'ticket-close') {
      if (!confirm('Close this ticket?')) return;
      if (SUPABASE_MODE) {
        sbRpc('bd_close_ticket', { p_ticket_id: el.getAttribute('data-id') })
          .then(function () { toast('Ticket closed.'); refreshAndRender(); })
          .catch(function (e) { toast(e.message); });
      } else {
        var tcr = C.closeOwnTicket(db, S.user.id, el.getAttribute('data-id'));
        if (!tcr.ok) { toast(tcr.error); return; }
        saveLocalDb(); toast('Ticket closed.'); refreshAndRender();
      }
    }
    else if (action === 'admin-ticket-close') {
      if (!confirm('Close this ticket?')) return;
      adminCall('bd_admin_close_ticket', { p_ticket_id: el.getAttribute('data-id') },
        function () { return C.closeTicket(db, el.getAttribute('data-id')); },
        'Ticket closed.');
    }
    else if (action === 'lucky-draw') {
      if (!confirm('Last week lucky draw will be run — the prize will go to the winner balance. Are you sure?')) return;
      adminCall('bd_admin_lucky_draw', { p_week_start: null },
        function () { return C.drawLucky(db, null); },
        'Lucky draw completed.');
    }
    else if (action === 'checkin') {
      simpleEarn('bd_checkin', function () { return C.checkin(db, S.user.id); },
        function (res) {
          return 'Checked in! ' + plural(res.streak, 'day') + ' streak, you received ' + money(res.reward) + '.';
        },
        function (res) { offerDouble(res.reward, res.doubleToken); });
    }
    else if (action === 'mission-claim') {
      simpleEarn('bd_claim_mission', function () { return C.claimMission(db, S.user.id); },
        function (res) { return 'Mission bonus ' + money(res.reward) + ' has been added to your balance.'; });
    }
    else if (action === 'plan-pay-method') {
      selectedPayMethod = el.getAttribute('data-method'); render();
    }
    else if (action === 'plan-select') {
      selectedPlan = el.getAttribute('data-plan'); selectedPayMethod = null; render();
      window.scrollTo(0, document.body.scrollHeight);
    }
    else if (action === 'plan-approve' || action === 'plan-reject') {
      var planApprove = action === 'plan-approve';
      if (!confirm(planApprove ? 'Have you matched the TrxID and received the money? Approving will start the plan.'
                                : 'Reject this plan order?')) return;
      adminCall('bd_admin_process_plan',
        { p_order_id: el.getAttribute('data-id'), p_approve: planApprove },
        function () { return C.processPlanOrder(db, el.getAttribute('data-id'), planApprove); },
        planApprove ? 'Plan activated.' : 'Order rejected.');
    }
    else if (action === 'plan-set') {
      var planSel = document.getElementById('planSet-' + el.getAttribute('data-id'));
      var planVal = planSel ? planSel.value : 'free';
      if (!confirm(planVal === 'free' ? 'Turn off the plan for this user?'
                                      : 'Set the ' + planName(planVal) + ' plan for this user?')) return;
      adminCall('bd_admin_set_plan',
        { p_user_id: el.getAttribute('data-id'), p_plan: planVal },
        function () { return C.adminSetPlan(db, el.getAttribute('data-id'), planVal); },
        'Plan updated.');
    }
    else if (action === 'cap-set' || action === 'cap-reset') {
      var capUserId = el.getAttribute('data-id');
      var capInput = document.getElementById('capSet-' + capUserId);
      var capVal = action === 'cap-reset' ? null
        : (capInput && capInput.value !== '' ? Number(capInput.value) : null);
      if (capVal !== null && (isNaN(capVal) || capVal < 0 || capVal > 100000)) {
        toast('Enter a daily limit between 0 and 100000, or reset it.'); return;
      }
      adminCall('bd_admin_set_user_cap',
        { p_user_id: capUserId, p_cap: capVal },
        function () { return C.adminSetUserCap(db, capUserId, capVal); },
        capVal ? 'Daily limit set to ' + money(capVal) + '/day.'
               : 'Daily limit reset to plan default.');
    }
    else if (action === 'csv') downloadCsv(el.getAttribute('data-kind'));
    else if (action === 'promo-edit') { editingPromoId = el.getAttribute('data-id'); render(); window.scrollTo(0, 0); }
    else if (action === 'promo-edit-cancel') { editingPromoId = null; render(); }
    else if (action === 'proof-edit') { editingProofId = el.getAttribute('data-id'); render(); window.scrollTo(0, 0); }
    else if (action === 'proof-edit-cancel') { editingProofId = null; render(); }
    else if (action === 'promo-delete') {
      if (!confirm('Delete this promo code?')) return;
      adminCall('bd_admin_delete_promo', { p_id: el.getAttribute('data-id') },
        function () { return C.deletePromo(db, el.getAttribute('data-id')); }, 'Promo code deleted.');
    }
    else if (action === 'extra-task-delete') {
      if (!confirm('Delete this task?')) return;
      adminCall('bd_admin_delete_extra_task',
        { p_kind: el.getAttribute('data-kind'), p_id: el.getAttribute('data-id') },
        function () { return C.deleteExtraTask(db, el.getAttribute('data-kind'), el.getAttribute('data-id')); },
        'Task deleted.');
    }
    else if (action === 'proof-delete') {
      if (!confirm('Delete this proof task?')) return;
      adminCall('bd_admin_delete_proof_task', { p_id: el.getAttribute('data-id') },
        function () { return C.deleteProofTask(db, el.getAttribute('data-id')); }, 'Task deleted.');
    }
    else if (action === 'proof-approve' || action === 'proof-reject') {
      var proofApprove = action === 'proof-approve';
      if (!confirm(proofApprove ? 'Approving this proof will send the reward to the user balance. Are you sure?'
                                : 'Reject this proof? No money will be sent.')) return;
      adminCall('bd_admin_process_proof',
        { p_submission_id: el.getAttribute('data-id'), p_approve: proofApprove, p_note: '' },
        function () { return C.processProof(db, el.getAttribute('data-id'), proofApprove, ''); },
        proofApprove ? 'Approved, reward sent.' : 'Proof rejected.');
    }
    else if (action === 'push-enable') enablePush();
    else if (action === 'push-disable') disablePush();
    else if (action === 'mark-read') {
      if (SUPABASE_MODE) {
        sbRpc('bd_mark_notifications_read', {}).then(function () { refreshAndRender(); })
          .catch(function (e) { toast(e.message); });
      } else { C.markNotificationsRead(db, S.user.id); saveLocalDb(); refreshAndRender(); }
    }
    else if (action === 'article-start') {
      var artId = el.getAttribute('data-id');
      var beginArticle = function (res) {
        articleSession = { sessionId: res.sessionId, articleId: artId,
          title: res.title, body: res.body, question: res.question,
          options: res.options, seconds: res.seconds,
          startedAt: Date.now(), result: null };
        render(); window.scrollTo(0, 0);
      };
      if (SUPABASE_MODE) {
        sbRpc('bd_start_article', { p_article_id: artId }).then(beginArticle)
          .catch(function (e) { toast(e.message); });
      } else {
        var asr = C.startArticle(db, S.user.id, artId);
        if (!asr.ok) { toast(asr.error); return; }
        saveLocalDb(); beginArticle(asr);
      }
    }
    else if (action === 'article-answer') {
      if (!articleSession || articleSession.busy ||
          articleSession.result) return;
      articleSession.busy = true;
      var artSession = articleSession;
      var opt = Number(el.getAttribute('data-option'));
      var finishArticle = function (res) {
        artSession.busy = false;
        artSession.result = res;
        applyResultBalance(res, res.correct ? res.reward : 0);
        toast(res.correct ? 'Correct! ' + money(res.reward) + ' added to your balance.'
                          : 'Wrong answer — no reward this time.');
        refreshAndRender();
      };
      if (SUPABASE_MODE) {
        sbRpc('bd_answer_article', { p_session_id: artSession.sessionId,
          p_option: opt }).then(finishArticle)
          .catch(function (e) {
            artSession.busy = false; toast(e.message);
            document.querySelectorAll('[data-action="article-answer"]')
              .forEach(function (b) {
                b.disabled = false; b.classList.remove('is-busy');
              });
          });
      } else {
        var aar = C.answerArticle(db, S.user.id, artSession.sessionId, opt);
        if (!aar.ok) {
          artSession.busy = false; toast(aar.error);
          document.querySelectorAll('[data-action="article-answer"]')
            .forEach(function (b) {
              b.disabled = false; b.classList.remove('is-busy');
            });
          return;
        }
        saveLocalDb(); finishArticle(aar);
      }
    }
    else if (action === 'article-close') { articleSession = null; render(); }
    else if (action === 'share-start' || action === 'share-fallback' ||
        action === 'share-copy') {
      var shareText = 'Earn money with BD INCOME — quiz, tasks and referral bonus! Join with my link:';
      // Start the timer session regardless of how the share sheet
      // ends (shared, cancelled, or unavailable).
      if (!shareRun) {
        var run = { startedAt: Date.now(), sessionId: null };
        shareRun = run;
        if (SUPABASE_MODE) {
          sbRpc('bd_start_share', {}).then(function (res) {
            if (shareRun === run) run.sessionId = res.sessionId;
          }).catch(function (e) {
            if (shareRun === run) { shareRun = null; render(); }
            toast(e.message);
          });
        }
        if (action === 'share-fallback') {
          // Let the WhatsApp/Facebook link open first; replacing
          // the DOM mid-click can cancel the anchor navigation.
          setTimeout(function () {
            render();
            toast('Share it, wait ' + plural(10, 'second') + ', then claim your reward.');
          }, 150);
        } else {
          render();
          toast('Share it, wait ' + plural(10, 'second') + ', then claim your reward.');
        }
      }
      if (action === 'share-copy') {
        copyText(shareText + ' ' + referLink());
      } else if (action === 'share-start') {
        if (navigator.share) {
          navigator.share({ title: 'BD INCOME', text: shareText, url: referLink() })
            .catch(function () { /* cancelled: timer keeps running */ });
        } else {
          copyText(shareText + ' ' + referLink());
        }
      }
      // share-fallback: default link navigation proceeds (new tab)
    }
    else if (action === 'share-claim') {
      if (!shareRun) { toast('Share first, then claim.'); return; }
      if (!guard('share-claim')) return;
      el.disabled = true; el.classList.add('is-busy');
      var finishShare = function (res) {
        var reward = res && res.reward !== undefined ? res.reward : res;
        applyResultBalance(res, reward);
        shareRun = null;
        toast('Congratulations! ' + money(reward) + ' has been added to your balance.');
        refreshAndRender();
      };
      if (SUPABASE_MODE) {
        sbRpc('bd_claim_share', { p_session_id: shareRun.sessionId })
          .then(function (res) { unguard('share-claim'); finishShare(res); })
          .catch(function (e) {
            unguard('share-claim'); el.disabled = false;
            el.classList.remove('is-busy'); toast(e.message);
          });
      } else {
        var shr = C.claimShare(db, S.user.id, shareRun.startedAt);
        unguard('share-claim');
        if (!shr.ok) {
          el.disabled = false; el.classList.remove('is-busy');
          toast(shr.error); return;
        }
        saveLocalDb(); finishShare(shr);
      }
    }
    else if (action === 'birthday-claim') {
      simpleEarn('bd_claim_birthday',
        function () { return C.claimBirthday(db, S.user.id); },
        function (res) { return 'Happy birthday! ' + money(res.reward) + ' has been added to your balance.'; });
    }
    else if (action === 'article-edit') { editingArticleId = el.getAttribute('data-id'); render(); window.scrollTo(0, 0); }
    else if (action === 'article-edit-cancel') { editingArticleId = null; render(); }
    else if (action === 'article-delete') {
      if (!confirm('Delete this article?')) return;
      adminCall('bd_admin_delete_article', { p_id: el.getAttribute('data-id') },
        function () { return C.deleteArticle(db, el.getAttribute('data-id')); },
        'Article deleted.');
    }
    else if (action === 'gift-edit') { editingGiftId = el.getAttribute('data-id'); render(); window.scrollTo(0, 0); }
    else if (action === 'gift-edit-cancel') { editingGiftId = null; render(); }
    else if (action === 'gift-delete') {
      if (!confirm('Delete this gift?')) return;
      adminCall('bd_admin_delete_gift', { p_id: el.getAttribute('data-id') },
        function () { return C.deleteGiftItem(db, el.getAttribute('data-id')); },
        'Gift deleted.');
    }
    else if (action === 'gift-fulfill' || action === 'gift-reject') {
      var giftApprove = action === 'gift-fulfill';
      if (!confirm(giftApprove ? 'Have you delivered this gift to the user?'
                                : 'Reject this order? The price will be refunded to the user.')) return;
      adminCall('bd_admin_process_gift',
        { p_order_id: el.getAttribute('data-id'), p_approve: giftApprove },
        function () { return C.processGiftOrder(db, el.getAttribute('data-id'), giftApprove); },
        giftApprove ? 'Marked delivered.' : 'Rejected and refunded.');
    }
    else if (action === 'refcontest-award') {
      if (!confirm('Prizes will be given to the top 3 referrers from last week. Are you sure?')) return;
      adminCall('bd_admin_award_ref_contest', { p_week_start: null },
        function () { return C.awardRefContest(db, null); },
        'Referral contest prizes awarded.');
    }
    else if (action === 'dob-reset') {
      if (!confirm('Reset this user date of birth? They will be able to set it again.')) return;
      adminCall('bd_admin_reset_dob', { p_user_id: el.getAttribute('data-id') },
        function () { return C.adminResetDob(db, el.getAttribute('data-id')); },
        'Date of birth reset.');
    }
    else if (action === 'contest-award') {
      if (!confirm('Prizes will be given to the top 3 from last week. Are you sure?')) return;
      adminCall('bd_admin_award_contest', { p_week_start: null },
        function () { return C.awardContest(db, null); },
        'Contest prizes awarded.');
    }
    else if (action === 'copy') copyText(el.getAttribute('data-text'));
    else if (action === 'reload') refreshAndRender();
    else if (action === 'admin-menu') { adminMenuOpen = !adminMenuOpen; render(); }
    else if (action === 'admin-tab') { adminTab = el.getAttribute('data-tab'); adminMenuOpen = false; render(); window.scrollTo(0, 0); }
    else if (action === 'admin-logout') { sessionStorage.removeItem('bd_admin'); refreshAndRender(); }
    else if (action === 'adjust-open') { adminAdjustUserId = el.getAttribute('data-id'); render(); }
    else if (action === 'reset-pw-open') { adminResetPwUserId = el.getAttribute('data-id'); render(); window.scrollTo(0, 0); }
    else if (action === 'reset-pw-cancel') { adminResetPwUserId = null; render(); }
    else if (action === 'adjust-cancel') { adminAdjustUserId = null; render(); }
    else if (action === 'quiz-edit') { editingQuizId = el.getAttribute('data-id'); render(); window.scrollTo(0, 0); }
    else if (action === 'quiz-edit-cancel') { editingQuizId = null; render(); }
    else if (action === 'admin-quiz-filter') { adminQuizFilter = el.getAttribute('data-filter') || 'all'; render(); }
    else if (action === 'task-edit') {
      editingTask = { kind: el.getAttribute('data-kind'), id: el.getAttribute('data-id') };
      render(); window.scrollTo(0, 0);
    }
    else if (action === 'task-edit-cancel') { editingTask = null; render(); }
    else if (action === 'ban-toggle') {
      var uid = el.getAttribute('data-id'), banned = el.getAttribute('data-banned') !== '1';
      if (!confirm(banned ? 'Ban this user account? Referral money this account generated will be taken back from the referrer.' : 'Unban this user account?')) return;
      adminCall('bd_admin_set_banned', { p_user_id: uid, p_banned: banned }, function () {
        return C.setBanned(db, uid, banned);
      }, banned ? 'Account banned.' : 'Account unbanned.');
    } else if (action === 'wd-approve' || action === 'wd-reject') {
      var approve = action === 'wd-approve';
      if (!confirm(approve ? 'Has the money been sent? It will be marked as paid.'
                           : 'Rejecting the request will return the money to the user balance. Are you sure?')) return;
      adminCall('bd_admin_process_withdraw',
        { p_withdraw_id: el.getAttribute('data-id'), p_approve: approve, p_note: '' },
        function () { return C.processWithdraw(db, el.getAttribute('data-id'), approve, ''); },
        approve ? 'Marked as paid.' : 'Rejected, money refunded.');
    } else if (action === 'quiz-delete') {
      if (!confirm('Delete this question?')) return;
      adminCall('bd_admin_delete_quiz', { p_id: el.getAttribute('data-id') },
        function () { return C.deleteQuiz(db, el.getAttribute('data-id')); }, 'Question deleted.');
    } else if (action === 'task-delete') {
      if (!confirm('Delete this task?')) return;
      adminCall('bd_admin_delete_task',
        { p_kind: el.getAttribute('data-kind'), p_id: el.getAttribute('data-id') },
        function () { return C.deleteTask(db, el.getAttribute('data-kind'), el.getAttribute('data-id')); },
        'Task deleted.');
    } else if (action === 'export-db') {
      var blob = new Blob([JSON.stringify(db, null, 2)], { type: 'application/json' });
      var a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = 'bd-income-backup-' + C.dhakaDate() + '.json';
      a.click(); URL.revokeObjectURL(a.href);
    }
  });

  function adminCall(rpcName, rpcArgs, localFn, successMsg) {
    var key = 'admin-' + rpcName + '-' + JSON.stringify(rpcArgs || {});
    if (!guard(key)) return;
    if (SUPABASE_MODE) {
      sbRpc(rpcName, rpcArgs).then(function () {
        unguard(key); toast(successMsg); refreshAndRender();
      }).catch(function (e) { unguard(key); toast(e.message); });
    } else {
      unguard(key);
      var res = localFn();
      if (res && res.ok === false) { toast(res.error); return; }
      saveLocalDb(); toast(successMsg); refreshAndRender();
    }
  }

  /* ---------------- forms ---------------- */
  document.addEventListener('submit', function (ev) {
    var form = ev.target.closest('[data-form]');
    if (!form) return;
    ev.preventDefault();
    var kind = form.getAttribute('data-form');
    var fd = new FormData(form);
    var get = function (k) { return String(fd.get(k) || '').trim(); };
    var btn = form.querySelector('[type=submit]');
    if (btn) btn.disabled = true;
    var done = function () { if (btn) btn.disabled = false; };

    if (kind === 'register') {
      var input = { name: get('name'), phone: get('phone'), email: get('email'),
        password: get('password'), referralCode: get('referralCode').toUpperCase() };
      if (input.password.length < 6) { authError = 'Enter a password of at least 6 characters.'; done(); render(); return; }
      if (C.isDisposableEmail(input.email)) {
        authError = C.DISPOSABLE_EMAIL_ERROR; authNotice = ''; done(); render(); return;
      }
      if (signupOtpOn()) {
        requestSignupCode(input).then(done, function (e) {
          authError = e.message; authNotice = ''; done(); render();
        });
      } else if (SUPABASE_MODE) {
        deviceHash().then(function (dHash) {
        localStorage.setItem(PENDING_KEY, JSON.stringify({
          name: input.name, phone: input.phone,
          referralCode: input.referralCode, deviceHash: dHash }));
        sbFetch('/auth/v1/signup', { method: 'POST', headers: sbHeaders(false),
          body: JSON.stringify({ email: input.email, password: input.password }) })
          .then(function (data) {
            if (data && data.access_token) {
              localStorage.setItem(SB_SESSION_KEY, JSON.stringify(data));
              return completeSupabaseProfile();
            }
            authTab = 'login';
            authNotice = 'Account created. Click the link sent to your email to confirm, then log in.';
            authError = ''; done(); render();
          })
          .catch(function (e) { authError = e.message; done(); render(); });
        });
      } else {
        Promise.all([sha256(input.password), deviceHash()]).then(function (vals) {
          var hash = vals[0];
          var res = C.registerUser(db, { name: input.name, phone: input.phone, email: input.email,
            passHash: hash, referralCode: input.referralCode,
            signupDeviceHash: vals[1] });
          done();
          if (!res.ok) { authError = res.error; render(); return; }
          saveLocalDb();
          try { localStorage.removeItem('bd_income_ref'); }
          catch (e) { /* ignore */ }
          localStorage.setItem(SESSION_KEY, res.user.id);
          authError = ''; view = 'home';
          toast('Account created. Welcome!');
          refreshAndRender();
        });
      }
    } else if (kind === 'register-verify') {
      var vCode = get('code');
      var reg = pendingRegister;
      if (!reg) {
        registerStep = 'form'; authError = 'Please fill the form again.';
        done(); render(); return;
      }
      var registerDone = function () {
        pendingRegister = null; registerStep = 'form';
        try { localStorage.removeItem('bd_income_ref'); }
        catch (e) { /* ignore */ }
        authError = ''; authNotice = ''; view = 'home';
        toast('Account created. Welcome!');
        refreshAndRender();
      };
      if (SUPABASE_MODE) {
        deviceHash().then(function (dHash) {
          return sendOtpRequest({ action: 'signup_verify',
            name: reg.name, phone: reg.phone, email: reg.email,
            password: reg.password, referralCode: reg.referralCode,
            code: vCode, deviceHash: dHash });
        }).then(function (data) {
          done();
          if (data && data.session) {
            localStorage.setItem(SB_SESSION_KEY,
              JSON.stringify(data.session));
            registerDone();
          } else {
            pendingRegister = null; registerStep = 'form';
            authTab = 'login'; authError = '';
            authNotice = (data && data.notice) ||
              'Account created. Please log in.';
            render();
          }
        }).catch(function (e) {
          authError = e.message; authNotice = ''; done(); render();
        });
      } else {
        var vr = C.verifySignupOtp(db, reg.email, vCode);
        if (!vr.ok) {
          saveLocalDb();
          authError = vr.error; authNotice = ''; done(); render();
          return;
        }
        Promise.all([sha256(reg.password), deviceHash()])
          .then(function (vals) {
            var res = C.registerUser(db, { name: reg.name,
              phone: reg.phone, email: reg.email,
              passHash: vals[0], referralCode: reg.referralCode,
              signupDeviceHash: vals[1] });
            done();
            if (!res.ok) { authError = res.error; render(); return; }
            saveLocalDb();
            localStorage.setItem(SESSION_KEY, res.user.id);
            registerDone();
          });
      }
    } else if (kind === 'login') {
      var idf = get('emailOrPhone'), password = get('password');
      if (SUPABASE_MODE) {
        if (!C.validEmail(idf)) {
          authError = 'In database mode, log in with your email.'; done(); render(); return;
        }
        sbFetch('/auth/v1/token?grant_type=password', { method: 'POST', headers: sbHeaders(false),
          body: JSON.stringify({ email: idf, password: password }) })
          .then(function (data) {
            localStorage.setItem(SB_SESSION_KEY, JSON.stringify(data));
            return completeSupabaseProfile();
          })
          .catch(function () { authError = 'Wrong email or password. Please try again.'; done(); render(); });
      } else {
        sha256(password).then(function (hash) {
          var res = C.loginUser(db, { emailOrPhone: idf, passHash: hash });
          done();
          if (!res.ok) { authError = res.error; render(); return; }
          localStorage.setItem(SESSION_KEY, res.user.id);
          authError = ''; view = 'home'; refreshAndRender();
        });
      }
    } else if (kind === 'forgot-request') {
      var fEmail = get('email').toLowerCase();
      if (!C.validEmail(fEmail)) {
        authError = 'Enter a valid email address.'; done(); render(); return;
      }
      requestForgotCode(fEmail).then(done, function (e) {
        authError = e.message; authNotice = ''; done(); render();
      });
    } else if (kind === 'forgot-reset') {
      var rEmail = get('email').toLowerCase();
      var rCode = get('code'), rPassword = get('password');
      if (rPassword.length < 6) {
        authError = 'Enter a password of at least 6 characters.';
        done(); render(); return;
      }
      var forgotDone = function () {
        authTab = 'login'; forgotStep = 'email'; authError = '';
        authNotice = 'Password changed. Log in with your new password.';
        done(); render();
      };
      if (SUPABASE_MODE) {
        sendOtpRequest({ action: 'reset', email: rEmail,
          code: rCode, password: rPassword })
          .then(forgotDone, function (e) {
            authError = e.message; authNotice = ''; done(); render();
          });
      } else {
        sha256(rPassword).then(function (hash) {
          var rr = C.resetPasswordWithOtp(db, rEmail, rCode, hash);
          if (!rr.ok) {
            authError = rr.error; authNotice = ''; done(); render();
            return;
          }
          saveLocalDb(); forgotDone();
        });
      }
    } else if (kind === 'admin-login') {
      sha256(get('password')).then(function (hash) {
        done();
        if (hash === db.settings.adminPasswordHash) {
          sessionStorage.setItem('bd_admin', '1'); authError = ''; refreshAndRender();
        } else { authError = 'Wrong password.'; render(); }
      });
    } else if (kind === 'withdraw') {
      var wInput = { method: get('method'), operator: get('operator'), number: get('number'), amount: Number(get('amount')) };
      // v71: package gate first, then method minimum
      // (bKash/Nagad 50 TK, recharge 20 TK). Server re-checks.
      if (S && S.packageRequiredForWithdraw) {
        done(); toast(C.PACKAGE_REQUIRED_ERROR); return;
      }
      var wMethodError = C.withdrawMethodMinError
        ? C.withdrawMethodMinError(wInput.method, wInput.amount) : null;
      if (wMethodError) { done(); toast(wMethodError); return; }
      if (SUPABASE_MODE) {
        sbRpc('bd_request_withdraw', { p_method: wInput.method, p_number: wInput.number, p_amount: wInput.amount, p_operator: wInput.method === 'recharge' ? wInput.operator : null })
          .then(function () { done(); toast('Withdraw request sent.'); refreshAndRender(); })
          .catch(function (e) { done(); toast(e.message); });
      } else {
        var res2 = C.requestWithdraw(db, S.user.id, wInput);
        done();
        if (!res2.ok) { toast(res2.error); return; }
        saveLocalDb(); toast('Withdraw request sent.'); refreshAndRender();
      }
    } else if (kind === 'settings') {
      var patch = {
        referralBonus: Number(get('referralBonus')), minWithdraw: Number(get('minWithdraw')),
        refPlanBonus: Number(get('refPlanBonus')),
        telegramBonusMin: Number(get('telegramBonusMin')),
        telegramBonusMax: Number(get('telegramBonusMax')),
        quizReward: Number(get('quizReward')),
        quizDailyFree: Number(get('quizDailyFree')), quizDailyPlus: Number(get('quizDailyPlus')),
        quizDailyPro: Number(get('quizDailyPro')), quizDailyPremium: Number(get('quizDailyPremium')),
        quizDailyUltra: Number(get('quizDailyUltra')),
        quizDailyProUltra: Number(get('quizDailyProUltra')),
        quizDailyProUltraXd: Number(get('quizDailyProUltraXd')),
        adDailyLimit: Number(get('adDailyLimit')),
        adRewardMin: Number(get('adRewardMin')),
        adRewardMax: Number(get('adRewardMax')),
        spinDailyLimit: Number(get('spinDailyLimit')),
        checkinReward: Number(get('checkinReward')), checkinStreakBonus: Number(get('checkinStreakBonus')),
        missionBonus: Number(get('missionBonus')), missionQuizTarget: Number(get('missionQuizTarget')),
        missionSpinTarget: Number(get('missionSpinTarget')), scratchDailyLimit: Number(get('scratchDailyLimit')),
        levelBonus: Number(get('levelBonus')),
        referralCommissionPercent: Number(get('referralCommissionPercent')),
        contestPrize1: Number(get('contestPrize1')), contestPrize2: Number(get('contestPrize2')),
        contestPrize3: Number(get('contestPrize3')),
        requirePlanAfterFirstWithdraw: false, // v59 free earning
        planPlusPrice: Number(get('planPlusPrice')),
        planPlusBonusPercent: Number(get('planPlusBonusPercent')),
        planProPrice: Number(get('planProPrice')),
        planProBonusPercent: Number(get('planProBonusPercent')),
        planPremiumPrice: Number(get('planPremiumPrice')),
        planPremiumBonusPercent: Number(get('planPremiumBonusPercent')),
        planUltraPrice: Number(get('planUltraPrice')),
        planUltraBonusPercent: Number(get('planUltraBonusPercent')),
        planProUltraPrice: Number(get('planProUltraPrice')),
        planProUltraBonusPercent: Number(get('planProUltraBonusPercent')),
        planProUltraXdPrice: Number(get('planProUltraXdPrice')),
        planProUltraXdBonusPercent: Number(get('planProUltraXdBonusPercent')),
        dailyCapPlus: Number(get('dailyCapPlus')),
        dailyCapPro: Number(get('dailyCapPro')),
        dailyCapPremium: Number(get('dailyCapPremium')),
        dailyCapUltra: Number(get('dailyCapUltra')),
        dailyCapProUltra: Number(get('dailyCapProUltra')),
        dailyCapProUltraXd: Number(get('dailyCapProUltraXd')),
        withdrawMaxPlus: Number(get('withdrawMaxPlus')),
        withdrawMaxPro: Number(get('withdrawMaxPro')),
        withdrawMaxPremium: Number(get('withdrawMaxPremium')),
        withdrawMaxUltra: Number(get('withdrawMaxUltra')),
        withdrawMaxProUltra: Number(get('withdrawMaxProUltra')),
        withdrawMaxProUltraXd: Number(get('withdrawMaxProUltraXd')),
        withdrawWaitDays: Number(get('withdrawWaitDays')),
        otpEnabled: get('otpEnabled') === '1',
        planDurationDays: Number(get('planDurationDays')),
        planBkashNumber: get('planBkashNumber'),
        planNagadNumber: get('planNagadNumber'),
        dailyEarningCap: Number(get('dailyEarningCap')),
        taskCooldownSeconds: Number(get('taskCooldownSeconds')),
        quizWrongLimit: Number(get('quizWrongLimit')),
        referralCommission2Percent: Number(get('referralCommission2Percent')),
        luckyDrawPrize: Number(get('luckyDrawPrize')),
        mysteryDailyLimit: Number(get('mysteryDailyLimit')),
        mysteryMaxPrize: Number(get('mysteryMaxPrize')),
        mathReward: Number(get('mathReward')),
        mathDailyLimit: Number(get('mathDailyLimit')),
        hourlyBonus: Number(get('hourlyBonus')),
        hourlyDailyLimit: Number(get('hourlyDailyLimit')),
        memoryReward: Number(get('memoryReward')),
        memoryDailyLimit: Number(get('memoryDailyLimit')),
        campaignBonusPercent: Number(get('campaignBonusPercent')),
        refContestPrize1: Number(get('refContestPrize1')),
        refContestPrize2: Number(get('refContestPrize2')),
        refContestPrize3: Number(get('refContestPrize3')),
        shareReward: Number(get('shareReward')),
        birthdayBonus: Number(get('birthdayBonus')),
        captchaReward: Number(get('captchaReward')),
        captchaDailyLimit: Number(get('captchaDailyLimit')),
        wordReward: Number(get('wordReward')),
        wordDailyLimit: Number(get('wordDailyLimit')),
        trueFalseReward: Number(get('trueFalseReward')),
        trueFalseDailyLimit: Number(get('trueFalseDailyLimit')),
        pictureReward: Number(get('pictureReward')),
        pictureDailyLimit: Number(get('pictureDailyLimit')),
        typingReward: Number(get('typingReward')),
        typingDailyLimit: Number(get('typingDailyLimit')),
        puzzleReward: Number(get('puzzleReward')),
        puzzleDailyAttempts: Number(get('puzzleDailyAttempts')),
        pollReward: Number(get('pollReward')),
        pollDailyLimit: Number(get('pollDailyLimit')),
        campaignEnabled: get('campaignEnabled') === '1',
        campaignTitle: get('campaignTitle'),
        campaignText: get('campaignText'),
        tickerEnabled: get('tickerEnabled') === '1',
        tickerText: get('tickerText'),
        tickerSpeed: Number(get('tickerSpeed')),
        telegramBotUsername: get('telegramBotUsername'),
        telegramUrl: get('telegramUrl'), notice: get('notice'),
        supportWhatsapp: get('supportWhatsapp'), supportTelegram: get('supportTelegram')
      };
      if (get('quizRewardMedium') !== null && get('quizRewardMedium') !== '') {
        patch.quizRewardMedium = Number(get('quizRewardMedium'));
      }
      if (get('quizRewardHard') !== null && get('quizRewardHard') !== '') {
        patch.quizRewardHard = Number(get('quizRewardHard'));
      }
      var saveSettings = function () {
        if (SUPABASE_MODE) {
          sbRpc('bd_admin_update_settings', { p_settings: patch })
            .then(function () { done(); toast('Settings saved.'); refreshAndRender(); })
            .catch(function (e) { done(); toast(e.message); });
        } else {
          var r = C.updateSettings(db, patch);
          done();
          if (!r.ok) { toast(r.error); return; }
          saveLocalDb(); toast('Settings saved.'); refreshAndRender();
        }
      };
      var newPass = get('newAdminPassword');
      if (newPass && !SUPABASE_MODE) {
        if (newPass.length < 6) { done(); toast('Enter an admin password of at least 6 characters.'); return; }
        sha256(newPass).then(function (hash) { patch.adminPasswordHash = hash; saveSettings(); });
      } else saveSettings();
    } else if (kind === 'quiz') {
      var qInput = { id: get('id') || null, question: get('question'),
        options: [get('opt0'), get('opt1'), get('opt2'), get('opt3')],
        answer: Number(get('answer')), active: get('active') === '1',
        difficulty: quizNormTier(get('difficulty')) || 'easy' };
      if (SUPABASE_MODE) {
        sbRpc('bd_admin_upsert_quiz', { p_id: qInput.id, p_question: qInput.question,
          p_options: qInput.options, p_answer: qInput.answer, p_active: qInput.active,
          p_difficulty: qInput.difficulty })
          .then(function () { done(); editingQuizId = null; toast('Question saved.'); refreshAndRender(); })
          .catch(function (e) { done(); toast(e.message); });
      } else {
        var qr = C.upsertQuiz(db, qInput); done();
        if (!qr.ok) { toast(qr.error); return; }
        saveLocalDb(); editingQuizId = null; toast('Question saved.'); refreshAndRender();
      }
    } else if (kind === 'task') {
      var tKind = get('kind');
      var tInput = { id: get('id') || null, title: get('title'), url: get('url'),
        seconds: Number(get('seconds')), reward: Number(get('reward')), active: get('active') === '1' };
      if (SUPABASE_MODE) {
        sbRpc('bd_admin_upsert_task', { p_kind: tKind, p_id: tInput.id, p_title: tInput.title,
          p_url: tInput.url, p_seconds: tInput.seconds, p_reward: tInput.reward, p_active: tInput.active })
          .then(function () { done(); editingTask = null; toast('Task saved.'); refreshAndRender(); })
          .catch(function (e) { done(); toast(e.message); });
      } else {
        var tr = C.upsertTask(db, tKind, tInput); done();
        if (!tr.ok) { toast(tr.error); return; }
        saveLocalDb(); editingTask = null; toast('Task saved.'); refreshAndRender();
      }
    } else if (kind === 'adjust') {
      var userId = get('userId'), amount = Number(get('amount')), reason = get('reason');
      if (SUPABASE_MODE) {
        sbRpc('bd_admin_adjust_balance', { p_user_id: userId, p_amount: amount, p_reason: reason })
          .then(function () { done(); adminAdjustUserId = null; toast('Balance updated.'); refreshAndRender(); })
          .catch(function (e) { done(); toast(e.message); });
      } else {
        var ar = C.adminAdjust(db, userId, amount, reason); done();
        if (!ar.ok) { toast(ar.error); return; }
        saveLocalDb(); adminAdjustUserId = null; toast('Balance updated.'); refreshAndRender();
      }
    } else if (kind === 'reset-password') {
      var pwUserId = get('userId'), newPw = get('newPassword'), confirmPw = get('confirmPassword');
      if (!newPw || newPw.length < 6) { done(); toast('Password must be at least 6 characters.'); return; }
      if (newPw !== confirmPw) { done(); toast('Passwords do not match.'); return; }
      if (!confirm('Reset this user password? They will be logged out everywhere and must use the new password.')) { done(); return; }
      if (SUPABASE_MODE) {
        sbRpc('bd_admin_reset_password', { p_user_id: pwUserId, p_password: newPw })
          .then(function () { done(); adminResetPwUserId = null; toast('Password reset. Tell the user their new password.'); refreshAndRender(); })
          .catch(function (e) { done(); toast(e.message); });
      } else {
        sha256(newPw).then(function (hash) {
          var rr = C.adminResetPassword(db, pwUserId, hash); done();
          if (!rr.ok) { toast(rr.error); return; }
          saveLocalDb(); adminResetPwUserId = null;
          toast('Password reset. Tell the user their new password.'); refreshAndRender();
        });
      }
    } else if (kind === 'promo') {
      var promoCode = get('code').toUpperCase();
      if (SUPABASE_MODE) {
        sbRpc('bd_redeem_promo', { p_code: promoCode })
          .then(function (res) { done(); applyResultBalance(res, res.amount); toast('Promo bonus ' + money(res.amount) + ' has been added to your balance.'); refreshAndRender(); })
          .catch(function (e) { done(); toast(e.message); });
      } else {
        var pr = C.redeemPromo(db, S.user.id, promoCode); done();
        if (!pr.ok) { toast(pr.error); return; }
        saveLocalDb(); applyResultBalance(pr, pr.amount); toast('Promo bonus ' + money(pr.amount) + ' has been added to your balance.'); refreshAndRender();
      }
    } else if (kind === 'proof') {
      var proofInput = { taskId: get('taskId'), proofText: get('proofText'), proofUrl: get('proofUrl') };
      var submitProofNow = function (imageData) {
        if (SUPABASE_MODE) {
          sbRpc('bd_submit_proof', { p_task_id: proofInput.taskId,
            p_proof_text: proofInput.proofText, p_proof_url: proofInput.proofUrl })
            .then(function () { done(); toast('Proof submitted. You will get the reward after verification.'); refreshAndRender(); })
            .catch(function (e) { done(); toast(e.message); });
        } else {
          proofInput.proofImage = imageData || '';
          var sr = C.submitProof(db, S.user.id, proofInput); done();
          if (!sr.ok) { toast(sr.error); return; }
          saveLocalDb(); toast('Proof submitted. You will get the reward after verification.'); refreshAndRender();
        }
      };
      var imgFile = form.querySelector('input[name="proofImage"]');
      if (!SUPABASE_MODE && imgFile && imgFile.files && imgFile.files[0]) {
        if (imgFile.files[0].size > 1100000) { done(); toast('The screenshot is too large. Use an image smaller than 1 MB.'); return; }
        var reader = new FileReader();
        reader.onload = function () { submitProofNow(String(reader.result || '')); };
        reader.onerror = function () { done(); toast('The image could not be read.'); };
        reader.readAsDataURL(imgFile.files[0]);
      } else submitProofNow('');
    } else if (kind === 'extra-task') {
      var eKind = get('kind');
      var eInput = { id: get('id') || null, platform: get('platform'), title: get('title'),
        url: get('url'), seconds: Number(get('seconds')), reward: Number(get('reward')),
        repeatMode: get('repeatMode') || 'daily',
        dailyLimit: Number(get('dailyLimit')) || 1, active: get('active') === '1' };
      if (SUPABASE_MODE) {
        sbRpc('bd_admin_upsert_extra_task', { p_kind: eKind, p_id: eInput.id,
          p_platform: eInput.platform, p_title: eInput.title, p_url: eInput.url,
          p_seconds: eInput.seconds, p_reward: eInput.reward,
          p_repeat_mode: eInput.repeatMode, p_daily_limit: eInput.dailyLimit, p_active: eInput.active })
          .then(function () { done(); editingTask = null; toast('Task saved.'); refreshAndRender(); })
          .catch(function (e) { done(); toast(e.message); });
      } else {
        var er = C.upsertExtraTask(db, eKind, eInput); done();
        if (!er.ok) { toast(er.error); return; }
        saveLocalDb(); editingTask = null; toast('Task saved.'); refreshAndRender();
      }
    } else if (kind === 'promo-admin') {
      var paInput = { id: get('id') || null, code: get('code').toUpperCase(),
        amount: Number(get('amount')), maxUses: Number(get('maxUses')),
        expiresAt: get('expiresAt') || null, active: get('active') === '1' };
      if (SUPABASE_MODE) {
        sbRpc('bd_admin_upsert_promo', { p_id: paInput.id, p_code: paInput.code,
          p_amount: paInput.amount, p_max_uses: paInput.maxUses,
          p_expires_at: paInput.expiresAt, p_active: paInput.active })
          .then(function () { done(); editingPromoId = null; toast('Promo code saved.'); refreshAndRender(); })
          .catch(function (e) { done(); toast(e.message); });
      } else {
        var par = C.upsertPromo(db, paInput); done();
        if (!par.ok) { toast(par.error); return; }
        saveLocalDb(); editingPromoId = null; toast('Promo code saved.'); refreshAndRender();
      }
    } else if (kind === 'proof-admin') {
      var pfInput = { id: get('id') || null, title: get('title'),
        instructions: get('instructions'), reward: Number(get('reward')),
        active: get('active') === '1' };
      if (SUPABASE_MODE) {
        sbRpc('bd_admin_upsert_proof_task', { p_id: pfInput.id, p_title: pfInput.title,
          p_instructions: pfInput.instructions, p_reward: pfInput.reward, p_active: pfInput.active })
          .then(function () { done(); editingProofId = null; toast('Task saved.'); refreshAndRender(); })
          .catch(function (e) { done(); toast(e.message); });
      } else {
        var pfr = C.upsertProofTask(db, pfInput); done();
        if (!pfr.ok) { toast(pfr.error); return; }
        saveLocalDb(); editingProofId = null; toast('Task saved.'); refreshAndRender();
      }
    } else if (kind === 'ticket-create') {
      var ticketInput = { subject: get('subject'), message: get('message') };
      if (SUPABASE_MODE) {
        sbRpc('bd_create_ticket', { p_subject: ticketInput.subject, p_message: ticketInput.message })
          .then(function () { done(); toast('Ticket sent. You will get a notification when there is a reply.'); refreshAndRender(); })
          .catch(function (e) { done(); toast(e.message); });
      } else {
        var tkr = C.createTicket(db, S.user.id, ticketInput); done();
        if (!tkr.ok) { toast(tkr.error); return; }
        saveLocalDb(); toast('Ticket sent. You will get a notification when there is a reply.'); refreshAndRender();
      }
    } else if (kind === 'ticket-reply') {
      var replyId = get('id'), replyText = get('reply');
      if (SUPABASE_MODE) {
        sbRpc('bd_admin_reply_ticket', { p_ticket_id: replyId, p_reply: replyText })
          .then(function () { done(); toast('Reply sent.'); refreshAndRender(); })
          .catch(function (e) { done(); toast(e.message); });
      } else {
        var rpr = C.replyTicket(db, replyId, replyText); done();
        if (!rpr.ok) { toast(rpr.error); return; }
        saveLocalDb(); toast('Reply sent.'); refreshAndRender();
      }
    } else if (kind === 'math-answer') {
      done();
      answerMathUi(Number(get('answer')));
    } else if (kind === 'plan-order') {
      var planInput = { plan: get('plan'), method: get('method'),
        senderNumber: get('senderNumber'), trxId: get('trxId') };
      if (SUPABASE_MODE) {
        sbRpc('bd_request_plan', { p_plan: planInput.plan, p_method: planInput.method,
          p_sender: planInput.senderNumber, p_trxid: planInput.trxId })
          .then(function () { done(); selectedPlan = null;
            toast('Order submitted. The plan will start after verification.'); refreshAndRender(); })
          .catch(function (e) { done(); toast(e.message); });
      } else {
        var por = C.requestPlan(db, S.user.id, planInput); done();
        if (!por.ok) { toast(por.error); return; }
        saveLocalDb(); selectedPlan = null;
        toast('Order submitted. The plan will start after verification.'); refreshAndRender();
      }
    } else if (kind === 'dob') {
      var dobVal = get('dob');
      var dobDate = dobVal ? new Date(dobVal + 'T00:00:00') : null;
      var todayStart = new Date(); todayStart.setHours(0, 0, 0, 0);
      if (!dobVal || !dobDate || isNaN(dobDate)) {
        done(); toast('Please choose your date of birth.'); return;
      }
      if (dobDate > todayStart) {
        done();
        toast('Date of birth cannot be in the future. Please choose a past date.');
        return;
      }
      // No confirm() here: some WebViews suppress it and return
      // false, so Save appeared to do nothing. The form itself
      // already says it can only be set once.
      var dobSaved = function () {
        done();
        if (S.user) S.user.dateOfBirth = dobVal;
        S.birthday = Object.assign({}, S.birthday || {},
          { dateOfBirth: dobVal });
        toast('Date of birth saved: ' + dobVal);
        render(); // show saved DOB at once, without waiting/reload
        refresh().then(function () {
          // Preserve the just-saved value if the refreshed state
          // does not carry it yet.
          if (S.user && !S.user.dateOfBirth &&
              !(S.birthday && S.birthday.dateOfBirth)) {
            S.user.dateOfBirth = dobVal;
            S.birthday = Object.assign({}, S.birthday || {},
              { dateOfBirth: dobVal });
          }
          render();
        }).catch(function () { render(); });
      };
      if (SUPABASE_MODE) {
        sbRpc('bd_set_dob', { p_dob: dobVal })
          .then(dobSaved)
          .catch(function (e) { done(); toast(e.message); });
      } else {
        var dobr = C.setDateOfBirth(db, S.user.id, dobVal);
        if (!dobr.ok) { done(); toast(dobr.error); return; }
        saveLocalDb(); dobSaved();
      }
    } else if (kind === 'article-admin') {
      var artInput = { id: get('id') || null, title: get('title'), body: get('body'),
        question: get('question'),
        options: [get('opt0'), get('opt1'), get('opt2'), get('opt3')],
        answer: Number(get('answer')), seconds: Number(get('seconds')),
        reward: Number(get('reward')), repeatMode: get('repeatMode') || 'daily',
        dailyLimit: Number(get('dailyLimit')) || 1, active: get('active') === '1' };
      if (SUPABASE_MODE) {
        sbRpc('bd_admin_upsert_article', { p_id: artInput.id, p_title: artInput.title,
          p_body: artInput.body, p_question: artInput.question,
          p_options: artInput.options, p_answer: artInput.answer,
          p_seconds: artInput.seconds, p_reward: artInput.reward,
          p_repeat_mode: artInput.repeatMode, p_daily_limit: artInput.dailyLimit,
          p_active: artInput.active })
          .then(function () { done(); editingArticleId = null; toast('Article saved.'); refreshAndRender(); })
          .catch(function (e) { done(); toast(e.message); });
      } else {
        var atr = C.upsertArticle(db, artInput); done();
        if (!atr.ok) { toast(atr.error); return; }
        saveLocalDb(); editingArticleId = null; toast('Article saved.'); refreshAndRender();
      }
    } else if (kind === 'gift-admin') {
      var giftInput = { id: get('id') || null, name: get('name'),
        description: get('description'), price: Number(get('price')),
        stock: Number(get('stock')), active: get('active') === '1' };
      if (SUPABASE_MODE) {
        sbRpc('bd_admin_upsert_gift', { p_id: giftInput.id, p_name: giftInput.name,
          p_description: giftInput.description, p_price: giftInput.price,
          p_stock: giftInput.stock, p_active: giftInput.active })
          .then(function () { done(); editingGiftId = null; toast('Gift saved.'); refreshAndRender(); })
          .catch(function (e) { done(); toast(e.message); });
      } else {
        var gfr = C.upsertGiftItem(db, giftInput); done();
        if (!gfr.ok) { toast(gfr.error); return; }
        saveLocalDb(); editingGiftId = null; toast('Gift saved.'); refreshAndRender();
      }
    } else if (kind === 'challenge-answer') {
      done();
      answerChallengeUi(get('kind'), get('answer'));
    } else if (kind === 'puzzle-answer') {
      done();
      answerPuzzleUi(get('answer'));
    } else if (kind === 'poll-admin') {
      var pollInput = { id: get('id') || null, question: get('question'),
        options: [get('opt0'), get('opt1'), get('opt2'), get('opt3')]
          .filter(function (o) { return o; }),
        reward: Number(get('reward')), active: get('active') === '1',
        endsAt: get('endsAt') ? new Date(get('endsAt')).toISOString() : null };
      if (SUPABASE_MODE) {
        sbRpc('bd_admin_upsert_poll', { p_id: pollInput.id,
          p_question: pollInput.question, p_options: pollInput.options,
          p_reward: pollInput.reward, p_active: pollInput.active,
          p_ends_at: pollInput.endsAt })
          .then(function () { done(); editingPollId = null; toast('Poll saved.'); refreshAndRender(); })
          .catch(function (e) { done(); toast(e.message); });
      } else {
        var plr = C.upsertPoll(db, pollInput); done();
        if (!plr.ok) { toast(plr.error); return; }
        saveLocalDb(); editingPollId = null; toast('Poll saved.'); refreshAndRender();
      }
    } else if (kind === 'puzzle-admin') {
      var puzzleInput = { question: get('question'),
        answers: get('answers').split(',')
          .map(function (a) { return a.trim(); })
          .filter(function (a) { return a; }) };
      if (SUPABASE_MODE) {
        sbRpc('bd_admin_set_puzzle', { p_question: puzzleInput.question,
          p_answers: puzzleInput.answers })
          .then(function () { done(); toast('Today\'s puzzle saved.'); refreshAndRender(); })
          .catch(function (e) { done(); toast(e.message); });
      } else {
        var pzr = C.setPuzzleOverride(db, puzzleInput); done();
        if (!pzr.ok) { toast(pzr.error); return; }
        saveLocalDb(); toast('Today\'s puzzle saved.'); refreshAndRender();
      }
    } else if (kind === 'broadcast') {
      var bTitle = get('title'), bBody = get('body');
      if (SUPABASE_MODE) {
        sbRpc('bd_admin_broadcast_notification', { p_title: bTitle, p_body: bBody })
          .then(function () { done(); toast('Notification sent.'); refreshAndRender(); })
          .catch(function (e) { done(); toast(e.message); });
      } else {
        var br = C.broadcastNotification(db, bTitle, bBody); done();
        if (!br.ok) { toast(br.error); return; }
        saveLocalDb(); toast('Notification sent.'); refreshAndRender();
      }
    } else done();
  });

  document.addEventListener('scroll', function (ev) {
    if (ev.target === document) {
      document.body.classList.toggle('scrolled',
        (window.scrollY || document.documentElement.scrollTop || 0) > 40);
    }
    var t = ev.target;
    if (t && t.classList && t.classList.contains('earn-menu')) {
      var wrap = t.parentElement;
      if (wrap) wrap.classList.toggle('earn-menu-scrolled-end',
        t.scrollTop + t.clientHeight >= t.scrollHeight - 8);
    }
  }, true);
  document.addEventListener('paste', function (ev) {
    if (ev.target && ev.target.classList &&
        ev.target.classList.contains('typing-input')) {
      ev.preventDefault();
      toast('Type it yourself — pasting is not allowed');
    }
  });
  document.addEventListener('keydown', function (ev) {
    if (ev.key === 'Escape' && earnMenuOpen) { earnMenuOpen = false; render(); }
    if (ev.key === 'Escape' && adminMenuOpen) { adminMenuOpen = false; render(); }
  });
  document.addEventListener('change', function (ev) {
    if (ev.target && ev.target.name === 'method' && ev.target.type === 'radio') {
      var wrap = document.getElementById('wdOperatorWrap');
      if (wrap) wrap.hidden = ev.target.value !== 'recharge';
    }
  });

  function completeSupabaseProfile() {
    var pending = null;
    try { pending = JSON.parse(localStorage.getItem(PENDING_KEY) || 'null'); } catch (e) { /* ignore */ }
    var after = function () {
      localStorage.removeItem(PENDING_KEY);
      try { localStorage.removeItem('bd_income_ref'); }
      catch (e) { /* ignore */ }
      authError = ''; authNotice = ''; view = 'home';
      return refreshAndRender();
    };
    if (!pending) return after();
    return deviceHash().then(function (dHash) {
      return sbRpc('bd_register_profile', {
        p_name: pending.name, p_phone: pending.phone,
        p_referral_code: pending.referralCode || null,
        p_device_hash: pending.deviceHash || dHash || null
      });
    }).then(after).catch(function (e) {
      // Profile may already exist (returning user) — only surface real errors.
      if (/already|exists/i.test(e.message)) return after();
      authError = e.message; render();
    });
  }

  /* ---------------- init ---------------- */
  initTheme();
  window.addEventListener('hashchange', function () { refreshAndRender(); });
  if (!SUPABASE_MODE) db = loadLocalDb();
  if (cleanRefCode(new URLSearchParams(location.search).get('ref'))) {
    authTab = 'register';
  }
  refresh().then(function () { render(); maybeAutoDownloadApk(); }).catch(function (err) {
    S = emptyState();
    if (dbConnected === false) {
      authError = 'Could not connect to the database: ' + err.message;
    } else {
      // Session loss / server answered: no stale DB banner.
      authError = '';
    }
    render();
  });
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
    var swReloaded = false;
    var hadController = !!navigator.serviceWorker.controller;
    navigator.serviceWorker.addEventListener('controllerchange', function () {
      if (swReloaded || !hadController) return;
      swReloaded = true;
      location.reload();
    });
    navigator.serviceWorker.register('sw.js?v=42').then(function (reg) {
      reg.update().catch(function () {});
      document.addEventListener('visibilitychange', function () {
        if (!document.hidden) reg.update().catch(function () {});
      });
    }).catch(function () { /* PWA is optional */ });
  }
})();
