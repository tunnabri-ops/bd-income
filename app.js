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
      return new Date(iso).toLocaleString('bn-BD', { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' });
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
    referral: 'রেফার বোনাস', quiz: 'কুইজ', ad: 'অ্যাড দেখা', youtube: 'ইউটিউব টাস্ক',
    spin: 'স্পিন', checkin: 'ডেইলি চেক-ইন', mission: 'ডেইলি মিশন',
    scratch: 'স্ক্র্যাচ কার্ড', promo: 'প্রোমো কোড', social: 'সোশ্যাল টাস্ক',
    video: 'ভিডিও দেখা', proof: 'প্রুফ টাস্ক', level: 'লেভেল বোনাস',
    commission: 'রেফার কমিশন', commission2: '২য় লেভেল কমিশন',
    contest: 'কুইজ প্রতিযোগিতা', luckydraw: 'লাকি ড্র',
    mystery: 'মিস্ট্রি বক্স', math: 'গণিত টাস্ক', hourly: 'ঘণ্টার বোনাস',
    memory: 'মেমোরি গেম', campaign: 'ক্যাম্পেইন বোনাস', plan: 'প্ল্যান বোনাস',
    withdraw_request: 'উইথড্র রিকোয়েস্ট',
    withdraw_refund: 'উইথড্র ফেরত', admin_adjust: 'অ্যাডমিন অ্যাডজাস্ট'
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
        .map(function (q) { return { id: q.id, question: q.question, options: q.options }; }),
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
            referredName: r.referredName || (refUser ? refUser.name : 'নতুন ইউজার'),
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
          return Object.assign({}, n, { userName: u ? u.name : 'সব ইউজার' });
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
          var msg = (data && (data.message || data.msg || data.error_description || data.hint)) || ('সার্ভার এরর (' + res.status + ')');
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
      earnedToday: 0, dailyEarningCap: 0,
      hourly: null, notifications: [], unreadNotifications: 0, contest: null,
      checkin: null, mission: null, leaderboard: null, admin: null };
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
        '<div class="grow"><h3 style="margin:0">BD INCOME অ্যাপ</h3>' +
        '<div class="small muted">আপনি অ্যাপ থেকেই ব্যবহার করছেন। বন্ধুদের সাইটের লিংক পাঠান: ' + esc(site) + '</div></div>' +
        '<button class="btn plain small-btn" data-action="copy" data-text="' + esc(site) + '">' +
        ICONS.copy + ' লিংক কপি</button></div></div>';
    }
    return '<div class="card apk-card"><div class="row"><span class="ic gold-bg">' + ICONS.phone + '</span>' +
      '<div class="grow"><h3 style="margin:0">BD INCOME Android অ্যাপ</h3>' +
      '<div class="small muted">ভার্সন 1.0.0 • প্রায় 2.2 MB • Android ফোনের জন্য</div></div>' +
      '<a class="btn gold" href="BD-INCOME.apk" download>' + ICONS.download + ' APK ডাউনলোড</a>' +
      '</div></div>';
  }
  function modePill() {
    return SUPABASE_MODE
      ? '<span class="mode-pill">ডাটাবেস সংযুক্ত</span>'
      : '<span class="mode-pill local" title="ডাটা এই ব্রাউজারেই থাকে">লোকাল প্রিভিউ মোড</span>';
  }
  function renderTopbar() {
    var isAdmin = location.hash.indexOf('#admin') === 0;
    $('#topbar').innerHTML =
      '<div class="topbar-inner">' +
        '<a class="brand" href="#" data-action="go" data-view="home">' +
          '<img src="logo-192.png" alt="BD INCOME লোগো">' +
          '<span><span class="brand-name">BD <b>INCOME</b></span><br>' +
          '<span class="brand-sub">' + (isAdmin ? 'অ্যাডমিন প্যানেল' : 'কুইজ • টাস্ক • রেফার') + '</span></span>' +
        '</a><div class="topbar-spacer"></div>' +
        '<button class="theme-btn" data-action="theme-toggle" aria-label="ডার্ক মোড চালু/বন্ধ করুন" title="ডার্ক মোড">' +
          (currentTheme() === 'dark' ? ICONS.sun : ICONS.moon) + '</button>' +
        (S && S.user && !isAdmin
          ? '<button class="bell-btn" data-action="go" data-view="notifications" aria-label="নোটিফিকেশন">' +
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
      ['home', 'হোম', ICONS.home], ['earn', 'আয় করুন', ICONS.earn],
      ['wallet', 'ওয়ালেট', ICONS.wallet], ['refer', 'রেফার', ICONS.refer],
      ['profile', 'প্রোফাইল', ICONS.profile]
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
      '<img class="auth-logo" src="logo-512.png" alt="BD INCOME লোগো">' +
      '<h1 class="auth-title">BD <b>INCOME</b></h1>' +
      '<p class="auth-sub">কুইজ খেলুন, অ্যাড দেখুন, টাস্ক শেষ করুন —<br>রেফার করলেই ' + money(S.settings.referralBonus) + ' বোনাস</p>' +
      (authError ? '<div class="error-box">' + esc(authError) + '</div>' : '') +
      (authNotice ? '<div class="success-box">' + esc(authNotice) + '</div>' : '') +
      '<div class="card"><div class="tabs">' +
        '<button data-action="auth-tab" data-tab="login" class="' + (authTab === 'login' ? 'active' : '') + '">লগইন</button>' +
        '<button data-action="auth-tab" data-tab="register" class="' + (authTab === 'register' ? 'active' : '') + '">নতুন অ্যাকাউন্ট</button>' +
      '</div>';
    if (authTab === 'login') {
      html += '<form data-form="login">' +
        '<label class="field">ইমেইল অথবা মোবাইল নম্বর<input type="text" name="emailOrPhone" required autocomplete="username" placeholder="you@example.com"></label>' +
        '<label class="field">পাসওয়ার্ড<input type="password" name="password" required autocomplete="current-password" placeholder="••••••••"></label>' +
        '<button class="btn block" type="submit">লগইন করুন</button></form>' +
        '<p class="small muted center mt">অ্যাকাউন্ট নেই? উপরে “নতুন অ্যাকাউন্ট” থেকে খুলুন।</p>';
    } else {
      html += '<form data-form="register">' +
        '<label class="field">আপনার নাম<input type="text" name="name" required autocomplete="name" placeholder="যেমন: মোঃ রহিম উদ্দিন"></label>' +
        '<label class="field">মোবাইল নম্বর<input type="tel" name="phone" required autocomplete="tel" placeholder="01XXXXXXXXX" maxlength="11"></label>' +
        '<label class="field">ইমেইল<input type="email" name="email" required autocomplete="email" placeholder="you@example.com"></label>' +
        '<label class="field">পাসওয়ার্ড <span class="hint">(কমপক্ষে ৬ অক্ষর)</span><input type="password" name="password" required minlength="6" autocomplete="new-password" placeholder="••••••••"></label>' +
        '<label class="field">রেফার কোড <span class="hint">(থাকলে দিন, না থাকলে খালি রাখুন)</span>' +
          '<input type="text" name="referralCode" value="' + esc(ref) + '" placeholder="যেমন: RAHI7K2" style="text-transform:uppercase"></label>' +
        '<button class="btn block" type="submit">অ্যাকাউন্ট খুলুন</button></form>';
    }
    html += '</div><p class="small muted center">রেজিস্ট্রেশনের পর টেলিগ্রাম চ্যানেলে জয়েন করা বাধ্যতামূলক।</p>' +
      apkDownloadCard() + '</div>';
    return html;
  }

  function telegramGateView() {
    return '<div class="auth-wrap"><div class="card center">' +
      '<img class="auth-logo" src="logo-512.png" alt="BD INCOME লোগো">' +
      '<h2>টেলিগ্রামে জয়েন করুন</h2>' +
      '<p class="muted">আয় শুরু করার আগে আমাদের টেলিগ্রাম চ্যানেলে জয়েন করা বাধ্যতামূলক। ' +
      'সব আপডেট, নতুন টাস্ক আর পেমেন্টের খবর ওখানেই দেওয়া হয়।</p>' +
      '<p><a class="btn gold block" href="' + esc(S.settings.telegramUrl) + '" target="_blank" rel="noopener">' +
        ICONS.telegram + ' টেলিগ্রাম চ্যানেলে জয়েন করুন</a></p>' +
      (S.settings.telegramBotUsername && S.user.telegramVerifyCode
        ? '<p><a class="btn block" href="https://t.me/' + esc(S.settings.telegramBotUsername) +
          '?start=' + esc(S.user.telegramVerifyCode) + '" target="_blank" rel="noopener">' +
          ICONS.telegram + ' বট দিয়ে যাচাই করুন</a></p>' +
          '<p class="small muted">চ্যানেলে জয়েন করার পর বটের লিংকে চাপ দিলে যাচাই নিজে থেকেই হয়ে যাবে।</p>'
        : '') +
      '<button class="btn block" data-action="telegram-confirm">' + ICONS.check + ' জয়েন করেছি, আয় শুরু করুন</button>' +
      '<p class="small muted mt">চ্যানেলে জয়েন করে তারপর উপরের বাটনে চাপ দিন।</p>' +
      '<p><button class="btn plain small-btn" data-action="logout">লগআউট</button></p>' +
      '</div></div>';
  }

  /* ---------------- home ---------------- */
  function earnTile(tab, iconHtml, goldBg, title, desc, leftText) {
    return '<button class="earn-tile" data-action="go-earn" data-tab="' + tab + '">' +
      '<span class="ic' + (goldBg ? ' gold-bg' : '') + '">' + iconHtml + '</span>' +
      '<span class="t">' + title + '</span><br><span class="d">' + desc + '</span>' +
      (leftText ? '<br><span class="left">' + leftText + '</span>' : '') + '</button>';
  }
  function levelBadge(u) {
    return '<span class="badge gold">' + ICONS.star + ' লেভেল ' + (u.level || 1) + '</span>';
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
      '<div class="grow"><h3 style="margin:0">ডেইলি চেক-ইন</h3>' +
      '<div class="small muted">টানা <b>' + ci.streak + ' দিন</b> • প্রতিদিন ' + money(s.checkinReward) +
      ', ৭ দিন টানা হলে বাড়তি ' + money(s.checkinStreakBonus) + '</div></div>' +
      (ci.checkedToday ? '<span class="badge green">আজ হয়েছে</span>'
        : '<button class="btn gold small-btn" data-action="checkin">চেক-ইন করুন</button>') +
      '</div><div class="day-dots">' + dots + '</div>' +
      '<hr class="sep"><div class="row"><span class="ic gold-bg">' + ICONS.target + '</span>' +
      '<div class="grow"><h3 style="margin:0">আজকের মিশন</h3>' +
      '<div class="small muted">সব লক্ষ্য পূরণ করলেই বাড়তি <b>' + money(m.bonus) + '</b></div></div>' +
      (m.claimedToday ? '<span class="badge green">বোনাস নেওয়া হয়েছে</span>'
        : '<button class="btn small-btn" data-action="mission-claim" ' + (m.complete ? '' : 'disabled') + '>বোনাস নিন</button>') +
      '</div>' +
      missionRow('চেক-ইন করুন', m.checkinDone ? 1 : 0, 1) +
      missionRow('কুইজের উত্তর দিন', m.quizDone, m.quizTarget) +
      missionRow('স্পিন করুন', m.spinDone, m.spinTarget) +
      '</div>';
  }
  function contestCard() {
    var c = S.contest;
    if (!c) return '';
    var prizes = c.prizes || [100, 50, 25];
    var rows = (c.standings || []).length ? c.standings.map(function (r) {
      return '<div class="list-row"><span class="rank">' + r.rank + '</span>' +
        '<div class="grow"><div class="title">' + esc(r.name) + '</div></div>' +
        '<b>' + r.points + ' পয়েন্ট</b>' +
        (r.rank <= 3 ? '<span class="badge gold">' + money(prizes[r.rank - 1]) + '</span>' : '') +
        '</div>';
    }).join('') : '<p class="muted small">এই সপ্তাহে এখনো কেউ সঠিক উত্তর দেয়নি — প্রথম হোন!</p>';
    var prev = (c.previousWinners || []).length
      ? '<hr class="sep"><h4>গত সপ্তাহের বিজয়ী</h4>' + c.previousWinners.map(function (w) {
          return '<div class="list-row"><span class="rank">' + w.rank + '</span>' +
            '<div class="grow"><div class="title">' + esc(w.name) + '</div>' +
            '<div class="small muted">' + w.points + ' পয়েন্ট</div></div>' +
            '<b>' + money(w.amount) + '</b></div>';
        }).join('')
      : '';
    return '<div class="card"><div class="row"><span class="ic gold-bg">' + ICONS.trophy + '</span>' +
      '<div class="grow"><h3 style="margin:0">সাপ্তাহিক কুইজ প্রতিযোগিতা</h3>' +
      '<div class="small muted">সোম–রবি (ঢাকা সময়) • সঠিক উত্তর = ১ পয়েন্ট • ' +
      '১ম ' + money(prizes[0]) + ', ২য় ' + money(prizes[1]) + ', ৩য় ' + money(prizes[2]) + '</div></div></div>' +
      '<p class="small" style="margin:10px 0 4px">আপনার পয়েন্ট: <b>' + (c.myPoints || 0) + '</b>' +
      (c.myRank ? ' • অবস্থান: <b>' + c.myRank + ' নম্বর</b>' : '') + '</p>' + rows + prev +
      '<p class="small muted mt">সমান পয়েন্ট হলে যিনি আগে ওই পয়েন্টে পৌঁছেছেন তিনি এগিয়ে থাকবেন। ' +
      'সপ্তাহ শেষে অ্যাডমিন পুরস্কার দিলে টাকা ব্যালেন্সে যোগ হবে।</p></div>';
  }
  function leaderboardCard() {
    var lb = S.leaderboard;
    if (!lb) return '';
    function rows(list, key, suffix) {
      if (!list.length) return '<p class="muted small">এই সপ্তাহে এখনো কেউ নেই — প্রথম হোন!</p>';
      return list.map(function (r, i) {
        return '<div class="list-row"><span class="rank">' + (i + 1) + '</span>' +
          '<div class="grow"><div class="title">' + esc(r.name) + '</div></div>' +
          '<b>' + (key === 'amount' ? money(r.amount) : r.count + suffix) + '</b></div>';
      }).join('');
    }
    return '<div class="card"><div class="row"><span class="ic gold-bg">' + ICONS.trophy + '</span>' +
      '<div class="grow"><h3 style="margin:0">সাপ্তাহিক লিডারবোর্ড</h3>' +
      '<div class="small muted">সোমবার থেকে রবিবার পর্যন্ত হিসাব</div></div></div>' +
      '<div class="lb-grid"><div><h4>সেরা আয়কারী</h4>' + rows(lb.earners, 'amount', '') +
      (lb.myEarnRank && lb.myEarnRank > 10 ? '<p class="small muted">আপনার অবস্থান: ' + lb.myEarnRank + ' নম্বর</p>' : '') +
      '</div><div><h4>সেরা রেফারকারী</h4>' + rows(lb.referrers, 'count', ' জন') +
      (lb.myReferRank && lb.myReferRank > 10 ? '<p class="small muted">আপনার অবস্থান: ' + lb.myReferRank + ' নম্বর</p>' : '') +
      '</div></div></div>';
  }
  function campaignBanner() {
    var s = S.settings;
    if (!s.campaignEnabled) return '';
    return '<div class="card campaign-card"><div class="row">' +
      '<span class="ic gold-bg">' + ICONS.megaphone + '</span>' +
      '<div class="grow"><h3 style="margin:0">' +
      esc(s.campaignTitle || 'বিশেষ ক্যাম্পেইন চলছে!') + '</h3>' +
      '<div class="small muted">' + esc(s.campaignText || '') +
      (s.campaignText ? ' ' : '') +
      'ক্যাম্পেইন চলাকালে প্রতিটি আয়ে বাড়তি <b>' +
      (s.campaignBonusPercent == null ? 0 : s.campaignBonusPercent) +
      '% বোনাস</b> পাবেন।</div></div></div></div>';
  }
  function luckyDrawCard() {
    var d = S.luckyDraw;
    if (!d) return '';
    var prev = '';
    if (d.previousWinner) {
      prev = '<hr class="sep"><p class="small" style="margin:0">গত সপ্তাহের বিজয়ী: <b>' +
        esc(d.previousWinner.name) + '</b> — ' + money(d.previousWinner.amount) +
        ' (' + d.previousWinner.tickets + '/' + d.previousWinner.totalTickets + ' টিকিট)</p>';
    } else if (d.previousTotalTickets > 0) {
      prev = '<hr class="sep"><p class="small muted" style="margin:0">গত সপ্তাহের ড্র শীঘ্রই হবে — ' +
        d.previousParticipants + ' জন অংশ নিয়েছেন, মোট ' + d.previousTotalTickets + 'টি টিকিট।</p>';
    }
    return '<div class="card"><div class="row"><span class="ic gold-bg">' + ICONS.ticket + '</span>' +
      '<div class="grow"><h3 style="margin:0">সাপ্তাহিক লাকি ড্র</h3>' +
      '<div class="small muted">সোম–রবি (ঢাকা সময়) • পুরস্কার <b>' + money(d.prize) + '</b> (১ জন বিজয়ী)</div></div>' +
      '<span class="badge gold">আমার টিকিট: ' + d.myTickets + 'টি</span></div>' +
      '<p class="small" style="margin:10px 0 0">প্রতিদিন চেক-ইনে <b>১ টিকিট</b>, প্রতি ৫টি সঠিক কুইজ উত্তরে <b>১ টিকিট</b>। ' +
      'এই সপ্তাহে মোট <b>' + d.totalTickets + 'টি টিকিট</b>, অংশগ্রহণকারী <b>' + d.participants + ' জন</b>। ' +
      'টিকিট যত বেশি, জেতার সম্ভাবনা তত বেশি।</p>' + prev + '</div>';
  }
  function promoCard() {
    return '<div class="card"><div class="row"><span class="ic">' + ICONS.ticket + '</span>' +
      '<div class="grow"><h3 style="margin:0">প্রোমো কোড</h3>' +
      '<div class="small muted">কোড থাকলে বসিয়ে বোনাস নিন</div></div></div>' +
      '<form data-form="promo" class="copy-row mt">' +
      '<input type="text" name="code" required placeholder="যেমন: WELCOME50" style="text-transform:uppercase">' +
      '<button class="btn" type="submit">বোনাস নিন</button></form></div>';
  }
  function supportCard() {
    var s = S.settings;
    var wa = String(s.supportWhatsapp || '').trim();
    var tg = telegramLink();
    if (!wa && !tg) return '';
    var waHref = /^https?:\/\//.test(wa) ? wa : 'https://wa.me/' + wa.replace(/[^0-9]/g, '');
    return '<div class="card"><div class="row"><span class="ic">' + ICONS.telegram + '</span>' +
      '<div class="grow"><h3 style="margin:0">টেলিগ্রাম চ্যানেল ও সাপোর্ট</h3>' +
      '<div class="small muted">নতুন টাস্ক, আপডেট আর পেমেন্টের খবর পেতে চ্যানেলে থাকুন। সমস্যা হলে আমাদের জানান।</div></div>' +
      '<div class="row support-actions">' +
      (tg ? '<a class="btn gold small-btn" href="' + esc(tg) + '" target="_blank" rel="noopener">' +
        ICONS.telegram + ' টেলিগ্রামে জয়েন করুন</a>' : '') +
      (wa ? '<a class="btn plain small-btn" href="' + esc(waHref) + '" target="_blank" rel="noopener">WhatsApp</a>' : '') +
      '<button class="btn plain small-btn" data-action="go" data-view="support">' +
      ICONS.support + ' সাপোর্ট টিকিট</button>' +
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
  function planBadge() {
    var cur = currentPlan();
    if (!cur) return '';
    return '<span class="badge gold">' + ICONS.crown + ' ' + planName(cur.plan) + ' প্ল্যান</span>';
  }
  function planCard() {
    var cur = currentPlan();
    var pending = S.planInfo && S.planInfo.pendingOrder;
    var desc = cur
      ? planName(cur.plan) + ' প্ল্যান চলছে — মেয়াদ ' + fmtDate(cur.expiresAt) + ' পর্যন্ত। প্রতিটি আয়ে বাড়তি বোনাস পাচ্ছেন।'
      : 'Plus, Pro, Premium, Ultra — প্ল্যান নিলে প্রতিটি আয়ে বাড়তি বোনাস পাবেন।';
    return '<div class="card plan-home-card"><div class="row">' +
      '<span class="ic gold-bg">' + ICONS.crown + '</span>' +
      '<div class="grow"><h3 style="margin:0">প্ল্যান ' + planBadge() + '</h3>' +
      '<div class="small muted">' + desc + '</div>' +
      (pending ? '<div class="small"><span class="badge gold">' + planName(pending.plan) +
        ' অর্ডার যাচাইয়ের অপেক্ষায়</span></div>' : '') +
      '</div><button class="btn gold small-btn" data-action="go" data-view="plans">' +
      (cur ? 'প্ল্যান দেখুন' : 'প্ল্যান নিন') + '</button></div></div>';
  }
  function plansView() {
    var s = S.settings;
    var cur = currentPlan();
    var pending = S.planInfo && S.planInfo.pendingOrder;
    var days = s.planDurationDays == null ? 30 : s.planDurationDays;
    var html = '<h2 style="margin:2px 2px 12px">প্ল্যান</h2>' +
      '<div class="card"><p class="muted" style="margin:0">প্ল্যান চালু থাকলে প্রতিটি আয়ের কাজে ' +
      '<b>বাড়তি বোনাস</b> আলাদা করে ব্যালেন্সে যোগ হবে। মেয়াদ <b>' + days + ' দিন</b>।' +
      (cur ? '<br>আপনার বর্তমান প্ল্যান: <b>' + planName(cur.plan) + '</b> — মেয়াদ ' +
        fmtDate(cur.expiresAt) + ' পর্যন্ত।' : '') + '</p>' +
      (pending ? '<p style="margin:10px 0 0"><span class="badge gold">' +
        planName(pending.plan) + ' প্ল্যানের অর্ডার (' + money(pending.amount) +
        ') যাচাইয়ের অপেক্ষায় আছে — TrxID: ' + esc(pending.trxId) + '</span></p>' : '') +
      '</div><div class="plan-grid">';
    html += PLAN_DEFS.map(function (d) {
      var price = s[d.priceKey], bonus = s[d.bonusKey];
      var isCurrent = cur && cur.plan === d.id;
      return '<div class="card plan-card' + (isCurrent ? ' plan-current' : '') +
        (selectedPlan === d.id ? ' plan-selected' : '') + '">' +
        '<div class="row"><span class="ic gold-bg">' + ICONS.crown + '</span>' +
        '<h3 style="margin:0" class="grow">' + d.name + '</h3>' +
        (isCurrent ? '<span class="badge green">চলছে</span>' : '') + '</div>' +
        '<div class="plan-price">' + money(price) + '<span class="small muted"> / ' + days + ' দিন</span></div>' +
        '<p class="small muted" style="margin:4px 0 12px">প্রতিটি আয়ে বাড়তি <b>' + bonus + '% বোনাস</b></p>' +
        '<button class="btn ' + (selectedPlan === d.id ? 'plain' : 'gold') + ' block" data-action="plan-select" data-plan="' + d.id + '"' +
        (pending ? ' disabled' : '') + '>' +
        (isCurrent ? 'মেয়াদ বাড়ান' : d.name + ' প্ল্যান নিন') + '</button></div>';
    }).join('') + '</div>';
    if (pending) {
      html += '<div class="card"><p class="muted" style="margin:0">আপনার অর্ডারটি যাচাই হচ্ছে। ' +
        'অনুমোদন হলে প্ল্যান চালু হবে আর নোটিফিকেশন পাবেন। সমস্যা হলে সাপোর্ট টিকিট খুলুন।</p></div>';
    } else if (selectedPlan) {
      var def = PLAN_DEFS.find(function (x) { return x.id === selectedPlan; });
      var payNum = String(s.planPaymentNumber || '').trim();
      var payMethod = s.planPaymentMethod || 'bKash';
      html += '<div class="card"><h3>' + def.name + ' প্ল্যান — পেমেন্ট করুন</h3>';
      if (!payNum) {
        html += '<p class="muted">পেমেন্ট নম্বর এখনো সেট করা হয়নি, সাপোর্টে যোগাযোগ করুন।</p>' +
          '<button class="btn plain" data-action="go" data-view="support">সাপোর্ট টিকিট খুলুন</button>';
      } else {
        html += '<p class="muted small">নিচের <b>' + esc(payMethod) + '</b> নম্বরে <b>' +
          money(s[def.priceKey]) + '</b> পাঠান, তারপর আপনার নম্বর আর TrxID বসিয়ে জমা দিন। ' +
          'যাচাই শেষে প্ল্যান চালু হবে।</p>' +
          '<div class="copy-row"><input type="text" readonly value="' + esc(payNum) + '">' +
          '<button class="btn" data-action="copy" data-text="' + esc(payNum) + '">নম্বর কপি</button></div>' +
          '<form data-form="plan-order" class="mt"><input type="hidden" name="plan" value="' + def.id + '">' +
          '<div class="form-grid">' +
          '<label class="field">আপনার ' + esc(payMethod) + ' নম্বর<input type="tel" name="senderNumber" required maxlength="11" placeholder="01XXXXXXXXX"></label>' +
          '<label class="field">TrxID<input type="text" name="trxId" required maxlength="30" placeholder="যেমন: 9HX7K2LMNP" style="text-transform:uppercase"></label>' +
          '</div><button class="btn" type="submit">অর্ডার জমা দিন — ' + money(s[def.priceKey]) + '</button></form>';
      }
      html += '</div>';
    }
    var orders = (S.planInfo && S.planInfo.orders) || [];
    if (orders.length) {
      html += '<div class="card"><h3>আমার প্ল্যান অর্ডার</h3>' + orders.map(function (o) {
        var badge = o.status === 'approved' ? '<span class="badge green">চালু হয়েছে</span>'
          : o.status === 'rejected' ? '<span class="badge red">বাতিল</span>'
          : '<span class="badge gold">যাচাইয়ের অপেক্ষায়</span>';
        return '<div class="list-row"><div class="grow"><div class="title">' +
          planName(o.plan) + ' প্ল্যান — ' + money(o.amount) + '</div>' +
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
      '<div class="grow"><h3 style="margin:0">আজকের আয়</h3>' +
      '<div class="small muted">' + money(earned) + ' / ' + money(cap) +
      (earned >= cap ? ' — আজকের সীমা শেষ, আগামীকাল আবার আয় করতে পারবেন' : '') +
      '</div></div></div>' +
      '<div class="progress" style="margin-top:10px"><div style="width:' + pct + '%"></div></div></div>';
  }
  function homeView() {
    var s = S.settings, u = S.user;
    var quizLeft = Math.max(0, s.quizDailyLimit - claimsToday('quiz').length);
    var adLeft = Math.max(0, s.adDailyLimit - claimsToday('ad').length);
    var spinLeft = Math.max(0, s.spinDailyLimit - claimsToday('spin').length);
    var scratchLeft = Math.max(0, (s.scratchDailyLimit || 2) - claimsToday('scratch').length);
    var mysteryLeft = Math.max(0, (s.mysteryDailyLimit == null ? 1 : s.mysteryDailyLimit) - claimsToday('mystery').length);
    var mathLeft = Math.max(0, (s.mathDailyLimit == null ? 10 : s.mathDailyLimit) - claimsToday('math').length);
    var memoryLeft = Math.max(0, (s.memoryDailyLimit == null ? 3 : s.memoryDailyLimit) - claimsToday('memory').length);
    var hourlyLeft = Math.max(0, (s.hourlyDailyLimit == null ? 8 : s.hourlyDailyLimit) - claimsToday('hourly').length);
    var html = '';
    if (s.notice) html += '<div class="notice-box">' + esc(s.notice) + '</div>';
    html += campaignBanner();
    html += '<div class="card wallet-card">' +
      '<div class="label">আসসালামু আলাইকুম, ' + esc(u.name.split(' ')[0]) + ' — আপনার ব্যালেন্স ' + levelBadge(u) + ' ' + planBadge() + '</div>' +
      '<div class="amount">' + money(u.balance) + '</div>' +
      '<div class="wallet-stats">' +
        '<div><div class="n">' + money(u.totalEarned) + '</div><div class="t">মোট আয়</div></div>' +
        '<div><div class="n">' + money(u.totalWithdrawn) + '</div><div class="t">মোট উইথড্র</div></div>' +
        '<div><div class="n">' + S.referrals.length + ' জন</div><div class="t">রেফার করেছেন</div></div>' +
      '</div></div>';
    html += capLine();
    html += planCard();
    html += checkinMissionCard();
    html += '<h3 style="margin:4px 2px 10px">আজকের আয়ের কাজ</h3><div class="earn-grid">' +
      earnTile('quiz', ICONS.quiz, false, 'কুইজ খেলুন', 'সঠিক উত্তরে ' + money(s.quizReward), 'আজ বাকি ' + quizLeft + 'টি প্রশ্ন') +
      earnTile('ad', ICONS.ad, true, 'অ্যাড দেখুন', 'অ্যাড দেখে আয় করুন', S.adTasks.length ? 'আজ বাকি ' + adLeft + 'টি' : 'শীঘ্রই আসছে') +
      earnTile('youtube', ICONS.youtube, false, 'ইউটিউব টাস্ক', 'চ্যানেল সাবস্ক্রাইব টাস্ক', S.ytTasks.length ? S.ytTasks.length + 'টি টাস্ক আছে' : 'শীঘ্রই আসছে') +
      earnTile('spin', ICONS.spin, true, 'স্পিন করুন', 'সর্বোচ্চ ' + money(10) + ' পর্যন্ত', 'আজ বাকি ' + spinLeft + 'টি স্পিন') +
      earnTile('scratch', ICONS.gift, false, 'স্ক্র্যাচ কার্ড', 'ঘষে সর্বোচ্চ ' + money(5), 'আজ বাকি ' + scratchLeft + 'টি কার্ড') +
      earnTile('social', ICONS.social, true, 'সোশ্যাল টাস্ক', 'ফলো/জয়েন টাস্ক', S.socialTasks.length ? S.socialTasks.length + 'টি টাস্ক আছে' : 'শীঘ্রই আসছে') +
      earnTile('video', ICONS.video, false, 'ভিডিও দেখুন', 'ভিডিও দেখে আয়', S.videoTasks.length ? S.videoTasks.length + 'টি ভিডিও আছে' : 'শীঘ্রই আসছে') +
      earnTile('proof', ICONS.camera, true, 'প্রুফ টাস্ক', 'প্রুফ জমা দিয়ে আয়', S.proofTasks.length ? S.proofTasks.length + 'টি টাস্ক আছে' : 'শীঘ্রই আসছে') +
      earnTile('mystery', ICONS.gift, true, 'মিস্ট্রি বক্স', 'বাক্স খুলে সর্বোচ্চ ' + money(s.mysteryMaxPrize == null ? 10 : s.mysteryMaxPrize), 'আজ বাকি ' + mysteryLeft + 'টি বক্স') +
      earnTile('math', ICONS.math, false, 'গণিত টাস্ক', 'সঠিক উত্তরে ' + money(s.mathReward == null ? 0.5 : s.mathReward), 'আজ বাকি ' + mathLeft + 'টি') +
      earnTile('memory', ICONS.memory, true, 'মেমোরি গেম', 'সংখ্যা মনে রেখে ' + money(s.memoryReward == null ? 1 : s.memoryReward), 'আজ বাকি ' + memoryLeft + 'টি রাউন্ড') +
      earnTile('hourly', ICONS.clock, false, 'ঘণ্টার বোনাস', 'প্রতি ঘণ্টায় ' + money(s.hourlyBonus == null ? 0.5 : s.hourlyBonus), 'আজ বাকি ' + hourlyLeft + 'বার') +
      '</div>';
    html += luckyDrawCard() + contestCard() + leaderboardCard() + promoCard() + apkDownloadCard() + supportCard();
    html += '<div class="card mt"><div class="row"><div class="grow">' +
      '<h3>বন্ধুকে রেফার করুন, ' + money(s.referralBonus) + ' পান</h3>' +
      '<p class="muted small" style="margin:0">বন্ধু আপনার কোডে অ্যাকাউন্ট খুলে টেলিগ্রামে জয়েন করে প্রথম আয়ের কাজ শেষ করলেই ' +
      money(s.referralBonus) + ' আপনার ব্যালেন্সে যোগ হবে।</p></div>' +
      '<button class="btn gold" data-action="go" data-view="refer">রেফার করুন</button></div></div>';
    if (S.ledger.length) {
      html += '<div class="card"><h3>সাম্প্রতিক লেনদেন</h3>' + S.ledger.slice(0, 5).map(ledgerRow).join('') +
        '<p class="center" style="margin:10px 0 0"><button class="btn plain small-btn" data-action="go" data-view="wallet">সব লেনদেন দেখুন</button></p></div>';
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
    var tabs = [['quiz', 'কুইজ'], ['ad', 'অ্যাড দেখুন'], ['youtube', 'ইউটিউব'], ['spin', 'স্পিন'],
      ['scratch', 'স্ক্র্যাচ কার্ড'], ['mystery', 'মিস্ট্রি বক্স'], ['math', 'গণিত টাস্ক'],
      ['memory', 'মেমোরি গেম'], ['hourly', 'ঘণ্টার বোনাস'],
      ['social', 'সোশ্যাল টাস্ক'], ['video', 'ভিডিও দেখুন'], ['proof', 'প্রুফ টাস্ক']];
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
    return '<h2 style="margin:2px 2px 12px">আয় করুন</h2>' + capLine() + earnChips() + body;
  }

  function quizView() {
    var s = S.settings;
    var doneToday = claimsToday('quiz');
    var left = Math.max(0, s.quizDailyLimit - doneToday.length);
    if (!quizSession) {
      return '<div class="card center"><h2>কুইজ খেলুন</h2>' +
        '<p class="muted">প্রতিটি সঠিক উত্তরে <b>' + money(s.quizReward) + '</b>। প্রতিটি প্রশ্নের জন্য সময় ৩০ সেকেন্ড।<br>' +
        'আজ আপনি ' + doneToday.length + 'টি প্রশ্নের উত্তর দিয়েছেন, বাকি আছে <b>' + left + 'টি</b>।</p>' +
        (left > 0
          ? '<button class="btn" data-action="quiz-start">কুইজ শুরু করুন</button>'
          : '<p class="badge gold">আজকের কুইজ শেষ — আগামীকাল আবার আসুন</p>') +
        '</div>' + contestCard();
    }
    if (quizSession.index >= quizSession.queue.length) {
      var qs = quizSession;
      return '<div class="card center"><h2>কুইজ শেষ</h2>' +
        '<p class="muted">' + qs.queue.length + 'টি প্রশ্নের মধ্যে <b>' + qs.correctCount + 'টি</b> সঠিক হয়েছে।<br>' +
        'এই রাউন্ডে আয় করেছেন <b>' + money(qs.earned) + '</b>।</p>' +
        '<div class="row" style="justify-content:center">' +
        (left > 0 ? '<button class="btn" data-action="quiz-start">আবার খেলুন</button>' : '') +
        '<button class="btn plain" data-action="quiz-close">বন্ধ করুন</button></div></div>';
    }
    var qid = quizSession.queue[quizSession.index];
    var q = S.quizQuestions.find(function (x) { return x.id === qid; });
    if (!q) { quizSession.index++; return quizView(); }
    var pct = Math.round((quizSession.index / quizSession.queue.length) * 100);
    var html = '<div class="card"><div class="quiz-meta"><span>প্রশ্ন ' + (quizSession.index + 1) + ' / ' + quizSession.queue.length + '</span>' +
      '<span id="quizClock">৩০ সেকেন্ড</span></div>' +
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
        ['ক', 'খ', 'গ', 'ঘ'][i] + '. ' + esc(opt) + '</button>';
    });
    if (quizSession.picked !== null) {
      html += '<div class="' + (quizSession.lastCorrect ? 'success-box' : 'error-box') + ' mt">' +
        (quizSession.lastCorrect
          ? 'সঠিক উত্তর! ' + money(quizSession.lastReward) + ' আপনার ব্যালেন্সে যোগ হয়েছে।'
          : 'ভুল উত্তর। সঠিক উত্তরটি সবুজ রঙে দেখানো হয়েছে।') + '</div>' +
        '<button class="btn block" data-action="quiz-next">' +
        (quizSession.index + 1 >= quizSession.queue.length ? 'ফলাফল দেখুন' : 'পরের প্রশ্ন') + '</button>';
    }
    return html + '</div>';
  }

  function taskListView(kind) {
    var conf = {
      ad: { tasks: S.adTasks, title: 'অ্যাড দেখে আয় করুন', btn: 'অ্যাড দেখুন',
        desc: 'অ্যাড খুলে পুরো সময়টা দেখুন, তারপর ক্লেইম বাটনে চাপ দিন। প্রতিটি অ্যাড দিনে একবার, দিনে সর্বোচ্চ ' + S.settings.adDailyLimit + 'টি।' },
      youtube: { tasks: S.ytTasks, title: 'ইউটিউব চ্যানেল টাস্ক', btn: 'চ্যানেল খুলুন',
        desc: 'চ্যানেল খুলে সাবস্ক্রাইব করুন, অপেক্ষা শেষ হলে ক্লেইম করুন। প্রতিটি চ্যানেলের পুরস্কার একবারই পাওয়া যাবে।' },
      social: { tasks: S.socialTasks, title: 'সোশ্যাল টাস্ক', btn: 'টাস্ক খুলুন',
        desc: 'লিংক খুলে ফলো/জয়েন করুন, অপেক্ষা শেষ হলে ক্লেইম করুন।' },
      video: { tasks: S.videoTasks, title: 'ভিডিও দেখে আয় করুন', btn: 'ভিডিও খুলুন',
        desc: 'ভিডিও খুলে পুরো সময়টা দেখুন, তারপর ক্লেইম করুন।' }
    }[kind];
    var tasks = conf.tasks || [];
    var head = '<div class="card"><h2>' + conf.title + '</h2>' +
      '<p class="muted" style="margin:0">' + conf.desc + '</p></div>';
    if (!tasks.length) {
      return head + '<div class="card"><div class="empty"><div class="big">এখনো কোনো টাস্ক যোগ হয়নি</div>' +
        'অ্যাডমিন টাস্ক যোগ করলেই এখানে দেখা যাবে। ততদিন কুইজ আর স্পিনে আয় করুন।</div></div>';
    }
    var todayClaims = claimsToday(kind);
    return head + tasks.map(function (t) {
      var todayThis = todayClaims.filter(function (c) { return c.refId === t.id; }).length;
      var everThis = (S.claims || []).some(function (c) { return c.kind === kind && c.refId === t.id; });
      var done = false, doneText = 'সম্পন্ন হয়েছে';
      if (kind === 'ad') done = todayThis > 0;
      else if (kind === 'youtube') done = everThis;
      else if (kind === 'social') done = t.repeatMode === 'once' ? everThis : todayThis > 0;
      else if (kind === 'video') { done = todayThis >= Math.max(1, t.dailyLimit || 1); doneText = 'আজকের লিমিট শেষ'; }
      var run = taskRuns[t.id];
      var btn;
      if (done) btn = '<span class="badge green">' + doneText + '</span>';
      else if (run) btn = '<button class="btn gold small-btn" data-action="task-claim" data-kind="' + kind + '" data-id="' + t.id + '" id="claim-' + t.id + '" disabled>অপেক্ষা করুন…</button>';
      else btn = '<button class="btn small-btn" data-action="task-start" data-kind="' + kind + '" data-id="' + t.id + '">' + conf.btn + '</button>';
      var meta = (t.platform ? esc(t.platform) + ' • ' : '') + t.seconds + ' সেকেন্ড অপেক্ষা • পুরস্কার <b>' + money(t.reward) + '</b>' +
        (kind === 'social' ? (t.repeatMode === 'once' ? ' • একবারই' : ' • প্রতিদিন') : '') +
        (kind === 'video' ? ' • দিনে ' + Math.max(1, t.dailyLimit || 1) + 'বার (' + todayThis + 'বার হয়েছে)' : '');
      return '<div class="card"><div class="row"><div class="grow">' +
        '<div class="title" style="font-weight:700">' + esc(t.title) + '</div>' +
        '<div class="small muted">' + meta + '</div></div>' +
        btn + '</div></div>';
    }).join('');
  }

  function scratchView() {
    var s = S.settings;
    var limit = s.scratchDailyLimit || 2;
    var left = Math.max(0, limit - claimsToday('scratch').length);
    var cardInner;
    if (scratchBusy) {
      cardInner = '<div class="scratch-card scratching"><span>ঘষা হচ্ছে…</span></div>';
    } else if (scratchResult) {
      cardInner = '<div class="scratch-card revealed"><span class="scratch-prize">' +
        (scratchResult.prize > 0 ? money(scratchResult.prize) : '০ টাকা') + '</span>' +
        '<span class="small muted">' + (scratchResult.prize > 0 ? 'ব্যালেন্সে যোগ হয়েছে' : 'এবার পুরস্কার পাননি') + '</span></div>';
    } else {
      cardInner = '<div class="scratch-card"><span>BD INCOME</span><span class="small">কার্ড ঘষে পুরস্কার দেখুন</span></div>';
    }
    return '<div class="card center"><h2>স্ক্র্যাচ কার্ড</h2>' +
      '<p class="muted">প্রতিদিন ' + limit + 'টি কার্ড। আজ বাকি আছে <b>' + left + 'টি</b>। সর্বোচ্চ পুরস্কার ' + money(5) + '।</p>' +
      cardInner +
      '<button class="btn gold" data-action="scratch" ' + (left <= 0 || scratchBusy ? 'disabled' : '') + '>' +
      (scratchBusy ? 'ঘষা হচ্ছে…' : left <= 0 ? 'আজকের কার্ড শেষ' : scratchResult ? 'আরেকটি কার্ড ঘষুন' : 'কার্ড ঘষুন') + '</button>' +
      (left <= 0 ? '<p class="small muted mt">আগামীকাল আবার ' + limit + 'টি কার্ড পাবেন।</p>' : '') +
      '</div>';
  }

  function proofView() {
    var head = '<div class="card"><h2>প্রুফ টাস্ক</h2>' +
      '<p class="muted" style="margin:0">কাজ শেষ করে প্রুফ জমা দিন। অ্যাডমিন যাচাই করে অনুমোদন দিলেই পুরস্কার ব্যালেন্সে যোগ হবে।</p></div>';
    if (!S.proofTasks.length) {
      return head + '<div class="card"><div class="empty"><div class="big">এখনো কোনো প্রুফ টাস্ক নেই</div>' +
        'অ্যাডমিন টাস্ক যোগ করলেই এখানে দেখা যাবে।</div></div>' + proofHistory();
    }
    return head + S.proofTasks.map(function (t) {
      var mine = S.proofSubmissions.filter(function (s) { return s.taskId === t.id; });
      var pending = mine.some(function (s) { return s.status === 'pending'; });
      var approved = mine.some(function (s) { return s.status === 'approved'; });
      var body;
      if (approved) body = '<span class="badge green">পুরস্কার পেয়েছেন</span>';
      else if (pending) body = '<span class="badge gold">যাচাইয়ের অপেক্ষায় আছে</span>';
      else {
        body = '<form data-form="proof"><input type="hidden" name="taskId" value="' + t.id + '">' +
          '<label class="field">প্রুফ লিখুন <span class="hint">(যেমন: আপনার ইউজারনেম বা বিবরণ)</span>' +
          '<textarea name="proofText" rows="2" maxlength="1000"></textarea></label>' +
          '<label class="field">প্রুফ লিংক <span class="hint">(স্ক্রিনশটের লিংক থাকলে দিন)</span>' +
          '<input type="url" name="proofUrl" placeholder="https://..."></label>' +
          (SUPABASE_MODE ? '<p class="small muted">স্ক্রিনশট দিতে চাইলে ছবি আপলোড করে তার লিংক উপরে দিন।</p>'
            : '<label class="field">স্ক্রিনশট <span class="hint">(ছবি বেছে নিন)</span>' +
              '<input type="file" name="proofImage" accept="image/*"></label>') +
          '<button class="btn small-btn" type="submit">প্রুফ জমা দিন</button></form>';
      }
      return '<div class="card"><div class="row"><div class="grow">' +
        '<div class="title" style="font-weight:700">' + esc(t.title) + '</div>' +
        '<div class="small muted">' + esc(t.instructions || '') + '</div></div>' +
        '<b>' + money(t.reward) + '</b></div><div class="mt">' + body + '</div></div>';
    }).join('') + proofHistory();
  }
  function proofHistory() {
    if (!S.proofSubmissions.length) return '';
    return '<div class="card"><h3>আমার জমা দেওয়া প্রুফ</h3>' + S.proofSubmissions.map(function (s) {
      var task = S.proofTasks.find(function (t) { return t.id === s.taskId; });
      var badge = s.status === 'approved' ? '<span class="badge green">অনুমোদিত</span>'
        : s.status === 'rejected' ? '<span class="badge red">বাতিল</span>'
        : '<span class="badge gold">অপেক্ষমাণ</span>';
      return '<div class="list-row"><div class="grow"><div class="title">' +
        esc(s.taskTitle || (task ? task.title : 'প্রুফ টাস্ক')) + '</div>' +
        '<div class="small muted">' + fmtDate(s.createdAt) +
        (s.adminNote ? ' • ' + esc(s.adminNote) : '') + '</div></div>' + badge + '</div>';
    }).join('') + '</div>';
  }

  function spinView() {
    var s = S.settings;
    var left = Math.max(0, s.spinDailyLimit - claimsToday('spin').length);
    var colors = ['#E4F1EA', '#FBF2D9', '#FFFFFF', '#E4F1EA', '#FBF2D9', '#FFFFFF', '#FBE9E8', '#FFF3CF'];
    var gradient = 'conic-gradient(from -22.5deg, ' + C.SPIN_SEGMENTS.map(function (seg, i) {
      return colors[i] + ' ' + (i * 45) + 'deg ' + ((i + 1) * 45) + 'deg';
    }).join(', ') + ')';
    var labels = C.SPIN_SEGMENTS.map(function (seg, i) {
      var angle = i * 45;
      return '<span class="wheel-label" style="transform:rotate(' + angle + 'deg) translate(58px,-50%) rotate(90deg)">' +
        (seg.prize === 0 ? '০' : '৳' + seg.prize) + '</span>';
    }).join('');
    return '<div class="card center"><h2>স্পিন করুন</h2>' +
      '<p class="muted">প্রতিদিন ' + s.spinDailyLimit + 'টি ফ্রি স্পিন। আজ বাকি আছে <b>' + left + 'টি</b>। সর্বোচ্চ পুরস্কার ' + money(10) + '।</p>' +
      '<div class="wheel-wrap"><div class="wheel-pointer"></div>' +
      '<div id="wheel" style="background:' + gradient + ';transform:rotate(' + spinRotation + 'deg)">' + labels + '</div>' +
      '<div class="wheel-center">BD<br>INCOME</div></div>' +
      (spinResult ? '<div class="success-box">' + esc(spinResult) + '</div>' : '') +
      '<button class="btn gold" data-action="spin" ' + (left <= 0 || spinBusy ? 'disabled' : '') + '>' +
      (spinBusy ? 'ঘুরছে…' : left <= 0 ? 'আজকের স্পিন শেষ' : 'স্পিন করুন') + '</button>' +
      (left <= 0 ? '<p class="small muted mt">আগামীকাল আবার ' + s.spinDailyLimit + 'টি স্পিন পাবেন।</p>' : '') +
      '</div>';
  }

  function mysteryView() {
    var s = S.settings;
    var limit = s.mysteryDailyLimit == null ? 1 : s.mysteryDailyLimit;
    var left = Math.max(0, limit - claimsToday('mystery').length);
    var maxPrize = s.mysteryMaxPrize == null ? 10 : s.mysteryMaxPrize;
    var boxInner;
    if (mysteryBusy) {
      boxInner = '<div class="mystery-box opening"><span>বাক্স খোলা হচ্ছে…</span></div>';
    } else if (mysteryResult) {
      boxInner = '<div class="mystery-box revealed"><span class="mystery-prize">' +
        (mysteryResult.prize > 0 ? money(mysteryResult.prize) : '০ টাকা') + '</span>' +
        '<span class="small muted">' + (mysteryResult.prize > 0 ? 'ব্যালেন্সে যোগ হয়েছে' : 'এবার পুরস্কার পাননি') + '</span></div>';
    } else {
      boxInner = '<div class="mystery-box"><span class="mystery-q">?</span>' +
        '<span class="small">বাক্সে কী আছে কেউ জানে না!</span></div>';
    }
    return '<div class="card center"><h2>মিস্ট্রি বক্স</h2>' +
      '<p class="muted">প্রতিদিন ' + limit + 'টি ফ্রি বক্স। আজ বাকি আছে <b>' + left + 'টি</b>। ' +
      'পুরস্কার ০–' + money(maxPrize) + ' পর্যন্ত হতে পারে।</p>' +
      boxInner +
      '<button class="btn gold" data-action="mystery" ' + (left <= 0 || mysteryBusy ? 'disabled' : '') + '>' +
      (mysteryBusy ? 'খোলা হচ্ছে…' : left <= 0 ? 'আজকের বক্স শেষ' : mysteryResult ? 'আরেকটি বক্স খুলুন' : 'বক্স খুলুন') + '</button>' +
      (left <= 0 ? '<p class="small muted mt">আগামীকাল আবার ' + limit + 'টি বক্স পাবেন।</p>' : '') +
      '</div>';
  }

  function mathView() {
    var s = S.settings;
    var limit = s.mathDailyLimit == null ? 10 : s.mathDailyLimit;
    var left = Math.max(0, limit - claimsToday('math').length);
    var reward = s.mathReward == null ? 0.5 : s.mathReward;
    var head = '<div class="card center"><h2>গণিত টাস্ক</h2>' +
      '<p class="muted">সহজ যোগ, বিয়োগ আর গুণ — সঠিক উত্তরে <b>' + money(reward) + '</b>। ' +
      'ভুল উত্তরেও একটি সুযোগ শেষ হবে। আজ বাকি আছে <b>' + left + 'টি</b>।</p>';
    if (mathSession && mathSession.result) {
      var r = mathSession.result;
      return head + '<div class="' + (r.correct ? 'success-box' : 'error-box') + '">' +
        (r.correct ? 'সঠিক উত্তর! ' + money(r.reward) + ' ব্যালেন্সে যোগ হয়েছে।'
          : 'ভুল উত্তর। সঠিক উত্তর ছিল ' + r.correctAnswer + '।') + '</div>' +
        (left > 0 ? '<button class="btn" data-action="math-start">পরের প্রশ্ন</button>' : '') +
        '</div>';
    }
    if (mathSession && mathSession.challengeId) {
      return head + '<div class="math-question">' + esc(mathSession.question) + '</div>' +
        '<form data-form="math-answer" class="copy-row" style="max-width:320px;margin:0 auto">' +
        '<input type="number" name="answer" required inputmode="numeric" placeholder="উত্তর লিখুন" autofocus>' +
        '<button class="btn" type="submit">জমা দিন</button></form></div>';
    }
    return head + (left > 0
      ? '<button class="btn" data-action="math-start">প্রশ্ন নিন</button>'
      : '<p class="badge gold">আজকের গণিত টাস্ক শেষ — আগামীকাল আবার আসুন</p>') + '</div>';
  }

  function memoryView() {
    var s = S.settings;
    var limit = s.memoryDailyLimit == null ? 3 : s.memoryDailyLimit;
    var left = Math.max(0, limit - claimsToday('memory').length);
    var reward = s.memoryReward == null ? 1 : s.memoryReward;
    var head = '<div class="card center"><h2>মেমোরি গেম</h2>' +
      '<p class="muted">৫টি সংখ্যা ৪ সেকেন্ড দেখানো হবে — মনে রেখে ঠিকঠাক বসান, পাবেন <b>' +
      money(reward) + '</b>। ভুল হলেও একটি সুযোগ শেষ হবে। আজ বাকি আছে <b>' + left + 'টি রাউন্ড</b>।</p>';
    if (memorySession && memorySession.phase === 'done') {
      var r = memorySession.result;
      return head + '<div class="' + (r.correct ? 'success-box' : 'error-box') + '">' +
        (r.correct ? 'দারুণ! ঠিকঠাক মনে রেখেছেন। ' + money(r.reward) + ' ব্যালেন্সে যোগ হয়েছে।'
          : 'মিলল না। আবার চেষ্টা করুন!') + '</div>' +
        (left > 0 ? '<button class="btn" data-action="memory-start">আবার খেলুন</button>' : '') +
        '</div>';
    }
    if (memorySession && memorySession.phase === 'show') {
      return head + '<p class="small muted">মনে রাখুন…</p>' +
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
      return head + '<p class="small muted">যে সংখ্যাগুলো দেখেছিলেন, সেগুলো বসান:</p>' +
        '<div class="memory-sequence input">' + slots + '</div>' +
        '<div class="memory-pad">' + pad +
        '<button type="button" class="memory-key plain" data-action="memory-clear">মুছুন</button>' +
        '<button type="button" class="memory-key plain" data-action="memory-back">←</button>' +
        '</div></div>';
    }
    return head + (left > 0
      ? '<button class="btn" data-action="memory-start">খেলা শুরু করুন</button>'
      : '<p class="badge gold">আজকের মেমোরি গেম শেষ — আগামীকাল আবার আসুন</p>') + '</div>';
  }

  function hourlyInfo() {
    if (S.hourly) return S.hourly;
    var s = S.settings;
    return {
      claimedToday: claimsToday('hourly').length,
      limit: s.hourlyDailyLimit == null ? 8 : s.hourlyDailyLimit,
      reward: s.hourlyBonus == null ? 0.5 : s.hourlyBonus,
      nextAvailableAt: null, canClaim: true
    };
  }
  function hourlyView() {
    var h = hourlyInfo();
    var left = Math.max(0, h.limit - h.claimedToday);
    var body;
    if (left <= 0) {
      body = '<p class="badge gold">আজকের ঘণ্টার বোনাস শেষ — আগামীকাল আবার আসুন</p>';
    } else if (h.canClaim) {
      body = '<button class="btn gold" data-action="hourly-claim">বোনাস নিন — ' + money(h.reward) + '</button>';
    } else {
      body = '<p class="muted">পরবর্তী বোনাস পেতে অপেক্ষা করুন:</p>' +
        '<div class="hourly-countdown" id="hourlyCountdown" data-next="' +
        esc(h.nextAvailableAt || '') + '">--:--</div>' +
        '<button class="btn gold" disabled>অপেক্ষা করুন…</button>';
    }
    return '<div class="card center"><h2>ঘণ্টার বোনাস</h2>' +
      '<p class="muted">প্রতি ঘণ্টায় একবার <b>' + money(h.reward) + '</b> ফ্রি বোনাস। ' +
      'দিনে সর্বোচ্চ ' + h.limit + 'বার — আজ নিয়েছেন ' + h.claimedToday + 'বার, বাকি আছে <b>' + left + 'বার</b>।</p>' +
      body + '</div>';
  }

  function ticketStatusBadge(status) {
    return status === 'answered' ? '<span class="badge green">উত্তর এসেছে</span>'
      : status === 'closed' ? '<span class="badge">বন্ধ</span>'
      : '<span class="badge gold">অপেক্ষমাণ</span>';
  }
  function supportView() {
    var tickets = S.tickets || [];
    var open = tickets.filter(function (t) { return t.status !== 'closed'; }).length;
    var html = '<h2 style="margin:2px 2px 12px">সাপোর্ট টিকিট</h2>' +
      '<div class="card"><h3>নতুন টিকিট খুলুন</h3>' +
      '<p class="muted small">সমস্যাটা লিখে পাঠান — অ্যাডমিন উত্তর দিলে নোটিফিকেশন পাবেন। ' +
      'একসঙ্গে সর্বোচ্চ ৩টি টিকিট খোলা রাখা যায় (এখন খোলা আছে ' + open + 'টি)।</p>' +
      '<form data-form="ticket-create">' +
      '<label class="field">বিষয়<input type="text" name="subject" required minlength="3" maxlength="120" ' +
      'placeholder="যেমন: উইথড্র পেমেন্ট পাইনি"></label>' +
      '<label class="field">বিস্তারিত লিখুন<textarea name="message" required minlength="5" maxlength="1000" rows="4" ' +
      'placeholder="সমস্যাটা বিস্তারিত লিখুন"></textarea></label>' +
      '<button class="btn" type="submit">টিকিট পাঠান</button></form></div>';
    html += '<div class="card"><h3>আমার টিকিট (' + tickets.length + 'টি)</h3>' +
      (tickets.length ? tickets.map(function (t) {
        return '<div class="list-row"><div class="grow">' +
          '<div class="title">' + esc(t.subject) + '</div>' +
          '<div class="small muted">' + esc(t.message) + '</div>' +
          (t.adminReply ? '<div class="ticket-reply"><b>অ্যাডমিনের উত্তর:</b> ' + esc(t.adminReply) + '</div>' : '') +
          '<div class="small muted">' + fmtDate(t.createdAt) + '</div></div>' +
          '<div style="text-align:right">' + ticketStatusBadge(t.status) +
          (t.status !== 'closed'
            ? '<div class="mt"><button class="btn plain small-btn" data-action="ticket-close" data-id="' + t.id + '">বন্ধ করুন</button></div>'
            : '') + '</div></div>';
      }).join('')
        : '<div class="empty"><div class="big">কোনো টিকিট নেই</div>সমস্যা হলে উপরের ফর্ম থেকে জানান।</div>') +
      '</div>';
    return html;
  }

  /* ---------------- wallet / refer / profile ---------------- */
  function walletView() {
    var s = S.settings, u = S.user;
    var html = '<h2 style="margin:2px 2px 12px">ওয়ালেট</h2>' +
      '<div class="card wallet-card"><div class="label">বর্তমান ব্যালেন্স</div>' +
      '<div class="amount">' + money(u.balance) + '</div>' +
      '<div class="wallet-stats"><div><div class="n">' + money(u.totalEarned) + '</div><div class="t">মোট আয়</div></div>' +
      '<div><div class="n">' + money(u.totalWithdrawn) + '</div><div class="t">মোট উইথড্র</div></div></div></div>';
    var wdMin = S.minWithdrawForUser == null ? s.minWithdraw : S.minWithdrawForUser;
    html += '<div class="card"><h3>টাকা তুলুন (উইথড্র)</h3>' +
      '<p class="muted small">সর্বনিম্ন <b>' + money(wdMin) + '</b> উত্তোলন করা যাবে। ' +
      'রিকোয়েস্ট পাঠালে ব্যালেন্স থেকে টাকা কেটে রাখা হবে; ' +
      'অ্যাডমিন যাচাই করে পেমেন্ট পাঠাবেন। বাতিল হলে টাকা ব্যালেন্সে ফেরত যাবে।</p>' +
      '<form data-form="withdraw"><div class="form-grid">' +
      '<label class="field">মাধ্যম<select name="method" id="wdMethod"><option value="bKash">bKash</option>' +
      '<option value="Nagad">Nagad</option><option value="recharge">মোবাইল রিচার্জ</option></select></label>' +
      '<label class="field" id="wdOperatorWrap" hidden>অপারেটর<select name="operator" id="wdOperator">' +
      C.RECHARGE_OPERATORS.map(function (op) { return '<option value="' + op + '">' + op + '</option>'; }).join('') +
      '</select></label>' +
      '<label class="field">নম্বর<input type="tel" name="number" required maxlength="11" placeholder="01XXXXXXXXX"></label>' +
      '<label class="field">পরিমাণ (টাকা)<input type="number" name="amount" id="wdAmount" required min="' + wdMin + '" step="any" placeholder="' + wdMin + '"></label>' +
      '</div><button class="btn" type="submit">উইথড্র রিকোয়েস্ট পাঠান</button></form></div>';
    if (S.withdraws.length) {
      html += '<div class="card"><h3>উইথড্র ইতিহাস</h3>' + S.withdraws.map(function (w) {
        var badge = w.status === 'paid' ? '<span class="badge green">পেমেন্ট হয়েছে</span>'
          : w.status === 'rejected' ? '<span class="badge red">বাতিল</span>'
          : '<span class="badge gold">অপেক্ষমাণ</span>';
        return '<div class="list-row"><div class="grow"><div class="title">' +
          esc(w.method === 'recharge' ? 'মোবাইল রিচার্জ (' + (w.operator || '') + ')' : w.method) +
          ' • ' + esc(w.number) + '</div>' +
          '<div class="small muted">' + fmtDate(w.createdAt) + (w.note ? ' • ' + esc(w.note) : '') + '</div></div>' +
          '<div style="text-align:right"><div style="font-weight:700">' + money(w.amount) + '</div>' + badge + '</div></div>';
      }).join('') + '</div>';
    }
    html += '<div class="card"><h3>সব লেনদেন</h3>' +
      (S.ledger.length ? S.ledger.map(ledgerRow).join('')
        : '<div class="empty"><div class="big">এখনো কোনো লেনদেন নেই</div>কুইজ বা স্পিন দিয়ে আয় শুরু করুন।</div>') +
      '</div>';
    return html;
  }

  function referView() {
    var s = S.settings;
    var paid = S.referrals.filter(function (r) { return r.status !== 'pending'; });
    var pending = S.referrals.filter(function (r) { return r.status === 'pending'; });
    var totalRefEarn = paid.reduce(function (sum, r) { return sum + r.amount; }, 0);
    var pendingAmount = pending.reduce(function (sum, r) { return sum + r.amount; }, 0);
    var html = '<h2 style="margin:2px 2px 12px">রেফার করে আয় করুন</h2>' +
      '<div class="card center"><p class="muted" style="margin-top:0">বন্ধু আপনার কোডে অ্যাকাউন্ট খুলে টেলিগ্রামে জয়েন করে<br>' +
      'প্রথম আয়ের কাজ শেষ করলেই <b style="font-size:20px;color:var(--green-dark)">' + money(s.referralBonus) + '</b><br>' +
      'আপনার ব্যালেন্সে যোগ হবে। ততদিন বোনাস অপেক্ষমাণ থাকবে।</p>' +
      '<div class="refer-code">' + esc(S.user.referralCode) + '</div>' +
      '<p><button class="btn plain small-btn" data-action="copy" data-text="' + esc(S.user.referralCode) + '">' + ICONS.copy + ' কোড কপি করুন</button></p>' +
      '<div class="copy-row"><input type="text" readonly value="' + esc(referLink()) + '" id="referLinkInput">' +
      '<button class="btn" data-action="copy" data-text="' + esc(referLink()) + '">লিংক কপি</button></div>' +
      '<p class="small muted">লিংকটি বন্ধুদের পাঠান — লিংক থেকে অ্যাকাউন্ট খুললে কোড নিজে থেকেই বসে যাবে।</p>' +
      '<hr class="sep"><p style="margin:0">এর পাশাপাশি রেফার করা বন্ধুর প্রতিটি আয়ের <b>' +
      (s.referralCommissionPercent == null ? 5 : s.referralCommissionPercent) +
      '% কমিশন</b> আপনি পাবেন।<br>এ পর্যন্ত মোট কমিশন পেয়েছেন <b>' +
      money(S.commissionTotal || 0) + '</b>।</p>' +
      '<p class="small muted" style="margin:8px 0 0">আর আপনার রেফার করা বন্ধু যাদের রেফার করবে, ' +
      'তাদের আয়ের <b>' + (s.referralCommission2Percent == null ? 2 : s.referralCommission2Percent) +
      '% ২য় লেভেল কমিশন</b>ও আপনি পাবেন। এ পর্যন্ত ২য় লেভেল কমিশন পেয়েছেন <b>' +
      money(S.commission2Total || 0) + '</b>।</p></div>';
    html += '<div class="card"><h3>আপনার রেফার (' + S.referrals.length + ' জন • পেয়েছেন ' + money(totalRefEarn) +
      (pending.length ? ' • অপেক্ষমাণ ' + money(pendingAmount) : '') + ')</h3>' +
      (S.referrals.length ? S.referrals.map(function (r) {
        var isPending = r.status === 'pending';
        return '<div class="list-row"><div class="grow"><div class="title">' + esc(r.referredName || 'নতুন ইউজার') + '</div>' +
          '<div class="small muted">' + fmtDate(r.createdAt) +
          (isPending ? ' • টেলিগ্রাম জয়েন ও প্রথম আয়ের অপেক্ষায়' : '') +
          (r.commissionEarned ? ' • কমিশন পেয়েছেন ' + money(r.commissionEarned) : '') + '</div></div>' +
          (isPending
            ? '<span class="badge gold">অপেক্ষমাণ ' + money(r.amount) + '</span>'
            : '<span class="amount-plus">+' + money(r.amount).replace('৳ ', '৳') + '</span>') + '</div>';
      }).join('') : '<div class="empty"><div class="big">এখনো কেউ আপনার কোডে যোগ দেয়নি</div>লিংকটি শেয়ার করে প্রথম রেফার বোনাস নিন।</div>') +
      '</div>';
    return html;
  }

  function profileView() {
    var u = S.user;
    return '<h2 style="margin:2px 2px 12px">প্রোফাইল</h2><div class="card">' +
      '<div class="row"><img src="logo-192.png" alt="" style="width:58px;height:58px;border-radius:14px">' +
      '<div class="grow"><div style="font-weight:700;font-size:19px">' + esc(u.name) + '</div>' +
      '<div class="small muted">' + esc(u.email) + ' • ' + esc(u.phone) + '</div>' +
      '<div class="small muted">যোগ দিয়েছেন ' + fmtDate(u.createdAt) + '</div></div></div></div>' +
      '<div class="card">' +
      '<div class="list-row"><div class="grow"><div class="title">ব্যালেন্স</div></div><b>' + money(u.balance) + '</b></div>' +
      '<div class="list-row"><div class="grow"><div class="title">আপনার লেভেল</div>' +
        '<div class="small muted">রেফার ও মোট আয় বাড়লে লেভেল বাড়বে, প্রতি লেভেলে বোনাস ' + money(S.settings.levelBonus || 10) + '</div></div>' +
        levelBadge(u) + '</div>' +
      '<div class="list-row"><div class="grow"><div class="title">আপনার প্ল্যান</div>' +
        '<div class="small muted">' + (currentPlan()
          ? planName(currentPlan().plan) + ' — মেয়াদ ' + fmtDate(currentPlan().expiresAt) + ' পর্যন্ত'
          : 'প্ল্যান নিলে প্রতিটি আয়ে বাড়তি বোনাস পাবেন') + '</div></div>' +
        (currentPlan() ? planBadge() + ' ' : '') +
        '<button class="btn gold small-btn" data-action="go" data-view="plans">' + ICONS.crown + ' প্ল্যান</button></div>' +
      '<div class="list-row"><div class="grow"><div class="title">রেফার কোড</div></div><b>' + esc(u.referralCode) + '</b></div>' +
      '<div class="list-row"><div class="grow"><div class="title">টেলিগ্রাম জয়েন</div></div>' +
        (u.telegramJoined ? '<span class="badge green">জয়েন করেছেন</span>' : '<span class="badge red">জয়েন করেননি</span>') + '</div>' +
      '<div class="list-row"><div class="grow"><div class="title">ডার্ক মোড</div>' +
        '<div class="small muted">চোখের আরামের জন্য গাঢ় রঙের থিম</div></div>' +
        '<button class="btn plain small-btn" data-action="theme-toggle">' +
        (currentTheme() === 'dark' ? ICONS.sun + ' লাইট মোড' : ICONS.moon + ' ডার্ক মোড') + '</button></div>' +
      '<div class="list-row"><div class="grow"><div class="title">সাপোর্ট টিকিট</div>' +
        '<div class="small muted">সমস্যা জানান, অ্যাডমিন উত্তর দেবেন</div></div>' +
        '<button class="btn plain small-btn" data-action="go" data-view="support">' +
        ICONS.support + ' টিকিট খুলুন</button></div>' +
      '<div class="list-row"><div class="grow"><div class="title">টেলিগ্রাম চ্যানেল</div>' +
        '<div class="small muted">আপডেট ও পেমেন্টের খবরের জন্য চ্যানেলে জয়েন করুন</div></div>' +
        '<a class="btn gold small-btn" href="' + esc(telegramLink()) + '" target="_blank" rel="noopener">' +
        ICONS.telegram + ' জয়েন করুন</a></div>' +
      '</div>' + apkDownloadCard() + supportCard() +
      '<button class="btn danger block" data-action="logout">লগআউট করুন</button>';
  }

  function notificationsView() {
    var list = S.notifications || [];
    return '<h2 style="margin:2px 2px 12px">নোটিফিকেশন</h2>' +
      (S.unreadNotifications > 0
        ? '<p><button class="btn plain small-btn" data-action="mark-read">সব পড়া হয়েছে হিসেবে চিহ্নিত করুন (' +
          S.unreadNotifications + 'টি নতুন)</button></p>' : '') +
      '<div class="card">' +
      (list.length ? list.map(function (n) {
        return '<div class="list-row' + (n.read ? '' : ' notif-unread') + '">' +
          '<span class="ic">' + ICONS.bell + '</span>' +
          '<div class="grow"><div class="title">' + esc(n.title) +
          (n.read ? '' : ' <span class="badge gold">নতুন</span>') + '</div>' +
          '<div class="small muted">' + esc(n.body) + '</div>' +
          '<div class="small muted">' + fmtDate(n.createdAt) + '</div></div></div>';
      }).join('')
        : '<div class="empty"><div class="big">কোনো নোটিফিকেশন নেই</div>নতুন খবর এলে এখানে দেখা যাবে।</div>') +
      '</div>';
  }

  /* ---------------- admin views ---------------- */
  function adminGateView() {
    if (SUPABASE_MODE) {
      if (!S.user) {
        return '<div class="auth-wrap"><div class="card center">' +
          '<img class="auth-logo" src="logo-512.png" alt="">' +
          '<h2>অ্যাডমিন প্যানেল</h2><p class="muted">অ্যাডমিন অ্যাকাউন্ট দিয়ে আগে লগইন করুন, তারপর এই পেজে আসুন।</p>' +
          '<a class="btn block" href="#" data-action="go" data-view="home">লগইন পেজে যান</a></div></div>';
      }
      return '<div class="auth-wrap"><div class="card center">' +
        '<img class="auth-logo" src="logo-512.png" alt="">' +
        '<h2>অ্যাডমিন অনুমতি নেই</h2><p class="muted">এই অ্যাকাউন্টটি (' + esc(S.user.email) + ') অ্যাডমিন নয়। ' +
        'Supabase ড্যাশবোর্ডের SQL Editor-এ নিচের কমান্ডটি চালিয়ে নিজেকে অ্যাডমিন করুন:</p>' +
        '<div class="refer-code" style="font-size:13px;letter-spacing:0;text-align:left;word-break:break-all">' +
        'update public.profiles set is_admin = true where email = \'' + esc(S.user.email) + '\';</div>' +
        '<p class="mt"><button class="btn" data-action="reload">হয়ে গেছে, আবার চেক করুন</button></p></div></div>';
    }
    return '<div class="auth-wrap"><div class="card center">' +
      '<img class="auth-logo" src="logo-512.png" alt="">' +
      '<h2>অ্যাডমিন প্যানেল</h2><p class="muted">অ্যাডমিন পাসওয়ার্ড দিন।</p>' +
      (authError ? '<div class="error-box">' + esc(authError) + '</div>' : '') +
      '<form data-form="admin-login"><label class="field" style="text-align:left">পাসওয়ার্ড' +
      '<input type="password" name="password" required autocomplete="current-password" placeholder="••••••••"></label>' +
      '<button class="btn block" type="submit">প্যানেলে ঢুকুন</button></form></div></div>';
  }

  function adminView() {
    if (!S.admin) return adminGateView();
    var tabs = [['dashboard', 'ড্যাশবোর্ড'], ['withdraws', 'উইথড্র'], ['users', 'ইউজার'],
      ['quiz', 'কুইজ'], ['ad', 'অ্যাড টাস্ক'], ['youtube', 'ইউটিউব টাস্ক'],
      ['social', 'সোশ্যাল টাস্ক'], ['video', 'ভিডিও টাস্ক'], ['proof', 'প্রুফ টাস্ক'],
      ['promo', 'প্রোমো কোড'], ['contest', 'কুইজ প্রতিযোগিতা'],
      ['luckydraw', 'লাকি ড্র'], ['tickets', 'সাপোর্ট টিকিট'],
      ['plans', 'প্ল্যান অর্ডার'],
      ['notifications', 'নোটিফিকেশন'], ['reports', 'রিপোর্ট'],
      ['settings', 'সেটিংস'], ['ledger', 'লেজার ও ব্যাকআপ']];
    var html = '<div class="admin-head"><img src="logo-192.png" alt="">' +
      '<div class="grow"><h1>অ্যাডমিন প্যানেল</h1><div class="small muted">' +
      (SUPABASE_MODE ? 'Supabase ডাটাবেস সংযুক্ত — সব ইউজারের ডাটা এখানে।'
        : 'লোকাল প্রিভিউ মোড — ডাটা শুধু এই ব্রাউজারে। সবার জন্য লাইভ করতে README অনুযায়ী Supabase যোগ করুন।') +
      '</div></div>' +
      (SUPABASE_MODE ? '' : '<button class="btn plain small-btn" data-action="admin-logout">প্যানেল থেকে বের হন</button>') +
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
      statCard(st.totalUsers, 'মোট ইউজার') +
      statCard(money(st.totalBalance), 'ইউজারদের মোট ব্যালেন্স (দায়)') +
      statCard(money(st.totalEarned), 'মোট আয় দেওয়া হয়েছে') +
      statCard(money(st.totalWithdrawn), 'মোট পেমেন্ট করা হয়েছে') +
      statCard(st.pendingWithdraws + 'টি', 'অপেক্ষমাণ উইথড্র (' + money(st.pendingAmount) + ')') +
      statCard(st.todayClaims + 'টি', 'আজকের সম্পন্ন টাস্ক') +
      statCard(money(st.todayEarned), 'আজকের দেওয়া পুরস্কার') +
      statCard((st.pendingProofs || 0) + 'টি', 'অপেক্ষমাণ প্রুফ যাচাই') +
      statCard((st.pendingReferrals || 0) + 'টি', 'অপেক্ষমাণ রেফার বোনাস') +
      statCard((st.openTickets || 0) + 'টি', 'খোলা সাপোর্ট টিকিট') +
      statCard((st.drawTicketsThisWeek || 0) + 'টি', 'এই সপ্তাহের লাকি ড্র টিকিট') +
      statCard((st.pendingPlanOrders || 0) + 'টি', 'অপেক্ষমাণ প্ল্যান অর্ডার') +
      statCard((st.activePlans || 0) + ' জন', 'প্ল্যান চালু আছে') +
      statCard(SUPABASE_MODE ? 'Supabase' : 'লোকাল', 'ডাটাবেস মোড') +
      '</div>';
    var pending = S.admin.withdraws.filter(function (w) { return w.status === 'pending'; });
    html += '<div class="card"><h3>অপেক্ষমাণ উইথড্র</h3>' +
      (pending.length ? pending.slice(0, 5).map(adminWithdrawRow).join('')
        : '<p class="muted">কোনো উইথড্র অপেক্ষমাণ নেই।</p>') + '</div>';
    html += '<div class="card"><h3>সাম্প্রতিক ইউজার</h3>' +
      (S.admin.users.length ? S.admin.users.slice(0, 5).map(function (u) {
        return '<div class="list-row"><div class="grow"><div class="title">' + esc(u.name) + '</div>' +
          '<div class="small muted">' + esc(u.phone) + ' • ' + fmtDate(u.createdAt) + '</div></div><b>' + money(u.balance) + '</b></div>';
      }).join('') : '<p class="muted">এখনো কোনো ইউজার নেই।</p>') + '</div>';
    return html;
  }
  function adminWithdrawRow(w) {
    var badge = w.status === 'paid' ? '<span class="badge green">পেমেন্ট হয়েছে</span>'
      : w.status === 'rejected' ? '<span class="badge red">বাতিল</span>' : '<span class="badge gold">অপেক্ষমাণ</span>';
    var actions = w.status === 'pending'
      ? '<div class="row"><button class="btn small-btn" data-action="wd-approve" data-id="' + w.id + '">পেমেন্ট হয়েছে</button>' +
        '<button class="btn danger small-btn" data-action="wd-reject" data-id="' + w.id + '">বাতিল (ফেরত)</button></div>' : '';
    return '<div class="list-row"><div class="grow"><div class="title">' + esc(w.userName || '') + ' — ' + money(w.amount) + '</div>' +
      '<div class="small muted">' +
      esc(w.method === 'recharge' ? 'মোবাইল রিচার্জ (' + (w.operator || '') + ')' : w.method) +
      ' ' + esc(w.number) + ' • ' + fmtDate(w.createdAt) +
      (w.note ? ' • ' + esc(w.note) : '') + '</div></div>' + badge + actions + '</div>';
  }
  function adminWithdraws() {
    return '<div class="card"><h3>সব উইথড্র রিকোয়েস্ট</h3>' +
      '<p class="muted small">আগে নিজের bKash/Nagad থেকে টাকা পাঠান (রিচার্জ হলে অপারেটরে রিচার্জ করুন), তারপর “পেমেন্ট হয়েছে” চাপুন। বাতিল করলে টাকা ইউজারের ব্যালেন্সে ফেরত যাবে।</p>' +
      (S.admin.withdraws.length ? S.admin.withdraws.map(adminWithdrawRow).join('')
        : '<div class="empty"><div class="big">কোনো উইথড্র রিকোয়েস্ট নেই</div></div>') + '</div>';
  }
  function adminPlans() {
    var orders = S.admin.planOrders || [];
    var pending = orders.filter(function (o) { return o.status === 'pending'; });
    function row(o) {
      var badge = o.status === 'approved' ? '<span class="badge green">চালু হয়েছে</span>'
        : o.status === 'rejected' ? '<span class="badge red">বাতিল</span>'
        : '<span class="badge gold">অপেক্ষমাণ</span>';
      var actions = o.status === 'pending'
        ? '<div class="row"><button class="btn small-btn" data-action="plan-approve" data-id="' + o.id + '">অনুমোদন করুন</button>' +
          '<button class="btn danger small-btn" data-action="plan-reject" data-id="' + o.id + '">বাতিল</button></div>' : '';
      return '<div class="list-row"><div class="grow"><div class="title">' +
        esc(o.userName || '') + ' — ' + planName(o.plan) + ' প্ল্যান, ' + money(o.amount) + '</div>' +
        '<div class="small muted">পাঠিয়েছেন: ' + esc(o.senderNumber) + ' • TrxID: <b>' + esc(o.trxId) +
        '</b> • ' + fmtDate(o.createdAt) + '</div></div>' + badge + actions + '</div>';
    }
    return '<div class="card"><h3>প্ল্যান অর্ডার (' + pending.length + 'টি অপেক্ষমাণ)</h3>' +
      '<p class="muted small">আগে নিজের ' + esc(S.settings.planPaymentMethod || 'bKash') +
      ' অ্যাপে TrxID মিলিয়ে টাকা এসেছে কিনা দেখুন, তারপর অনুমোদন করুন — প্ল্যান সঙ্গে সঙ্গে চালু হবে।</p>' +
      (orders.length ? orders.map(row).join('')
        : '<div class="empty"><div class="big">কোনো প্ল্যান অর্ডার নেই</div></div>') + '</div>';
  }
  function adminUsers() {
    var q = adminUserSearch.toLowerCase();
    var users = S.admin.users.filter(function (u) {
      return !q || u.name.toLowerCase().indexOf(q) > -1 || u.phone.indexOf(q) > -1 || u.email.indexOf(q) > -1;
    });
    var html = '<div class="card"><h3>ইউজার (' + S.admin.users.length + ' জন)</h3>' +
      '<input type="text" id="userSearch" placeholder="নাম, নম্বর বা ইমেইল দিয়ে খুঁজুন" value="' + esc(adminUserSearch) + '">';
    if (adminAdjustUserId) {
      var target = S.admin.users.find(function (u) { return u.id === adminAdjustUserId; });
      if (target) {
        html += '<form data-form="adjust" class="mt"><div class="notice-box" style="margin-bottom:10px">' +
          esc(target.name) + ' — বর্তমান ব্যালেন্স ' + money(target.balance) +
          '। যোগ করতে ধনাত্মক, কাটতে ঋণাত্মক সংখ্যা লিখুন (যেমন: -20)।</div>' +
          '<input type="hidden" name="userId" value="' + target.id + '">' +
          '<div class="form-grid"><label class="field">পরিমাণ (টাকা)<input type="number" name="amount" required step="any" placeholder="50"></label>' +
          '<label class="field">কারণ<input type="text" name="reason" placeholder="যেমন: উৎসব বোনাস"></label></div>' +
          '<div class="row"><button class="btn small-btn" type="submit">ব্যালেন্স আপডেট করুন</button>' +
          '<button class="btn plain small-btn" type="button" data-action="adjust-cancel">বাতিল</button></div></form>';
      }
    }
    html += '<div class="table-scroll mt"><table class="admin-table"><thead><tr>' +
      '<th>নাম</th><th>যোগাযোগ</th><th>ব্যালেন্স</th><th>মোট আয়</th><th>রেফার কোড</th><th>প্ল্যান</th><th>অবস্থা</th><th>কাজ</th>' +
      '</tr></thead><tbody>' +
      users.map(function (u) {
        return '<tr><td><b>' + esc(u.name) + '</b><br><span class="small muted">' + fmtDate(u.createdAt) + '</span></td>' +
          '<td>' + esc(u.phone) + '<br><span class="small muted">' + esc(u.email) + '</span></td>' +
          '<td><b>' + money(u.balance) + '</b></td><td>' + money(u.totalEarned) + '</td>' +
          '<td>' + esc(u.referralCode) + '</td>' +
          '<td>' + (u.plan && u.plan !== 'free' && u.planExpiresAt && new Date(u.planExpiresAt) > new Date()
            ? '<span class="badge gold">' + planName(u.plan) + '</span><br><span class="small muted">' +
              fmtDate(u.planExpiresAt) + ' পর্যন্ত</span>'
            : '<span class="badge">Free</span>') +
          '<div class="row" style="margin-top:6px"><select id="planSet-' + u.id + '">' +
          '<option value="free">Free</option>' +
          PLAN_DEFS.map(function (d) {
            return '<option value="' + d.id + '"' + (u.plan === d.id ? ' selected' : '') + '>' + d.name + '</option>';
          }).join('') + '</select>' +
          '<button class="btn plain small-btn" data-action="plan-set" data-id="' + u.id + '">বসান</button></div></td>' +
          '<td>' + (u.banned ? '<span class="badge red">বন্ধ</span>' : '<span class="badge green">সক্রিয়</span>') +
          (u.telegramJoined ? '' : '<br><span class="badge gold">টেলিগ্রাম বাকি</span>') +
          (u.sameNetwork ? '<br><span class="badge red">একই নেটওয়ার্ক</span>' : '') + '</td>' +
          '<td><div class="row">' +
          '<button class="btn plain small-btn" data-action="adjust-open" data-id="' + u.id + '">ব্যালেন্স</button>' +
          '<button class="btn ' + (u.banned ? 'plain' : 'danger') + ' small-btn" data-action="ban-toggle" data-id="' + u.id + '" data-banned="' + (u.banned ? '1' : '0') + '">' +
          (u.banned ? 'চালু করুন' : 'বন্ধ করুন') + '</button></div></td></tr>';
      }).join('') + '</tbody></table></div>' +
      (users.length ? '' : '<div class="empty">কোনো ইউজার পাওয়া যায়নি।</div>') + '</div>';
    return html;
  }
  function adminQuiz() {
    var editing = editingQuizId ? S.admin.quizQuestions.find(function (q) { return q.id === editingQuizId; }) : null;
    var html = '<div class="card"><h3>' + (editing ? 'প্রশ্ন এডিট করুন' : 'নতুন প্রশ্ন যোগ করুন') + '</h3>' +
      '<form data-form="quiz"><input type="hidden" name="id" value="' + (editing ? editing.id : '') + '">' +
      '<label class="field">প্রশ্ন<input type="text" name="question" required value="' + esc(editing ? editing.question : '') + '"></label>' +
      '<div class="form-grid">' + [0, 1, 2, 3].map(function (i) {
        return '<label class="field">অপশন ' + ['ক', 'খ', 'গ', 'ঘ'][i] +
          '<input type="text" name="opt' + i + '" required value="' + esc(editing ? editing.options[i] : '') + '"></label>';
      }).join('') + '</div>' +
      '<div class="form-grid"><label class="field">সঠিক উত্তর<select name="answer">' +
      [0, 1, 2, 3].map(function (i) {
        return '<option value="' + i + '"' + (editing && editing.answer === i ? ' selected' : '') + '>অপশন ' + ['ক', 'খ', 'গ', 'ঘ'][i] + '</option>';
      }).join('') + '</select></label>' +
      '<label class="field">অবস্থা<select name="active"><option value="1"' + (!editing || editing.active ? ' selected' : '') + '>চালু</option>' +
      '<option value="0"' + (editing && !editing.active ? ' selected' : '') + '>বন্ধ</option></select></label></div>' +
      '<div class="row"><button class="btn small-btn" type="submit">' + (editing ? 'সেভ করুন' : 'প্রশ্ন যোগ করুন') + '</button>' +
      (editing ? '<button class="btn plain small-btn" type="button" data-action="quiz-edit-cancel">বাতিল</button>' : '') +
      '</div></form></div>';
    html += '<div class="card"><h3>সব প্রশ্ন (' + S.admin.quizQuestions.length + 'টি)</h3>' +
      S.admin.quizQuestions.map(function (q) {
        return '<div class="list-row"><div class="grow"><div class="title">' + esc(q.question) + '</div>' +
          '<div class="small muted">সঠিক: ' + esc(q.options[q.answer]) + (q.active ? '' : ' • বন্ধ আছে') + '</div></div>' +
          '<div class="row"><button class="btn plain small-btn" data-action="quiz-edit" data-id="' + q.id + '">এডিট</button>' +
          '<button class="btn danger small-btn" data-action="quiz-delete" data-id="' + q.id + '">মুছুন</button></div></div>';
      }).join('') + '</div>';
    return html;
  }
  function adminTasks(kind) {
    var isAd = kind === 'ad';
    var tasks = isAd ? S.admin.adTasks : S.admin.ytTasks;
    var editing = editingTask && editingTask.kind === kind
      ? tasks.find(function (t) { return t.id === editingTask.id; }) : null;
    var html = '<div class="card"><h3>' + (editing ? 'টাস্ক এডিট করুন' : (isAd ? 'নতুন অ্যাড টাস্ক' : 'নতুন ইউটিউব টাস্ক')) + '</h3>' +
      '<p class="muted small">' + (isAd
        ? 'আপনার আসল অ্যাডের লিংক দিন। ইউজার লিংক খুলে নির্দিষ্ট সময় অপেক্ষা করে পুরস্কার ক্লেইম করবে।'
        : 'আপনার চ্যানেলের লিংক দিন। সতর্কতা: পুরস্কারের বিনিময়ে সাবস্ক্রাইব করানো ইউটিউবের নীতিমালার বিরুদ্ধে যেতে পারে — দায়িত্ব আপনার।') + '</p>' +
      '<form data-form="task"><input type="hidden" name="kind" value="' + kind + '">' +
      '<input type="hidden" name="id" value="' + (editing ? editing.id : '') + '">' +
      '<label class="field">' + (isAd ? 'অ্যাডের টাইটেল' : 'চ্যানেলের নাম') +
      '<input type="text" name="title" required value="' + esc(editing ? editing.title : '') + '" placeholder="' +
      (isAd ? 'যেমন: আজকের স্পেশাল অফার' : 'যেমন: BD Income Official') + '"></label>' +
      '<label class="field">লিংক<input type="url" name="url" required value="' + esc(editing ? editing.url : '') + '" placeholder="https://..."></label>' +
      '<div class="form-grid">' +
      '<label class="field">অপেক্ষার সময় (সেকেন্ড)<input type="number" name="seconds" required min="3" max="600" value="' + (editing ? editing.seconds : (isAd ? 30 : 20)) + '"></label>' +
      '<label class="field">পুরস্কার (টাকা)<input type="number" name="reward" required min="0.5" step="any" value="' + (editing ? editing.reward : (isAd ? 1 : 5)) + '"></label>' +
      '<label class="field">অবস্থা<select name="active"><option value="1"' + (!editing || editing.active ? ' selected' : '') + '>চালু</option>' +
      '<option value="0"' + (editing && !editing.active ? ' selected' : '') + '>বন্ধ</option></select></label></div>' +
      '<div class="row"><button class="btn small-btn" type="submit">' + (editing ? 'সেভ করুন' : 'টাস্ক যোগ করুন') + '</button>' +
      (editing ? '<button class="btn plain small-btn" type="button" data-action="task-edit-cancel">বাতিল</button>' : '') +
      '</div></form></div>';
    html += '<div class="card"><h3>সব টাস্ক (' + tasks.length + 'টি)</h3>' +
      (tasks.length ? tasks.map(function (t) {
        return '<div class="list-row"><div class="grow"><div class="title">' + esc(t.title) + '</div>' +
          '<div class="small muted">' + esc(t.url) + '<br>' + t.seconds + ' সেকেন্ড • ' + money(t.reward) + (t.active ? '' : ' • বন্ধ আছে') + '</div></div>' +
          '<div class="row"><button class="btn plain small-btn" data-action="task-edit" data-kind="' + kind + '" data-id="' + t.id + '">এডিট</button>' +
          '<button class="btn danger small-btn" data-action="task-delete" data-kind="' + kind + '" data-id="' + t.id + '">মুছুন</button></div></div>';
      }).join('') : '<div class="empty"><div class="big">এখনো কোনো টাস্ক নেই</div>উপরের ফর্ম থেকে প্রথম টাস্ক যোগ করুন।</div>') + '</div>';
    return html;
  }
  function adminExtraTasks(kind) {
    var isSocial = kind === 'social';
    var tasks = isSocial ? (S.admin.socialTasks || []) : (S.admin.videoTasks || []);
    var editing = editingTask && editingTask.kind === kind
      ? tasks.find(function (t) { return t.id === editingTask.id; }) : null;
    var html = '<div class="card"><h3>' + (editing ? 'টাস্ক এডিট করুন' : (isSocial ? 'নতুন সোশ্যাল টাস্ক' : 'নতুন ভিডিও টাস্ক')) + '</h3>' +
      '<p class="muted small">' + (isSocial
        ? 'Facebook পেজ ফলো, Telegram গ্রুপ জয়েন, ওয়েবসাইট ভিজিট — যেকোনো লিংক দিন।'
        : 'ভিডিওর লিংক দিন। ইউজার নির্দিষ্ট সময় দেখে পুরস্কার ক্লেইম করবে।') + '</p>' +
      '<form data-form="extra-task"><input type="hidden" name="kind" value="' + kind + '">' +
      '<input type="hidden" name="id" value="' + (editing ? editing.id : '') + '">' +
      (isSocial ? '<label class="field">প্ল্যাটফর্ম<input type="text" name="platform" value="' +
        esc(editing ? editing.platform : '') + '" placeholder="যেমন: Facebook / Telegram / Website"></label>' : '') +
      '<label class="field">টাইটেল<input type="text" name="title" required value="' + esc(editing ? editing.title : '') + '"></label>' +
      '<label class="field">লিংক<input type="url" name="url" required value="' + esc(editing ? editing.url : '') + '" placeholder="https://..."></label>' +
      '<div class="form-grid">' +
      '<label class="field">অপেক্ষার সময় (সেকেন্ড)<input type="number" name="seconds" required min="3" max="600" value="' + (editing ? editing.seconds : 20) + '"></label>' +
      '<label class="field">পুরস্কার (টাকা)<input type="number" name="reward" required min="0.5" step="any" value="' + (editing ? editing.reward : 2) + '"></label>' +
      (isSocial
        ? '<label class="field">কতবার পাওয়া যাবে<select name="repeatMode">' +
          '<option value="once"' + (editing && editing.repeatMode === 'once' ? ' selected' : '') + '>একবারই</option>' +
          '<option value="daily"' + (!editing || editing.repeatMode !== 'once' ? ' selected' : '') + '>প্রতিদিন</option></select></label>'
        : '<label class="field">দিনে সর্বোচ্চ কতবার<input type="number" name="dailyLimit" required min="1" max="50" value="' + (editing ? editing.dailyLimit : 1) + '"></label>') +
      '<label class="field">অবস্থা<select name="active"><option value="1"' + (!editing || editing.active ? ' selected' : '') + '>চালু</option>' +
      '<option value="0"' + (editing && !editing.active ? ' selected' : '') + '>বন্ধ</option></select></label></div>' +
      '<div class="row"><button class="btn small-btn" type="submit">' + (editing ? 'সেভ করুন' : 'টাস্ক যোগ করুন') + '</button>' +
      (editing ? '<button class="btn plain small-btn" type="button" data-action="task-edit-cancel">বাতিল</button>' : '') +
      '</div></form></div>';
    html += '<div class="card"><h3>সব টাস্ক (' + tasks.length + 'টি)</h3>' +
      (tasks.length ? tasks.map(function (t) {
        return '<div class="list-row"><div class="grow"><div class="title">' +
          (t.platform ? esc(t.platform) + ' — ' : '') + esc(t.title) + '</div>' +
          '<div class="small muted">' + esc(t.url) + '<br>' + t.seconds + ' সেকেন্ড • ' + money(t.reward) +
          (isSocial ? (t.repeatMode === 'once' ? ' • একবারই' : ' • প্রতিদিন') : ' • দিনে ' + (t.dailyLimit || 1) + 'বার') +
          (t.active ? '' : ' • বন্ধ আছে') + '</div></div>' +
          '<div class="row"><button class="btn plain small-btn" data-action="task-edit" data-kind="' + kind + '" data-id="' + t.id + '">এডিট</button>' +
          '<button class="btn danger small-btn" data-action="extra-task-delete" data-kind="' + kind + '" data-id="' + t.id + '">মুছুন</button></div></div>';
      }).join('') : '<div class="empty"><div class="big">এখনো কোনো টাস্ক নেই</div>উপরের ফর্ম থেকে প্রথম টাস্ক যোগ করুন।</div>') + '</div>';
    return html;
  }
  function adminPromo() {
    var promos = S.admin.promoCodes || [];
    var editing = editingPromoId ? promos.find(function (p) { return p.id === editingPromoId; }) : null;
    var html = '<div class="card"><h3>' + (editing ? 'প্রোমো কোড এডিট করুন' : 'নতুন প্রোমো কোড') + '</h3>' +
      '<p class="muted small">ইউজার হোম পেজে কোড বসালে বোনাস পাবে। প্রতিটি ইউজার একটি কোড একবারই ব্যবহার করতে পারবে।</p>' +
      '<form data-form="promo-admin"><input type="hidden" name="id" value="' + (editing ? editing.id : '') + '">' +
      '<div class="form-grid">' +
      '<label class="field">কোড<input type="text" name="code" required value="' + esc(editing ? editing.code : '') +
      '" placeholder="যেমন: WELCOME50" style="text-transform:uppercase"></label>' +
      '<label class="field">বোনাস (টাকা)<input type="number" name="amount" required min="0.5" step="any" value="' + (editing ? editing.amount : 5) + '"></label>' +
      '<label class="field">সর্বোচ্চ ব্যবহার <span class="hint">(০ = সীমাহীন)</span>' +
      '<input type="number" name="maxUses" required min="0" value="' + (editing ? editing.maxUses : 100) + '"></label>' +
      '<label class="field">মেয়াদ শেষের তারিখ <span class="hint">(খালি = মেয়াদ নেই)</span>' +
      '<input type="date" name="expiresAt" value="' + esc(editing && editing.expiresAt ? String(editing.expiresAt).slice(0, 10) : '') + '"></label>' +
      '<label class="field">অবস্থা<select name="active"><option value="1"' + (!editing || editing.active ? ' selected' : '') + '>চালু</option>' +
      '<option value="0"' + (editing && !editing.active ? ' selected' : '') + '>বন্ধ</option></select></label></div>' +
      '<div class="row"><button class="btn small-btn" type="submit">' + (editing ? 'সেভ করুন' : 'কোড তৈরি করুন') + '</button>' +
      (editing ? '<button class="btn plain small-btn" type="button" data-action="promo-edit-cancel">বাতিল</button>' : '') +
      '</div></form></div>';
    html += '<div class="card"><h3>সব প্রোমো কোড (' + promos.length + 'টি)</h3>' +
      (promos.length ? promos.map(function (p) {
        return '<div class="list-row"><div class="grow"><div class="title">' + esc(p.code) + ' — ' + money(p.amount) + '</div>' +
          '<div class="small muted">ব্যবহার হয়েছে ' + (p.usedCount || 0) + (p.maxUses ? ' / ' + p.maxUses : ' বার (সীমাহীন)') +
          (p.expiresAt ? ' • মেয়াদ ' + esc(String(p.expiresAt).slice(0, 10)) : '') +
          (p.active ? '' : ' • বন্ধ আছে') + '</div></div>' +
          '<div class="row"><button class="btn plain small-btn" data-action="promo-edit" data-id="' + p.id + '">এডিট</button>' +
          '<button class="btn danger small-btn" data-action="promo-delete" data-id="' + p.id + '">মুছুন</button></div></div>';
      }).join('') : '<div class="empty"><div class="big">কোনো প্রোমো কোড নেই</div></div>') + '</div>';
    return html;
  }
  function adminProof() {
    var tasks = S.admin.proofTasks || [];
    var subs = S.admin.proofSubmissions || [];
    var editing = editingProofId ? tasks.find(function (t) { return t.id === editingProofId; }) : null;
    var html = '<div class="card"><h3>' + (editing ? 'প্রুফ টাস্ক এডিট করুন' : 'নতুন প্রুফ টাস্ক') + '</h3>' +
      '<p class="muted small">ইউজার কাজ শেষ করে প্রুফ জমা দেবে। আপনি যাচাই করে অনুমোদন দিলেই পুরস্কার যাবে।</p>' +
      '<form data-form="proof-admin"><input type="hidden" name="id" value="' + (editing ? editing.id : '') + '">' +
      '<label class="field">টাইটেল<input type="text" name="title" required value="' + esc(editing ? editing.title : '') +
      '" placeholder="যেমন: অ্যাপটি ইনস্টল করে স্ক্রিনশট দিন"></label>' +
      '<label class="field">নির্দেশনা<textarea name="instructions" rows="2" maxlength="1000">' +
      esc(editing ? editing.instructions : '') + '</textarea></label>' +
      '<div class="form-grid">' +
      '<label class="field">পুরস্কার (টাকা)<input type="number" name="reward" required min="0.5" step="any" value="' + (editing ? editing.reward : 10) + '"></label>' +
      '<label class="field">অবস্থা<select name="active"><option value="1"' + (!editing || editing.active ? ' selected' : '') + '>চালু</option>' +
      '<option value="0"' + (editing && !editing.active ? ' selected' : '') + '>বন্ধ</option></select></label></div>' +
      '<div class="row"><button class="btn small-btn" type="submit">' + (editing ? 'সেভ করুন' : 'টাস্ক যোগ করুন') + '</button>' +
      (editing ? '<button class="btn plain small-btn" type="button" data-action="proof-edit-cancel">বাতিল</button>' : '') +
      '</div></form></div>';
    html += '<div class="card"><h3>সব প্রুফ টাস্ক (' + tasks.length + 'টি)</h3>' +
      (tasks.length ? tasks.map(function (t) {
        return '<div class="list-row"><div class="grow"><div class="title">' + esc(t.title) + '</div>' +
          '<div class="small muted">' + esc(t.instructions || '') + '<br>পুরস্কার ' + money(t.reward) +
          (t.active ? '' : ' • বন্ধ আছে') + '</div></div>' +
          '<div class="row"><button class="btn plain small-btn" data-action="proof-edit" data-id="' + t.id + '">এডিট</button>' +
          '<button class="btn danger small-btn" data-action="proof-delete" data-id="' + t.id + '">মুছুন</button></div></div>';
      }).join('') : '<div class="empty"><div class="big">কোনো প্রুফ টাস্ক নেই</div></div>') + '</div>';
    html += '<div class="card"><h3>জমা পড়া প্রুফ (' + subs.length + 'টি)</h3>' +
      (subs.length ? subs.map(function (s) {
        var badge = s.status === 'approved' ? '<span class="badge green">অনুমোদিত</span>'
          : s.status === 'rejected' ? '<span class="badge red">বাতিল</span>'
          : '<span class="badge gold">অপেক্ষমাণ</span>';
        var actions = s.status === 'pending'
          ? '<div class="row"><button class="btn small-btn" data-action="proof-approve" data-id="' + s.id + '">অনুমোদন (' + money(s.reward || 0) + ')</button>' +
            '<button class="btn danger small-btn" data-action="proof-reject" data-id="' + s.id + '">বাতিল</button></div>' : '';
        return '<div class="list-row"><div class="grow"><div class="title">' +
          esc(s.userName || '') + ' — ' + esc(s.taskTitle || 'প্রুফ টাস্ক') + '</div>' +
          '<div class="small muted">' + esc(s.userPhone || '') + ' • ' + fmtDate(s.createdAt) + '</div>' +
          (s.proofText ? '<div class="small">' + esc(s.proofText) + '</div>' : '') +
          (s.proofUrl ? '<div class="small"><a href="' + esc(s.proofUrl) + '" target="_blank" rel="noopener">প্রুফ লিংক খুলুন</a></div>' : '') +
          (s.proofImage ? '<div><img src="' + s.proofImage + '" alt="প্রুফ স্ক্রিনশট" class="proof-img"></div>' : '') +
          (s.adminNote ? '<div class="small muted">নোট: ' + esc(s.adminNote) + '</div>' : '') +
          '</div>' + badge + actions + '</div>';
      }).join('') : '<div class="empty"><div class="big">কেউ এখনো প্রুফ জমা দেয়নি</div></div>') + '</div>';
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
          '<b>' + r.points + ' পয়েন্ট</b></div>';
      }).join('') : '<p class="muted">কেউ সঠিক উত্তর দেয়নি।</p>';
    }
    var html = '<div class="card"><h3>সাপ্তাহিক কুইজ প্রতিযোগিতা</h3>' +
      '<p class="muted small">সোম–রবি (ঢাকা সময়), সঠিক উত্তর = ১ পয়েন্ট। সমান পয়েন্টে আগে পৌঁছানো ইউজার এগিয়ে। ' +
      'পুরস্কার: ১ম ' + money(S.settings.contestPrize1) + ', ২য় ' + money(S.settings.contestPrize2) +
      ', ৩য় ' + money(S.settings.contestPrize3) + ' (সেটিংস থেকে বদলানো যায়)।</p>' +
      '<h4>চলতি সপ্তাহ (' + esc(cur.weekStart || '') + ' থেকে)</h4>' + rows(cur.standings) +
      '<hr class="sep"><h4>গত সপ্তাহ (' + esc(cur.previousWeekStart || '') + ' থেকে)</h4>' +
      rows(prev.standings) +
      (cur.previousAwarded
        ? '<p><span class="badge green">গত সপ্তাহের পুরস্কার দেওয়া হয়ে গেছে</span></p>'
        : '<p><button class="btn gold" data-action="contest-award">গত সপ্তাহের পুরস্কার দিন</button></p>' +
          '<p class="small muted">বাটনে চাপ দিলে সেরা ৩ জনের ব্যালেন্সে পুরস্কার যাবে ও নোটিফিকেশন পাবেন। ' +
          'একই সপ্তাহে দুইবার পুরস্কার যাবে না।</p>') +
      '</div>';
    if (c.awards && c.awards.length) {
      html += '<div class="card"><h3>দেওয়া পুরস্কার</h3>' + c.awards.map(function (a) {
        return '<div class="list-row"><div class="grow"><div class="title">' + esc(a.userName || '') +
          ' — ' + a.rank + ' নম্বর</div><div class="small muted">সপ্তাহ ' + esc(a.weekStart) +
          ' • ' + a.points + ' পয়েন্ট • ' + fmtDate(a.createdAt) + '</div></div>' +
          '<b>' + money(a.amount) + '</b></div>';
      }).join('') + '</div>';
    }
    return html;
  }
  function adminTickets() {
    var tickets = S.admin.tickets || [];
    return '<div class="card"><h3>সাপোর্ট টিকিট (' + tickets.length + 'টি)</h3>' +
      '<p class="muted small">ইউজারের সমস্যা পড়ে উত্তর দিন — উত্তর গেলে ইউজার নোটিফিকেশন পাবেন। ' +
      'সমাধান হয়ে গেলে টিকিট বন্ধ করে দিন।</p>' +
      (tickets.length ? tickets.map(function (t) {
        return '<div class="list-row"><div class="grow">' +
          '<div class="title">' + esc(t.userName || '') + ' — ' + esc(t.subject) + '</div>' +
          '<div class="small muted">' + esc(t.userPhone || '') + ' • ' + fmtDate(t.createdAt) + '</div>' +
          '<div class="small">' + esc(t.message) + '</div>' +
          (t.adminReply ? '<div class="ticket-reply"><b>আপনার উত্তর:</b> ' + esc(t.adminReply) + '</div>' : '') +
          (t.status !== 'closed'
            ? '<form data-form="ticket-reply" class="mt"><input type="hidden" name="id" value="' + t.id + '">' +
              '<label class="field">উত্তর লিখুন<textarea name="reply" required maxlength="1000" rows="2" ' +
              'placeholder="ইউজারকে উত্তর দিন"></textarea></label>' +
              '<div class="row"><button class="btn small-btn" type="submit">উত্তর পাঠান</button>' +
              '<button class="btn plain small-btn" type="button" data-action="admin-ticket-close" data-id="' + t.id + '">টিকিট বন্ধ করুন</button></div></form>'
            : '') +
          '</div>' + ticketStatusBadge(t.status) + '</div>';
      }).join('')
        : '<div class="empty"><div class="big">কোনো সাপোর্ট টিকিট নেই</div></div>') + '</div>';
  }
  function adminLuckyDraw() {
    var ld = S.admin.luckyDraw || { current: null, draws: [] };
    var c = ld.current || {};
    var html = '<div class="card"><h3>সাপ্তাহিক লাকি ড্র</h3>' +
      '<p class="muted small">টিকিট: প্রতিদিন চেক-ইনে ১টি, প্রতি ৫টি সঠিক কুইজ উত্তরে ১টি (সোম–রবি, ঢাকা সময়)। ' +
      'পুরস্কার <b>' + money(c.prize == null ? 200 : c.prize) + '</b> — সেটিংস থেকে বদলানো যায়। ' +
      'ড্রতে টিকিটের অনুপাতে একজন বিজয়ী বেছে নেওয়া হয়।</p>' +
      '<div class="stat-grid">' +
      statCard((c.totalTickets || 0) + 'টি', 'চলতি সপ্তাহের টিকিট') +
      statCard((c.participants || 0) + ' জন', 'চলতি সপ্তাহের অংশগ্রহণকারী') +
      statCard((c.previousTotalTickets || 0) + 'টি', 'গত সপ্তাহের টিকিট') +
      statCard((c.previousParticipants || 0) + ' জন', 'গত সপ্তাহের অংশগ্রহণকারী') +
      '</div>' +
      (c.previousDrawn && c.previousWinner
        ? '<p><span class="badge green">গত সপ্তাহের ড্র হয়ে গেছে</span> বিজয়ী: <b>' +
          esc(c.previousWinner.name) + '</b> — ' + money(c.previousWinner.amount) + '</p>'
        : (c.previousTotalTickets > 0
          ? '<p><button class="btn gold" data-action="lucky-draw">গত সপ্তাহের ড্র করুন</button></p>' +
            '<p class="small muted">বাটনে চাপ দিলে বিজয়ীর ব্যালেন্সে পুরস্কার যাবে ও নোটিফিকেশন পাবেন। ' +
            'একই সপ্তাহে দুইবার ড্র হবে না।</p>'
          : '<p class="muted">গত সপ্তাহে কারো টিকিট ছিল না — ড্র করার কিছু নেই।</p>')) +
      '</div>';
    if (ld.draws && ld.draws.length) {
      html += '<div class="card"><h3>আগের ড্র</h3>' + ld.draws.map(function (d) {
        return '<div class="list-row"><div class="grow"><div class="title">' +
          esc(d.userName || '') + '</div><div class="small muted">সপ্তাহ ' +
          esc(d.weekStart) + ' • ' + d.tickets + '/' + d.totalTickets + ' টিকিট • ' +
          fmtDate(d.createdAt) + '</div></div><b>' + money(d.amount) + '</b></div>';
      }).join('') + '</div>';
    }
    return html;
  }
  function adminNotifications() {
    var list = S.admin.notifications || [];
    return '<div class="card"><h3>সব ইউজারকে নোটিফিকেশন পাঠান</h3>' +
      '<p class="muted small">সব ইউজারের অ্যাপে ঘণ্টা আইকনে এই খবর দেখা যাবে।</p>' +
      '<form data-form="broadcast">' +
      '<label class="field">শিরোনাম<input type="text" name="title" required maxlength="200" ' +
      'placeholder="যেমন: আজ রাত ৯টায় পেমেন্ট দেওয়া হবে"></label>' +
      '<label class="field">লেখা<textarea name="body" required rows="3" maxlength="1000" ' +
      'placeholder="বিস্তারিত লিখুন"></textarea></label>' +
      '<button class="btn" type="submit">নোটিফিকেশন পাঠান</button></form></div>' +
      '<div class="card"><h3>সাম্প্রতিক নোটিফিকেশন</h3>' +
      (list.length ? list.map(function (n) {
        return '<div class="list-row"><div class="grow"><div class="title">' + esc(n.title) + '</div>' +
          '<div class="small muted">' + esc(n.body) + '</div>' +
          '<div class="small muted">' + esc(n.userName || 'সব ইউজার') + ' • ' + fmtDate(n.createdAt) + '</div></div></div>';
      }).join('') : '<div class="empty"><div class="big">কোনো নোটিফিকেশন পাঠানো হয়নি</div></div>') +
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
      ['newUsers', '#1F9D74', 'নতুন ইউজার'],
      ['earned', '#C9A227', 'দেওয়া পুরস্কার (টাকা)'],
      ['withdrawn', '#B03A2E', 'পেমেন্ট (টাকা)']
    ];
    var svg = '<svg viewBox="0 0 ' + W + ' ' + H + '" class="report-chart" role="img" aria-label="গত ৭ দিনের রিপোর্ট চার্ট">';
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
    return '<div class="card"><h3>গত ৭ দিনের রিপোর্ট</h3>' + svg +
      '<div class="legend">' + legend + '</div>' +
      '<div class="table-scroll mt"><table class="admin-table"><thead><tr>' +
      '<th>তারিখ</th><th>নতুন ইউজার</th><th>দেওয়া পুরস্কার</th><th>পেমেন্ট</th></tr></thead><tbody>' +
      rows.map(function (r) {
        return '<tr><td>' + esc(r.date) + '</td><td>' + r.newUsers + '</td><td>' +
          money(r.earned) + '</td><td>' + money(r.withdrawn) + '</td></tr>';
      }).join('') + '</tbody></table></div></div>' +
      '<div class="card"><h3>CSV ডাউনলোড</h3>' +
      '<p class="muted small">Excel বা Google Sheets-এ খোলা যাবে এমন ফাইল ডাউনলোড করুন।</p>' +
      '<div class="row">' +
      '<button class="btn plain small-btn" data-action="csv" data-kind="users">ইউজার CSV</button>' +
      '<button class="btn plain small-btn" data-action="csv" data-kind="withdraws">উইথড্র CSV</button>' +
      '<button class="btn plain small-btn" data-action="csv" data-kind="ledger">লেজার CSV</button>' +
      '</div></div>';
  }
  function adminSettings() {
    var s = S.settings;
    function numField(name, label, val, step) {
      return '<label class="field">' + label + '<input type="number" name="' + name + '" value="' + val +
        '" min="0" step="' + (step || 'any') + '" required></label>';
    }
    return '<div class="card"><h3>অ্যাপ সেটিংস</h3><form data-form="settings"><div class="form-grid">' +
      numField('referralBonus', 'রেফার বোনাস (টাকা)', s.referralBonus) +
      numField('firstWithdrawMin', 'প্রথম উইথড্র সর্বনিম্ন (টাকা)', s.firstWithdrawMin == null ? 20 : s.firstWithdrawMin) +
      numField('minWithdraw', 'সর্বনিম্ন উইথড্র (টাকা)', s.minWithdraw) +
      numField('quizReward', 'কুইজ সঠিক উত্তরে (টাকা)', s.quizReward) +
      numField('quizDailyLimit', 'দিনে সর্বোচ্চ কুইজ প্রশ্ন', s.quizDailyLimit, '1') +
      numField('adDailyLimit', 'দিনে সর্বোচ্চ অ্যাড', s.adDailyLimit, '1') +
      numField('spinDailyLimit', 'দিনে সর্বোচ্চ স্পিন', s.spinDailyLimit, '1') +
      numField('checkinReward', 'ডেইলি চেক-ইন (টাকা)', s.checkinReward) +
      numField('checkinStreakBonus', '৭ দিন টানা চেক-ইন বোনাস (টাকা)', s.checkinStreakBonus) +
      numField('missionBonus', 'ডেইলি মিশন বোনাস (টাকা)', s.missionBonus) +
      numField('missionQuizTarget', 'মিশনে কুইজ লক্ষ্য', s.missionQuizTarget, '1') +
      numField('missionSpinTarget', 'মিশনে স্পিন লক্ষ্য', s.missionSpinTarget, '1') +
      numField('scratchDailyLimit', 'দিনে স্ক্র্যাচ কার্ড', s.scratchDailyLimit, '1') +
      numField('levelBonus', 'প্রতি লেভেল বোনাস (টাকা)', s.levelBonus) +
      numField('referralCommissionPercent', 'রেফার কমিশন (%) — সর্বোচ্চ ৫০', s.referralCommissionPercent) +
      numField('contestPrize1', 'কুইজ প্রতিযোগিতা ১ম পুরস্কার (টাকা)', s.contestPrize1) +
      numField('contestPrize2', 'কুইজ প্রতিযোগিতা ২য় পুরস্কার (টাকা)', s.contestPrize2) +
      numField('contestPrize3', 'কুইজ প্রতিযোগিতা ৩য় পুরস্কার (টাকা)', s.contestPrize3) +
      numField('referralCommission2Percent', '২য় লেভেল রেফার কমিশন (%) — সর্বোচ্চ ২০', s.referralCommission2Percent == null ? 2 : s.referralCommission2Percent) +
      numField('luckyDrawPrize', 'লাকি ড্র পুরস্কার (টাকা)', s.luckyDrawPrize == null ? 200 : s.luckyDrawPrize) +
      numField('mysteryDailyLimit', 'দিনে মিস্ট্রি বক্স', s.mysteryDailyLimit == null ? 1 : s.mysteryDailyLimit, '1') +
      numField('mysteryMaxPrize', 'মিস্ট্রি বক্স সর্বোচ্চ পুরস্কার (টাকা)', s.mysteryMaxPrize == null ? 10 : s.mysteryMaxPrize) +
      numField('mathReward', 'গণিত টাস্ক পুরস্কার (টাকা)', s.mathReward == null ? 0.5 : s.mathReward) +
      numField('mathDailyLimit', 'দিনে গণিত টাস্ক', s.mathDailyLimit == null ? 10 : s.mathDailyLimit, '1') +
      numField('hourlyBonus', 'ঘণ্টার বোনাস (টাকা)', s.hourlyBonus == null ? 0.5 : s.hourlyBonus) +
      numField('hourlyDailyLimit', 'দিনে ঘণ্টার বোনাস সর্বোচ্চ', s.hourlyDailyLimit == null ? 8 : s.hourlyDailyLimit, '1') +
      numField('memoryReward', 'মেমোরি গেম পুরস্কার (টাকা)', s.memoryReward == null ? 1 : s.memoryReward) +
      numField('memoryDailyLimit', 'দিনে মেমোরি গেম', s.memoryDailyLimit == null ? 3 : s.memoryDailyLimit, '1') +
      numField('campaignBonusPercent', 'ক্যাম্পেইন বাড়তি বোনাস (%) — সর্বোচ্চ ১০০', s.campaignBonusPercent == null ? 10 : s.campaignBonusPercent) +
      numField('planPlusPrice', 'Plus প্ল্যানের দাম (টাকা)', s.planPlusPrice == null ? 99 : s.planPlusPrice) +
      numField('planPlusBonusPercent', 'Plus প্ল্যান বোনাস (%)', s.planPlusBonusPercent == null ? 10 : s.planPlusBonusPercent) +
      numField('planProPrice', 'Pro প্ল্যানের দাম (টাকা)', s.planProPrice == null ? 199 : s.planProPrice) +
      numField('planProBonusPercent', 'Pro প্ল্যান বোনাস (%)', s.planProBonusPercent == null ? 25 : s.planProBonusPercent) +
      numField('planPremiumPrice', 'Premium প্ল্যানের দাম (টাকা)', s.planPremiumPrice == null ? 399 : s.planPremiumPrice) +
      numField('planPremiumBonusPercent', 'Premium প্ল্যান বোনাস (%)', s.planPremiumBonusPercent == null ? 50 : s.planPremiumBonusPercent) +
      numField('planUltraPrice', 'Ultra প্ল্যানের দাম (টাকা)', s.planUltraPrice == null ? 799 : s.planUltraPrice) +
      numField('planUltraBonusPercent', 'Ultra প্ল্যান বোনাস (%)', s.planUltraBonusPercent == null ? 100 : s.planUltraBonusPercent) +
      numField('planDurationDays', 'প্ল্যানের মেয়াদ (দিন)', s.planDurationDays == null ? 30 : s.planDurationDays, '1') +
      numField('dailyEarningCap', 'দৈনিক আয়ের সীমা (টাকা) — ০ দিলে সীমা নেই', s.dailyEarningCap == null ? 100 : s.dailyEarningCap) +
      numField('withdrawMinAccountDays', 'উত্তোলনের আগে অ্যাকাউন্টের বয়স (দিন) — ০ দিলে বন্ধ', s.withdrawMinAccountDays == null ? 2 : s.withdrawMinAccountDays, '1') +
      numField('withdrawMinReferrals', 'উত্তোলনে সর্বনিম্ন সফল রেফার — ০ দিলে বন্ধ', s.withdrawMinReferrals == null ? 0 : s.withdrawMinReferrals, '1') +
      numField('withdrawCooldownDays', 'দুই উত্তোলনের মাঝে বিরতি (দিন) — ০ দিলে বন্ধ', s.withdrawCooldownDays == null ? 7 : s.withdrawCooldownDays, '1') +
      numField('taskCooldownSeconds', 'দুই টাস্কের মাঝে বিরতি (সেকেন্ড) — ০ দিলে বন্ধ', s.taskCooldownSeconds == null ? 10 : s.taskCooldownSeconds, '1') +
      numField('quizWrongLimit', 'দিনে সর্বোচ্চ ভুল কুইজ উত্তর — ০ দিলে বন্ধ', s.quizWrongLimit == null ? 3 : s.quizWrongLimit, '1') +
      '</div>' +
      '<div class="form-grid">' +
      '<label class="field">প্ল্যান পেমেন্ট নম্বর <span class="hint">(আপনার bKash/Nagad নম্বর — খালি রাখলে প্ল্যান কেনা বন্ধ থাকবে)</span>' +
      '<input type="tel" name="planPaymentNumber" maxlength="11" value="' + esc(s.planPaymentNumber || '') + '" placeholder="01XXXXXXXXX"></label>' +
      '<label class="field">প্ল্যান পেমেন্টের মাধ্যম<select name="planPaymentMethod">' +
      '<option value="bKash"' + (s.planPaymentMethod === 'Nagad' ? '' : ' selected') + '>bKash</option>' +
      '<option value="Nagad"' + (s.planPaymentMethod === 'Nagad' ? ' selected' : '') + '>Nagad</option></select></label></div>' +
      '<div class="form-grid">' +
      '<label class="field">বিশেষ ক্যাম্পেইন<select name="campaignEnabled">' +
      '<option value="0"' + (s.campaignEnabled ? '' : ' selected') + '>বন্ধ</option>' +
      '<option value="1"' + (s.campaignEnabled ? ' selected' : '') + '>চালু</option></select></label>' +
      '<label class="field">ক্যাম্পেইনের নাম<input type="text" name="campaignTitle" maxlength="120" value="' +
      esc(s.campaignTitle || '') + '" placeholder="যেমন: ঈদ স্পেশাল ক্যাম্পেইন"></label></div>' +
      '<label class="field">ক্যাম্পেইনের লেখা <span class="hint">(হোম পেজে ব্যানারে দেখাবে)</span>' +
      '<textarea name="campaignText" rows="2" maxlength="500" placeholder="যেমন: ঈদ উপলক্ষে সব আয়ে বাড়তি বোনাস!">' +
      esc(s.campaignText || '') + '</textarea></label>' +
      '<label class="field">Telegram বটের ইউজারনেম <span class="hint">(বট চালু হলে বসান, যেমন: bd_income_bot; খালি রাখলে বট বাটন দেখাবে না)</span>' +
      '<input type="text" name="telegramBotUsername" value="' + esc(s.telegramBotUsername || '') + '" placeholder="bd_income_bot"></label>' +
      '<label class="field">টেলিগ্রাম চ্যানেলের লিংক (জয়েন বাধ্যতামূলক)' +
      '<input type="url" name="telegramUrl" required value="' + esc(s.telegramUrl) + '"></label>' +
      '<label class="field">হোম পেজের নোটিশ <span class="hint">(খালি রাখলে দেখাবে না)</span>' +
      '<textarea name="notice" rows="2" maxlength="500" placeholder="যেমন: আজ রাত ৯টায় পেমেন্ট দেওয়া হবে">' + esc(s.notice || '') + '</textarea></label>' +
      '<div class="form-grid">' +
      '<label class="field">সাপোর্ট WhatsApp নম্বর/লিংক <span class="hint">(খালি রাখলে বাটন দেখাবে না)</span>' +
      '<input type="text" name="supportWhatsapp" value="' + esc(s.supportWhatsapp || '') + '" placeholder="8801XXXXXXXXX"></label>' +
      '<label class="field">সাপোর্ট Telegram লিংক <span class="hint">(খালি রাখলে উপরের মূল চ্যানেল লিংকটাই বাটনে দেখাবে)</span>' +
      '<input type="url" name="supportTelegram" value="' + esc(s.supportTelegram || '') + '" placeholder="https://t.me/..."></label></div>' +
      (SUPABASE_MODE ? '' :
        '<label class="field">নতুন অ্যাডমিন পাসওয়ার্ড <span class="hint">(বদলাতে না চাইলে খালি রাখুন)</span>' +
        '<input type="password" name="newAdminPassword" autocomplete="new-password" placeholder="••••••••"></label>') +
      '<button class="btn" type="submit">সেটিংস সেভ করুন</button></form>' +
      '<p class="small muted mt">ডাটাবেস মোড: <b>' + (SUPABASE_MODE ? 'Supabase সংযুক্ত' : 'লোকাল প্রিভিউ') + '</b>' +
      (SUPABASE_MODE ? '' : ' — সবার জন্য লাইভ করতে config.js-এ Supabase-এর URL ও anon key বসান (README-BN.md দেখুন)।') + '</p></div>';
  }
  function adminLedger() {
    var html = '<div class="card"><h3>সাম্প্রতিক লেজার</h3><div class="table-scroll">' +
      '<table class="admin-table"><thead><tr><th>ইউজার</th><th>ধরন</th><th>পরিমাণ</th><th>নোট</th><th>সময়</th></tr></thead><tbody>' +
      S.admin.ledger.map(function (l) {
        return '<tr><td>' + esc(l.userName || '') + '</td><td>' + esc(LEDGER_LABELS[l.type] || l.type) + '</td>' +
          '<td class="' + (l.amount >= 0 ? 'amount-plus' : 'amount-minus') + '">' + (l.amount >= 0 ? '+' : '−') +
          money(Math.abs(l.amount)).replace('৳ ', '৳') + '</td><td>' + esc(l.note || '') + '</td><td>' + fmtDate(l.createdAt) + '</td></tr>';
      }).join('') + '</tbody></table></div>' +
      (S.admin.ledger.length ? '' : '<div class="empty">কোনো লেনদেন নেই।</div>') + '</div>';
    if (!SUPABASE_MODE) {
      html += '<div class="card"><h3>ব্যাকআপ (লোকাল মোড)</h3>' +
        '<p class="muted small">সব ডাটা JSON ফাইলে ডাউনলোড করে রাখুন। অন্য ব্রাউজারে সেই ফাইল ইমপোর্ট করলে ডাটা ফিরে আসবে।</p>' +
        '<div class="row"><button class="btn plain small-btn" data-action="export-db">ব্যাকআপ ডাউনলোড করুন</button>' +
        '<label class="btn plain small-btn" style="margin:0">ব্যাকআপ ইমপোর্ট করুন' +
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
        if (!C.validateDb(parsed)) { toast('ফাইলটি সঠিক ব্যাকআপ নয়।'); return; }
        if (!confirm('বর্তমান সব ডাটা মুছে ব্যাকআপের ডাটা বসবে। নিশ্চিত?')) return;
        db = parsed; saveLocalDb();
        toast('ব্যাকআপ ইমপোর্ট হয়েছে।');
        refreshAndRender();
      }).catch(function () { toast('ফাইল পড়া যায়নি।'); });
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
          if (btn) { btn.disabled = true; btn.textContent = 'অপেক্ষা করুন… ' + remain + ' সেকেন্ড'; }
        } else if (btn) {
          btn.disabled = false; btn.textContent = 'পুরস্কার ক্লেইম করুন';
        }
      });
      if (!anyLeft) clearInterval(countdownTimer);
    }, 500);
  }

  /* ---------------- quiz logic ---------------- */
  function startQuiz() {
    var doneIds = claimsToday('quiz').map(function (c) { return c.refId; });
    var pool = S.quizQuestions.filter(function (q) { return doneIds.indexOf(q.id) === -1; });
    // shuffle
    for (var i = pool.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var tmp = pool[i]; pool[i] = pool[j]; pool[j] = tmp;
    }
    var left = Math.max(0, S.settings.quizDailyLimit - claimsToday('quiz').length);
    var queue = pool.slice(0, left).map(function (q) { return q.id; });
    if (!queue.length) { toast('আজকের সব প্রশ্ন শেষ। আগামীকাল আবার আসুন।'); quizSession = null; render(); return; }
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
      if (el) el.textContent = remain + ' সেকেন্ড';
      if (remain <= 0) {
        clearInterval(quizTimer);
        toast('সময় শেষ! এই প্রশ্নে পুরস্কার পাবেন না।');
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
      try { document.execCommand('copy'); toast('কপি হয়েছে।'); }
      catch (e) { toast('কপি করা যায়নি — লেখাটি নিজে কপি করুন।'); }
      ta.remove();
    }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () { toast('কপি হয়েছে।'); }, fallback);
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
          ? 'অভিনন্দন! ' + money(res.prize) + ' আপনার ব্যালেন্সে যোগ হয়েছে।'
          : 'এবার পুরস্কার পাননি। আবার চেষ্টা করুন!';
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
      toast(task.seconds + ' সেকেন্ড অপেক্ষা করে ক্লেইম করুন।');
    };
    if (SUPABASE_MODE) {
      sbRpc('bd_start_task', { p_kind: kind, p_task_id: taskId })
        .then(function (res) { begin(res.sessionId); })
        .catch(function (e) { toast(e.message); });
    } else begin(null);
  }
  function claimTask(kind, taskId) {
    var run = taskRuns[taskId];
    if (!run) { toast('আগে টাস্কটি শুরু করুন।'); return; }
    var finish = function (reward) {
      delete taskRuns[taskId];
      toast('অভিনন্দন! ' + money(reward) + ' ব্যালেন্সে যোগ হয়েছে।');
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
        toast(res.prize > 0 ? 'অভিনন্দন! ' + money(res.prize) + ' ব্যালেন্সে যোগ হয়েছে।'
          : 'এবার পুরস্কার পাননি।');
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
        toast(res.prize > 0 ? 'অভিনন্দন! ' + money(res.prize) + ' ব্যালেন্সে যোগ হয়েছে।'
          : 'এবার পুরস্কার পাননি।');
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
      toast(res.correct ? 'সঠিক উত্তর! ' + money(res.reward) + ' যোগ হয়েছে।' : 'ভুল উত্তর।');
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
      toast(res.correct ? 'দারুণ! ' + money(res.reward) + ' যোগ হয়েছে।' : 'মিলল না।');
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
      rows.push(['নাম', 'মোবাইল', 'ইমেইল', 'ব্যালেন্স', 'মোট আয়', 'মোট উইথড্র', 'লেভেল', 'রেফার কোড', 'অবস্থা', 'যোগ দিয়েছেন']);
      S.admin.users.forEach(function (u) {
        rows.push([u.name, u.phone, u.email, u.balance, u.totalEarned, u.totalWithdrawn,
          u.level || 1, u.referralCode, u.banned ? 'বন্ধ' : 'সক্রিয়', u.createdAt]);
      });
    } else if (kind === 'withdraws') {
      rows.push(['ইউজার', 'মাধ্যম', 'অপারেটর', 'নম্বর', 'পরিমাণ', 'অবস্থা', 'তারিখ']);
      S.admin.withdraws.forEach(function (w) {
        rows.push([w.userName, w.method, w.operator || '', w.number, w.amount, w.status, w.createdAt]);
      });
    } else {
      rows.push(['ইউজার', 'ধরন', 'পরিমাণ', 'নোট', 'সময়']);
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
    toast('CSV ডাউনলোড হয়েছে।');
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
          toast('ধন্যবাদ! এখন আয় শুরু করতে পারবেন।'); refreshAndRender();
        }).catch(function (e) { toast(e.message); });
      } else {
        C.confirmTelegram(db, S.user.id); saveLocalDb();
        toast('ধন্যবাদ! এখন আয় শুরু করতে পারবেন।'); refreshAndRender();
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
        function (res) { return 'ঘণ্টার বোনাস ' + money(res.reward) + ' ব্যালেন্সে যোগ হয়েছে।'; });
    }
    else if (action === 'ticket-close') {
      if (!confirm('টিকিটটি বন্ধ করবেন?')) return;
      if (SUPABASE_MODE) {
        sbRpc('bd_close_ticket', { p_ticket_id: el.getAttribute('data-id') })
          .then(function () { toast('টিকিট বন্ধ হয়েছে।'); refreshAndRender(); })
          .catch(function (e) { toast(e.message); });
      } else {
        var tcr = C.closeOwnTicket(db, S.user.id, el.getAttribute('data-id'));
        if (!tcr.ok) { toast(tcr.error); return; }
        saveLocalDb(); toast('টিকিট বন্ধ হয়েছে।'); refreshAndRender();
      }
    }
    else if (action === 'admin-ticket-close') {
      if (!confirm('টিকিটটি বন্ধ করবেন?')) return;
      adminCall('bd_admin_close_ticket', { p_ticket_id: el.getAttribute('data-id') },
        function () { return C.closeTicket(db, el.getAttribute('data-id')); },
        'টিকিট বন্ধ হয়েছে।');
    }
    else if (action === 'lucky-draw') {
      if (!confirm('গত সপ্তাহের লাকি ড্র করা হবে — বিজয়ীর ব্যালেন্সে পুরস্কার যাবে। নিশ্চিত?')) return;
      adminCall('bd_admin_lucky_draw', { p_week_start: null },
        function () { return C.drawLucky(db, null); },
        'লাকি ড্র সম্পন্ন হয়েছে।');
    }
    else if (action === 'checkin') {
      simpleEarn('bd_checkin', function () { return C.checkin(db, S.user.id); },
        function (res) {
          return 'চেক-ইন হয়েছে! টানা ' + res.streak + ' দিন, পেয়েছেন ' + money(res.reward) + '।';
        });
    }
    else if (action === 'mission-claim') {
      simpleEarn('bd_claim_mission', function () { return C.claimMission(db, S.user.id); },
        function (res) { return 'মিশন বোনাস ' + money(res.reward) + ' ব্যালেন্সে যোগ হয়েছে।'; });
    }
    else if (action === 'plan-select') {
      selectedPlan = el.getAttribute('data-plan'); render();
      window.scrollTo(0, document.body.scrollHeight);
    }
    else if (action === 'plan-approve' || action === 'plan-reject') {
      var planApprove = action === 'plan-approve';
      if (!confirm(planApprove ? 'TrxID মিলিয়ে টাকা পেয়েছেন তো? অনুমোদন করলেই প্ল্যান চালু হবে।'
                                : 'এই প্ল্যান অর্ডার বাতিল করবেন?')) return;
      adminCall('bd_admin_process_plan',
        { p_order_id: el.getAttribute('data-id'), p_approve: planApprove },
        function () { return C.processPlanOrder(db, el.getAttribute('data-id'), planApprove); },
        planApprove ? 'প্ল্যান চালু হয়েছে।' : 'অর্ডার বাতিল হয়েছে।');
    }
    else if (action === 'plan-set') {
      var planSel = document.getElementById('planSet-' + el.getAttribute('data-id'));
      var planVal = planSel ? planSel.value : 'free';
      if (!confirm(planVal === 'free' ? 'এই ইউজারের প্ল্যান বন্ধ করবেন?'
                                      : 'এই ইউজারকে ' + planName(planVal) + ' প্ল্যান বসাবেন?')) return;
      adminCall('bd_admin_set_plan',
        { p_user_id: el.getAttribute('data-id'), p_plan: planVal },
        function () { return C.adminSetPlan(db, el.getAttribute('data-id'), planVal); },
        'প্ল্যান আপডেট হয়েছে।');
    }
    else if (action === 'csv') downloadCsv(el.getAttribute('data-kind'));
    else if (action === 'promo-edit') { editingPromoId = el.getAttribute('data-id'); render(); window.scrollTo(0, 0); }
    else if (action === 'promo-edit-cancel') { editingPromoId = null; render(); }
    else if (action === 'proof-edit') { editingProofId = el.getAttribute('data-id'); render(); window.scrollTo(0, 0); }
    else if (action === 'proof-edit-cancel') { editingProofId = null; render(); }
    else if (action === 'promo-delete') {
      if (!confirm('এই প্রোমো কোডটি মুছে ফেলবেন?')) return;
      adminCall('bd_admin_delete_promo', { p_id: el.getAttribute('data-id') },
        function () { return C.deletePromo(db, el.getAttribute('data-id')); }, 'প্রোমো কোড মোছা হয়েছে।');
    }
    else if (action === 'extra-task-delete') {
      if (!confirm('এই টাস্কটি মুছে ফেলবেন?')) return;
      adminCall('bd_admin_delete_extra_task',
        { p_kind: el.getAttribute('data-kind'), p_id: el.getAttribute('data-id') },
        function () { return C.deleteExtraTask(db, el.getAttribute('data-kind'), el.getAttribute('data-id')); },
        'টাস্ক মোছা হয়েছে।');
    }
    else if (action === 'proof-delete') {
      if (!confirm('এই প্রুফ টাস্কটি মুছে ফেলবেন?')) return;
      adminCall('bd_admin_delete_proof_task', { p_id: el.getAttribute('data-id') },
        function () { return C.deleteProofTask(db, el.getAttribute('data-id')); }, 'টাস্ক মোছা হয়েছে।');
    }
    else if (action === 'proof-approve' || action === 'proof-reject') {
      var proofApprove = action === 'proof-approve';
      if (!confirm(proofApprove ? 'প্রুফ অনুমোদন করলে পুরস্কার ইউজারের ব্যালেন্সে যাবে। নিশ্চিত?'
                                : 'প্রুফ বাতিল করবেন? কোনো টাকা যাবে না।')) return;
      adminCall('bd_admin_process_proof',
        { p_submission_id: el.getAttribute('data-id'), p_approve: proofApprove, p_note: '' },
        function () { return C.processProof(db, el.getAttribute('data-id'), proofApprove, ''); },
        proofApprove ? 'অনুমোদন হয়েছে, পুরস্কার গেছে।' : 'প্রুফ বাতিল হয়েছে।');
    }
    else if (action === 'mark-read') {
      if (SUPABASE_MODE) {
        sbRpc('bd_mark_notifications_read', {}).then(function () { refreshAndRender(); })
          .catch(function (e) { toast(e.message); });
      } else { C.markNotificationsRead(db, S.user.id); saveLocalDb(); refreshAndRender(); }
    }
    else if (action === 'contest-award') {
      if (!confirm('গত সপ্তাহের সেরা ৩ জনকে পুরস্কার দেওয়া হবে। নিশ্চিত?')) return;
      adminCall('bd_admin_award_contest', { p_week_start: null },
        function () { return C.awardContest(db, null); },
        'প্রতিযোগিতার পুরস্কার দেওয়া হয়েছে।');
    }
    else if (action === 'copy') copyText(el.getAttribute('data-text'));
    else if (action === 'reload') refreshAndRender();
    else if (action === 'admin-tab') { adminTab = el.getAttribute('data-tab'); render(); }
    else if (action === 'admin-logout') { sessionStorage.removeItem('bd_admin'); refreshAndRender(); }
    else if (action === 'adjust-open') { adminAdjustUserId = el.getAttribute('data-id'); render(); }
    else if (action === 'adjust-cancel') { adminAdjustUserId = null; render(); }
    else if (action === 'quiz-edit') { editingQuizId = el.getAttribute('data-id'); render(); window.scrollTo(0, 0); }
    else if (action === 'quiz-edit-cancel') { editingQuizId = null; render(); }
    else if (action === 'task-edit') {
      editingTask = { kind: el.getAttribute('data-kind'), id: el.getAttribute('data-id') };
      render(); window.scrollTo(0, 0);
    }
    else if (action === 'task-edit-cancel') { editingTask = null; render(); }
    else if (action === 'ban-toggle') {
      var uid = el.getAttribute('data-id'), banned = el.getAttribute('data-banned') !== '1';
      if (!confirm(banned ? 'এই ইউজারের অ্যাকাউন্ট বন্ধ করবেন?' : 'এই ইউজারের অ্যাকাউন্ট চালু করবেন?')) return;
      adminCall('bd_admin_set_banned', { p_user_id: uid, p_banned: banned }, function () {
        return C.setBanned(db, uid, banned);
      }, banned ? 'অ্যাকাউন্ট বন্ধ করা হয়েছে।' : 'অ্যাকাউন্ট চালু করা হয়েছে।');
    } else if (action === 'wd-approve' || action === 'wd-reject') {
      var approve = action === 'wd-approve';
      if (!confirm(approve ? 'টাকা পাঠানো হয়ে গেছে তো? পেমেন্ট সম্পন্ন হিসেবে চিহ্নিত হবে।'
                           : 'রিকোয়েস্ট বাতিল করলে টাকা ইউজারের ব্যালেন্সে ফেরত যাবে। নিশ্চিত?')) return;
      adminCall('bd_admin_process_withdraw',
        { p_withdraw_id: el.getAttribute('data-id'), p_approve: approve, p_note: '' },
        function () { return C.processWithdraw(db, el.getAttribute('data-id'), approve, ''); },
        approve ? 'পেমেন্ট সম্পন্ন হিসেবে চিহ্নিত হয়েছে।' : 'বাতিল হয়েছে, টাকা ফেরত গেছে।');
    } else if (action === 'quiz-delete') {
      if (!confirm('এই প্রশ্নটি মুছে ফেলবেন?')) return;
      adminCall('bd_admin_delete_quiz', { p_id: el.getAttribute('data-id') },
        function () { return C.deleteQuiz(db, el.getAttribute('data-id')); }, 'প্রশ্ন মোছা হয়েছে।');
    } else if (action === 'task-delete') {
      if (!confirm('এই টাস্কটি মুছে ফেলবেন?')) return;
      adminCall('bd_admin_delete_task',
        { p_kind: el.getAttribute('data-kind'), p_id: el.getAttribute('data-id') },
        function () { return C.deleteTask(db, el.getAttribute('data-kind'), el.getAttribute('data-id')); },
        'টাস্ক মোছা হয়েছে।');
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
      if (input.password.length < 6) { authError = 'পাসওয়ার্ড কমপক্ষে ৬ অক্ষরের দিন।'; done(); render(); return; }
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
            authNotice = 'অ্যাকাউন্ট তৈরি হয়েছে। ইমেইলে পাঠানো লিংকে ক্লিক করে নিশ্চিত করুন, তারপর লগইন করুন।';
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
          toast('অ্যাকাউন্ট তৈরি হয়েছে। স্বাগতম!');
          refreshAndRender();
        });
      }
    } else if (kind === 'login') {
      var idf = get('emailOrPhone'), password = get('password');
      if (SUPABASE_MODE) {
        if (!C.validEmail(idf)) {
          authError = 'ডাটাবেস মোডে ইমেইল দিয়ে লগইন করুন।'; done(); render(); return;
        }
        sbFetch('/auth/v1/token?grant_type=password', { method: 'POST', headers: sbHeaders(false),
          body: JSON.stringify({ email: idf, password: password }) })
          .then(function (data) {
            localStorage.setItem(SB_SESSION_KEY, JSON.stringify(data));
            return completeSupabaseProfile();
          })
          .catch(function () { authError = 'ইমেইল বা পাসওয়ার্ড ভুল। আবার চেষ্টা করুন।'; done(); render(); });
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
        } else { authError = 'পাসওয়ার্ড ভুল।'; render(); }
      });
    } else if (kind === 'withdraw') {
      var wInput = { method: get('method'), operator: get('operator'), number: get('number'), amount: Number(get('amount')) };
      if (SUPABASE_MODE) {
        sbRpc('bd_request_withdraw', { p_method: wInput.method, p_number: wInput.number, p_amount: wInput.amount, p_operator: wInput.method === 'recharge' ? wInput.operator : null })
          .then(function () { done(); toast('উইথড্র রিকোয়েস্ট পাঠানো হয়েছে।'); refreshAndRender(); })
          .catch(function (e) { done(); toast(e.message); });
      } else {
        var res2 = C.requestWithdraw(db, S.user.id, wInput);
        done();
        if (!res2.ok) { toast(res2.error); return; }
        saveLocalDb(); toast('উইথড্র রিকোয়েস্ট পাঠানো হয়েছে।'); refreshAndRender();
      }
    } else if (kind === 'settings') {
      var patch = {
        referralBonus: Number(get('referralBonus')), minWithdraw: Number(get('minWithdraw')),
        quizReward: Number(get('quizReward')), quizDailyLimit: Number(get('quizDailyLimit')),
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
      var saveSettings = function () {
        if (SUPABASE_MODE) {
          sbRpc('bd_admin_update_settings', { p_settings: patch })
            .then(function () { done(); toast('সেটিংস সেভ হয়েছে।'); refreshAndRender(); })
            .catch(function (e) { done(); toast(e.message); });
        } else {
          var r = C.updateSettings(db, patch);
          done();
          if (!r.ok) { toast(r.error); return; }
          saveLocalDb(); toast('সেটিংস সেভ হয়েছে।'); refreshAndRender();
        }
      };
      var newPass = get('newAdminPassword');
      if (newPass && !SUPABASE_MODE) {
        if (newPass.length < 6) { done(); toast('অ্যাডমিন পাসওয়ার্ড কমপক্ষে ৬ অক্ষরের দিন।'); return; }
        sha256(newPass).then(function (hash) { patch.adminPasswordHash = hash; saveSettings(); });
      } else saveSettings();
    } else if (kind === 'quiz') {
      var qInput = { id: get('id') || null, question: get('question'),
        options: [get('opt0'), get('opt1'), get('opt2'), get('opt3')],
        answer: Number(get('answer')), active: get('active') === '1' };
      if (SUPABASE_MODE) {
        sbRpc('bd_admin_upsert_quiz', { p_id: qInput.id, p_question: qInput.question,
          p_options: qInput.options, p_answer: qInput.answer, p_active: qInput.active })
          .then(function () { done(); editingQuizId = null; toast('প্রশ্ন সেভ হয়েছে।'); refreshAndRender(); })
          .catch(function (e) { done(); toast(e.message); });
      } else {
        var qr = C.upsertQuiz(db, qInput); done();
        if (!qr.ok) { toast(qr.error); return; }
        saveLocalDb(); editingQuizId = null; toast('প্রশ্ন সেভ হয়েছে।'); refreshAndRender();
      }
    } else if (kind === 'task') {
      var tKind = get('kind');
      var tInput = { id: get('id') || null, title: get('title'), url: get('url'),
        seconds: Number(get('seconds')), reward: Number(get('reward')), active: get('active') === '1' };
      if (SUPABASE_MODE) {
        sbRpc('bd_admin_upsert_task', { p_kind: tKind, p_id: tInput.id, p_title: tInput.title,
          p_url: tInput.url, p_seconds: tInput.seconds, p_reward: tInput.reward, p_active: tInput.active })
          .then(function () { done(); editingTask = null; toast('টাস্ক সেভ হয়েছে।'); refreshAndRender(); })
          .catch(function (e) { done(); toast(e.message); });
      } else {
        var tr = C.upsertTask(db, tKind, tInput); done();
        if (!tr.ok) { toast(tr.error); return; }
        saveLocalDb(); editingTask = null; toast('টাস্ক সেভ হয়েছে।'); refreshAndRender();
      }
    } else if (kind === 'adjust') {
      var userId = get('userId'), amount = Number(get('amount')), reason = get('reason');
      if (SUPABASE_MODE) {
        sbRpc('bd_admin_adjust_balance', { p_user_id: userId, p_amount: amount, p_reason: reason })
          .then(function () { done(); adminAdjustUserId = null; toast('ব্যালেন্স আপডেট হয়েছে।'); refreshAndRender(); })
          .catch(function (e) { done(); toast(e.message); });
      } else {
        var ar = C.adminAdjust(db, userId, amount, reason); done();
        if (!ar.ok) { toast(ar.error); return; }
        saveLocalDb(); adminAdjustUserId = null; toast('ব্যালেন্স আপডেট হয়েছে।'); refreshAndRender();
      }
    } else if (kind === 'promo') {
      var promoCode = get('code').toUpperCase();
      if (SUPABASE_MODE) {
        sbRpc('bd_redeem_promo', { p_code: promoCode })
          .then(function (res) { done(); toast('প্রোমো বোনাস ' + money(res.amount) + ' ব্যালেন্সে যোগ হয়েছে।'); refreshAndRender(); })
          .catch(function (e) { done(); toast(e.message); });
      } else {
        var pr = C.redeemPromo(db, S.user.id, promoCode); done();
        if (!pr.ok) { toast(pr.error); return; }
        saveLocalDb(); toast('প্রোমো বোনাস ' + money(pr.amount) + ' ব্যালেন্সে যোগ হয়েছে।'); refreshAndRender();
      }
    } else if (kind === 'proof') {
      var proofInput = { taskId: get('taskId'), proofText: get('proofText'), proofUrl: get('proofUrl') };
      var submitProofNow = function (imageData) {
        if (SUPABASE_MODE) {
          sbRpc('bd_submit_proof', { p_task_id: proofInput.taskId,
            p_proof_text: proofInput.proofText, p_proof_url: proofInput.proofUrl })
            .then(function () { done(); toast('প্রুফ জমা হয়েছে। যাচাইয়ের পর পুরস্কার পাবেন।'); refreshAndRender(); })
            .catch(function (e) { done(); toast(e.message); });
        } else {
          proofInput.proofImage = imageData || '';
          var sr = C.submitProof(db, S.user.id, proofInput); done();
          if (!sr.ok) { toast(sr.error); return; }
          saveLocalDb(); toast('প্রুফ জমা হয়েছে। যাচাইয়ের পর পুরস্কার পাবেন।'); refreshAndRender();
        }
      };
      var imgFile = form.querySelector('input[name="proofImage"]');
      if (!SUPABASE_MODE && imgFile && imgFile.files && imgFile.files[0]) {
        if (imgFile.files[0].size > 1100000) { done(); toast('স্ক্রিনশটটি অনেক বড়। ১ MB-এর ছোট ছবি দিন।'); return; }
        var reader = new FileReader();
        reader.onload = function () { submitProofNow(String(reader.result || '')); };
        reader.onerror = function () { done(); toast('ছবি পড়া যায়নি।'); };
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
          .then(function () { done(); editingTask = null; toast('টাস্ক সেভ হয়েছে।'); refreshAndRender(); })
          .catch(function (e) { done(); toast(e.message); });
      } else {
        var er = C.upsertExtraTask(db, eKind, eInput); done();
        if (!er.ok) { toast(er.error); return; }
        saveLocalDb(); editingTask = null; toast('টাস্ক সেভ হয়েছে।'); refreshAndRender();
      }
    } else if (kind === 'promo-admin') {
      var paInput = { id: get('id') || null, code: get('code').toUpperCase(),
        amount: Number(get('amount')), maxUses: Number(get('maxUses')),
        expiresAt: get('expiresAt') || null, active: get('active') === '1' };
      if (SUPABASE_MODE) {
        sbRpc('bd_admin_upsert_promo', { p_id: paInput.id, p_code: paInput.code,
          p_amount: paInput.amount, p_max_uses: paInput.maxUses,
          p_expires_at: paInput.expiresAt, p_active: paInput.active })
          .then(function () { done(); editingPromoId = null; toast('প্রোমো কোড সেভ হয়েছে।'); refreshAndRender(); })
          .catch(function (e) { done(); toast(e.message); });
      } else {
        var par = C.upsertPromo(db, paInput); done();
        if (!par.ok) { toast(par.error); return; }
        saveLocalDb(); editingPromoId = null; toast('প্রোমো কোড সেভ হয়েছে।'); refreshAndRender();
      }
    } else if (kind === 'proof-admin') {
      var pfInput = { id: get('id') || null, title: get('title'),
        instructions: get('instructions'), reward: Number(get('reward')),
        active: get('active') === '1' };
      if (SUPABASE_MODE) {
        sbRpc('bd_admin_upsert_proof_task', { p_id: pfInput.id, p_title: pfInput.title,
          p_instructions: pfInput.instructions, p_reward: pfInput.reward, p_active: pfInput.active })
          .then(function () { done(); editingProofId = null; toast('টাস্ক সেভ হয়েছে।'); refreshAndRender(); })
          .catch(function (e) { done(); toast(e.message); });
      } else {
        var pfr = C.upsertProofTask(db, pfInput); done();
        if (!pfr.ok) { toast(pfr.error); return; }
        saveLocalDb(); editingProofId = null; toast('টাস্ক সেভ হয়েছে।'); refreshAndRender();
      }
    } else if (kind === 'ticket-create') {
      var ticketInput = { subject: get('subject'), message: get('message') };
      if (SUPABASE_MODE) {
        sbRpc('bd_create_ticket', { p_subject: ticketInput.subject, p_message: ticketInput.message })
          .then(function () { done(); toast('টিকিট পাঠানো হয়েছে। উত্তর এলে নোটিফিকেশন পাবেন।'); refreshAndRender(); })
          .catch(function (e) { done(); toast(e.message); });
      } else {
        var tkr = C.createTicket(db, S.user.id, ticketInput); done();
        if (!tkr.ok) { toast(tkr.error); return; }
        saveLocalDb(); toast('টিকিট পাঠানো হয়েছে। উত্তর এলে নোটিফিকেশন পাবেন।'); refreshAndRender();
      }
    } else if (kind === 'ticket-reply') {
      var replyId = get('id'), replyText = get('reply');
      if (SUPABASE_MODE) {
        sbRpc('bd_admin_reply_ticket', { p_ticket_id: replyId, p_reply: replyText })
          .then(function () { done(); toast('উত্তর পাঠানো হয়েছে।'); refreshAndRender(); })
          .catch(function (e) { done(); toast(e.message); });
      } else {
        var rpr = C.replyTicket(db, replyId, replyText); done();
        if (!rpr.ok) { toast(rpr.error); return; }
        saveLocalDb(); toast('উত্তর পাঠানো হয়েছে।'); refreshAndRender();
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
            toast('অর্ডার জমা হয়েছে। যাচাই শেষে প্ল্যান চালু হবে।'); refreshAndRender(); })
          .catch(function (e) { done(); toast(e.message); });
      } else {
        var por = C.requestPlan(db, S.user.id, planInput); done();
        if (!por.ok) { toast(por.error); return; }
        saveLocalDb(); selectedPlan = null;
        toast('অর্ডার জমা হয়েছে। যাচাই শেষে প্ল্যান চালু হবে।'); refreshAndRender();
      }
    } else if (kind === 'broadcast') {
      var bTitle = get('title'), bBody = get('body');
      if (SUPABASE_MODE) {
        sbRpc('bd_admin_broadcast_notification', { p_title: bTitle, p_body: bBody })
          .then(function () { done(); toast('নোটিফিকেশন পাঠানো হয়েছে।'); refreshAndRender(); })
          .catch(function (e) { done(); toast(e.message); });
      } else {
        var br = C.broadcastNotification(db, bTitle, bBody); done();
        if (!br.ok) { toast(br.error); return; }
        saveLocalDb(); toast('নোটিফিকেশন পাঠানো হয়েছে।'); refreshAndRender();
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
      if (/already|exists|আগেই/i.test(e.message)) return after();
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
    authError = 'ডাটাবেসে সংযোগ করা যায়নি: ' + err.message;
    render();
  });
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
    navigator.serviceWorker.register('sw.js').catch(function () { /* PWA is optional */ });
  }
})();
