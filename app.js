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
  function fmtDate(iso) {
    if (!iso) return '';
    try {
      return new Date(iso).toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' });
    } catch (e) { return String(iso).slice(0, 16); }
  }
  function sha256(text) {
    return crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)).then(function (buf) {
      return Array.from(new Uint8Array(buf)).map(function (b) { return b.toString(16).padStart(2, '0'); }).join('');
    });
  }
  var toastTimer = null;
  function toast(msg) {
    var t = $('#toast'); t.textContent = msg; t.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.classList.remove('show'); }, 3400);
  }
  function icon(paths) {
    return '<svg viewBox="0 0 24 24" fill="none" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + paths + '</svg>';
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
    megaphone: icon('<path d="m3 11 14-5v12L3 13z"/><path d="M7 13v5a2 2 0 0 0 4 0v-3.5M20.5 9.5a4 4 0 0 1 0 5"/>')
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
    withdraw_request: 'Withdraw request',
    withdraw_refund: 'Withdraw refund', admin_adjust: 'Admin adjustment'
  };

  /* ---------------- state ---------------- */
  var db = null;              // local mode database
  var S = null;               // unified view state
  var view = 'home';          // home | earn | wallet | refer | profile
  var earnTab = 'quiz';       // quiz | ad | youtube | spin
  var adminTab = 'dashboard';
  var authTab = 'login';
  var authError = '', authNotice = '';
  var quizSession = null;     // {queue:[ids], index, answered, correctCount, earned, deadline, picked}
  var quizTimer = null;
  var taskRuns = {};          // taskId -> {startedAt, sessionId, kind}
  var countdownTimer = null;
  var spinRotation = 0, spinBusy = false, spinResult = '';
  var scratchBusy = false, scratchResult = null; // {prize}
  var mysteryBusy = false, mysteryResult = null; // {prize}
  var mathSession = null;    // {challengeId, question, result}
  var memorySession = null;  // {challengeId, sequence, phase, entered, result}
  var memoryTimer = null;
  var adminUserSearch = '', adminAdjustUserId = null;
  var editingQuizId = null, editingTask = null; // {kind,id}
  var adminQuizFilter = 'all'; // all | easy | medium | hard
  var editingPromoId = null, editingProofId = null;
  var selectedPlan = null; // plan id chosen on the plans page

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
      banned: !!u.banned, balance: u.balance, totalEarned: u.totalEarned,
      totalWithdrawn: u.totalWithdrawn, isAdmin: !!u.isAdmin, createdAt: u.createdAt,
      level: u.level || 1, checkinStreak: u.checkinStreak || 0,
      plan: u.plan || 'free', planExpiresAt: u.planExpiresAt || null,
      telegramVerifyCode: u.telegramVerifyCode || ''
    };
  }

  function buildLocalState() {
    var uid = localSessionUserId();
    var me = uid ? C.findUser(db, uid) : null;
    if (me && me.banned) { localStorage.removeItem(SESSION_KEY); me = null; }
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
      proofSubmissions: me ? db.proofSubmissions.filter(function (s) { return s.userId === me.id; }).slice().reverse() : [],
      ledger: me ? db.ledger.filter(function (l) { return l.userId === me.id; }).slice().reverse() : [],
      withdraws: me ? db.withdraws.filter(function (w) { return w.userId === me.id; }).slice().reverse() : [],
      referrals: me ? db.referrals.filter(function (r) { return r.referrerId === me.id; })
        .slice().reverse().map(function (r) {
          var refUser = C.findUser(db, r.referredId);
          return Object.assign({}, r, {
            referredName: r.referredName || (refUser ? refUser.name : 'New user'),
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
      hasWithdrawnBefore: me ? C.withdrawMinFor(db, me.id).hasWithdrawnBefore : false,
      planInfo: me ? C.planInfo(db, me.id) : null,
      effectiveDailyLimits: me && C.effectiveDailyLimits ? C.effectiveDailyLimits(db, me.id) : null,
      earnedToday: me ? C.capInfo(db, me.id).earnedToday : 0,
      dailyEarningCap: me ? C.capInfo(db, me.id).dailyEarningCap : 0,
      luckyDraw: me ? C.luckyDrawInfo(db, me.id) : null,
      hourly: me ? C.hourlyState(db, me.id) : null,
      notifications: me ? C.notificationsFor(db, me.id).list : [],
      unreadNotifications: me ? C.notificationsFor(db, me.id).unread : 0,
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
  function sbFetch(path, options) {
    return fetch(CFG.SUPABASE_URL.replace(/\/$/, '') + path, options).then(function (res) {
      return res.text().then(function (text) {
        var data = null;
        try { data = text ? JSON.parse(text) : null; } catch (e) { /* keep null */ }
        if (!res.ok) {
          var msg = (data && (data.message || data.msg || data.error_description || data.hint)) || ('Server error (' + res.status + ')');
          throw new Error(msg);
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
      ledger: [], withdraws: [], referrals: [], claims: [],
      commissionTotal: 0, commission2Total: 0, tickets: [], luckyDraw: null,
      minWithdrawForUser: null, hasWithdrawnBefore: false, planInfo: null,
      effectiveDailyLimits: null, earnedToday: 0, dailyEarningCap: 0,
      hourly: null, notifications: [], unreadNotifications: 0, contest: null,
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
    if (state.minWithdrawForUser == null && state.user) {
      var hasWd = (state.withdraws || []).some(function (w) {
        return w.status === 'pending' || w.status === 'paid';
      });
      state.hasWithdrawnBefore = hasWd;
      state.minWithdrawForUser = hasWd ? state.settings.minWithdraw
        : (state.settings.firstWithdrawMin == null ? 20 : state.settings.firstWithdrawMin);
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
      return Promise.resolve();
    }
    return sbRpc('bd_my_state', {}).then(function (state) {
      S = normalizeState(state);
      if (S.user && S.user.isAdmin && location.hash.indexOf('#admin') === 0) {
        return sbRpc('bd_admin_state', {}).then(function (admin) { S.admin = admin; });
      }
    }).catch(function (err) {
      if (/JWT|token|401/i.test(err.message)) { localStorage.removeItem(SB_SESSION_KEY); }
      throw err;
    });
  }
  function refresh() {
    if (SUPABASE_MODE) return refreshSupabaseState();
    buildLocalState();
    return Promise.resolve();
  }
  function refreshAndRender() {
    return refresh().then(render).catch(function (err) { toast(err.message); render(); });
  }

  /* ---------------- shared view bits ---------------- */
  function claimsToday(kind) {
    var today = C.dhakaDate();
    return (S.claims || []).filter(function (c) { return c.kind === kind && c.dateDhaka === today; });
  }
  function referLink() {
    var code = encodeURIComponent(S.user.referralCode);
    var fallback = String(CFG.siteUrl || 'https://boxnogor.xyz').replace(/\/+$/, '');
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
    return String(S.settings.supportTelegram || '').trim() ||
      String(S.settings.telegramUrl || '').trim();
  }
  function isInApk() { return location.protocol === 'file:'; }
  function apkDownloadCard() {
    if (isInApk()) {
      var site = String(CFG.siteUrl || 'https://boxnogor.xyz').replace(/\/+$/, '');
      return '<div class="card apk-card"><div class="row"><span class="ic gold-bg">' + ICONS.phone + '</span>' +
        '<div class="grow"><h3 style="margin:0">BD INCOME app</h3>' +
        '<div class="small muted">You are already using the app. Send friends the site link: ' + esc(site) + '</div></div>' +
        '<button class="btn plain small-btn" data-action="copy" data-text="' + esc(site) + '">' +
        ICONS.copy + ' Copy link</button></div></div>';
    }
    return '<div class="card apk-card"><div class="row"><span class="ic gold-bg">' + ICONS.phone + '</span>' +
      '<div class="grow"><h3 style="margin:0">BD INCOME Android app</h3>' +
      '<div class="small muted">Version 1.0.0 • About 2.2 MB • For Android phones</div></div>' +
      '<a class="btn gold" href="BD-INCOME.apk" download>' + ICONS.download + ' Download APK</a>' +
      '</div></div>';
  }
  function modePill() {
    return SUPABASE_MODE
      ? '<span class="mode-pill">Database connected</span>'
      : '<span class="mode-pill local" title="Data stays in this browser">Local preview mode</span>';
  }
  function renderTopbar() {
    var isAdmin = location.hash.indexOf('#admin') === 0;
    $('#topbar').innerHTML =
      '<div class="topbar-inner">' +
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
        (S && S.user && !isAdmin
          ? '<span class="balance-pill">' + ICONS.wallet + money(S.user.balance) + '</span>' : '') +
      '</div>';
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

  /* ---------------- auth view ---------------- */
  function authView() {
    var ref = new URLSearchParams(location.search).get('ref') || '';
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
    if (authTab === 'login') {
      html += '<form data-form="login">' +
        '<label class="field">Email or mobile number<input type="text" name="emailOrPhone" required autocomplete="username" placeholder="you@example.com"></label>' +
        '<label class="field">Password<input type="password" name="password" required autocomplete="current-password" placeholder="••••••••"></label>' +
        '<button class="btn block" type="submit">Log in</button></form>' +
        '<p class="small muted center mt">No account? Create one from “New account” above.</p>';
    } else {
      html += '<form data-form="register">' +
        '<label class="field">Your name<input type="text" name="name" required autocomplete="name" placeholder="e.g. Md. Rahim Uddin"></label>' +
        '<label class="field">Mobile number<input type="tel" name="phone" required autocomplete="tel" placeholder="01XXXXXXXXX" maxlength="11"></label>' +
        '<label class="field">Email<input type="email" name="email" required autocomplete="email" placeholder="you@example.com"></label>' +
        '<label class="field">Password <span class="hint">(at least 6 characters)</span><input type="password" name="password" required minlength="6" autocomplete="new-password" placeholder="••••••••"></label>' +
        '<label class="field">Referral code <span class="hint">(enter if you have one, otherwise leave blank)</span>' +
          '<input type="text" name="referralCode" value="' + esc(ref) + '" placeholder="e.g. RAHI7K2" style="text-transform:uppercase"></label>' +
        '<button class="btn block" type="submit">Create account</button></form>';
    }
    html += '</div><p class="small muted center">Joining the Telegram channel after registration is mandatory.</p>' +
      apkDownloadCard() + '</div>';
    return html;
  }

  function telegramGateView() {
    return '<div class="auth-wrap"><div class="card center">' +
      '<img class="auth-logo" src="logo-512.png" alt="BD INCOME logo">' +
      '<h2>Join on Telegram</h2>' +
      '<p class="muted">Before you start earning, joining our Telegram channel is mandatory. ' +
      'All updates, new tasks and payment news are posted there.</p>' +
      '<p><a class="btn gold block" href="' + esc(S.settings.telegramUrl) + '" target="_blank" rel="noopener">' +
        ICONS.telegram + ' Join the Telegram channel</a></p>' +
      (S.settings.telegramBotUsername && S.user.telegramVerifyCode
        ? '<p><a class="btn block" href="https://t.me/' + esc(S.settings.telegramBotUsername) +
          '?start=' + esc(S.user.telegramVerifyCode) + '" target="_blank" rel="noopener">' +
          ICONS.telegram + ' Verify with the bot</a></p>' +
          '<p class="small muted">After joining the channel, tap the bot link and verification will happen automatically.</p>'
        : '') +
      '<button class="btn block" data-action="telegram-confirm">' + ICONS.check + ' I have joined, start earning</button>' +
      '<p class="small muted mt">Join the channel, then tap the button above.</p>' +
      '<p><button class="btn plain small-btn" data-action="logout">Log out</button></p>' +
      '</div></div>';
  }

  /* ---------------- home ---------------- */
  function earnTile(tab, iconHtml, goldBg, title, desc, leftText) {
    return '<button class="earn-tile" style="padding-right:44px" data-action="go-earn" data-tab="' + tab + '"><img class="task-logo-badge" src="logo-192.png" alt="">' +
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
    var dots = ci.recentDates.map(function (d) {
      return '<span class="day-dot' + (d.done ? ' done' : '') + (d.isToday ? ' today' : '') + '" title="' + d.date + '">' +
        (d.done ? '✓' : '·') + '</span>';
    }).join('');
    function missionRow(label, done, target) {
      var pct = Math.min(100, Math.round((done / Math.max(1, target)) * 100));
      return '<div class="mission-row"><div class="row"><span class="grow">' + label + '</span>' +
        '<b>' + Math.min(done, target) + '/' + target + '</b></div>' +
        '<div class="progress"><div style="width:' + pct + '%"></div></div></div>';
    }
    return '<div class="card"><div class="row"><span class="ic">' + ICONS.calendar + '</span>' +
      '<div class="grow"><h3 style="margin:0">Daily check-in</h3>' +
      '<div class="small muted">Streak <b>' + ci.streak + ' days</b> • Every day ' + money(s.checkinReward) +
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
        '<b>' + r.points + ' points</b>' +
        (r.rank <= 3 ? '<span class="badge gold">' + money(prizes[r.rank - 1]) + '</span>' : '') +
        '</div>';
    }).join('') : '<p class="muted small">No one has answered correctly this week yet — be the first!</p>';
    var prev = (c.previousWinners || []).length
      ? '<hr class="sep"><h4>Last week winners</h4>' + c.previousWinners.map(function (w) {
          return '<div class="list-row"><span class="rank">' + w.rank + '</span>' +
            '<div class="grow"><div class="title">' + esc(w.name) + '</div>' +
            '<div class="small muted">' + w.points + ' points</div></div>' +
            '<b>' + money(w.amount) + '</b></div>';
        }).join('')
      : '';
    return '<div class="card"><div class="row"><span class="ic gold-bg">' + ICONS.trophy + '</span>' +
      '<div class="grow"><h3 style="margin:0">Weekly quiz contest</h3>' +
      '<div class="small muted">Mon–Sun (Dhaka time) • Correct answer = 1 point • ' +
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
          '<div class="grow"><div class="title">' + esc(r.name) + '</div></div>' +
          '<b>' + (key === 'amount' ? money(r.amount) : r.count + suffix) + '</b></div>';
      }).join('');
    }
    return '<div class="card"><div class="row"><span class="ic gold-bg">' + ICONS.trophy + '</span>' +
      '<div class="grow"><h3 style="margin:0">Weekly leaderboard</h3>' +
      '<div class="small muted">Counted from Monday to Sunday</div></div></div>' +
      '<div class="lb-grid"><div><h4>Top earners</h4>' + rows(lb.earners, 'amount', '') +
      (lb.myEarnRank && lb.myEarnRank > 10 ? '<p class="small muted">Your rank: ' + lb.myEarnRank + '</p>' : '') +
      '</div><div><h4>Top referrers</h4>' + rows(lb.referrers, 'count', ' people') +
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
        ' (' + d.previousWinner.tickets + '/' + d.previousWinner.totalTickets + ' tickets)</p>';
    } else if (d.previousTotalTickets > 0) {
      prev = '<hr class="sep"><p class="small muted" style="margin:0">Last week draw will happen soon — ' +
        d.previousParticipants + ' people took part, with ' + d.previousTotalTickets + ' tickets in total.</p>';
    }
    return '<div class="card" style="position:relative;padding-right:44px"><img class="card-logo-badge" src="logo-192.png" alt=""><div class="row"><span class="ic gold-bg">' + ICONS.ticket + '</span>' +
      '<div class="grow"><h3 style="margin:0">Weekly lucky draw</h3>' +
      '<div class="small muted">Mon–Sun (Dhaka time) • Prize <b>' + money(d.prize) + '</b> (1 winner)</div></div>' +
      '<span class="badge gold">My tickets: ' + d.myTickets + '</span></div>' +
      '<p class="small" style="margin:10px 0 0"><b>1 ticket</b> for the daily check-in, <b>1 ticket</b> for every 5 correct quiz answers. ' +
      'This week there are <b>' + d.totalTickets + ' tickets</b> and <b>' + d.participants + ' participants</b>. ' +
      'The more tickets you have, the higher your chance of winning.</p>' + prev + '</div>';
  }
  function promoCard() {
    return '<div class="card"><div class="row"><span class="ic">' + ICONS.ticket + '</span>' +
      '<div class="grow"><h3 style="margin:0">Promo code</h3>' +
      '<div class="small muted">Enter a code to claim your bonus</div></div></div>' +
      '<form data-form="promo" class="copy-row mt">' +
      '<input type="text" name="code" required placeholder="e.g. WELCOME50" style="text-transform:uppercase">' +
      '<button class="btn" type="submit">Claim bonus</button></form></div>';
  }
  function supportCard() {
    var s = S.settings;
    var wa = String(s.supportWhatsapp || '').trim();
    var tg = telegramLink();
    if (!wa && !tg) return '';
    var waHref = /^https?:\/\//.test(wa) ? wa : 'https://wa.me/' + wa.replace(/[^0-9]/g, '');
    return '<div class="card" style="position:relative;padding-right:44px"><img class="card-logo-badge" src="logo-192.png" alt=""><div class="row"><span class="ic">' + ICONS.telegram + '</span>' +
      '<div class="grow"><h3 style="margin:0">Telegram channel and support</h3>' +
      '<div class="small muted">Stay in the channel for new tasks, updates and payment news. Tell us if you have a problem.</div></div>' +
      '<div class="row support-actions">' +
      (tg ? '<a class="btn gold small-btn" href="' + esc(tg) + '" target="_blank" rel="noopener">' +
        ICONS.telegram + ' Join on Telegram</a>' : '') +
      (wa ? '<a class="btn plain small-btn" href="' + esc(waHref) + '" target="_blank" rel="noopener">WhatsApp</a>' : '') +
      '<button class="btn plain small-btn" data-action="go" data-view="support">' +
      ICONS.support + ' Support ticket</button>' +
      '</div></div></div>';
  }
  var PLAN_DEFS = [
    { id: 'plus', name: 'Plus', priceKey: 'planPlusPrice', bonusKey: 'planPlusBonusPercent' },
    { id: 'pro', name: 'Pro', priceKey: 'planProPrice', bonusKey: 'planProBonusPercent' },
    { id: 'premium', name: 'Premium', priceKey: 'planPremiumPrice', bonusKey: 'planPremiumBonusPercent' },
    { id: 'ultra', name: 'Ultra', priceKey: 'planUltraPrice', bonusKey: 'planUltraBonusPercent' }
  ];
  function planName(planId) {
    var d = PLAN_DEFS.find(function (x) { return x.id === planId; });
    return d ? d.name : 'Free';
  }
  function currentPlan() {
    var info = S.planInfo;
    if (info && info.plan && info.plan !== 'free') return info;
    var u = S.user;
    if (u && u.plan && u.plan !== 'free' && u.planExpiresAt &&
        new Date(u.planExpiresAt) > new Date()) {
      return { plan: u.plan, expiresAt: u.planExpiresAt };
    }
    return null;
  }
  /* Daily task limits scale with the active plan (free x1, plus
     x1.5, pro x2, premium x2.5, ultra x3, rounded up); settings
     hold the free base values. State may provide
     effectiveDailyLimits; otherwise compute from plan + settings. */
  function planLimitMultiplier() {
    var cur = currentPlan();
    if (C.planLimitMultiplier) return C.planLimitMultiplier(cur);
    return { plus: 1.5, pro: 2, premium: 2.5, ultra: 3 }[cur && cur.plan] || 1;
  }
  function effectiveLimit(base, key) {
    var eff = S.effectiveDailyLimits;
    if (key && eff && eff[key] != null && !isNaN(Number(eff[key]))) {
      return Math.max(0, Math.floor(Number(eff[key])));
    }
    var b = Math.max(0, Math.floor(Number(base)) || 0);
    return b ? Math.ceil(b * planLimitMultiplier()) : 0;
  }
  function planBadge() {
    var cur = currentPlan();
    if (!cur) return '';
    return '<span class="badge gold">' + ICONS.crown + ' ' + planName(cur.plan) + ' plan</span>';
  }
  function planCard() {
    var cur = currentPlan();
    var pending = S.planInfo && S.planInfo.pendingOrder;
    var desc = cur
      ? planName(cur.plan) + ' plan is active — valid until ' + fmtDate(cur.expiresAt) + '. You are getting an extra bonus on every earning.'
      : 'Plus, Pro, Premium, Ultra — get an extra bonus on every earning with a plan.';
    return '<div class="card plan-home-card" style="position:relative;padding-right:44px"><img class="card-logo-badge" src="logo-192.png" alt=""><div class="row">' +
      '<span class="ic gold-bg">' + ICONS.crown + '</span>' +
      '<div class="grow"><h3 style="margin:0">Plan ' + planBadge() + '</h3>' +
      '<div class="small muted">' + desc + '</div>' +
      (pending ? '<div class="small"><span class="badge gold">' + planName(pending.plan) +
        ' order awaiting verification</span></div>' : '') +
      '</div><button class="btn gold small-btn" data-action="go" data-view="plans">' +
      (cur ? 'View plans' : 'Get a plan') + '</button></div></div>';
  }
  function plansView() {
    var s = S.settings;
    var cur = currentPlan();
    var pending = S.planInfo && S.planInfo.pendingOrder;
    var days = s.planDurationDays == null ? 30 : s.planDurationDays;
    var html = '<h2 style="margin:2px 2px 12px">Plans</h2>' +
      '<div class="card"><p class="muted" style="margin:0">With an active plan, every earning task gets an ' +
      '<b>extra bonus</b> added separately to your balance, and your daily task limits grow ' +
      '(Plus x1.5, Pro x2, Premium x2.5, Ultra x3; quizzes ' + quizDailyLimitForPlan('free') +
      ' free up to ' + quizDailyLimitForPlan('ultra') + ' on Ultra). Duration <b>' + days + ' days</b>.' +
      (cur ? '<br>Your current plan: <b>' + planName(cur.plan) + '</b> — valid until ' +
        fmtDate(cur.expiresAt) + '.' : '') + '</p>' +
      (pending ? '<p style="margin:10px 0 0"><span class="badge gold">' +
        planName(pending.plan) + ' plan order (' + money(pending.amount) +
        ') is awaiting verification — TrxID: ' + esc(pending.trxId) + '</span></p>' : '') +
      '</div><div class="plan-grid">';
    html += PLAN_DEFS.map(function (d) {
      var price = s[d.priceKey], bonus = s[d.bonusKey];
      var isCurrent = cur && cur.plan === d.id;
      return '<div class="card plan-card' + (isCurrent ? ' plan-current' : '') +
        (selectedPlan === d.id ? ' plan-selected' : '') + '" style="position:relative;padding-right:44px"><img class="card-logo-badge" src="logo-192.png" alt="">' +
        '<div class="row"><span class="ic gold-bg">' + ICONS.crown + '</span>' +
        '<h3 style="margin:0" class="grow">' + d.name + '</h3>' +
        (isCurrent ? '<span class="badge green">Active</span>' : '') + '</div>' +
        '<div class="plan-price">' + money(price) + '<span class="small muted"> / ' + days + ' days</span></div>' +
        '<p class="small muted" style="margin:4px 0 12px">Extra <b>' + bonus + '% bonus</b> on every earning<br>' +
        '<b>' + quizDailyLimitForPlan(d.id) + ' quizzes</b> a day • daily task limits <b>x' +
        ({ plus: '1.5', pro: '2', premium: '2.5', ultra: '3' }[d.id] || '1') + '</b></p>' +
        '<button class="btn ' + (selectedPlan === d.id ? 'plain' : 'gold') + ' block" data-action="plan-select" data-plan="' + d.id + '"' +
        (pending ? ' disabled' : '') + '>' +
        (isCurrent ? 'Extend' : 'Get the ' + d.name + ' plan') + '</button></div>';
    }).join('') + '</div>';
    if (pending) {
      html += '<div class="card"><p class="muted" style="margin:0">Your order is being verified. ' +
        'Once approved, the plan will start and you will get a notification. Open a support ticket if there is a problem.</p></div>';
    } else if (selectedPlan) {
      var def = PLAN_DEFS.find(function (x) { return x.id === selectedPlan; });
      var payNum = String(s.planPaymentNumber || '').trim();
      var payMethod = s.planPaymentMethod || 'bKash';
      html += '<div class="card"><h3>' + def.name + ' plan — make payment</h3>';
      if (!payNum) {
        html += '<p class="muted">The payment number has not been set yet, please contact support.</p>' +
          '<button class="btn plain" data-action="go" data-view="support">Open a support ticket</button>';
      } else {
        html += '<p class="muted small">To the <b>' + esc(payMethod) + '</b> number below, send <b>' +
          money(s[def.priceKey]) + '</b>, then enter your number and TrxID and submit. ' +
          'The plan will start after verification.</p>' +
          '<div class="copy-row"><input type="text" readonly value="' + esc(payNum) + '">' +
          '<button class="btn" data-action="copy" data-text="' + esc(payNum) + '">Copy number</button></div>' +
          '<form data-form="plan-order" class="mt"><input type="hidden" name="plan" value="' + def.id + '">' +
          '<div class="form-grid">' +
          '<label class="field">Your ' + esc(payMethod) + ' number<input type="tel" name="senderNumber" required maxlength="11" placeholder="01XXXXXXXXX"></label>' +
          '<label class="field">TrxID<input type="text" name="trxId" required maxlength="30" placeholder="e.g. 9HX7K2LMNP" style="text-transform:uppercase"></label>' +
          '</div><button class="btn" type="submit">Submit order — ' + money(s[def.priceKey]) + '</button></form>';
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
          planName(o.plan) + ' plan — ' + money(o.amount) + '</div>' +
          '<div class="small muted">TrxID: ' + esc(o.trxId) + ' • ' + fmtDate(o.createdAt) + '</div></div>' +
          badge + '</div>';
      }).join('') + '</div>';
    }
    return html;
  }
  function capLine() {
    var cap = S.dailyEarningCap;
    if (!cap || !(cap > 0)) return '';
    var earned = S.earnedToday || 0;
    var pct = Math.min(100, Math.round((earned / cap) * 100));
    return '<div class="card"><div class="row"><span class="ic">' + ICONS.target + '</span>' +
      '<div class="grow"><h3 style="margin:0">Today\'s earnings</h3>' +
      '<div class="small muted">' + money(earned) + ' / ' + money(cap) +
      (earned >= cap ? ' — today limit reached, you can earn again tomorrow' : '') +
      '</div></div></div>' +
      '<div class="progress" style="margin-top:10px"><div style="width:' + pct + '%"></div></div></div>';
  }
  function homeView() {
    var s = S.settings, u = S.user;
    var quizLeft = quizDailyInfo().left;
    var adLeft = Math.max(0, effectiveLimit(s.adDailyLimit, 'ad') - claimsToday('ad').length);
    var spinLeft = Math.max(0, effectiveLimit(s.spinDailyLimit, 'spin') - claimsToday('spin').length);
    var scratchLeft = Math.max(0, effectiveLimit(s.scratchDailyLimit || 2, 'scratch') - claimsToday('scratch').length);
    var mysteryLeft = Math.max(0, effectiveLimit(s.mysteryDailyLimit == null ? 1 : s.mysteryDailyLimit, 'mystery') - claimsToday('mystery').length);
    var mathLeft = Math.max(0, effectiveLimit(s.mathDailyLimit == null ? 10 : s.mathDailyLimit, 'math') - claimsToday('math').length);
    var memoryLeft = Math.max(0, effectiveLimit(s.memoryDailyLimit == null ? 3 : s.memoryDailyLimit, 'memory') - claimsToday('memory').length);
    var hourlyLeft = Math.max(0, effectiveLimit(s.hourlyDailyLimit == null ? 8 : s.hourlyDailyLimit, 'hourly') - claimsToday('hourly').length);
    var html = '';
    if (s.notice) html += '<div class="notice-box">' + esc(s.notice) + '</div>';
    html += campaignBanner();
    html += '<div class="card wallet-card">' +
      '<div class="label">Hello, ' + esc(u.name.split(' ')[0]) + ' — your balance ' + levelBadge(u) + ' ' + planBadge() + '</div>' +
      '<div class="amount">' + money(u.balance) + '</div>' +
      '<div class="wallet-stats">' +
        '<div><div class="n">' + money(u.totalEarned) + '</div><div class="t">Total earned</div></div>' +
        '<div><div class="n">' + money(u.totalWithdrawn) + '</div><div class="t">Total withdrawn</div></div>' +
        '<div><div class="n">' + S.referrals.length + ' people</div><div class="t">Referred</div></div>' +
      '</div></div>';
    html += capLine();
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
      earnTile('ad', ICONS.ad, true, 'Watch ads', 'Earn by watching ads', S.adTasks.length ? adLeft + ' left today' : 'Coming soon') +
      earnTile('youtube', ICONS.youtube, false, 'YouTube tasks', 'Channel subscribe tasks', S.ytTasks.length ? S.ytTasks.length + ' tasks available' : 'Coming soon') +
      earnTile('spin', ICONS.spin, true, 'Spin', 'Win up to ' + money(10), spinLeft + ' spins left today') +
      earnTile('scratch', ICONS.gift, false, 'Scratch card', 'Scratch to win up to ' + money(5), scratchLeft + ' cards left today') +
      earnTile('social', ICONS.social, true, 'Social tasks', 'Follow / join tasks', S.socialTasks.length ? S.socialTasks.length + ' tasks available' : 'Coming soon') +
      earnTile('video', ICONS.video, false, 'Watch videos', 'Earn by watching videos', S.videoTasks.length ? S.videoTasks.length + ' videos available' : 'Coming soon') +
      earnTile('proof', ICONS.camera, true, 'Proof tasks', 'Earn by submitting proof', S.proofTasks.length ? S.proofTasks.length + ' tasks available' : 'Coming soon') +
      earnTile('mystery', ICONS.gift, true, 'Mystery box', 'Open a box to win up to ' + money(s.mysteryMaxPrize == null ? 10 : s.mysteryMaxPrize), mysteryLeft + ' boxes left today') +
      earnTile('math', ICONS.math, false, 'Math task', 'Per correct answer ' + money(s.mathReward == null ? 0.5 : s.mathReward), mathLeft + ' left today') +
      earnTile('memory', ICONS.memory, true, 'Memory game', 'Remember numbers to win ' + money(s.memoryReward == null ? 1 : s.memoryReward), memoryLeft + ' rounds left today') +
      earnTile('hourly', ICONS.clock, false, 'Hourly bonus', 'Every hour ' + money(s.hourlyBonus == null ? 0.5 : s.hourlyBonus), hourlyLeft + ' left today') +
      '</div>';
    html += luckyDrawCard() + contestCard() + leaderboardCard() + promoCard() + apkDownloadCard() + supportCard();
    html += '<div class="card mt"><div class="row"><div class="grow">' +
      '<h3>Refer a friend, get ' + money(s.referralBonus) + '</h3>' +
      '<p class="muted small" style="margin:0">When a friend opens an account with your code, joins Telegram and finishes their first earning task, ' +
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
  function earnChips() {
    var tabs = [['quiz', 'Quiz'], ['ad', 'Watch Ads'], ['youtube', 'YouTube'], ['spin', 'Spin'],
      ['scratch', 'Scratch Card'], ['mystery', 'Mystery Box'], ['math', 'Math Task'],
      ['memory', 'Memory Game'], ['hourly', 'Hourly Bonus'],
      ['social', 'Social Tasks'], ['video', 'Watch Videos'], ['proof', 'Proof Tasks']];
    return '<div class="chips">' + tabs.map(function (t) {
      return '<button class="chip' + (earnTab === t[0] ? ' active' : '') + '" data-action="earn-tab" data-tab="' + t[0] + '">' + t[1] + '</button>';
    }).join('') + '</div>';
  }
  function earnView() {
    var body = '';
    if (earnTab === 'quiz') body = quizView();
    else if (earnTab === 'ad') body = taskListView('ad');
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
    return '<h2 style="margin:2px 2px 12px">Earn</h2>' + capLine() + earnChips() + body;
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
     25, Ultra 30 (admin settings quizDailyFree/Plus/Pro/Premium/Ultra can
     override). State may provide quizLeftToday / quizDailyLimitForUser;
     otherwise both are computed from plan + settings + today claims. */
  var QUIZ_DAILY_DEFAULTS = { free: 10, plus: 15, pro: 20, premium: 25, ultra: 30 };
  function quizDailyLimitForPlan(planId) {
    var key = 'quizDaily' + (planId === 'free' ? 'Free' : planName(planId));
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
      ultraLimit: quizDailyLimitForPlan('ultra')
    };
  }
  function quizPlanUpsellHtml(info) {
    if (!info.isFree || info.left > 0) return '';
    return '<div class="notice-box" style="margin-top:12px">' +
      '<b>Upgrade your plan for up to ' + info.ultraLimit + ' quizzes a day</b><br>' +
      '<span class="small">Free ' + quizDailyLimitForPlan('free') +
      ' • Plus ' + quizDailyLimitForPlan('plus') +
      ' • Pro ' + quizDailyLimitForPlan('pro') +
      ' • Premium ' + quizDailyLimitForPlan('premium') +
      ' • Ultra ' + quizDailyLimitForPlan('ultra') + ' quizzes a day</span><br>' +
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
        '</b> for every correct ' + tierInfo.label + ' answer. You have 30 seconds per question.<br>' +
        'Today you have answered ' + doneToday.length + ' questions, with <b>' + left +
        ' of ' + daily.limit + ' left</b> (' + daily.planLabel + ' plan: ' +
        daily.limit + ' quizzes a day).</p>' +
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
      '<span id="quizClock">30 seconds</span></div>' +
      '<div class="progress"><div style="width:' + pct + '%"></div></div>' +
      '<div class="quiz-question">' + esc(q.question) + '</div>';
    q.options.forEach(function (opt, i) {
      var cls = 'quiz-option', dis = '';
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
          : 'Wrong answer. The correct answer is shown in green.') + '</div>' +
        '<button class="btn block" data-action="quiz-next">' +
        (quizSession.index + 1 >= quizSession.queue.length ? 'See result' : 'Next question') + '</button>';
    }
    return html + '</div>';
  }

  function taskListView(kind) {
    var conf = {
      ad: { tasks: S.adTasks, title: 'Earn by watching ads', btn: 'Watch ad',
        desc: 'Open the ad, watch for the full time, then tap the claim button. Each ad once a day, up to ' + effectiveLimit(S.settings.adDailyLimit, 'ad') + ' per day.' },
      youtube: { tasks: S.ytTasks, title: 'YouTube channel tasks', btn: 'Open channel',
        desc: 'Open the channel and subscribe, then claim when the wait is over. Each channel reward can be claimed only once.' },
      social: { tasks: S.socialTasks, title: 'Social tasks', btn: 'Open task',
        desc: 'Open the link, follow or join, then claim when the wait is over.' },
      video: { tasks: S.videoTasks, title: 'Earn by watching videos', btn: 'Open video',
        desc: 'Open the video, watch for the full time, then claim.' }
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
      else if (kind === 'video') { done = todayThis >= effectiveLimit(Math.max(1, t.dailyLimit || 1)); doneText = 'Daily limit reached'; }
      var run = taskRuns[t.id];
      var btn;
      if (done) btn = '<span class="badge green">' + doneText + '</span>';
      else if (run) btn = '<button class="btn gold small-btn" data-action="task-claim" data-kind="' + kind + '" data-id="' + t.id + '" id="claim-' + t.id + '" disabled>Please wait…</button>';
      else btn = '<button class="btn small-btn" data-action="task-start" data-kind="' + kind + '" data-id="' + t.id + '">' + conf.btn + '</button>';
      var meta = (t.platform ? esc(t.platform) + ' • ' : '') + t.seconds + ' second wait • Reward <b>' + money(t.reward) + '</b>' +
        (kind === 'social' ? (t.repeatMode === 'once' ? ' • Once only' : ' • Daily') : '') +
        (kind === 'video' ? ' • ' + effectiveLimit(Math.max(1, t.dailyLimit || 1)) + ' per day (' + todayThis + ' done)' : '');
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
    var cardInner;
    if (scratchBusy) {
      cardInner = '<div class="scratch-card scratching"><span>Scratching…</span></div>';
    } else if (scratchResult) {
      cardInner = '<div class="scratch-card revealed"><span class="scratch-prize">' +
        (scratchResult.prize > 0 ? money(scratchResult.prize) : 'Tk 0') + '</span>' +
        '<span class="small muted">' + (scratchResult.prize > 0 ? 'Added to your balance' : 'No prize this time') + '</span></div>';
    } else {
      cardInner = '<div class="scratch-card"><span>BD INCOME</span><span class="small">Scratch the card to reveal your prize</span></div>';
    }
    return '<div class="card center task-card-head"><img class="task-logo-badge" src="logo-192.png" alt=""><h2>Scratch card</h2>' +
      '<p class="muted">Every day ' + limit + ' cards. You have <b>' + left + ' left</b> today. Top prize ' + money(5) + '.</p>' +
      cardInner +
      '<button class="btn gold" data-action="scratch" ' + (left <= 0 || scratchBusy ? 'disabled' : '') + '>' +
      (scratchBusy ? 'Scratching…' : left <= 0 ? 'No cards left today' : scratchResult ? 'Scratch another card' : 'Scratch card') + '</button>' +
      (left <= 0 ? '<p class="small muted mt">Tomorrow you will get ' + limit + ' cards again.</p>' : '') +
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
              '<input type="file" name="proofImage" accept="image/*"></label>') +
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
      var angle = i * 45;
      return '<span class="wheel-label" style="transform:rotate(' + angle + 'deg) translate(58px,-50%) rotate(90deg)">' +
        (seg.prize === 0 ? '0' : '৳' + seg.prize) + '</span>';
    }).join('');
    return '<div class="card center task-card-head"><img class="task-logo-badge" src="logo-192.png" alt=""><h2>Spin</h2>' +
      '<p class="muted">Every day ' + spinLimit + ' free spins. You have <b>' + left + ' left</b> today. Top prize ' + money(10) + '.</p>' +
      '<div class="wheel-wrap"><div class="wheel-pointer"></div>' +
      '<div id="wheel" style="background:' + gradient + ';transform:rotate(' + spinRotation + 'deg)">' + labels + '</div>' +
      '<div class="wheel-center">BD<br>INCOME</div></div>' +
      (spinResult ? '<div class="success-box">' + esc(spinResult) + '</div>' : '') +
      '<button class="btn gold" data-action="spin" ' + (left <= 0 || spinBusy ? 'disabled' : '') + '>' +
      (spinBusy ? 'Spinning…' : left <= 0 ? 'No spins left today' : 'Spin now') + '</button>' +
      (left <= 0 ? '<p class="small muted mt">Tomorrow you will get ' + spinLimit + ' spins again.</p>' : '') +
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
        (mysteryResult.prize > 0 ? money(mysteryResult.prize) : 'Tk 0') + '</span>' +
        '<span class="small muted">' + (mysteryResult.prize > 0 ? 'Added to your balance' : 'No prize this time') + '</span></div>';
    } else {
      boxInner = '<div class="mystery-box"><span class="mystery-q">?</span>' +
        '<span class="small">Nobody knows what is inside the box!</span></div>';
    }
    return '<div class="card center task-card-head"><img class="task-logo-badge" src="logo-192.png" alt=""><h2>Mystery box</h2>' +
      '<p class="muted">Every day ' + limit + ' free boxes. You have <b>' + left + ' left</b> today. ' +
      'The prize can be Tk 0–' + money(maxPrize) + '.</p>' +
      boxInner +
      '<button class="btn gold" data-action="mystery" ' + (left <= 0 || mysteryBusy ? 'disabled' : '') + '>' +
      (mysteryBusy ? 'Opening…' : left <= 0 ? 'No boxes left today' : mysteryResult ? 'Open another box' : 'Open box') + '</button>' +
      (left <= 0 ? '<p class="small muted mt">Tomorrow you will get ' + limit + ' boxes again.</p>' : '') +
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
      money(reward) + '</b>. A mistake also uses up one chance. You have <b>' + left + ' rounds left</b> today.</p>';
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
        '<div class="memory-sequence input">' + slots + '</div>' +
        '<div class="memory-pad">' + pad +
        '<button type="button" class="memory-key plain" data-action="memory-clear">Clear</button>' +
        '<button type="button" class="memory-key plain" data-action="memory-back">←</button>' +
        '</div></div>';
    }
    return head + (left > 0
      ? '<button class="btn" data-action="memory-start">Start game</button>'
      : '<p class="badge gold">Today\'s memory game is finished — come back tomorrow</p>') + '</div>';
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
      'Up to ' + h.limit + ' times a day — you have claimed ' + h.claimedToday + ' today, with <b>' + left + ' left</b>.</p>' +
      body + '</div>';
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
      'You can keep at most 3 tickets open at once (currently ' + open + ' open).</p>' +
      '<form data-form="ticket-create">' +
      '<label class="field">Subject<input type="text" name="subject" required minlength="3" maxlength="120" ' +
      'placeholder="e.g. I did not receive my withdraw payment"></label>' +
      '<label class="field">Write the details<textarea name="message" required minlength="5" maxlength="1000" rows="4" ' +
      'placeholder="Describe the problem in detail"></textarea></label>' +
      '<button class="btn" type="submit">Send ticket</button></form></div>';
    html += '<div class="card"><h3>My tickets (' + tickets.length + ')</h3>' +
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

  /* ---------------- wallet / refer / profile ---------------- */
  function walletView() {
    var s = S.settings, u = S.user;
    var html = '<h2 style="margin:2px 2px 12px">Wallet</h2>' +
      '<div class="card wallet-card"><div class="label">Current balance</div>' +
      '<div class="amount">' + money(u.balance) + '</div>' +
      '<div class="wallet-stats"><div><div class="n">' + money(u.totalEarned) + '</div><div class="t">Total earned</div></div>' +
      '<div><div class="n">' + money(u.totalWithdrawn) + '</div><div class="t">Total withdrawn</div></div></div></div>';
    var wdMin = S.minWithdrawForUser == null ? s.minWithdraw : S.minWithdrawForUser;
    html += '<div class="card"><h3>Withdraw money</h3>' +
      '<p class="muted small">You can withdraw at least <b>' + money(wdMin) + '</b>. ' +
      'When you send a request, the money will be held from your balance; ' +
      'the admin will check and send the payment. If it is rejected, the money will return to your balance.</p>' +
      '<form data-form="withdraw"><div class="form-grid">' +
      '<label class="field">Method<select name="method" id="wdMethod"><option value="bKash">bKash</option>' +
      '<option value="Nagad">Nagad</option><option value="recharge">Mobile recharge</option></select></label>' +
      '<label class="field" id="wdOperatorWrap" hidden>Operator<select name="operator" id="wdOperator">' +
      C.RECHARGE_OPERATORS.map(function (op) { return '<option value="' + op + '">' + op + '</option>'; }).join('') +
      '</select></label>' +
      '<label class="field">Number<input type="tel" name="number" required maxlength="11" placeholder="01XXXXXXXXX"></label>' +
      '<label class="field">Amount (Tk)<input type="number" name="amount" id="wdAmount" required min="' + wdMin + '" step="any" placeholder="' + wdMin + '"></label>' +
      '</div><button class="btn" type="submit">Send withdraw request</button></form></div>';
    if (S.withdraws.length) {
      html += '<div class="card"><h3>Withdraw history</h3>' + S.withdraws.map(function (w) {
        var badge = w.status === 'paid' ? '<span class="badge green">Paid</span>'
          : w.status === 'rejected' ? '<span class="badge red">Rejected</span>'
          : '<span class="badge gold">Pending</span>';
        return '<div class="list-row"><div class="grow"><div class="title">' +
          esc(w.method === 'recharge' ? 'Mobile recharge (' + (w.operator || '') + ')' : w.method) +
          ' • ' + esc(w.number) + '</div>' +
          '<div class="small muted">' + fmtDate(w.createdAt) + (w.note ? ' • ' + esc(w.note) : '') + '</div></div>' +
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
      '<div class="card center"><p class="muted" style="margin-top:0">When a friend opens an account with your code, joins Telegram<br>' +
      'and finishes their first earning task, <b style="font-size:20px;color:var(--green-dark)">' + money(s.referralBonus) + '</b><br>' +
      'will be added to your balance. Until then, the bonus stays pending.</p>' +
      '<div class="refer-code">' + esc(S.user.referralCode) + '</div>' +
      '<p><button class="btn plain small-btn" data-action="copy" data-text="' + esc(S.user.referralCode) + '">' + ICONS.copy + ' Copy code</button></p>' +
      '<div class="copy-row"><input type="text" readonly value="' + esc(referLink()) + '" id="referLinkInput">' +
      '<button class="btn" data-action="copy" data-text="' + esc(referLink()) + '">Copy link</button></div>' +
      '<p class="small muted">Send the link to your friends — if they open an account from the link, the code will be filled in automatically.</p>' +
      '<hr class="sep"><p style="margin:0">On top of that, you will earn <b>' +
      (s.referralCommissionPercent == null ? 5 : s.referralCommissionPercent) +
      '% commission</b> on every earning of a friend you referred.<br>Total commission earned so far <b>' +
      money(S.commissionTotal || 0) + '</b>.</p>' +
      '<p class="small muted" style="margin:8px 0 0">And from the people your referred friends refer, ' +
      'you will also earn <b>' + (s.referralCommission2Percent == null ? 2 : s.referralCommission2Percent) +
      '% level 2 commission</b> on their earnings too. Level 2 commission earned so far <b>' +
      money(S.commission2Total || 0) + '</b>.</p></div>';
    html += '<div class="card"><h3>Your referrals (' + S.referrals.length + ' people • earned ' + money(totalRefEarn) +
      (pending.length ? ' • pending ' + money(pendingAmount) : '') + ')</h3>' +
      (S.referrals.length ? S.referrals.map(function (r) {
        var isPending = r.status === 'pending';
        return '<div class="list-row"><div class="grow"><div class="title">' + esc(r.referredName || 'New user') + '</div>' +
          '<div class="small muted">' + fmtDate(r.createdAt) +
          (isPending ? ' • Waiting for Telegram join and first earning' : '') +
          (r.commissionEarned ? ' • Commission earned ' + money(r.commissionEarned) : '') + '</div></div>' +
          (isPending
            ? '<span class="badge gold">Pending ' + money(r.amount) + '</span>'
            : '<span class="amount-plus">+' + money(r.amount).replace('৳ ', '৳') + '</span>') + '</div>';
      }).join('') : '<div class="empty"><div class="big">No one has joined with your code yet</div>Share your link to get your first referral bonus.</div>') +
      '</div>';
    return html;
  }

  function profileView() {
    var u = S.user;
    return '<h2 style="margin:2px 2px 12px">Profile</h2><div class="card">' +
      '<div class="row"><img src="logo-192.png" alt="" style="width:58px;height:58px;border-radius:14px">' +
      '<div class="grow"><div style="font-weight:700;font-size:19px">' + esc(u.name) + '</div>' +
      '<div class="small muted">' + esc(u.email) + ' • ' + esc(u.phone) + '</div>' +
      '<div class="small muted">Joined ' + fmtDate(u.createdAt) + '</div></div></div></div>' +
      '<div class="card">' +
      '<div class="list-row"><div class="grow"><div class="title">Balance</div></div><b>' + money(u.balance) + '</b></div>' +
      '<div class="list-row"><div class="grow"><div class="title">Your level</div>' +
        '<div class="small muted">Your level rises as your referrals and total earnings grow, with a bonus of ' + money(S.settings.levelBonus || 10) + ' per level</div></div>' +
        levelBadge(u) + '</div>' +
      '<div class="list-row"><div class="grow"><div class="title">Your plan</div>' +
        '<div class="small muted">' + (currentPlan()
          ? planName(currentPlan().plan) + ' — valid until ' + fmtDate(currentPlan().expiresAt)
          : 'Get an extra bonus on every earning with a plan') + '</div></div>' +
        (currentPlan() ? planBadge() + ' ' : '') +
        '<button class="btn gold small-btn" data-action="go" data-view="plans">' + ICONS.crown + ' Plans</button></div>' +
      '<div class="list-row"><div class="grow"><div class="title">Referral code</div></div><b>' + esc(u.referralCode) + '</b></div>' +
      '<div class="list-row"><div class="grow"><div class="title">Telegram join</div></div>' +
        (u.telegramJoined ? '<span class="badge green">Joined</span>' : '<span class="badge red">Not joined</span>') + '</div>' +
      '<div class="list-row"><div class="grow"><div class="title">Dark mode</div>' +
        '<div class="small muted">A dark theme that is easy on the eyes</div></div>' +
        '<button class="btn plain small-btn" data-action="theme-toggle">' +
        (currentTheme() === 'dark' ? ICONS.sun + ' Light mode' : ICONS.moon + ' Dark mode') + '</button></div>' +
      '<div class="list-row"><div class="grow"><div class="title">Support ticket</div>' +
        '<div class="small muted">Report a problem and the admin will reply</div></div>' +
        '<button class="btn plain small-btn" data-action="go" data-view="support">' +
        ICONS.support + ' Open ticket</button></div>' +
      '<div class="list-row"><div class="grow"><div class="title">Telegram channel</div>' +
        '<div class="small muted">Join the channel for updates and payment news</div></div>' +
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
      ['promo', 'Promo Codes'], ['contest', 'Quiz Contest'],
      ['luckydraw', 'Lucky Draw'], ['tickets', 'Support Tickets'],
      ['plans', 'Plan Orders'],
      ['notifications', 'Notifications'], ['reports', 'Reports'],
      ['settings', 'Settings'], ['ledger', 'Ledger and Backup']];
    var html = '<div class="admin-head"><img src="logo-192.png" alt="">' +
      '<div class="grow"><h1>Admin panel</h1><div class="small muted">' +
      (SUPABASE_MODE ? 'Supabase database connected — all user data is here.'
        : 'Local preview mode — data is only in this browser. To go live for everyone, add Supabase following the README.') +
      '</div></div>' +
      (SUPABASE_MODE ? '' : '<button class="btn plain small-btn" data-action="admin-logout">Leave panel</button>') +
      '</div>';
    html += '<div class="chips">' + tabs.map(function (t) {
      var badge = '';
      if (t[0] === 'withdraws' && S.admin.stats.pendingWithdraws) badge = ' (' + S.admin.stats.pendingWithdraws + ')';
      if (t[0] === 'proof' && S.admin.stats.pendingProofs) badge = ' (' + S.admin.stats.pendingProofs + ')';
      if (t[0] === 'tickets' && S.admin.stats.openTickets) badge = ' (' + S.admin.stats.openTickets + ')';
      if (t[0] === 'plans' && S.admin.stats.pendingPlanOrders) badge = ' (' + S.admin.stats.pendingPlanOrders + ')';
      return '<button class="chip' + (adminTab === t[0] ? ' active' : '') + '" data-action="admin-tab" data-tab="' + t[0] + '">' + t[1] + badge + '</button>';
    }).join('') + '</div>';
    if (adminTab === 'dashboard') html += adminDashboard();
    else if (adminTab === 'withdraws') html += adminWithdraws();
    else if (adminTab === 'users') html += adminUsers();
    else if (adminTab === 'quiz') html += adminQuiz();
    else if (adminTab === 'ad') html += adminTasks('ad');
    else if (adminTab === 'youtube') html += adminTasks('youtube');
    else if (adminTab === 'social') html += adminExtraTasks('social');
    else if (adminTab === 'video') html += adminExtraTasks('video');
    else if (adminTab === 'proof') html += adminProof();
    else if (adminTab === 'promo') html += adminPromo();
    else if (adminTab === 'contest') html += adminContest();
    else if (adminTab === 'luckydraw') html += adminLuckyDraw();
    else if (adminTab === 'tickets') html += adminTickets();
    else if (adminTab === 'plans') html += adminPlans();
    else if (adminTab === 'notifications') html += adminNotifications();
    else if (adminTab === 'reports') html += adminReports();
    else if (adminTab === 'settings') html += adminSettings();
    else if (adminTab === 'ledger') html += adminLedger();
    return html;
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
      (w.note ? ' • ' + esc(w.note) : '') + '</div></div>' + badge + actions + '</div>';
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
        esc(o.userName || '') + ' — ' + planName(o.plan) + ' plan, ' + money(o.amount) + '</div>' +
        '<div class="small muted">Sent from: ' + esc(o.senderNumber) + ' • TrxID: <b>' + esc(o.trxId) +
        '</b> • ' + fmtDate(o.createdAt) + '</div></div>' + badge + actions + '</div>';
    }
    return '<div class="card"><h3>Plan orders (' + pending.length + ' pending)</h3>' +
      '<p class="muted small">First check your own ' + esc(S.settings.planPaymentMethod || 'bKash') +
      ' app to match the TrxID and confirm the money arrived, then approve — the plan will start immediately.</p>' +
      (orders.length ? orders.map(row).join('')
        : '<div class="empty"><div class="big">No plan orders</div></div>') + '</div>';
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
          '<div class="form-grid"><label class="field">Amount (Tk)<input type="number" name="amount" required step="any" placeholder="50"></label>' +
          '<label class="field">Reason<input type="text" name="reason" placeholder="e.g. Festival bonus"></label></div>' +
          '<div class="row"><button class="btn small-btn" type="submit">Update balance</button>' +
          '<button class="btn plain small-btn" type="button" data-action="adjust-cancel">Cancel</button></div></form>';
      }
    }
    html += '<div class="table-scroll mt"><table class="admin-table"><thead><tr>' +
      '<th>Name</th><th>Contact</th><th>Balance</th><th>Total earned</th><th>Referral code</th><th>Plan</th><th>Status</th><th>Action</th>' +
      '</tr></thead><tbody>' +
      users.map(function (u) {
        return '<tr><td><b>' + esc(u.name) + '</b><br><span class="small muted">' + fmtDate(u.createdAt) + '</span></td>' +
          '<td>' + esc(u.phone) + '<br><span class="small muted">' + esc(u.email) + '</span></td>' +
          '<td><b>' + money(u.balance) + '</b></td><td>' + money(u.totalEarned) + '</td>' +
          '<td>' + esc(u.referralCode) + '</td>' +
          '<td>' + (u.plan && u.plan !== 'free' && u.planExpiresAt && new Date(u.planExpiresAt) > new Date()
            ? '<span class="badge gold">' + planName(u.plan) + '</span><br><span class="small muted">' +
              fmtDate(u.planExpiresAt) + '</span>'
            : '<span class="badge">Free</span>') +
          '<div class="row" style="margin-top:6px"><select id="planSet-' + u.id + '">' +
          '<option value="free">Free</option>' +
          PLAN_DEFS.map(function (d) {
            return '<option value="' + d.id + '"' + (u.plan === d.id ? ' selected' : '') + '>' + d.name + '</option>';
          }).join('') + '</select>' +
          '<button class="btn plain small-btn" data-action="plan-set" data-id="' + u.id + '">Set</button></div></td>' +
          '<td>' + (u.banned ? '<span class="badge red">Banned</span>' : '<span class="badge green">Active</span>') +
          (u.telegramJoined ? '' : '<br><span class="badge gold">Telegram pending</span>') +
          (u.sameNetwork ? '<br><span class="badge red">Same network</span>' : '') + '</td>' +
          '<td><div class="row">' +
          '<button class="btn plain small-btn" data-action="adjust-open" data-id="' + u.id + '">Balance</button>' +
          '<button class="btn ' + (u.banned ? 'plain' : 'danger') + ' small-btn" data-action="ban-toggle" data-id="' + u.id + '" data-banned="' + (u.banned ? '1' : '0') + '">' +
          (u.banned ? 'Unban' : 'Ban') + '</button></div></td></tr>';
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
      '<label class="field">Reward (Tk)<input type="number" name="reward" required min="0.5" step="any" value="' + (editing ? editing.reward : (isAd ? 1 : 5)) + '"></label>' +
      '<label class="field">Status<select name="active"><option value="1"' + (!editing || editing.active ? ' selected' : '') + '>On</option>' +
      '<option value="0"' + (editing && !editing.active ? ' selected' : '') + '>Off</option></select></label></div>' +
      '<div class="row"><button class="btn small-btn" type="submit">' + (editing ? 'Save' : 'Add task') + '</button>' +
      (editing ? '<button class="btn plain small-btn" type="button" data-action="task-edit-cancel">Cancel</button>' : '') +
      '</div></form></div>';
    html += '<div class="card"><h3>All tasks (' + tasks.length + ')</h3>' +
      (tasks.length ? tasks.map(function (t) {
        return '<div class="list-row"><div class="grow"><div class="title">' + esc(t.title) + '</div>' +
          '<div class="small muted">' + esc(t.url) + '<br>' + t.seconds + ' seconds • ' + money(t.reward) + (t.active ? '' : ' • Off') + '</div></div>' +
          '<div class="row"><button class="btn plain small-btn" data-action="task-edit" data-kind="' + kind + '" data-id="' + t.id + '">Edit</button>' +
          '<button class="btn danger small-btn" data-action="task-delete" data-kind="' + kind + '" data-id="' + t.id + '">Delete</button></div></div>';
      }).join('') : '<div class="empty"><div class="big">No tasks yet</div>Add the first task using the form above.</div>') + '</div>';
    return html;
  }
  function adminExtraTasks(kind) {
    var isSocial = kind === 'social';
    var tasks = isSocial ? (S.admin.socialTasks || []) : (S.admin.videoTasks || []);
    var editing = editingTask && editingTask.kind === kind
      ? tasks.find(function (t) { return t.id === editingTask.id; }) : null;
    var html = '<div class="card"><h3>' + (editing ? 'Edit task' : (isSocial ? 'New social task' : 'New video task')) + '</h3>' +
      '<p class="muted small">' + (isSocial
        ? 'Facebook page follow, Telegram group join, website visit — enter any link.'
        : 'Enter the video link. The user will watch for the set time and claim the reward.') + '</p>' +
      '<form data-form="extra-task"><input type="hidden" name="kind" value="' + kind + '">' +
      '<input type="hidden" name="id" value="' + (editing ? editing.id : '') + '">' +
      (isSocial ? '<label class="field">Platform<input type="text" name="platform" value="' +
        esc(editing ? editing.platform : '') + '" placeholder="e.g. Facebook / Telegram / Website"></label>' : '') +
      '<label class="field">Title<input type="text" name="title" required value="' + esc(editing ? editing.title : '') + '"></label>' +
      '<label class="field">Link<input type="url" name="url" required value="' + esc(editing ? editing.url : '') + '" placeholder="https://..."></label>' +
      '<div class="form-grid">' +
      '<label class="field">Wait time (seconds)<input type="number" name="seconds" required min="3" max="600" value="' + (editing ? editing.seconds : 20) + '"></label>' +
      '<label class="field">Reward (Tk)<input type="number" name="reward" required min="0.5" step="any" value="' + (editing ? editing.reward : 2) + '"></label>' +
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
          '<div class="small muted">' + esc(t.url) + '<br>' + t.seconds + ' seconds • ' + money(t.reward) +
          (isSocial ? (t.repeatMode === 'once' ? ' • Once only' : ' • Daily') : ' • ' + (t.dailyLimit || 1) + ' per day') +
          (t.active ? '' : ' • Off') + '</div></div>' +
          '<div class="row"><button class="btn plain small-btn" data-action="task-edit" data-kind="' + kind + '" data-id="' + t.id + '">Edit</button>' +
          '<button class="btn danger small-btn" data-action="extra-task-delete" data-kind="' + kind + '" data-id="' + t.id + '">Delete</button></div></div>';
      }).join('') : '<div class="empty"><div class="big">No tasks yet</div>Add the first task using the form above.</div>') + '</div>';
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
      '<label class="field">Bonus (Tk)<input type="number" name="amount" required min="0.5" step="any" value="' + (editing ? editing.amount : 5) + '"></label>' +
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
        return '<div class="list-row"><div class="grow"><div class="title">' + esc(p.code) + ' — ' + money(p.amount) + '</div>' +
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
      '<label class="field">Reward (Tk)<input type="number" name="reward" required min="0.5" step="any" value="' + (editing ? editing.reward : 10) + '"></label>' +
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
          (s.proofImage ? '<div><img src="' + s.proofImage + '" alt="Proof screenshot" class="proof-img"></div>' : '') +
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
          '<b>' + r.points + ' points</b></div>';
      }).join('') : '<p class="muted">No one answered correctly.</p>';
    }
    var html = '<div class="card"><h3>Weekly quiz contest</h3>' +
      '<p class="muted small">Mon–Sun (Dhaka time), correct answer = 1 point. On equal points, the user who got there first ranks higher. ' +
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
          ' • ' + a.points + ' points • ' + fmtDate(a.createdAt) + '</div></div>' +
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
        return '<div class="list-row"><div class="grow"><div class="title">' +
          esc(d.userName || '') + '</div><div class="small muted">Week ' +
          esc(d.weekStart) + ' • ' + d.tickets + '/' + d.totalTickets + ' tickets • ' +
          fmtDate(d.createdAt) + '</div></div><b>' + money(d.amount) + '</b></div>';
      }).join('') + '</div>';
    }
    return html;
  }
  function adminNotifications() {
    var list = S.admin.notifications || [];
    return '<div class="card"><h3>Send a notification to all users</h3>' +
      '<p class="muted small">This update will appear under the bell icon in every user app.</p>' +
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
    var W = 640, H = 220, pad = 34, groupW = (W - pad * 2) / Math.max(1, rows.length);
    var barW = Math.min(16, groupW / 4);
    var series = [
      ['newUsers', '#1F9D74', 'New users'],
      ['earned', '#C9A227', 'Rewards paid (Tk)'],
      ['withdrawn', '#B03A2E', 'Payments (Tk)']
    ];
    var svg = '<svg viewBox="0 0 ' + W + ' ' + H + '" class="report-chart" role="img" aria-label="Report chart for the last 7 days">';
    svg += '<line x1="' + pad + '" y1="' + (H - 28) + '" x2="' + (W - pad) + '" y2="' + (H - 28) + '" style="stroke:var(--line)"/>';
    rows.forEach(function (r, i) {
      var gx = pad + i * groupW + groupW / 2;
      series.forEach(function (s, j) {
        var v = Number(r[s[0]]) || 0;
        var h = Math.round((v / maxVal) * (H - 70));
        var x = gx + (j - 1) * (barW + 3) - barW / 2;
        svg += '<rect x="' + x + '" y="' + (H - 28 - h) + '" width="' + barW + '" height="' + h +
          '" rx="3" fill="' + s[1] + '"><title>' + r.date + ' • ' + s[2] + ': ' + v + '</title></rect>';
      });
      svg += '<text x="' + gx + '" y="' + (H - 10) + '" text-anchor="middle" font-size="11" style="fill:var(--muted)">' +
        esc(String(r.date).slice(5)) + '</text>';
    });
    svg += '</svg>';
    var legend = series.map(function (s) {
      return '<span class="legend-item"><span class="legend-dot" style="background:' + s[1] + '"></span>' + s[2] + '</span>';
    }).join('');
    return '<div class="card"><h3>Report for the last 7 days</h3>' + svg +
      '<div class="legend">' + legend + '</div>' +
      '<div class="table-scroll mt"><table class="admin-table"><thead><tr>' +
      '<th>Date</th><th>New users</th><th>Rewards paid</th><th>Payments</th></tr></thead><tbody>' +
      rows.map(function (r) {
        return '<tr><td>' + esc(r.date) + '</td><td>' + r.newUsers + '</td><td>' +
          money(r.earned) + '</td><td>' + money(r.withdrawn) + '</td></tr>';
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
    function numField(name, label, val, step) {
      return '<label class="field">' + label + '<input type="number" name="' + name + '" value="' + val +
        '" min="0" step="' + (step || 'any') + '" required></label>';
    }
    return '<div class="card"><h3>App settings</h3>' +
      '<p class="muted small">Daily task limits and the daily earning cap below are the Free-plan (base) values — plan users get more: Plus x1.5, Pro x2, Premium x2.5, Ultra x3 (rounded up). Quiz has its own per-plan limits.</p>' +
      '<form data-form="settings"><div class="form-grid">' +
      numField('referralBonus', 'Referral bonus (Tk)', s.referralBonus) +
      numField('firstWithdrawMin', 'First withdraw minimum (Tk)', s.firstWithdrawMin == null ? 20 : s.firstWithdrawMin) +
      numField('minWithdraw', 'Minimum withdraw (Tk)', s.minWithdraw) +
      numField('quizReward', 'Quiz per correct answer (Tk)', s.quizReward) +
      numField('quizDailyLimit', 'Max quiz questions per day (legacy)', s.quizDailyLimit, '1') +
      numField('quizDailyFree', 'Daily quizzes — Free plan', s.quizDailyFree == null ? 10 : s.quizDailyFree, '1') +
      numField('quizDailyPlus', 'Daily quizzes — Plus plan', s.quizDailyPlus == null ? 15 : s.quizDailyPlus, '1') +
      numField('quizDailyPro', 'Daily quizzes — Pro plan', s.quizDailyPro == null ? 20 : s.quizDailyPro, '1') +
      numField('quizDailyPremium', 'Daily quizzes — Premium plan', s.quizDailyPremium == null ? 25 : s.quizDailyPremium, '1') +
      numField('quizDailyUltra', 'Daily quizzes — Ultra plan', s.quizDailyUltra == null ? 30 : s.quizDailyUltra, '1') +
      (s.quizRewardMedium != null
        ? numField('quizRewardMedium', 'Quiz Medium reward (Tk)', s.quizRewardMedium) : '') +
      (s.quizRewardHard != null
        ? numField('quizRewardHard', 'Quiz Hard reward (Tk)', s.quizRewardHard) : '') +
      numField('adDailyLimit', 'Max ads per day', s.adDailyLimit, '1') +
      numField('spinDailyLimit', 'Max spins per day', s.spinDailyLimit, '1') +
      numField('checkinReward', 'Daily check-in (Tk)', s.checkinReward) +
      numField('checkinStreakBonus', '7-day check-in streak bonus (Tk)', s.checkinStreakBonus) +
      numField('missionBonus', 'Daily mission bonus (Tk)', s.missionBonus) +
      numField('missionQuizTarget', 'Mission quiz target', s.missionQuizTarget, '1') +
      numField('missionSpinTarget', 'Mission spin target', s.missionSpinTarget, '1') +
      numField('scratchDailyLimit', 'Scratch cards per day', s.scratchDailyLimit, '1') +
      numField('levelBonus', 'Bonus per level (Tk)', s.levelBonus) +
      numField('referralCommissionPercent', 'Referral commission (%) — max 50', s.referralCommissionPercent) +
      numField('contestPrize1', 'Quiz contest 1st prize (Tk)', s.contestPrize1) +
      numField('contestPrize2', 'Quiz contest 2nd prize (Tk)', s.contestPrize2) +
      numField('contestPrize3', 'Quiz contest 3rd prize (Tk)', s.contestPrize3) +
      numField('referralCommission2Percent', 'Level 2 referral commission (%) — max 20', s.referralCommission2Percent == null ? 2 : s.referralCommission2Percent) +
      numField('luckyDrawPrize', 'Lucky draw prize (Tk)', s.luckyDrawPrize == null ? 200 : s.luckyDrawPrize) +
      numField('mysteryDailyLimit', 'Mystery boxes per day', s.mysteryDailyLimit == null ? 1 : s.mysteryDailyLimit, '1') +
      numField('mysteryMaxPrize', 'Mystery box top prize (Tk)', s.mysteryMaxPrize == null ? 10 : s.mysteryMaxPrize) +
      numField('mathReward', 'Math task reward (Tk)', s.mathReward == null ? 0.5 : s.mathReward) +
      numField('mathDailyLimit', 'Math tasks per day', s.mathDailyLimit == null ? 10 : s.mathDailyLimit, '1') +
      numField('hourlyBonus', 'Hourly bonus (Tk)', s.hourlyBonus == null ? 0.5 : s.hourlyBonus) +
      numField('hourlyDailyLimit', 'Max hourly bonuses per day', s.hourlyDailyLimit == null ? 8 : s.hourlyDailyLimit, '1') +
      numField('memoryReward', 'Memory game reward (Tk)', s.memoryReward == null ? 1 : s.memoryReward) +
      numField('memoryDailyLimit', 'Memory games per day', s.memoryDailyLimit == null ? 3 : s.memoryDailyLimit, '1') +
      numField('campaignBonusPercent', 'Campaign extra bonus (%) — max 100', s.campaignBonusPercent == null ? 10 : s.campaignBonusPercent) +
      numField('planPlusPrice', 'Plus plan price (Tk)', s.planPlusPrice == null ? 99 : s.planPlusPrice) +
      numField('planPlusBonusPercent', 'Plus plan bonus (%)', s.planPlusBonusPercent == null ? 10 : s.planPlusBonusPercent) +
      numField('planProPrice', 'Pro plan price (Tk)', s.planProPrice == null ? 199 : s.planProPrice) +
      numField('planProBonusPercent', 'Pro plan bonus (%)', s.planProBonusPercent == null ? 25 : s.planProBonusPercent) +
      numField('planPremiumPrice', 'Premium plan price (Tk)', s.planPremiumPrice == null ? 399 : s.planPremiumPrice) +
      numField('planPremiumBonusPercent', 'Premium plan bonus (%)', s.planPremiumBonusPercent == null ? 50 : s.planPremiumBonusPercent) +
      numField('planUltraPrice', 'Ultra plan price (Tk)', s.planUltraPrice == null ? 799 : s.planUltraPrice) +
      numField('planUltraBonusPercent', 'Ultra plan bonus (%)', s.planUltraBonusPercent == null ? 100 : s.planUltraBonusPercent) +
      numField('planDurationDays', 'Plan duration (days)', s.planDurationDays == null ? 30 : s.planDurationDays, '1') +
      numField('dailyEarningCap', 'Daily earning cap (Tk) — 0 means no cap', s.dailyEarningCap == null ? 100 : s.dailyEarningCap) +
      numField('withdrawMinAccountDays', 'Account age before withdraw (days) — 0 turns off', s.withdrawMinAccountDays == null ? 2 : s.withdrawMinAccountDays, '1') +
      numField('withdrawMinReferrals', 'Minimum successful referrals to withdraw — 0 turns off', s.withdrawMinReferrals == null ? 0 : s.withdrawMinReferrals, '1') +
      numField('withdrawCooldownDays', 'Gap between withdraws (days) — 0 turns off', s.withdrawCooldownDays == null ? 7 : s.withdrawCooldownDays, '1') +
      numField('taskCooldownSeconds', 'Gap between tasks (seconds) — 0 turns off', s.taskCooldownSeconds == null ? 10 : s.taskCooldownSeconds, '1') +
      numField('quizWrongLimit', 'Max wrong quiz answers per day — 0 turns off', s.quizWrongLimit == null ? 3 : s.quizWrongLimit, '1') +
      '</div>' +
      '<div class="form-grid">' +
      '<label class="field">Plan payment number <span class="hint">(your bKash/Nagad number — leave blank to keep plan purchases off)</span>' +
      '<input type="tel" name="planPaymentNumber" maxlength="11" value="' + esc(s.planPaymentNumber || '') + '" placeholder="01XXXXXXXXX"></label>' +
      '<label class="field">Plan payment method<select name="planPaymentMethod">' +
      '<option value="bKash"' + (s.planPaymentMethod === 'Nagad' ? '' : ' selected') + '>bKash</option>' +
      '<option value="Nagad"' + (s.planPaymentMethod === 'Nagad' ? ' selected' : '') + '>Nagad</option></select></label></div>' +
      '<div class="form-grid">' +
      '<label class="field">Special campaign<select name="campaignEnabled">' +
      '<option value="0"' + (s.campaignEnabled ? '' : ' selected') + '>Off</option>' +
      '<option value="1"' + (s.campaignEnabled ? ' selected' : '') + '>On</option></select></label>' +
      '<label class="field">Campaign name<input type="text" name="campaignTitle" maxlength="120" value="' +
      esc(s.campaignTitle || '') + '" placeholder="e.g. Eid special campaign"></label></div>' +
      '<label class="field">Campaign text <span class="hint">(shown in a banner on the home page)</span>' +
      '<textarea name="campaignText" rows="2" maxlength="500" placeholder="e.g. Extra bonus on every earning for Eid!">' +
      esc(s.campaignText || '') + '</textarea></label>' +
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
      '<button class="btn" type="submit">Save settings</button></form>' +
      '<p class="small muted mt">Database mode: <b>' + (SUPABASE_MODE ? 'Supabase connected' : 'Local preview') + '</b>' +
      (SUPABASE_MODE ? '' : ' — to go live for everyone, put the Supabase URL and anon key in config.js (see README-BN.md).') + '</p></div>';
  }
  function adminLedger() {
    var html = '<div class="card"><h3>Recent ledger</h3><div class="table-scroll">' +
      '<table class="admin-table"><thead><tr><th>User</th><th>Type</th><th>Amount</th><th>Note</th><th>Time</th></tr></thead><tbody>' +
      S.admin.ledger.map(function (l) {
        return '<tr><td>' + esc(l.userName || '') + '</td><td>' + esc(LEDGER_LABELS[l.type] || l.type) + '</td>' +
          '<td class="' + (l.amount >= 0 ? 'amount-plus' : 'amount-minus') + '">' + (l.amount >= 0 ? '+' : '−') +
          money(Math.abs(l.amount)).replace('৳ ', '৳') + '</td><td>' + esc(l.note || '') + '</td><td>' + fmtDate(l.createdAt) + '</td></tr>';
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
    startCountdownTicker();
  }
  function bindAdminExtras() {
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
    if (!Object.keys(taskRuns).length && !hourlyEl) return;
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
    countdownTimer = setInterval(function () {
      if (!tickHourly()) { clearInterval(countdownTimer); return; }
      var anyLeft = false;
      Object.keys(taskRuns).forEach(function (taskId) {
        var run = taskRuns[taskId];
        var btn = document.getElementById('claim-' + taskId);
        var remain = Math.ceil(run.seconds - (Date.now() - run.startedAt) / 1000);
        if (remain > 0) {
          anyLeft = true;
          if (btn) { btn.disabled = true; btn.textContent = 'Please wait… ' + remain + ' seconds'; }
        } else if (btn) {
          btn.disabled = false; btn.textContent = 'Claim reward';
        }
      });
      if (!anyLeft) clearInterval(countdownTimer);
    }, 500);
  }

  /* ---------------- quiz logic ---------------- */
  function startQuiz() {
    var doneIds = claimsToday('quiz').map(function (c) { return c.refId; });
    var pool = S.quizQuestions.filter(function (q) { return doneIds.indexOf(q.id) === -1; });
    var tierPool = pool.filter(function (q) {
      return (quizNormTier(q.difficulty) || 'easy') === quizTierInfo().tier;
    });
    if (tierPool.length) pool = tierPool;
    // shuffle
    for (var i = pool.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var tmp = pool[i]; pool[i] = pool[j]; pool[j] = tmp;
    }
    var left = quizDailyInfo().left;
    var queue = pool.slice(0, left).map(function (q) { return q.id; });
    if (!queue.length) { toast('All of today\'s questions are finished. Come back tomorrow.'); quizSession = null; render(); return; }
    quizSession = { queue: queue, index: 0, picked: null, correctOption: null,
      lastCorrect: false, lastReward: 0, correctCount: 0, earned: 0 };
    render();
    startQuizClock();
  }
  function startQuizClock() {
    clearInterval(quizTimer);
    if (!quizSession || quizSession.picked !== null || quizSession.index >= quizSession.queue.length) return;
    var remain = 30;
    quizTimer = setInterval(function () {
      remain--;
      var el = document.getElementById('quizClock');
      if (el) el.textContent = remain + ' seconds';
      if (remain <= 0) {
        clearInterval(quizTimer);
        toast('Time is up! You will not get a reward for this question.');
        answerQuiz(-1);
      }
    }, 1000);
  }
  function answerQuiz(option) {
    if (!quizSession || quizSession.picked !== null) return;
    clearInterval(quizTimer);
    var qid = quizSession.queue[quizSession.index];
    var done = function (res) {
      quizSession.picked = option;
      quizSession.correctOption = res.correctOption;
      quizSession.lastCorrect = res.correct;
      quizSession.lastReward = res.reward;
      if (res.correct) { quizSession.correctCount++; quizSession.earned += res.reward; }
      refresh().then(render);
    };
    if (SUPABASE_MODE) {
      sbRpc('bd_answer_quiz', { p_question_id: qid, p_option: option })
        .then(done).catch(function (e) { toast(e.message); });
    } else {
      var res = C.answerQuiz(db, S.user.id, qid, option);
      if (!res.ok) { toast(res.error); quizSession = null; refreshAndRender(); return; }
      saveLocalDb(); done(res);
    }
  }

  /* ---------------- actions ---------------- */
  function copyText(text) {
    function fallback() {
      var ta = document.createElement('textarea');
      ta.value = text; document.body.appendChild(ta); ta.select();
      try { document.execCommand('copy'); toast('Copied.'); }
      catch (e) { toast('Copy failed — please copy the text yourself.'); }
      ta.remove();
    }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () { toast('Copied.'); }, fallback);
    } else fallback();
  }

  function doSpin() {
    if (spinBusy) return;
    spinBusy = true; spinResult = ''; render();
    var apply = function (res) {
      var center = res.segmentIndex * 45;
      var jitter = Math.floor(Math.random() * 25) - 12;
      var targetMod = ((360 - center + jitter) % 360 + 360) % 360;
      var currentMod = ((spinRotation % 360) + 360) % 360;
      var delta = (targetMod - currentMod + 360) % 360;
      spinRotation += 360 * 6 + delta;
      var wheel = document.getElementById('wheel');
      if (wheel) wheel.style.transform = 'rotate(' + spinRotation + 'deg)';
      setTimeout(function () {
        spinBusy = false;
        spinResult = res.prize > 0
          ? 'Congratulations! ' + money(res.prize) + ' has been added to your balance.'
          : 'No prize this time. Try again!';
        refreshAndRender();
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

  function startTask(kind, taskId) {
    var tasks = { ad: S.adTasks, youtube: S.ytTasks, social: S.socialTasks, video: S.videoTasks }[kind] || [];
    var task = tasks.find(function (t) { return t.id === taskId; });
    if (!task) return;
    window.open(task.url, '_blank', 'noopener');
    var begin = function (sessionId) {
      taskRuns[taskId] = { startedAt: Date.now(), seconds: task.seconds, kind: kind, sessionId: sessionId || null };
      render();
      toast('Wait ' + task.seconds + ' seconds, then claim.');
    };
    if (SUPABASE_MODE) {
      sbRpc('bd_start_task', { p_kind: kind, p_task_id: taskId })
        .then(function (res) { begin(res.sessionId); })
        .catch(function (e) { toast(e.message); });
    } else begin(null);
  }
  function claimTask(kind, taskId) {
    var run = taskRuns[taskId];
    if (!run) { toast('Start the task first.'); return; }
    var finish = function (reward) {
      delete taskRuns[taskId];
      toast('Congratulations! ' + money(reward) + ' has been added to your balance.');
      refreshAndRender();
    };
    if (SUPABASE_MODE) {
      sbRpc('bd_claim_task', { p_session_id: run.sessionId })
        .then(function (res) { finish(res.reward); })
        .catch(function (e) { toast(e.message); });
    } else {
      var res = C.claimTimedTask(db, S.user.id, kind, taskId, run.startedAt);
      if (!res.ok) { toast(res.error); return; }
      saveLocalDb(); finish(res.reward);
    }
  }

  function simpleEarn(rpcName, localFn, successMsg) {
    if (SUPABASE_MODE) {
      sbRpc(rpcName, {}).then(function (res) {
        toast(typeof successMsg === 'function' ? successMsg(res) : successMsg);
        refreshAndRender();
      }).catch(function (e) { toast(e.message); refreshAndRender(); });
    } else {
      var res = localFn();
      if (!res.ok) { toast(res.error); refreshAndRender(); return; }
      saveLocalDb();
      toast(typeof successMsg === 'function' ? successMsg(res) : successMsg);
      refreshAndRender();
    }
  }
  function doScratch() {
    if (scratchBusy) return;
    scratchBusy = true; scratchResult = null; render();
    var apply = function (res) {
      setTimeout(function () {
        scratchBusy = false;
        scratchResult = { prize: res.prize };
        toast(res.prize > 0 ? 'Congratulations! ' + money(res.prize) + ' has been added to your balance.'
          : 'No prize this time.');
        refreshAndRender();
      }, 900);
    };
    if (SUPABASE_MODE) {
      sbRpc('bd_scratch', {}).then(apply).catch(function (e) {
        scratchBusy = false; toast(e.message); refreshAndRender();
      });
    } else {
      var res = C.scratch(db, S.user.id);
      if (!res.ok) { scratchBusy = false; toast(res.error); render(); return; }
      saveLocalDb(); buildLocalState(); renderTopbar();
      apply(res);
    }
  }
  function doMystery() {
    if (mysteryBusy) return;
    mysteryBusy = true; mysteryResult = null; render();
    var apply = function (res) {
      setTimeout(function () {
        mysteryBusy = false;
        mysteryResult = { prize: res.prize };
        toast(res.prize > 0 ? 'Congratulations! ' + money(res.prize) + ' has been added to your balance.'
          : 'No prize this time.');
        refreshAndRender();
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
        phase: 'show', entered: '', result: null };
      render();
      memoryTimer = setTimeout(function () {
        if (memorySession && memorySession.phase === 'show') {
          memorySession.phase = 'input';
          render();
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
  function submitMemoryUi() {
    if (!memorySession || memorySession.phase !== 'input') return;
    var entered = memorySession.entered;
    var challengeId = memorySession.challengeId;
    var apply = function (res) {
      memorySession = { phase: 'done', result: res };
      toast(res.correct ? 'Great! ' + money(res.reward) + ' added.' : 'That did not match.');
      refreshAndRender();
    };
    if (SUPABASE_MODE) {
      sbRpc('bd_answer_memory', { p_challenge_id: challengeId, p_answer: entered })
        .then(apply).catch(function (e) { toast(e.message); memorySession = null; refreshAndRender(); });
    } else {
      var res = C.answerMemory(db, S.user.id, challengeId, entered);
      if (!res.ok) { toast(res.error); memorySession = null; refreshAndRender(); return; }
      saveLocalDb(); apply(res);
    }
  }
  function downloadCsv(kind) {
    var rows = [], name = 'bd-income-' + kind + '-' + C.dhakaDate() + '.csv';
    function cell(v) {
      var s = String(v == null ? '' : v);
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
    if (!el) return;
    var action = el.getAttribute('data-action');
    if (action === 'go') {
      ev.preventDefault();
      if (location.hash.indexOf('#admin') === 0) { history.pushState(null, '', location.pathname + location.search); }
      view = el.getAttribute('data-view') || 'home';
      quizSession = null; render(); window.scrollTo(0, 0);
    } else if (action === 'go-earn') {
      view = 'earn'; earnTab = el.getAttribute('data-tab'); render(); window.scrollTo(0, 0);
    } else if (action === 'earn-tab') {
      earnTab = el.getAttribute('data-tab'); quizSession = null; spinResult = '';
      scratchResult = null; mysteryResult = null; mathSession = null;
      clearTimeout(memoryTimer); memorySession = null; render();
    } else if (action === 'theme-toggle') toggleTheme(); else if (action === 'auth-tab') {
      authTab = el.getAttribute('data-tab'); authError = ''; render();
    } else if (action === 'logout') {
      localStorage.removeItem(SESSION_KEY); localStorage.removeItem(SB_SESSION_KEY);
      view = 'home'; quizSession = null; taskRuns = {};
      refreshAndRender();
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
      quizSession.index++; quizSession.picked = null; quizSession.correctOption = null;
      render(); startQuizClock();
    } else if (action === 'quiz-close') { quizSession = null; render(); }
    else if (action === 'task-start') startTask(el.getAttribute('data-kind'), el.getAttribute('data-id'));
    else if (action === 'task-claim') claimTask(el.getAttribute('data-kind'), el.getAttribute('data-id'));
    else if (action === 'spin') doSpin();
    else if (action === 'scratch') doScratch();
    else if (action === 'mystery') doMystery();
    else if (action === 'math-start') startMathUi();
    else if (action === 'memory-start') startMemoryUi();
    else if (action === 'memory-pad') {
      if (memorySession && memorySession.phase === 'input' &&
          memorySession.entered.length < 5) {
        memorySession.entered += el.getAttribute('data-digit');
        if (memorySession.entered.length === 5) submitMemoryUi();
        else render();
      }
    }
    else if (action === 'memory-back') {
      if (memorySession && memorySession.phase === 'input') {
        memorySession.entered = memorySession.entered.slice(0, -1);
        render();
      }
    }
    else if (action === 'memory-clear') {
      if (memorySession && memorySession.phase === 'input') {
        memorySession.entered = '';
        render();
      }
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
          return 'Checked in! ' + res.streak + ' day streak, you received ' + money(res.reward) + '.';
        });
    }
    else if (action === 'mission-claim') {
      simpleEarn('bd_claim_mission', function () { return C.claimMission(db, S.user.id); },
        function (res) { return 'Mission bonus ' + money(res.reward) + ' has been added to your balance.'; });
    }
    else if (action === 'plan-select') {
      selectedPlan = el.getAttribute('data-plan'); render();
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
    else if (action === 'mark-read') {
      if (SUPABASE_MODE) {
        sbRpc('bd_mark_notifications_read', {}).then(function () { refreshAndRender(); })
          .catch(function (e) { toast(e.message); });
      } else { C.markNotificationsRead(db, S.user.id); saveLocalDb(); refreshAndRender(); }
    }
    else if (action === 'contest-award') {
      if (!confirm('Prizes will be given to the top 3 from last week. Are you sure?')) return;
      adminCall('bd_admin_award_contest', { p_week_start: null },
        function () { return C.awardContest(db, null); },
        'Contest prizes awarded.');
    }
    else if (action === 'copy') copyText(el.getAttribute('data-text'));
    else if (action === 'reload') refreshAndRender();
    else if (action === 'admin-tab') { adminTab = el.getAttribute('data-tab'); render(); }
    else if (action === 'admin-logout') { sessionStorage.removeItem('bd_admin'); refreshAndRender(); }
    else if (action === 'adjust-open') { adminAdjustUserId = el.getAttribute('data-id'); render(); }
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
      if (!confirm(banned ? 'Ban this user account?' : 'Unban this user account?')) return;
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
    if (SUPABASE_MODE) {
      sbRpc(rpcName, rpcArgs).then(function () { toast(successMsg); refreshAndRender(); })
        .catch(function (e) { toast(e.message); });
    } else {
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
      if (SUPABASE_MODE) {
        localStorage.setItem(PENDING_KEY, JSON.stringify(input));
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
      } else {
        sha256(input.password).then(function (hash) {
          var res = C.registerUser(db, { name: input.name, phone: input.phone, email: input.email,
            passHash: hash, referralCode: input.referralCode });
          done();
          if (!res.ok) { authError = res.error; render(); return; }
          saveLocalDb();
          localStorage.setItem(SESSION_KEY, res.user.id);
          authError = ''; view = 'home';
          toast('Account created. Welcome!');
          refreshAndRender();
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
    } else if (kind === 'admin-login') {
      sha256(get('password')).then(function (hash) {
        done();
        if (hash === db.settings.adminPasswordHash) {
          sessionStorage.setItem('bd_admin', '1'); authError = ''; refreshAndRender();
        } else { authError = 'Wrong password.'; render(); }
      });
    } else if (kind === 'withdraw') {
      var wInput = { method: get('method'), operator: get('operator'), number: get('number'), amount: Number(get('amount')) };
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
        quizReward: Number(get('quizReward')), quizDailyLimit: Number(get('quizDailyLimit')),
        quizDailyFree: Number(get('quizDailyFree')), quizDailyPlus: Number(get('quizDailyPlus')),
        quizDailyPro: Number(get('quizDailyPro')), quizDailyPremium: Number(get('quizDailyPremium')),
        quizDailyUltra: Number(get('quizDailyUltra')),
        adDailyLimit: Number(get('adDailyLimit')), spinDailyLimit: Number(get('spinDailyLimit')),
        checkinReward: Number(get('checkinReward')), checkinStreakBonus: Number(get('checkinStreakBonus')),
        missionBonus: Number(get('missionBonus')), missionQuizTarget: Number(get('missionQuizTarget')),
        missionSpinTarget: Number(get('missionSpinTarget')), scratchDailyLimit: Number(get('scratchDailyLimit')),
        levelBonus: Number(get('levelBonus')),
        referralCommissionPercent: Number(get('referralCommissionPercent')),
        contestPrize1: Number(get('contestPrize1')), contestPrize2: Number(get('contestPrize2')),
        contestPrize3: Number(get('contestPrize3')),
        firstWithdrawMin: Number(get('firstWithdrawMin')),
        planPlusPrice: Number(get('planPlusPrice')),
        planPlusBonusPercent: Number(get('planPlusBonusPercent')),
        planProPrice: Number(get('planProPrice')),
        planProBonusPercent: Number(get('planProBonusPercent')),
        planPremiumPrice: Number(get('planPremiumPrice')),
        planPremiumBonusPercent: Number(get('planPremiumBonusPercent')),
        planUltraPrice: Number(get('planUltraPrice')),
        planUltraBonusPercent: Number(get('planUltraBonusPercent')),
        planDurationDays: Number(get('planDurationDays')),
        planPaymentNumber: get('planPaymentNumber'),
        planPaymentMethod: get('planPaymentMethod'),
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
        campaignEnabled: get('campaignEnabled') === '1',
        campaignTitle: get('campaignTitle'),
        campaignText: get('campaignText'),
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
    } else if (kind === 'promo') {
      var promoCode = get('code').toUpperCase();
      if (SUPABASE_MODE) {
        sbRpc('bd_redeem_promo', { p_code: promoCode })
          .then(function (res) { done(); toast('Promo bonus ' + money(res.amount) + ' has been added to your balance.'); refreshAndRender(); })
          .catch(function (e) { done(); toast(e.message); });
      } else {
        var pr = C.redeemPromo(db, S.user.id, promoCode); done();
        if (!pr.ok) { toast(pr.error); return; }
        saveLocalDb(); toast('Promo bonus ' + money(pr.amount) + ' has been added to your balance.'); refreshAndRender();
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
      var planInput = { plan: get('plan'), senderNumber: get('senderNumber'), trxId: get('trxId') };
      if (SUPABASE_MODE) {
        sbRpc('bd_request_plan', { p_plan: planInput.plan,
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

  document.addEventListener('change', function (ev) {
    if (ev.target && ev.target.id === 'wdMethod') {
      var wrap = document.getElementById('wdOperatorWrap');
      if (wrap) wrap.hidden = ev.target.value !== 'recharge';
    }
  });

  function completeSupabaseProfile() {
    var pending = null;
    try { pending = JSON.parse(localStorage.getItem(PENDING_KEY) || 'null'); } catch (e) { /* ignore */ }
    var after = function () {
      localStorage.removeItem(PENDING_KEY);
      authError = ''; authNotice = ''; view = 'home';
      return refreshAndRender();
    };
    if (!pending) return after();
    return sbRpc('bd_register_profile', {
      p_name: pending.name, p_phone: pending.phone,
      p_referral_code: pending.referralCode || null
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
  if (new URLSearchParams(location.search).get('ref')) authTab = 'register';
  refresh().then(render).catch(function (err) {
    S = emptyState();
    authError = 'Could not connect to the database: ' + err.message;
    render();
  });
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
    navigator.serviceWorker.register('sw.js').catch(function () { /* PWA is optional */ });
  }
})();
