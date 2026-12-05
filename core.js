/* BD INCOME — core business logic (pure, no DOM). UMD: browser + Node tests. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.BDCore = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var ADMIN_DEFAULT_HASH = '1151949572dedf6dcecae83642ec5c14c4adffe95ffa08e7ecbe313bd67d1867'; // sha256("BdIncome@2026")
  var TELEGRAM_DEFAULT = 'https://t.me/onlineincomefreetipsallonlineincomefreetipsall';

  var SPIN_SEGMENTS = [
    { prize: 0, weight: 18 }, { prize: 1, weight: 20 }, { prize: 2, weight: 15 },
    { prize: 0, weight: 12 }, { prize: 1, weight: 12 }, { prize: 3, weight: 10 },
    { prize: 5, weight: 8 }, { prize: 10, weight: 5 }
  ];


  var SEED_QUIZ = [
    ['বাংলাদেশের রাজধানী কোনটি?', ['ঢাকা', 'চট্টগ্রাম', 'খুলনা', 'রাজশাহী'], 0],
    ['বাংলাদেশের জাতীয় ফুল কোনটি?', ['গোলাপ', 'শাপলা', 'জবা', 'সূর্যমুখী'], 1],
    ['বাংলাদেশের জাতীয় পাখি কোনটি?', ['কাক', 'শালিক', 'দোয়েল', 'টিয়া'], 2],
    ['বাংলাদেশের স্বাধীনতা দিবস কবে?', ['১৬ ডিসেম্বর', '২৬ মার্চ', '২১ ফেব্রুয়ারি', '১৪ এপ্রিল'], 1],
    ['বাংলাদেশের বিজয় দিবস কবে?', ['২৬ মার্চ', '১৫ আগস্ট', '১৬ ডিসেম্বর', '৭ মার্চ'], 2],
    ['বাংলা নববর্ষ কোন তারিখে পালিত হয়?', ['১ বৈশাখ', '১ জানুয়ারি', '১০ বৈশাখ', '৩০ চৈত্র'], 0],
    ['বাংলাদেশের সবচেয়ে বড় নদী কোনটি?', ['যমুনা', 'মেঘনা', 'পদ্মা', 'ব্রহ্মপুত্র'], 1],
    ['বাংলাদেশের মুদ্রার নাম কী?', ['রুপি', 'ডলার', 'টাকা', 'পাউন্ড'], 2],
    ['পানির রাসায়নিক সংকেত কোনটি?', ['CO2', 'H2O', 'O2', 'NaCl'], 1],
    ['সূর্য কোন দিকে ওঠে?', ['পশ্চিম', 'উত্তর', 'দক্ষিণ', 'পূর্ব'], 3],
    ['এক সপ্তাহে কত দিন থাকে?', ['৫ দিন', '৬ দিন', '৭ দিন', '৮ দিন'], 2],
    ['বাংলাদেশের জাতীয় খেলা কোনটি?', ['ক্রিকেট', 'ফুটবল', 'কাবাডি', 'ব্যাডমিন্টন'], 2],
    ['ঢাকা কোন নদীর তীরে অবস্থিত?', ['বুড়িগঙ্গা', 'পদ্মা', 'মেঘনা', 'কর্ণফুলী'], 0],
    ['বাংলাদেশের সর্বোচ্চ পর্বতশৃঙ্গ কোনটি?', ['কেওক্রাডং', 'সাকা হাফং', 'তাজিংডং', 'মারায়ন তং'], 1],
    ['মানবদেহের সবচেয়ে বড় অঙ্গ কোনটি?', ['হৃদপিণ্ড', 'যকৃত', 'ত্বক', 'মস্তিষ্ক'], 2],
    ['১০০০ মিলিলিটারে কত লিটার হয়?', ['১ লিটার', '২ লিটার', '১০ লিটার', '০.৫ লিটার'], 0],
    ['বাংলাদেশের জাতীয় সংগীতের রচয়িতা কে?', ['কাজী নজরুল ইসলাম', 'রবীন্দ্রনাথ ঠাকুর', 'জসীমউদ্দীন', 'সুকান্ত ভট্টাচার্য'], 1],
    ['কম্পিউটারের মস্তিষ্ক বলা হয় কোনটিকে?', ['মনিটর', 'কীবোর্ড', 'সিপিইউ', 'মাউস'], 2],
    ['বাংলাদেশে মোট কয়টি বিভাগ আছে?', ['৬টি', '৭টি', '৮টি', '৯টি'], 2],
    ['চাঁদ পৃথিবীর চারদিকে ঘুরতে প্রায় কত দিন লাগে?', ['৭ দিন', '১৫ দিন', '২৭ দিন', '৩৬৫ দিন'], 2]
  ];

  function uid(prefix) {
    return (prefix || 'id') + '_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
  }
  function round2(n) { return Math.round((Number(n) || 0) * 100) / 100; }
  function fail(error) { return { ok: false, error: error }; }
  function ok(extra) { var r = { ok: true }; if (extra) for (var k in extra) r[k] = extra[k]; return r; }

  function dhakaDate(now) {
    var d = now ? new Date(now) : new Date();
    // en-CA gives YYYY-MM-DD
    return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Dhaka', year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);
  }

  var SCRATCH_PRIZES = [
    { prize: 0, weight: 40 }, { prize: 1, weight: 35 },
    { prize: 2, weight: 20 }, { prize: 5, weight: 5 }
  ];
  var MYSTERY_PRIZES = [
    { prize: 0, weight: 35 }, { prize: 1, weight: 30 }, { prize: 2, weight: 18 },
    { prize: 3, weight: 10 }, { prize: 5, weight: 5 }, { prize: 10, weight: 2 }
  ];
  // level -> [paid referrals needed, total earned needed] (either one)
  var LEVEL_THRESHOLDS = [
    null, null, [5, 200], [15, 500], [30, 1000], [50, 2000]
  ];

  function defaultSettings() {
    return {
      referralBonus: 10, quizReward: 1, quizDailyLimit: 10,
      adDailyLimit: 10, spinDailyLimit: 3,
      checkinReward: 1, checkinStreakBonus: 5,
      missionBonus: 5, missionQuizTarget: 5, missionSpinTarget: 1,
      scratchDailyLimit: 2, levelBonus: 10,
      referralCommissionPercent: 5, referralCommission2Percent: 2,
      contestPrize1: 100, contestPrize2: 50, contestPrize3: 25,
      rechargeMinWithdraw: 20,
      luckyDrawPrize: 200,
      mysteryDailyLimit: 1, mysteryMaxPrize: 10,
      campaignEnabled: false, campaignTitle: '', campaignText: '',
      campaignBonusPercent: 10,
      mathReward: 0.5, mathDailyLimit: 10,
      hourlyBonus: 0.5, hourlyDailyLimit: 8,
      memoryReward: 1, memoryDailyLimit: 3,
      firstWithdrawMin: 20, minWithdraw: 300,
      planPlusPrice: 99, planProPrice: 199,
      planPremiumPrice: 399, planUltraPrice: 799,
      planPlusBonusPercent: 10, planProBonusPercent: 25,
      planPremiumBonusPercent: 50, planUltraBonusPercent: 100,
      planDurationDays: 30, planPaymentNumber: '', planPaymentMethod: 'bKash',
      dailyEarningCap: 100, withdrawMinAccountDays: 2,
      withdrawMinReferrals: 0, withdrawCooldownDays: 7,
      taskCooldownSeconds: 10, quizWrongLimit: 3,
      telegramUrl: TELEGRAM_DEFAULT, telegramBotUsername: '',
      notice: '', supportWhatsapp: '', supportTelegram: '',
      adminPasswordHash: ADMIN_DEFAULT_HASH
    };
  }

  function createDb() {
    return {
      version: 6, settings: defaultSettings(), users: [], ledger: [],
      referrals: [], claims: [], withdraws: [],
      quizQuestions: SEED_QUIZ.map(function (q, i) {
        return { id: 'quiz_' + (i + 1), question: q[0], options: q[1].slice(), answer: q[2], active: true };
      }),
      adTasks: [], ytTasks: [], socialTasks: [], videoTasks: [],
      promoCodes: [], promoRedemptions: [],
      proofTasks: [], proofSubmissions: [], levelClaims: [],
      notifications: [], notificationReads: [], contestAwards: [],
      supportTickets: [], luckyDraws: [],
      mathChallenges: [], memoryChallenges: [], planOrders: []
    };
  }

  // Old (v1) local data must keep working: fill in everything v2 added.
  function migrateDb(db) {
    if (!db || typeof db !== 'object') return db;
    var oldVersion = db.version || 1;
    var defaults = defaultSettings();
    db.settings = db.settings || {};
    // v5: the old 100 TK default becomes 300 (only on upgrade, so an
    // admin who later sets 100 on purpose keeps it).
    if (oldVersion < 5 && Number(db.settings.minWithdraw) === 100) {
      db.settings.minWithdraw = 300;
    }
    Object.keys(defaults).forEach(function (k) {
      if (db.settings[k] === undefined) db.settings[k] = defaults[k];
    });
    ['users', 'ledger', 'referrals', 'claims', 'withdraws', 'quizQuestions',
     'adTasks', 'ytTasks', 'socialTasks', 'videoTasks', 'promoCodes',
     'promoRedemptions', 'proofTasks', 'proofSubmissions', 'levelClaims',
     'notifications', 'notificationReads', 'contestAwards',
     'supportTickets', 'luckyDraws', 'mathChallenges', 'memoryChallenges',
     'planOrders'
    ].forEach(function (k) { if (!Array.isArray(db[k])) db[k] = []; });
    db.users.forEach(function (u) {
      if (!u.telegramVerifyCode) u.telegramVerifyCode = makeVerifyCode(db);
      if (u.level === undefined) u.level = 1;
      if (u.checkinStreak === undefined) u.checkinStreak = 0;
      if (u.lastCheckinDate === undefined) u.lastCheckinDate = null;
      if (!u.plan) u.plan = 'free';
      if (u.planExpiresAt === undefined) u.planExpiresAt = null;
      if (u.signupIpHash === undefined) u.signupIpHash = null;
    });
    db.claims.forEach(function (c) {
      if (c.correct === undefined) c.correct = c.kind === 'quiz' && c.amount > 0;
    });
    db.withdraws.forEach(function (w) { if (w.operator === undefined) w.operator = null; });
    db.referrals.forEach(function (r) {
      if (!r.status) { r.status = 'paid'; r.paidAt = r.createdAt; }
      if (r.sameNetwork === undefined) r.sameNetwork = false;
    });
    db.version = 6;
    return db;
  }

  function findUser(db, userId) { return db.users.find(function (u) { return u.id === userId; }) || null; }
  function validPhone(phone) { return /^01[3-9]\d{8}$/.test(String(phone || '').trim()); }
  function validEmail(email) { return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(String(email || '').trim()); }
  function validUrl(url) { return /^https?:\/\/[^\s]+\.[^\s]+$/.test(String(url || '').trim()); }

  function makeReferralCode(db, name) {
    var base = String(name || 'BD').replace(/[^A-Za-z]/g, '').toUpperCase().slice(0, 4) || 'BD';
    var code;
    do {
      code = base + Math.random().toString(36).slice(2, 7).toUpperCase();
    } while (db.users.some(function (u) { return u.referralCode === code; }));
    return code;
  }

  function makeVerifyCode(db) {
    var code;
    do {
      code = 'TG' + Math.random().toString(36).slice(2, 12).toUpperCase();
    } while (db.users.some(function (u) { return u.telegramVerifyCode === code; }));
    return code;
  }

  var EARN_TYPES = {
    referral: 1, quiz: 1, ad: 1, youtube: 1, spin: 1, checkin: 1,
    mission: 1, scratch: 1, promo: 1, social: 1, video: 1, proof: 1, level: 1,
    commission: 1, commission2: 1, contest: 1, luckydraw: 1, mystery: 1,
    math: 1, hourly: 1, memory: 1, campaign: 1, plan: 1
  };
  // Referrer earns a % of these. NOT referral bonus / commission itself
  // (no recursion) / level bonus / admin adjust / withdraw refund /
  // campaign bonus itself.
  var COMMISSION_TYPES = {
    quiz: 1, ad: 1, youtube: 1, social: 1, video: 1, spin: 1,
    checkin: 1, scratch: 1, mission: 1, promo: 1, proof: 1, contest: 1,
    luckydraw: 1, mystery: 1, math: 1, hourly: 1, memory: 1
  };
  // Campaign pays an extra % on these (same base earnings). NOT referral
  // bonus / commission / level bonus / admin adjust / withdraw refund,
  // and never on the campaign bonus itself.
  var CAMPAIGN_TYPES = COMMISSION_TYPES;
  // Paid plans: while active, base earnings get an extra % as a
  // separate 'plan' ledger entry (stacks with campaign; neither the
  // campaign nor the plan bonus earns commission or further bonus).
  var PLAN_TYPES = COMMISSION_TYPES;
  // Daily earning cap counts only task earnings. Bonuses (plan,
  // campaign, commission, referral, contest, lucky draw, level) and
  // admin adjustments do not count toward it.
  var CAP_TYPES = {
    quiz: 1, ad: 1, youtube: 1, social: 1, video: 1, spin: 1,
    scratch: 1, mystery: 1, checkin: 1, mission: 1, math: 1,
    hourly: 1, memory: 1, proof: 1, promo: 1
  };
  // Minimum spacing between these claims (anti-bot clicking).
  // Check-in, hourly, mission and promo are exempt.
  var COOLDOWN_KINDS = {
    quiz: 1, math: 1, memory: 1, spin: 1, scratch: 1, mystery: 1,
    ad: 1, youtube: 1, social: 1, video: 1
  };
  function earnedToday(db, userId, now) {
    var today = dhakaDate(now);
    return round2(db.ledger.filter(function (l) {
      return l.userId === userId && l.amount > 0 && CAP_TYPES[l.type] &&
        dhakaDate(l.createdAt) === today;
    }).reduce(function (sum, l) { return sum + l.amount; }, 0));
  }
  function capInfo(db, userId, now) {
    var cap = round2(db.settings.dailyEarningCap);
    return { earnedToday: earnedToday(db, userId, now),
      dailyEarningCap: cap > 0 ? cap : 0 };
  }
  // Error string if crediting `amount` of task earning would pass
  // today's cap, else null. Cap 0 = unlimited.
  function capError(db, userId, amount, now) {
    var cap = round2(db.settings.dailyEarningCap);
    if (!(cap > 0) || !(amount > 0)) return null;
    if (earnedToday(db, userId, now) + amount > cap) {
      return 'আজকের আয়ের সীমা শেষ। আগামীকাল আবার আয় করতে পারবেন।';
    }
    return null;
  }
  function cooldownError(db, userId, now) {
    var secs = Math.max(0, Math.floor(Number(db.settings.taskCooldownSeconds)) || 0);
    if (!secs) return null;
    var nowMs = now || Date.now();
    var last = null;
    db.claims.forEach(function (c) {
      if (c.userId === userId && COOLDOWN_KINDS[c.kind]) {
        var t = new Date(c.createdAt).getTime();
        if (!last || t > last) last = t;
      }
    });
    if (last && nowMs - last < secs * 1000) {
      return 'একটু অপেক্ষা করুন, তারপর আবার চেষ্টা করুন।';
    }
    return null;
  }
  var PLANS = [
    { id: 'plus', name: 'Plus', priceKey: 'planPlusPrice', bonusKey: 'planPlusBonusPercent' },
    { id: 'pro', name: 'Pro', priceKey: 'planProPrice', bonusKey: 'planProBonusPercent' },
    { id: 'premium', name: 'Premium', priceKey: 'planPremiumPrice', bonusKey: 'planPremiumBonusPercent' },
    { id: 'ultra', name: 'Ultra', priceKey: 'planUltraPrice', bonusKey: 'planUltraBonusPercent' }
  ];
  function planDef(planId) {
    return PLANS.find(function (x) { return x.id === planId; }) || null;
  }
  function activePlan(db, user, now) {
    if (!user) return null;
    var def = planDef(user.plan);
    if (!def || !user.planExpiresAt) return null;
    if (new Date(user.planExpiresAt).getTime() <= (now || Date.now())) return null;
    return {
      id: def.id, name: def.name, expiresAt: user.planExpiresAt,
      bonusPercent: Math.min(200, Math.max(0, Number(db.settings[def.bonusKey]) || 0))
    };
  }
  function planInfo(db, userId, now) {
    var user = findUser(db, userId);
    var active = activePlan(db, user, now);
    var pending = db.planOrders.find(function (o) {
      return o.userId === userId && o.status === 'pending';
    }) || null;
    return {
      plan: active ? active.id : 'free',
      planName: active ? active.name : 'Free',
      bonusPercent: active ? active.bonusPercent : 0,
      expiresAt: active ? active.expiresAt : null,
      pendingOrder: pending,
      orders: db.planOrders.filter(function (o) { return o.userId === userId; })
        .slice().reverse()
    };
  }
  // Withdraw minimum for this user right now. A pending or paid
  // withdraw counts as having withdrawn; a rejected one does not.
  function withdrawMinFor(db, userId) {
    var hasWithdrawnBefore = db.withdraws.some(function (w) {
      return w.userId === userId &&
        (w.status === 'pending' || w.status === 'paid' || w.status === 'approved');
    });
    var min = hasWithdrawnBefore
      ? round2(db.settings.minWithdraw)
      : round2(db.settings.firstWithdrawMin == null ? 20 : db.settings.firstWithdrawMin);
    return { minWithdrawForUser: min, hasWithdrawnBefore: hasWithdrawnBefore };
  }
  var RECHARGE_OPERATORS = ['Grameenphone', 'Banglalink', 'Robi', 'Airtel', 'Teletalk'];
  var FIRST_EARN_KINDS = { quiz: 1, spin: 1, checkin: 1, scratch: 1, ad: 1, youtube: 1, social: 1, video: 1, mystery: 1, math: 1, hourly: 1, memory: 1 };

  function paidReferralCount(db, userId) {
    return db.referrals.filter(function (r) {
      return r.referrerId === userId && r.status === 'paid';
    }).length;
  }
  function computeLevel(db, user) {
    var refs = paidReferralCount(db, user.id);
    var level = 1;
    for (var l = 2; l < LEVEL_THRESHOLDS.length; l++) {
      var t = LEVEL_THRESHOLDS[l];
      if (refs >= t[0] || user.totalEarned >= t[1]) level = l;
    }
    return level;
  }
  function maybeLevelUp(db, user, now) {
    if (!user || user.level === undefined) return;
    var target = computeLevel(db, user);
    while (user.level < target) {
      user.level += 1;
      var already = db.levelClaims.some(function (c) {
        return c.userId === user.id && c.level === user.level;
      });
      if (!already) {
        var bonus = round2(db.settings.levelBonus);
        db.levelClaims.push({
          id: uid('lvl'), userId: user.id, level: user.level, amount: bonus,
          createdAt: new Date(now || Date.now()).toISOString()
        });
        if (bonus > 0) addLedger(db, user, 'level', bonus, 'লেভেল ' + user.level + ' বোনাস', now);
      }
    }
  }
  // Referral bonus is held until the referred user joins Telegram AND
  // completes a first earning action — this stops fake-account farming.
  function maybePayReferral(db, user, now) {
    if (!user || !user.telegramJoined) return;
    var pending = db.referrals.find(function (r) {
      return r.referredId === user.id && r.status === 'pending';
    });
    if (!pending) return;
    var earned = db.claims.some(function (c) {
      return c.userId === user.id && FIRST_EARN_KINDS[c.kind];
    });
    if (!earned) return;
    if (pending.sameNetwork) return; // stays pending, never paid
    var referrer = findUser(db, pending.referrerId);
    pending.status = 'paid';
    pending.paidAt = new Date(now || Date.now()).toISOString();
    if (referrer && !referrer.banned && pending.amount > 0) {
      addLedger(db, referrer, 'referral', pending.amount, 'রেফার বোনাস — ' + user.name, now);
    }
  }

  function addNotification(db, userId, title, body, kind, now) {
    var n = {
      id: uid('notif'), userId: userId || null, title: String(title || '').slice(0, 200),
      body: String(body || '').slice(0, 1000), kind: kind || 'system',
      createdAt: new Date(now || Date.now()).toISOString()
    };
    db.notifications.push(n);
    return n;
  }
  function broadcastNotification(db, title, body, now) {
    if (!String(title || '').trim()) return fail('নোটিফিকেশনের শিরোনাম লিখুন।');
    if (!String(body || '').trim()) return fail('নোটিফিকেশনের লেখা লিখুন।');
    return ok({ notification: addNotification(db, null, title, body, 'broadcast', now) });
  }
  function notificationsFor(db, userId) {
    var user = findUser(db, userId);
    if (!user) return { list: [], unread: 0 };
    var readIds = {};
    db.notificationReads.forEach(function (r) {
      if (r.userId === userId) readIds[r.notificationId] = true;
    });
    var list = db.notifications.filter(function (n) {
      return n.userId === userId ||
        (n.userId === null && n.createdAt >= user.createdAt);
    }).slice().reverse().slice(0, 50).map(function (n) {
      return Object.assign({}, n, { read: !!readIds[n.id] });
    });
    return { list: list, unread: list.filter(function (n) { return !n.read; }).length };
  }
  function markNotificationsRead(db, userId, now) {
    var info = notificationsFor(db, userId);
    info.list.forEach(function (n) {
      if (!n.read) db.notificationReads.push({
        userId: userId, notificationId: n.id,
        readAt: new Date(now || Date.now()).toISOString()
      });
    });
    return ok({ marked: info.unread });
  }

  function addLedger(db, user, type, amount, note, now, meta) {
    user.balance = round2(user.balance + amount);
    if (amount > 0 && EARN_TYPES[type]) user.totalEarned = round2(user.totalEarned + amount);
    var entry = {
      id: uid('led'), userId: user.id, type: type, amount: round2(amount),
      balanceAfter: user.balance, note: note || '',
      referredId: meta && meta.referredId ? meta.referredId : null,
      createdAt: new Date(now || Date.now()).toISOString()
    };
    db.ledger.push(entry);
    if (amount > 0 && EARN_TYPES[type] && type !== 'level') maybeLevelUp(db, user, now);
    if (amount > 0 && COMMISSION_TYPES[type] && user.referredBy) {
      var referrer = findUser(db, user.referredBy);
      var pct = Math.min(50, Math.max(0, Number(db.settings.referralCommissionPercent) || 0));
      var commission = round2(amount * pct / 100);
      var sameNet1 = !!(user.signupIpHash && referrer &&
        referrer.signupIpHash === user.signupIpHash);
      if (referrer && !referrer.banned && !sameNet1 && commission >= 0.01) {
        addLedger(db, referrer, 'commission', commission,
          'রেফার কমিশন — ' + user.name, now, { referredId: user.id });
      }
      // 2nd level: the referrer's own referrer earns a smaller % of the
      // same earning. Computed from the base amount (never from the L1
      // commission), so there is no recursion.
      if (referrer && referrer.referredBy && referrer.referredBy !== user.id) {
        var referrer2 = findUser(db, referrer.referredBy);
        var pct2 = Math.min(20, Math.max(0,
          Number(db.settings.referralCommission2Percent) || 0));
        var commission2 = round2(amount * pct2 / 100);
        var sameNet2 = !!(user.signupIpHash && referrer2 &&
          referrer2.signupIpHash === user.signupIpHash);
        if (referrer2 && !referrer2.banned && !sameNet2 && commission2 >= 0.01) {
          addLedger(db, referrer2, 'commission2', commission2,
            '২য় লেভেল রেফার কমিশন — ' + user.name, now, { referredId: user.id });
        }
      }
    }
    if (amount > 0 && CAMPAIGN_TYPES[type] && db.settings.campaignEnabled) {
      var campPct = Math.min(100, Math.max(0,
        Number(db.settings.campaignBonusPercent) || 0));
      var campBonus = round2(amount * campPct / 100);
      if (campBonus >= 0.01) {
        addLedger(db, user, 'campaign', campBonus,
          'ক্যাম্পেইন বোনাস' + (db.settings.campaignTitle
            ? ' — ' + db.settings.campaignTitle : ''), now);
      }
    }
    if (amount > 0 && PLAN_TYPES[type]) {
      var plan = activePlan(db, user, now);
      if (plan && plan.bonusPercent > 0) {
        var planBonus = round2(amount * plan.bonusPercent / 100);
        if (planBonus >= 0.01) {
          addLedger(db, user, 'plan', planBonus,
            plan.name + ' প্ল্যান বোনাস', now);
        }
      }
    }
    return entry;
  }

  function credit(db, userId, amount, type, note, now) {
    var user = findUser(db, userId);
    if (!user) return fail('ইউজার পাওয়া যায়নি।');
    amount = round2(amount);
    if (!(amount > 0)) return fail('পরিমাণ সঠিক নয়।');
    var entry = addLedger(db, user, type, amount, note, now);
    return ok({ user: user, entry: entry });
  }

  function registerUser(db, input, now) {
    input = input || {};
    var name = String(input.name || '').trim();
    var phone = String(input.phone || '').trim();
    var email = String(input.email || '').trim().toLowerCase();
    if (name.length < 3) return fail('সঠিক নাম লিখুন (কমপক্ষে ৩ অক্ষর)।');
    if (!validPhone(phone)) return fail('সঠিক ১১ ডিজিটের মোবাইল নম্বর দিন (01 দিয়ে শুরু)।');
    if (!validEmail(email)) return fail('সঠিক ইমেইল ঠিকানা দিন।');
    if (!input.passHash) return fail('পাসওয়ার্ড দিন।');
    if (db.users.some(function (u) { return u.email === email; })) return fail('এই ইমেইল দিয়ে আগেই অ্যাকাউন্ট আছে। লগইন করুন।');
    if (db.users.some(function (u) { return u.phone === phone; })) return fail('এই মোবাইল নম্বর দিয়ে আগেই অ্যাকাউন্ট আছে। লগইন করুন।');

    var referrer = null;
    var refCode = String(input.referralCode || '').trim().toUpperCase();
    if (refCode) {
      referrer = db.users.find(function (u) { return u.referralCode === refCode; }) || null;
      if (!referrer) return fail('রেফার কোডটি সঠিক নয়। কোড ছাড়া রেজিস্ট্রেশন করতে চাইলে ঘরটি খালি রাখুন।');
      if (referrer.email === email || referrer.phone === phone) return fail('নিজের রেফার কোড নিজে ব্যবহার করা যাবে না।');
    }

    var user = {
      id: uid('user'), name: name, phone: phone, email: email, passHash: input.passHash,
      referralCode: makeReferralCode(db, name), telegramVerifyCode: makeVerifyCode(db),
      referredBy: referrer ? referrer.id : null,
      telegramJoined: false, telegramJoinedAt: null, banned: false,
      balance: 0, totalEarned: 0, totalWithdrawn: 0,
      level: 1, checkinStreak: 0, lastCheckinDate: null,
      plan: 'free', planExpiresAt: null,
      signupIpHash: input.signupIpHash ? String(input.signupIpHash) : null,
      createdAt: new Date(now || Date.now()).toISOString()
    };
    db.users.push(user);

    // Bonus is PENDING until the new user joins Telegram and earns once.
    var referralBonus = 0;
    if (referrer && !referrer.banned) {
      referralBonus = round2(db.settings.referralBonus);
      if (referralBonus > 0) {
        db.referrals.push({
          id: uid('ref'), referrerId: referrer.id, referredId: user.id,
          referredName: name, amount: referralBonus, status: 'pending', paidAt: null,
          sameNetwork: !!(user.signupIpHash && referrer.signupIpHash &&
            referrer.signupIpHash === user.signupIpHash),
          createdAt: new Date(now || Date.now()).toISOString()
        });
      }
    }
    return ok({ user: user, referralBonus: referralBonus, referralPending: referralBonus > 0 });
  }

  function loginUser(db, input) {
    input = input || {};
    var idf = String(input.emailOrPhone || '').trim().toLowerCase();
    var user = db.users.find(function (u) { return u.email === idf || u.phone === idf; });
    if (!user || user.passHash !== input.passHash) return fail('ইমেইল/নম্বর বা পাসওয়ার্ড ভুল। আবার চেষ্টা করুন।');
    if (user.banned) return fail('আপনার অ্যাকাউন্টটি বন্ধ করা হয়েছে। সাপোর্টে যোগাযোগ করুন।');
    return ok({ user: user });
  }

  function confirmTelegram(db, userId, now) {
    var user = findUser(db, userId);
    if (!user) return fail('ইউজার পাওয়া যায়নি।');
    user.telegramJoined = true;
    user.telegramJoinedAt = new Date(now || Date.now()).toISOString();
    maybePayReferral(db, user, now);
    return ok({ user: user });
  }

  function verifyTelegramBot(db, code, now) {
    var clean = String(code || '').trim().toUpperCase();
    var user = db.users.find(function (u) { return u.telegramVerifyCode === clean; });
    if (!user) return fail('যাচাই কোডটি সঠিক নয়।');
    var wasJoined = user.telegramJoined;
    user.telegramJoined = true;
    user.telegramJoinedAt = user.telegramJoinedAt || new Date(now || Date.now()).toISOString();
    if (!wasJoined) {
      addNotification(db, user.id, 'টেলিগ্রাম যাচাই সম্পন্ন',
        'আপনার টেলিগ্রাম জয়েন যাচাই হয়েছে। এখন আয় শুরু করতে পারবেন।', 'telegram', now);
    }
    maybePayReferral(db, user, now);
    return ok({ user: user, alreadyJoined: wasJoined });
  }

  function guardEarn(db, userId, now) {
    var user = findUser(db, userId);
    if (!user) return { error: 'ইউজার পাওয়া যায়নি।' };
    if (user.banned) return { error: 'আপনার অ্যাকাউন্টটি বন্ধ করা হয়েছে।' };
    if (!user.telegramJoined) return { error: 'আগে টেলিগ্রাম চ্যানেলে জয়েন করুন, তারপর আয় শুরু করতে পারবেন।' };
    var cap = round2(db.settings.dailyEarningCap);
    if (cap > 0 && earnedToday(db, userId, now) >= cap) {
      return { error: 'আজকের আয়ের সীমা শেষ। আগামীকাল আবার আয় করতে পারবেন।' };
    }
    return { user: user };
  }

  function claimsToday(db, userId, kind, now) {
    var today = dhakaDate(now);
    return db.claims.filter(function (c) {
      return c.userId === userId && c.kind === kind && c.dateDhaka === today;
    });
  }
  function addClaim(db, userId, kind, refId, amount, now, extra) {
    var claim = {
      id: uid('claim'), userId: userId, kind: kind, refId: refId || null,
      amount: round2(amount), correct: !!(extra && extra.correct),
      dateDhaka: dhakaDate(now),
      createdAt: new Date(now || Date.now()).toISOString()
    };
    db.claims.push(claim);
    return claim;
  }

  function answerQuiz(db, userId, questionId, optionIndex, now) {
    var g = guardEarn(db, userId, now); if (g.error) return fail(g.error);
    var cdErr = cooldownError(db, userId, now); if (cdErr) return fail(cdErr);

    var q = db.quizQuestions.find(function (x) { return x.id === questionId && x.active; });
    if (!q) return fail('প্রশ্নটি পাওয়া যায়নি।');
    var today = claimsToday(db, userId, 'quiz', now);
    if (today.some(function (c) { return c.refId === questionId; })) return fail('এই প্রশ্নের উত্তর আজ আগেই দিয়েছেন।');
    if (today.length >= db.settings.quizDailyLimit) return fail('আজকের কুইজের লিমিট শেষ। আগামীকাল আবার চেষ্টা করুন।');
    var wrongLimit = Math.max(0, Math.floor(Number(db.settings.quizWrongLimit)) || 0);
    if (wrongLimit > 0 &&
        today.filter(function (c) { return !c.correct; }).length >= wrongLimit) {
      return fail('আজ অনেকগুলো ভুল উত্তর হয়েছে। আগামীকাল আবার কুইজ খেলতে পারবেন।');
    }
    var correct = Number(optionIndex) === q.answer;
    var reward = correct ? round2(db.settings.quizReward) : 0;
    var capErr = capError(db, userId, reward, now); if (capErr) return fail(capErr);
    addClaim(db, userId, 'quiz', questionId, reward, now, { correct: correct });
    if (reward > 0) addLedger(db, g.user, 'quiz', reward, 'কুইজ — সঠিক উত্তর', now);
    maybePayReferral(db, g.user, now);
    return ok({ correct: correct, reward: reward, correctOption: q.answer, balance: g.user.balance });
  }

  var TASK_LISTS = { ad: 'adTasks', youtube: 'ytTasks', social: 'socialTasks', video: 'videoTasks' };
  var TASK_LABELS = { ad: 'অ্যাড দেখা — ', youtube: 'ইউটিউব টাস্ক — ', social: 'সোশ্যাল টাস্ক — ', video: 'ভিডিও দেখা — ' };

  function claimTimedTask(db, userId, kind, taskId, startedAt, now) {
    var g = guardEarn(db, userId, now); if (g.error) return fail(g.error);
    var cdErr = cooldownError(db, userId, now); if (cdErr) return fail(cdErr);

    var list = db[TASK_LISTS[kind]] || [];
    var task = list.find(function (t) { return t.id === taskId && t.active; });
    if (!task) return fail('টাস্কটি পাওয়া যায়নি বা বন্ধ আছে।');
    var elapsed = (new Date(now || Date.now()).getTime() - new Date(startedAt).getTime()) / 1000;
    if (!startedAt || isNaN(elapsed) || elapsed < task.seconds) {
      return fail('আগে পুরো সময়টা অপেক্ষা করুন, তারপর ক্লেইম করুন।');
    }
    var today = claimsToday(db, userId, kind, now);
    var todayThis = today.filter(function (c) { return c.refId === taskId; });
    if (kind === 'ad') {
      if (todayThis.length) return fail('এই অ্যাডের পুরস্কার আজ আগেই নিয়েছেন।');
      if (today.length >= db.settings.adDailyLimit) return fail('আজকের অ্যাড দেখার লিমিট শেষ।');
    } else if (kind === 'youtube') {
      if (db.claims.some(function (c) { return c.userId === userId && c.kind === 'youtube' && c.refId === taskId; })) {
        return fail('এই চ্যানেলের পুরস্কার আগেই নিয়েছেন।');
      }
    } else if (kind === 'social') {
      if (task.repeatMode === 'once') {
        if (db.claims.some(function (c) { return c.userId === userId && c.kind === 'social' && c.refId === taskId; })) {
          return fail('এই টাস্কের পুরস্কার আগেই নিয়েছেন।');
        }
      } else if (todayThis.length) return fail('এই টাস্কের পুরস্কার আজ আগেই নিয়েছেন।');
    } else if (kind === 'video') {
      var limit = Math.max(1, Math.floor(task.dailyLimit) || 1);
      if (todayThis.length >= limit) return fail('এই ভিডিওর আজকের লিমিট শেষ।');
    }
    var reward = round2(task.reward);
    if (!(reward > 0)) return fail('টাস্কের পুরস্কার সঠিক নয়।');
    var capErr = capError(db, userId, reward, now); if (capErr) return fail(capErr);
    addClaim(db, userId, kind, taskId, reward, now);
    addLedger(db, g.user, kind, reward, TASK_LABELS[kind] + task.title, now);
    maybePayReferral(db, g.user, now);
    return ok({ reward: reward, balance: g.user.balance });
  }

  function spin(db, userId, randValue, now) {
    var g = guardEarn(db, userId, now); if (g.error) return fail(g.error);
    var cdErr = cooldownError(db, userId, now); if (cdErr) return fail(cdErr);

    var today = claimsToday(db, userId, 'spin', now);
    if (today.length >= db.settings.spinDailyLimit) return fail('আজকের স্পিনের লিমিট শেষ। আগামীকাল আবার চেষ্টা করুন।');
    var totalWeight = SPIN_SEGMENTS.reduce(function (s, x) { return s + x.weight; }, 0);
    var r = (typeof randValue === 'number' ? randValue : Math.random()) * totalWeight;
    var idx = 0;
    for (var i = 0; i < SPIN_SEGMENTS.length; i++) {
      if (r < SPIN_SEGMENTS[i].weight) { idx = i; break; }
      r -= SPIN_SEGMENTS[i].weight;
      idx = i;
    }
    var prize = SPIN_SEGMENTS[idx].prize;
    var capErr = capError(db, userId, prize, now); if (capErr) return fail(capErr);
    addClaim(db, userId, 'spin', null, prize, now);
    if (prize > 0) addLedger(db, g.user, 'spin', prize, 'স্পিন পুরস্কার', now);
    maybePayReferral(db, g.user, now);
    return ok({ prize: prize, segmentIndex: idx, balance: g.user.balance, spinsLeft: db.settings.spinDailyLimit - today.length - 1 });
  }

  function dhakaDateOffset(now, days) {
    var d = now ? new Date(now) : new Date();
    return dhakaDate(new Date(d.getTime() + days * 86400000));
  }

  function checkin(db, userId, now) {
    var g = guardEarn(db, userId, now); if (g.error) return fail(g.error);
    var today = dhakaDate(now);
    if (g.user.lastCheckinDate === today) return fail('আজকের চেক-ইন আগেই করেছেন। আগামীকাল আবার আসুন।');
    var yesterday = dhakaDateOffset(now, -1);
    g.user.checkinStreak = g.user.lastCheckinDate === yesterday ? (g.user.checkinStreak || 0) + 1 : 1;
    g.user.lastCheckinDate = today;
    var reward = round2(db.settings.checkinReward);
    var streakBonus = g.user.checkinStreak % 7 === 0 ? round2(db.settings.checkinStreakBonus) : 0;
    var total = round2(reward + streakBonus);
    var capErr = capError(db, userId, total, now); if (capErr) return fail(capErr);
    addClaim(db, userId, 'checkin', null, total, now);
    if (total > 0) addLedger(db, g.user, 'checkin', total,
      'ডেইলি চেক-ইন (টানা ' + g.user.checkinStreak + ' দিন)' + (streakBonus ? ' + ৭ দিনের বোনাস' : ''), now);
    maybePayReferral(db, g.user, now);
    return ok({ reward: total, streak: g.user.checkinStreak, streakBonus: streakBonus, balance: g.user.balance });
  }
  function checkinState(db, userId, now) {
    var user = findUser(db, userId);
    var today = dhakaDate(now);
    var recent = [];
    for (var i = 6; i >= 0; i--) {
      var d = dhakaDateOffset(now, -i);
      recent.push({
        date: d, isToday: d === today,
        done: db.claims.some(function (c) { return c.userId === userId && c.kind === 'checkin' && c.dateDhaka === d; })
      });
    }
    return {
      streak: user ? (user.checkinStreak || 0) : 0,
      lastDate: user ? user.lastCheckinDate : null,
      checkedToday: !!user && user.lastCheckinDate === today,
      recentDates: recent
    };
  }

  function missionState(db, userId, now) {
    var s = db.settings;
    var quizDone = claimsToday(db, userId, 'quiz', now).length;
    var spinDone = claimsToday(db, userId, 'spin', now).length;
    var checkinDone = claimsToday(db, userId, 'checkin', now).length > 0;
    var claimed = claimsToday(db, userId, 'mission', now).length > 0;
    return {
      quizDone: quizDone, quizTarget: s.missionQuizTarget,
      spinDone: spinDone, spinTarget: s.missionSpinTarget,
      checkinDone: checkinDone, claimedToday: claimed, bonus: s.missionBonus,
      complete: checkinDone && quizDone >= s.missionQuizTarget && spinDone >= s.missionSpinTarget
    };
  }
  function claimMission(db, userId, now) {
    var g = guardEarn(db, userId, now); if (g.error) return fail(g.error);
    var m = missionState(db, userId, now);
    if (m.claimedToday) return fail('আজকের মিশন বোনাস আগেই নিয়েছেন।');
    if (!m.complete) return fail('মিশন এখনো শেষ হয়নি। চেক-ইন, কুইজ আর স্পিনের লক্ষ্য পূরণ করুন।');
    var reward = round2(db.settings.missionBonus);
    var capErr = capError(db, userId, reward, now); if (capErr) return fail(capErr);
    addClaim(db, userId, 'mission', null, reward, now);
    if (reward > 0) addLedger(db, g.user, 'mission', reward, 'ডেইলি মিশন বোনাস', now);
    return ok({ reward: reward, balance: g.user.balance });
  }

  function scratch(db, userId, randValue, now) {
    var g = guardEarn(db, userId, now); if (g.error) return fail(g.error);
    var cdErr = cooldownError(db, userId, now); if (cdErr) return fail(cdErr);

    var today = claimsToday(db, userId, 'scratch', now);
    if (today.length >= db.settings.scratchDailyLimit) return fail('আজকের স্ক্র্যাচ কার্ড শেষ। আগামীকাল আবার আসুন।');
    var totalWeight = SCRATCH_PRIZES.reduce(function (s, x) { return s + x.weight; }, 0);
    var r = (typeof randValue === 'number' ? randValue : Math.random()) * totalWeight;
    var prize = 0;
    for (var i = 0; i < SCRATCH_PRIZES.length; i++) {
      if (r < SCRATCH_PRIZES[i].weight) { prize = SCRATCH_PRIZES[i].prize; break; }
      r -= SCRATCH_PRIZES[i].weight;
    }
    var capErr = capError(db, userId, prize, now); if (capErr) return fail(capErr);
    addClaim(db, userId, 'scratch', null, prize, now);
    if (prize > 0) addLedger(db, g.user, 'scratch', prize, 'স্ক্র্যাচ কার্ড পুরস্কার', now);
    maybePayReferral(db, g.user, now);
    return ok({ prize: prize, balance: g.user.balance, left: db.settings.scratchDailyLimit - today.length - 1 });
  }

  function redeemPromo(db, userId, code, now) {
    var g = guardEarn(db, userId, now); if (g.error) return fail(g.error);
    var clean = String(code || '').trim().toUpperCase();
    if (!clean) return fail('প্রোমো কোড লিখুন।');
    var promo = db.promoCodes.find(function (p) { return p.code === clean; });
    if (!promo || !promo.active) return fail('প্রোমো কোডটি সঠিক নয় বা বন্ধ আছে।');
    if (promo.expiresAt && promo.expiresAt < dhakaDate(now)) return fail('এই প্রোমো কোডের মেয়াদ শেষ।');
    if (db.promoRedemptions.some(function (r) { return r.promoId === promo.id && r.userId === userId; })) {
      return fail('এই প্রোমো কোড আপনি আগেই ব্যবহার করেছেন।');
    }
    if (promo.maxUses > 0 && promo.usedCount >= promo.maxUses) return fail('এই প্রোমো কোডের ব্যবহারের সীমা শেষ।');
    var amount = round2(promo.amount);
    var capErr = capError(db, userId, amount, now); if (capErr) return fail(capErr);
    promo.usedCount = (promo.usedCount || 0) + 1;
    db.promoRedemptions.push({
      id: uid('promo'), promoId: promo.id, userId: userId, amount: amount,
      createdAt: new Date(now || Date.now()).toISOString()
    });
    addLedger(db, g.user, 'promo', amount, 'প্রোমো কোড — ' + clean, now);
    return ok({ amount: amount, balance: g.user.balance });
  }

  function submitProof(db, userId, input, now) {
    var g = guardEarn(db, userId, now); if (g.error) return fail(g.error);
    input = input || {};
    var task = db.proofTasks.find(function (t) { return t.id === input.taskId && t.active; });
    if (!task) return fail('টাস্কটি পাওয়া যায়নি বা বন্ধ আছে।');
    var text = String(input.proofText || '').trim().slice(0, 1000);
    var url = String(input.proofUrl || '').trim();
    var image = typeof input.proofImage === 'string' && input.proofImage.indexOf('data:image/') === 0
      ? input.proofImage : '';
    if (image.length > 1500000) return fail('স্ক্রিনশটটি অনেক বড়। ছোট ছবি দিন অথবা লিংক দিন।');
    if (!text && !url && !image) return fail('প্রুফ লিখুন, লিংক দিন অথবা স্ক্রিনশট যোগ করুন।');
    if (url && !validUrl(url)) return fail('সঠিক প্রুফ লিংক দিন (https:// দিয়ে শুরু)।');
    if (db.proofSubmissions.some(function (s) {
      return s.taskId === task.id && s.userId === userId && s.status === 'pending';
    })) return fail('এই টাস্কের প্রুফ যাচাইয়ের অপেক্ষায় আছে।');
    if (db.proofSubmissions.some(function (s) {
      return s.taskId === task.id && s.userId === userId && s.status === 'approved';
    })) return fail('এই টাস্কের পুরস্কার আগেই পেয়েছেন।');
    var sub = {
      id: uid('proof'), taskId: task.id, userId: userId, proofText: text,
      proofUrl: url, proofImage: image, status: 'pending', adminNote: '',
      createdAt: new Date(now || Date.now()).toISOString(), processedAt: null
    };
    db.proofSubmissions.push(sub);
    return ok({ submission: sub });
  }
  function processProof(db, submissionId, approve, note, now) {
    var sub = db.proofSubmissions.find(function (s) { return s.id === submissionId; });
    if (!sub) return fail('প্রুফ জমা পাওয়া যায়নি।');
    if (sub.status !== 'pending') return fail('এই প্রুফ আগেই যাচাই করা হয়েছে।');
    var task = db.proofTasks.find(function (t) { return t.id === sub.taskId; });
    var user = findUser(db, sub.userId);
    if (approve && user && user.banned) {
      return fail('ইউজারের অ্যাকাউন্ট বন্ধ আছে — অনুমোদন করা যাবে না।');
    }
    if (approve && user && task) {
      var capErr = capError(db, user.id, round2(task.reward), now);
      if (capErr) return fail('ইউজারের আজকের আয়ের সীমা শেষ — আগামীকাল অনুমোদন করুন।');
    }
    sub.status = approve ? 'approved' : 'rejected';
    sub.adminNote = String(note || '').slice(0, 300);
    sub.processedAt = new Date(now || Date.now()).toISOString();
    if (approve && user && task && round2(task.reward) > 0) {
      addLedger(db, user, 'proof', round2(task.reward), 'প্রুফ টাস্ক — ' + task.title, now);
    }
    if (user) {
      addNotification(db, user.id,
        approve ? 'প্রুফ অনুমোদিত হয়েছে' : 'প্রুফ বাতিল হয়েছে',
        approve
          ? ('“' + (task ? task.title : 'প্রুফ টাস্ক') + '” এর পুরস্কার ব্যালেন্সে যোগ হয়েছে।')
          : ('“' + (task ? task.title : 'প্রুফ টাস্ক') + '” এর প্রুফ বাতিল হয়েছে।' +
             (sub.adminNote ? ' কারণ: ' + sub.adminNote : '')),
        'proof', now);
    }
    return ok({ submission: sub });
  }

  function maskName(name) {
    var first = String(name || '').trim().split(/\s+/)[0] || 'ইউজার';
    return first + ' ***';
  }
  function weekStartDhaka(now) {
    // Monday of the current Dhaka week, as YYYY-MM-DD
    var today = dhakaDate(now);
    var d = new Date(today + 'T00:00:00Z');
    var dow = (d.getUTCDay() + 6) % 7; // Mon=0
    return new Date(d.getTime() - dow * 86400000).toISOString().slice(0, 10);
  }
  function leaderboard(db, userId, now) {
    var start = weekStartDhaka(now);
    var earnMap = {}, refMap = {};
    db.ledger.forEach(function (l) {
      if (l.amount > 0 && EARN_TYPES[l.type] && dhakaDate(l.createdAt) >= start) {
        earnMap[l.userId] = round2((earnMap[l.userId] || 0) + l.amount);
      }
    });
    db.referrals.forEach(function (r) {
      if (r.status === 'paid' && r.paidAt && dhakaDate(r.paidAt) >= start) {
        refMap[r.referrerId] = (refMap[r.referrerId] || 0) + 1;
      }
    });
    function board(map, key) {
      var rows = Object.keys(map).map(function (id) {
        var u = findUser(db, id);
        var row = { userId: id, name: maskName(u ? u.name : '') };
        row[key] = map[id];
        return row;
      }).sort(function (a, b) { return b[key] - a[key]; });
      var myRank = null;
      rows.forEach(function (r, i) { if (r.userId === userId) myRank = i + 1; });
      return {
        top: rows.slice(0, 10).map(function (r) {
          var out = { name: r.name }; out[key] = r[key]; return out;
        }),
        myRank: myRank
      };
    }
    var earn = board(earnMap, 'amount'), ref = board(refMap, 'count');
    return {
      earners: earn.top, referrers: ref.top,
      myEarnRank: earn.myRank, myReferRank: ref.myRank, weekStart: start
    };
  }

  function addDaysStr(dateStr, days) {
    return new Date(new Date(dateStr + 'T00:00:00Z').getTime() + days * 86400000)
      .toISOString().slice(0, 10);
  }
  function contestStandings(db, weekStart, userId) {
    var weekEnd = addDaysStr(weekStart, 6);
    var map = {};
    db.claims.forEach(function (c) {
      if (c.kind !== 'quiz' || !c.correct) return;
      if (c.dateDhaka < weekStart || c.dateDhaka > weekEnd) return;
      if (!map[c.userId]) map[c.userId] = { userId: c.userId, points: 0, reachedAt: c.createdAt };
      map[c.userId].points += 1;
      if (c.createdAt > map[c.userId].reachedAt) map[c.userId].reachedAt = c.createdAt;
    });
    // Tie rule: whoever reached the score first ranks higher;
    // userId is the final deterministic tiebreak.
    var rows = Object.keys(map).map(function (id) { return map[id]; })
      .sort(function (a, b) {
        return b.points - a.points ||
          (a.reachedAt < b.reachedAt ? -1 : a.reachedAt > b.reachedAt ? 1 : 0) ||
          (a.userId < b.userId ? -1 : 1);
      });
    var myRank = null, myPoints = 0;
    rows.forEach(function (r, i) {
      if (r.userId === userId) { myRank = i + 1; myPoints = r.points; }
    });
    return {
      weekStart: weekStart, weekEnd: weekEnd,
      standings: rows.slice(0, 10).map(function (r, i) {
        var u = findUser(db, r.userId);
        return { rank: i + 1, name: maskName(u ? u.name : ''), points: r.points };
      }),
      myRank: myRank, myPoints: myPoints
    };
  }
  function contestInfo(db, userId, now) {
    var weekStart = weekStartDhaka(now);
    var prevStart = addDaysStr(weekStart, -7);
    var prizes = [round2(db.settings.contestPrize1), round2(db.settings.contestPrize2),
      round2(db.settings.contestPrize3)];
    var prevAwards = db.contestAwards.filter(function (a) { return a.weekStart === prevStart; })
      .sort(function (a, b) { return a.rank - b.rank; })
      .map(function (a) {
        var u = findUser(db, a.userId);
        return { rank: a.rank, name: maskName(u ? u.name : ''), points: a.points, amount: a.amount };
      });
    var current = contestStandings(db, weekStart, userId);
    current.prizes = prizes;
    current.previousWeekStart = prevStart;
    current.previousWinners = prevAwards;
    current.previousAwarded = prevAwards.length > 0;
    return current;
  }
  function awardContest(db, weekStart, now) {
    var currentWeek = weekStartDhaka(now);
    var target = weekStart || addDaysStr(currentWeek, -7);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(target)) return fail('সপ্তাহের তারিখ সঠিক নয়।');
    if (target >= currentWeek) return fail('চলতি সপ্তাহ শেষ হওয়ার পর পুরস্কার দেওয়া যাবে।');
    var existing = db.contestAwards.filter(function (a) { return a.weekStart === target; });
    if (existing.length) return ok({ alreadyAwarded: true, awards: existing });
    var prizes = [round2(db.settings.contestPrize1), round2(db.settings.contestPrize2),
      round2(db.settings.contestPrize3)];
    var rows = contestStandings(db, target, null).standings;
    // standings are masked; recompute winners with ids via claims
    var weekEnd = addDaysStr(target, 6), map = {};
    db.claims.forEach(function (c) {
      if (c.kind !== 'quiz' || !c.correct) return;
      if (c.dateDhaka < target || c.dateDhaka > weekEnd) return;
      if (!map[c.userId]) map[c.userId] = { userId: c.userId, points: 0, reachedAt: c.createdAt };
      map[c.userId].points += 1;
      if (c.createdAt > map[c.userId].reachedAt) map[c.userId].reachedAt = c.createdAt;
    });
    var winners = Object.keys(map).map(function (id) { return map[id]; })
      .sort(function (a, b) {
        return b.points - a.points ||
          (a.reachedAt < b.reachedAt ? -1 : a.reachedAt > b.reachedAt ? 1 : 0) ||
          (a.userId < b.userId ? -1 : 1);
      }).slice(0, 3);
    var awards = [];
    winners.forEach(function (w, i) {
      var user = findUser(db, w.userId);
      var amount = prizes[i];
      var award = {
        id: uid('contest'), weekStart: target, rank: i + 1, userId: w.userId,
        points: w.points, amount: amount,
        createdAt: new Date(now || Date.now()).toISOString()
      };
      db.contestAwards.push(award);
      awards.push(award);
      if (user && amount > 0) {
        addLedger(db, user, 'contest', amount,
          'সাপ্তাহিক কুইজ প্রতিযোগিতা — ' + (i + 1) + ' নম্বর পুরস্কার', now);
        addNotification(db, user.id, 'কুইজ প্রতিযোগিতার পুরস্কার পেয়েছেন!',
          'গত সপ্তাহের প্রতিযোগিতায় আপনি ' + (i + 1) + ' নম্বর হয়েছেন। ' +
          amount + ' টাকা ব্যালেন্সে যোগ হয়েছে।', 'contest', now);
      }
    });
    return ok({ alreadyAwarded: false, awards: awards, weekStart: target });
  }

  /* ---------- support tickets ---------- */
  var TICKET_OPEN_LIMIT = 3;
  function createTicket(db, userId, input, now) {
    var user = findUser(db, userId);
    if (!user) return fail('ইউজার পাওয়া যায়নি।');
    input = input || {};
    var subject = String(input.subject || '').trim();
    var message = String(input.message || '').trim();
    if (subject.length < 3 || subject.length > 120) {
      return fail('বিষয় ৩–১২০ অক্ষরের মধ্যে লিখুন।');
    }
    if (message.length < 5 || message.length > 1000) {
      return fail('বার্তা ৫–১০০০ অক্ষরের মধ্যে লিখুন।');
    }
    var open = db.supportTickets.filter(function (t) {
      return t.userId === userId && t.status !== 'closed';
    }).length;
    if (open >= TICKET_OPEN_LIMIT) {
      return fail('আপনার ' + TICKET_OPEN_LIMIT + 'টি টিকিট খোলা আছে। আগেরগুলো বন্ধ হলে নতুন টিকিট খুলতে পারবেন।');
    }
    var ticket = {
      id: uid('ticket'), userId: userId, subject: subject, message: message,
      status: 'open', adminReply: '',
      createdAt: new Date(now || Date.now()).toISOString(),
      updatedAt: new Date(now || Date.now()).toISOString(),
      repliedAt: null, closedAt: null
    };
    db.supportTickets.push(ticket);
    return ok({ ticket: ticket });
  }
  function replyTicket(db, ticketId, reply, now) {
    var ticket = db.supportTickets.find(function (t) { return t.id === ticketId; });
    if (!ticket) return fail('টিকিট পাওয়া যায়নি।');
    if (ticket.status === 'closed') return fail('এই টিকিট বন্ধ হয়ে গেছে।');
    var text = String(reply || '').trim();
    if (text.length < 1 || text.length > 1000) return fail('উত্তর ১–১০০০ অক্ষরের মধ্যে লিখুন।');
    ticket.adminReply = text;
    ticket.status = 'answered';
    ticket.repliedAt = new Date(now || Date.now()).toISOString();
    ticket.updatedAt = ticket.repliedAt;
    addNotification(db, ticket.userId, 'সাপোর্ট টিকিটের উত্তর এসেছে',
      '“' + ticket.subject + '” — ' + text.slice(0, 200), 'support', now);
    return ok({ ticket: ticket });
  }
  function closeTicket(db, ticketId, now) {
    var ticket = db.supportTickets.find(function (t) { return t.id === ticketId; });
    if (!ticket) return fail('টিকিট পাওয়া যায়নি।');
    if (ticket.status === 'closed') return ok({ ticket: ticket, alreadyClosed: true });
    ticket.status = 'closed';
    ticket.closedAt = new Date(now || Date.now()).toISOString();
    ticket.updatedAt = ticket.closedAt;
    return ok({ ticket: ticket });
  }
  function closeOwnTicket(db, userId, ticketId, now) {
    var ticket = db.supportTickets.find(function (t) { return t.id === ticketId; });
    if (!ticket || ticket.userId !== userId) return fail('টিকিট পাওয়া যায়নি।');
    return closeTicket(db, ticketId, now);
  }

  /* ---------- weekly lucky draw ---------- */
  // Tickets are counted from real claims that week (Mon–Sun, Dhaka):
  // 1 per daily check-in + 1 per 5 correct quiz answers. Banned users
  // are excluded. Deterministic — the same claims always give the
  // same ticket counts.
  function luckyDrawTickets(db, weekStart) {
    var weekEnd = addDaysStr(weekStart, 6);
    var map = {};
    db.claims.forEach(function (c) {
      if (c.dateDhaka < weekStart || c.dateDhaka > weekEnd) return;
      if (!map[c.userId]) map[c.userId] = { checkins: 0, quizCorrect: 0 };
      if (c.kind === 'checkin') map[c.userId].checkins += 1;
      if (c.kind === 'quiz' && c.correct) map[c.userId].quizCorrect += 1;
    });
    var tickets = {};
    Object.keys(map).forEach(function (id) {
      var user = findUser(db, id);
      if (!user || user.banned) return;
      var n = map[id].checkins + Math.floor(map[id].quizCorrect / 5);
      if (n > 0) tickets[id] = n;
    });
    return tickets;
  }
  function luckyDrawInfo(db, userId, now) {
    var weekStart = weekStartDhaka(now);
    var prevStart = addDaysStr(weekStart, -7);
    var tickets = luckyDrawTickets(db, weekStart);
    var prevTickets = luckyDrawTickets(db, prevStart);
    var total = Object.keys(tickets).reduce(function (s, id) { return s + tickets[id]; }, 0);
    var prevTotal = Object.keys(prevTickets).reduce(function (s, id) { return s + prevTickets[id]; }, 0);
    var prevDraw = db.luckyDraws.find(function (d) { return d.weekStart === prevStart; });
    var winner = null;
    if (prevDraw) {
      var wu = findUser(db, prevDraw.userId);
      winner = { name: maskName(wu ? wu.name : ''), amount: prevDraw.amount,
        tickets: prevDraw.tickets, totalTickets: prevDraw.totalTickets };
    }
    return {
      weekStart: weekStart, weekEnd: addDaysStr(weekStart, 6),
      prize: round2(db.settings.luckyDrawPrize),
      myTickets: userId ? (tickets[userId] || 0) : 0,
      totalTickets: total, participants: Object.keys(tickets).length,
      previousWeekStart: prevStart,
      previousTotalTickets: prevTotal,
      previousParticipants: Object.keys(prevTickets).length,
      previousDrawn: !!prevDraw, previousWinner: winner
    };
  }
  function drawLucky(db, weekStart, randValue, now) {
    var currentWeek = weekStartDhaka(now);
    var target = weekStart || addDaysStr(currentWeek, -7);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(target)) return fail('সপ্তাহের তারিখ সঠিক নয়।');
    if (target >= currentWeek) return fail('চলতি সপ্তাহ শেষ হওয়ার পর ড্র করা যাবে।');
    var existing = db.luckyDraws.find(function (d) { return d.weekStart === target; });
    if (existing) return ok({ alreadyDrawn: true, draw: existing });
    var tickets = luckyDrawTickets(db, target);
    var ids = Object.keys(tickets).sort();
    var total = ids.reduce(function (s, id) { return s + tickets[id]; }, 0);
    if (!total) return fail('ওই সপ্তাহে কারো কোনো টিকিট ছিল না — ড্র করা যাবে না।');
    var r = Math.floor((typeof randValue === 'number' ? randValue : Math.random()) * total);
    if (r >= total) r = total - 1;
    var winnerId = ids[ids.length - 1];
    for (var i = 0; i < ids.length; i++) {
      if (r < tickets[ids[i]]) { winnerId = ids[i]; break; }
      r -= tickets[ids[i]];
    }
    var amount = round2(db.settings.luckyDrawPrize);
    var draw = {
      id: uid('draw'), weekStart: target, userId: winnerId,
      tickets: tickets[winnerId], totalTickets: total, amount: amount,
      createdAt: new Date(now || Date.now()).toISOString()
    };
    db.luckyDraws.push(draw);
    var winner = findUser(db, winnerId);
    if (winner && amount > 0) {
      addLedger(db, winner, 'luckydraw', amount, 'সাপ্তাহিক লাকি ড্র পুরস্কার', now);
      addNotification(db, winner.id, 'লাকি ড্রতে জিতেছেন!',
        'অভিনন্দন! সাপ্তাহিক লাকি ড্রতে আপনি ' + amount +
        ' টাকা জিতেছেন। টাকা ব্যালেন্সে যোগ হয়েছে।', 'luckydraw', now);
    }
    return ok({ alreadyDrawn: false, draw: draw });
  }

  /* ---------- mystery box ---------- */
  function mysteryBox(db, userId, randValue, now) {
    var g = guardEarn(db, userId, now); if (g.error) return fail(g.error);
    var cdErr = cooldownError(db, userId, now); if (cdErr) return fail(cdErr);

    var limit = Math.max(0, Math.floor(Number(db.settings.mysteryDailyLimit)) || 0);
    var today = claimsToday(db, userId, 'mystery', now);
    if (today.length >= limit) return fail('আজকের মিস্ট্রি বক্স শেষ। আগামীকাল আবার আসুন।');
    var totalWeight = MYSTERY_PRIZES.reduce(function (s, x) { return s + x.weight; }, 0);
    var r = (typeof randValue === 'number' ? randValue : Math.random()) * totalWeight;
    var prize = 0;
    for (var i = 0; i < MYSTERY_PRIZES.length; i++) {
      if (r < MYSTERY_PRIZES[i].weight) { prize = MYSTERY_PRIZES[i].prize; break; }
      r -= MYSTERY_PRIZES[i].weight;
    }
    var cap = Math.max(0, round2(db.settings.mysteryMaxPrize));
    if (prize > cap) prize = cap;
    var capErr = capError(db, userId, prize, now); if (capErr) return fail(capErr);
    addClaim(db, userId, 'mystery', null, prize, now);
    if (prize > 0) addLedger(db, g.user, 'mystery', prize, 'মিস্ট্রি বক্স পুরস্কার', now);
    maybePayReferral(db, g.user, now);
    return ok({ prize: prize, balance: g.user.balance, left: limit - today.length - 1 });
  }

  /* ---------- math task ---------- */
  // The challenge (with its answer) stays in logic/server state; the
  // caller only receives the question. Wrong answer still consumes
  // one of the daily attempts. Challenges expire after 10 minutes and
  // starting a new one invalidates the previous unused challenge.
  function startMath(db, userId, now, rand) {
    var g = guardEarn(db, userId, now); if (g.error) return fail(g.error);
    var limit = Math.max(0, Math.floor(Number(db.settings.mathDailyLimit)) || 0);
    if (claimsToday(db, userId, 'math', now).length >= limit) {
      return fail('আজকের গণিত টাস্কের লিমিট শেষ। আগামীকাল আবার আসুন।');
    }
    var rnd = typeof rand === 'function' ? rand : Math.random;
    var ops = ['+', '-', '×'];
    var op = ops[Math.floor(rnd() * 3) % 3];
    var a, b, answer;
    if (op === '+') { a = 3 + Math.floor(rnd() * 47); b = 3 + Math.floor(rnd() * 47); answer = a + b; }
    else if (op === '-') { a = 10 + Math.floor(rnd() * 51); b = 2 + Math.floor(rnd() * (a - 2)); answer = a - b; }
    else { a = 3 + Math.floor(rnd() * 10); b = 3 + Math.floor(rnd() * 7); answer = a * b; }
    db.mathChallenges = db.mathChallenges.filter(function (c) {
      return !(c.userId === userId && !c.used);
    });
    var challenge = {
      id: uid('math'), userId: userId, a: a, op: op, b: b, answer: answer,
      used: false, createdAt: new Date(now || Date.now()).toISOString()
    };
    db.mathChallenges.push(challenge);
    return ok({ challengeId: challenge.id, a: a, op: op, b: b,
      question: a + ' ' + op + ' ' + b + ' = ?' });
  }
  function answerMath(db, userId, challengeId, given, now) {
    var g = guardEarn(db, userId, now); if (g.error) return fail(g.error);
    var cdErr = cooldownError(db, userId, now); if (cdErr) return fail(cdErr);

    var challenge = db.mathChallenges.find(function (c) { return c.id === challengeId; });
    if (!challenge || challenge.userId !== userId || challenge.used) {
      return fail('এই প্রশ্নটি আর বৈধ নয়। নতুন প্রশ্ন নিন।');
    }
    if ((now || Date.now()) - new Date(challenge.createdAt).getTime() > 10 * 60 * 1000) {
      challenge.used = true;
      return fail('প্রশ্নটির সময় শেষ। নতুন প্রশ্ন নিন।');
    }
    var limit = Math.max(0, Math.floor(Number(db.settings.mathDailyLimit)) || 0);
    var today = claimsToday(db, userId, 'math', now);
    if (today.length >= limit) return fail('আজকের গণিত টাস্কের লিমিট শেষ। আগামীকাল আবার আসুন।');
    var correct = Number(given) === challenge.answer;
    var reward = correct ? round2(db.settings.mathReward) : 0;
    var capErr = capError(db, userId, reward, now);
    if (capErr) return fail(capErr);
    challenge.used = true;
    addClaim(db, userId, 'math', null, reward, now, { correct: correct });
    if (reward > 0) addLedger(db, g.user, 'math', reward, 'গণিত টাস্ক — সঠিক উত্তর', now);
    maybePayReferral(db, g.user, now);
    return ok({ correct: correct, reward: reward, correctAnswer: challenge.answer,
      balance: g.user.balance, left: limit - today.length - 1 });
  }

  /* ---------- hourly bonus ---------- */
  function hourlyState(db, userId, now) {
    var limit = Math.max(0, Math.floor(Number(db.settings.hourlyDailyLimit)) || 0);
    var today = claimsToday(db, userId, 'hourly', now);
    var last = null;
    db.claims.forEach(function (c) {
      if (c.userId === userId && c.kind === 'hourly') {
        if (!last || c.createdAt > last) last = c.createdAt;
      }
    });
    var nextAt = last ? new Date(last).getTime() + 3600 * 1000 : null;
    var nowMs = now || Date.now();
    return {
      claimedToday: today.length, limit: limit,
      reward: round2(db.settings.hourlyBonus),
      nextAvailableAt: nextAt ? new Date(nextAt).toISOString() : null,
      canClaim: today.length < limit && (!nextAt || nowMs >= nextAt)
    };
  }
  function claimHourly(db, userId, now) {
    var g = guardEarn(db, userId, now); if (g.error) return fail(g.error);
    var st = hourlyState(db, userId, now);
    if (st.claimedToday >= st.limit) {
      return fail('আজকের ঘণ্টার বোনাসের লিমিট শেষ। আগামীকাল আবার আসুন।');
    }
    if (!st.canClaim) {
      var mins = Math.ceil((new Date(st.nextAvailableAt).getTime() - (now || Date.now())) / 60000);
      return fail('পরবর্তী বোনাস পেতে আরো ' + mins + ' মিনিট অপেক্ষা করুন।');
    }
    var reward = round2(db.settings.hourlyBonus);
    var capErr = capError(db, userId, reward, now); if (capErr) return fail(capErr);
    addClaim(db, userId, 'hourly', null, reward, now);
    if (reward > 0) addLedger(db, g.user, 'hourly', reward, 'ঘণ্টার বোনাস', now);
    maybePayReferral(db, g.user, now);
    return ok({ reward: reward, balance: g.user.balance,
      left: st.limit - st.claimedToday - 1 });
  }

  /* ---------- memory game ---------- */
  // A 5-digit sequence is shown briefly; the stored sequence is
  // checked logic/server-side. Wrong answer consumes an attempt.
  function startMemory(db, userId, now, rand) {
    var g = guardEarn(db, userId, now); if (g.error) return fail(g.error);
    var limit = Math.max(0, Math.floor(Number(db.settings.memoryDailyLimit)) || 0);
    if (claimsToday(db, userId, 'memory', now).length >= limit) {
      return fail('আজকের মেমোরি গেমের লিমিট শেষ। আগামীকাল আবার আসুন।');
    }
    var rnd = typeof rand === 'function' ? rand : Math.random;
    var sequence = '';
    for (var i = 0; i < 5; i++) sequence += String(1 + Math.floor(rnd() * 9) % 9);
    db.memoryChallenges = db.memoryChallenges.filter(function (c) {
      return !(c.userId === userId && !c.used);
    });
    var challenge = {
      id: uid('memory'), userId: userId, sequence: sequence, used: false,
      createdAt: new Date(now || Date.now()).toISOString()
    };
    db.memoryChallenges.push(challenge);
    return ok({ challengeId: challenge.id,
      sequence: sequence.split('').map(Number) });
  }
  function answerMemory(db, userId, challengeId, given, now) {
    var g = guardEarn(db, userId, now); if (g.error) return fail(g.error);
    var cdErr = cooldownError(db, userId, now); if (cdErr) return fail(cdErr);

    var challenge = db.memoryChallenges.find(function (c) { return c.id === challengeId; });
    if (!challenge || challenge.userId !== userId || challenge.used) {
      return fail('এই রাউন্ডটি আর বৈধ নয়। নতুন রাউন্ড শুরু করুন।');
    }
    if ((now || Date.now()) - new Date(challenge.createdAt).getTime() > 5 * 60 * 1000) {
      challenge.used = true;
      return fail('রাউন্ডটির সময় শেষ। নতুন রাউন্ড শুরু করুন।');
    }
    var limit = Math.max(0, Math.floor(Number(db.settings.memoryDailyLimit)) || 0);
    var today = claimsToday(db, userId, 'memory', now);
    if (today.length >= limit) return fail('আজকের মেমোরি গেমের লিমিট শেষ। আগামীকাল আবার আসুন।');
    var clean = String(given || '').replace(/[^0-9]/g, '');
    var correct = clean === challenge.sequence;
    var reward = correct ? round2(db.settings.memoryReward) : 0;
    var capErr = capError(db, userId, reward, now);
    if (capErr) return fail(capErr);
    challenge.used = true;
    addClaim(db, userId, 'memory', null, reward, now, { correct: correct });
    if (reward > 0) addLedger(db, g.user, 'memory', reward, 'মেমোরি গেম — সঠিক উত্তর', now);
    maybePayReferral(db, g.user, now);
    return ok({ correct: correct, reward: reward, balance: g.user.balance,
      left: limit - today.length - 1 });
  }

  function report7(db, now) {
    var rows = [];
    for (var i = 6; i >= 0; i--) {
      var d = dhakaDateOffset(now, -i);
      rows.push({
        date: d,
        newUsers: db.users.filter(function (u) { return dhakaDate(u.createdAt) === d; }).length,
        earned: round2(db.ledger.filter(function (l) {
          return l.amount > 0 && EARN_TYPES[l.type] && dhakaDate(l.createdAt) === d;
        }).reduce(function (s, l) { return s + l.amount; }, 0)),
        withdrawn: round2(db.withdraws.filter(function (w) {
          return w.status === 'paid' && w.processedAt && dhakaDate(w.processedAt) === d;
        }).reduce(function (s, w) { return s + w.amount; }, 0))
      });
    }
    return rows;
  }

  function requestWithdraw(db, userId, input, now) {
    input = input || {};
    var user = findUser(db, userId);
    if (!user) return fail('ইউজার পাওয়া যায়নি।');
    if (user.banned) return fail('আপনার অ্যাকাউন্টটি বন্ধ করা হয়েছে।');
    var method = String(input.method || '');
    if (method !== 'bKash' && method !== 'Nagad' && method !== 'recharge') {
      return fail('bKash, Nagad অথবা মোবাইল রিচার্জ বেছে নিন।');
    }
    var operator = method === 'recharge' ? String(input.operator || '').trim() : null;
    if (method === 'recharge' && RECHARGE_OPERATORS.indexOf(operator) === -1) {
      return fail('মোবাইল অপারেটর বেছে নিন।');
    }
    if (!validPhone(input.number)) {
      return fail('সঠিক ১১ ডিজিটের ' + (method === 'recharge' ? 'মোবাইল' : method) + ' নম্বর দিন।');
    }
    var amount = round2(input.amount);
    if (!(amount > 0)) return fail('সঠিক পরিমাণ লিখুন।');
    var minAmount = withdrawMinFor(db, userId).minWithdrawForUser;
    if (amount < minAmount) {
      return fail('সর্বনিম্ন ' + minAmount + ' টাকা উত্তোলন করা যাবে।');
    }
    if (amount > user.balance) return fail('ব্যালেন্সে এত টাকা নেই। আপনার ব্যালেন্স ' + user.balance + ' টাকা।');
    var nowMs = now || Date.now();
    if (db.withdraws.some(function (w) {
      return w.userId === userId && w.status === 'pending';
    })) {
      return fail('আপনার একটি উইথড্র রিকোয়েস্ট যাচাইয়ের অপেক্ষায় আছে। সেটি শেষ হলে আবার রিকোয়েস্ট করতে পারবেন।');
    }
    var minDays = Math.max(0, Math.floor(Number(db.settings.withdrawMinAccountDays)) || 0);
    if (minDays > 0 &&
        nowMs - new Date(user.createdAt).getTime() < minDays * 86400000) {
      return fail('অ্যাকাউন্ট খোলার ' + minDays +
        ' দিন পর থেকে উত্তোলন করা যাবে। অনুগ্রহ করে অপেক্ষা করুন।');
    }
    var minRefs = Math.max(0, Math.floor(Number(db.settings.withdrawMinReferrals)) || 0);
    if (minRefs > 0 && paidReferralCount(db, userId) < minRefs) {
      return fail('উত্তোলনের জন্য কমপক্ষে ' + minRefs +
        'টি সফল রেফার থাকতে হবে। আপনার সফল রেফার: ' +
        paidReferralCount(db, userId) + 'টি।');
    }
    var cooldownDays = Math.max(0,
      Math.floor(Number(db.settings.withdrawCooldownDays)) || 0);
    if (cooldownDays > 0) {
      // First withdraw is exempt: cooldown only applies once a
      // previous (pending/paid) withdraw exists. Pending is already
      // blocked above, so in practice this measures from the last
      // paid withdraw. Rejected ones do not start the cooldown.
      var lastWd = null;
      db.withdraws.forEach(function (w) {
        if (w.userId === userId && w.status === 'paid') {
          var t = new Date(w.processedAt || w.createdAt).getTime();
          if (!lastWd || t > lastWd) lastWd = t;
        }
      });
      if (lastWd && nowMs - lastWd < cooldownDays * 86400000) {
        var waitDays = Math.ceil((lastWd + cooldownDays * 86400000 - nowMs) / 86400000);
        return fail('আবার উত্তোলন করতে আরো ' + waitDays + ' দিন অপেক্ষা করুন।');
      }
    }
    var w = {
      id: uid('wd'), userId: userId, method: method, operator: operator,
      number: String(input.number).trim(),
      amount: amount, status: 'pending', note: '',
      createdAt: new Date(now || Date.now()).toISOString(), processedAt: null
    };
    db.withdraws.push(w);
    addLedger(db, user, 'withdraw_request', -amount,
      'উইথড্র রিকোয়েস্ট — ' + (method === 'recharge' ? 'রিচার্জ ' + operator : method) + ' ' + w.number, now);
    return ok({ withdraw: w, balance: user.balance });
  }

  function processWithdraw(db, withdrawId, approve, note, now) {
    var w = db.withdraws.find(function (x) { return x.id === withdrawId; });
    if (!w) return fail('উইথড্র রিকোয়েস্ট পাওয়া যায়নি।');
    if (w.status !== 'pending') return fail('এই রিকোয়েস্ট আগেই প্রসেস করা হয়েছে।');
    var user = findUser(db, w.userId);
    w.status = approve ? 'paid' : 'rejected';
    w.note = String(note || '');
    w.processedAt = new Date(now || Date.now()).toISOString();
    if (user) {
      if (approve) user.totalWithdrawn = round2(user.totalWithdrawn + w.amount);
      else addLedger(db, user, 'withdraw_refund', w.amount, 'উইথড্র বাতিল — টাকা ফেরত', now);
      addNotification(db, user.id,
        approve ? 'উইথড্র পেমেন্ট হয়েছে' : 'উইথড্র বাতিল হয়েছে',
        approve
          ? (w.amount + ' টাকা ' + (w.method === 'recharge'
              ? ('রিচার্জ (' + w.operator + ')') : w.method) + ' ' + w.number + ' নম্বরে পাঠানো হয়েছে।')
          : (w.amount + ' টাকার উইথড্র বাতিল হয়েছে, টাকা ব্যালেন্সে ফেরত গেছে।'),
        'withdraw', now);
    }
    return ok({ withdraw: w });
  }

  /* ---------- paid plans ---------- */
  function activatePlan(db, user, planId, now) {
    var def = planDef(planId);
    var days = Math.max(1, Math.floor(Number(db.settings.planDurationDays)) || 30);
    var nowMs = now || Date.now();
    var current = activePlan(db, user, now);
    // Same plan still active: extend from its expiry. Anything else
    // (free, expired, or switching plan) starts from now.
    var base = current && current.id === planId
      ? new Date(user.planExpiresAt).getTime() : nowMs;
    user.plan = planId;
    user.planExpiresAt = new Date(base + days * 86400000).toISOString();
    return { plan: planId, planName: def.name, expiresAt: user.planExpiresAt };
  }
  function requestPlan(db, userId, input, now) {
    var user = findUser(db, userId);
    if (!user) return fail('ইউজার পাওয়া যায়নি।');
    if (user.banned) return fail('আপনার অ্যাকাউন্টটি বন্ধ করা হয়েছে।');
    input = input || {};
    var def = planDef(String(input.plan || '').toLowerCase());
    if (!def) return fail('সঠিক প্ল্যান বেছে নিন।');
    if (!String(db.settings.planPaymentNumber || '').trim()) {
      return fail('পেমেন্ট নম্বর এখনো সেট করা হয়নি, সাপোর্টে যোগাযোগ করুন।');
    }
    var sender = String(input.senderNumber || '').trim();
    if (!validPhone(sender)) return fail('যে নম্বর থেকে টাকা পাঠিয়েছেন সেই সঠিক ১১ ডিজিটের নম্বর দিন।');
    var trxId = String(input.trxId || '').trim().toUpperCase();
    if (!/^[A-Z0-9]{6,30}$/.test(trxId)) return fail('সঠিক TrxID দিন।');
    if (db.planOrders.some(function (o) {
      return o.userId === userId && o.status === 'pending';
    })) return fail('আপনার একটি প্ল্যান অর্ডার যাচাইয়ের অপেক্ষায় আছে।');
    if (db.planOrders.some(function (o) { return o.trxId === trxId; })) {
      return fail('এই TrxID দিয়ে আগেই অর্ডার করা হয়েছে।');
    }
    var order = {
      id: uid('plan'), userId: userId, plan: def.id,
      amount: round2(db.settings[def.priceKey]),
      senderNumber: sender, trxId: trxId, status: 'pending',
      createdAt: new Date(now || Date.now()).toISOString(), processedAt: null
    };
    if (!(order.amount > 0)) return fail('প্ল্যানের দাম সঠিক নয়। সাপোর্টে যোগাযোগ করুন।');
    db.planOrders.push(order);
    return ok({ order: order });
  }
  function processPlanOrder(db, orderId, approve, now) {
    var order = db.planOrders.find(function (o) { return o.id === orderId; });
    if (!order) return fail('প্ল্যান অর্ডার পাওয়া যায়নি।');
    if (order.status !== 'pending') return fail('এই অর্ডার আগেই প্রসেস করা হয়েছে।');
    var user = findUser(db, order.userId);
    var def = planDef(order.plan);
    order.status = approve ? 'approved' : 'rejected';
    order.processedAt = new Date(now || Date.now()).toISOString();
    if (approve && user && def) {
      var activated = activatePlan(db, user, order.plan, now);
      addNotification(db, user.id, def.name + ' প্ল্যান চালু হয়েছে',
        'আপনার ' + def.name + ' প্ল্যান চালু হয়েছে। মেয়াদ: ' +
        activated.expiresAt.slice(0, 10) + ' পর্যন্ত। প্রতিটি আয়ে বাড়তি ' +
        Math.min(200, Math.max(0, Number(db.settings[def.bonusKey]) || 0)) +
        '% বোনাস পাবেন।', 'plan', now);
    } else if (user && def) {
      addNotification(db, user.id, 'প্ল্যান অর্ডার বাতিল হয়েছে',
        'আপনার ' + def.name + ' প্ল্যানের অর্ডারটি বাতিল হয়েছে। ' +
        'পেমেন্ট করে থাকলে সাপোর্টে TrxID দিয়ে যোগাযোগ করুন।', 'plan', now);
    }
    return ok({ order: order });
  }
  function adminSetPlan(db, userId, planId, now) {
    var user = findUser(db, userId);
    if (!user) return fail('ইউজার পাওয়া যায়নি।');
    var clean = String(planId || '').toLowerCase();
    if (clean === 'free' || clean === '') {
      user.plan = 'free'; user.planExpiresAt = null;
      return ok({ user: user, plan: 'free', expiresAt: null });
    }
    var def = planDef(clean);
    if (!def) return fail('সঠিক প্ল্যান বেছে নিন।');
    var activated = activatePlan(db, user, clean, now);
    addNotification(db, user.id, def.name + ' প্ল্যান চালু হয়েছে',
      'আপনার ' + def.name + ' প্ল্যান চালু হয়েছে। মেয়াদ: ' +
      activated.expiresAt.slice(0, 10) + ' পর্যন্ত।', 'plan', now);
    return ok({ user: user, plan: clean, expiresAt: activated.expiresAt });
  }

  function adminAdjust(db, userId, amount, reason, now) {
    var user = findUser(db, userId);
    if (!user) return fail('ইউজার পাওয়া যায়নি।');
    amount = round2(amount);
    if (amount === 0 || isNaN(amount)) return fail('শূন্য ছাড়া পরিমাণ লিখুন।');
    if (user.balance + amount < 0) return fail('ব্যালেন্স শূন্যের নিচে যাবে — এত টাকা কাটা যাবে না।');
    addLedger(db, user, 'admin_adjust', amount, 'অ্যাডমিন অ্যাডজাস্ট' + (reason ? ' — ' + reason : ''), now);
    return ok({ user: user });
  }

  function setBanned(db, userId, banned) {
    var user = findUser(db, userId);
    if (!user) return fail('ইউজার পাওয়া যায়নি।');
    user.banned = !!banned;
    return ok({ user: user });
  }

  var NUMERIC_SETTINGS = ['referralBonus', 'quizReward', 'quizDailyLimit', 'adDailyLimit',
    'spinDailyLimit', 'minWithdraw', 'checkinReward', 'checkinStreakBonus',
    'missionBonus', 'missionQuizTarget', 'missionSpinTarget', 'scratchDailyLimit', 'levelBonus',
    'referralCommissionPercent', 'referralCommission2Percent',
    'contestPrize1', 'contestPrize2', 'contestPrize3',
    'rechargeMinWithdraw', 'luckyDrawPrize',
    'mysteryDailyLimit', 'mysteryMaxPrize', 'campaignBonusPercent',
    'mathReward', 'mathDailyLimit', 'hourlyBonus', 'hourlyDailyLimit',
    'memoryReward', 'memoryDailyLimit', 'firstWithdrawMin',
    'planPlusPrice', 'planProPrice', 'planPremiumPrice', 'planUltraPrice',
    'planPlusBonusPercent', 'planProBonusPercent',
    'planPremiumBonusPercent', 'planUltraBonusPercent', 'planDurationDays',
    'dailyEarningCap', 'withdrawMinAccountDays', 'withdrawMinReferrals',
    'withdrawCooldownDays', 'taskCooldownSeconds', 'quizWrongLimit'];
  function updateSettings(db, patch) {
    patch = patch || {};
    for (var i = 0; i < NUMERIC_SETTINGS.length; i++) {
      var k = NUMERIC_SETTINGS[i];
      if (patch[k] !== undefined) {
        var v = Number(patch[k]);
        if (isNaN(v) || v < 0) return fail(k + ' এর মান সঠিক নয়।');
        if (k === 'referralCommissionPercent' && v > 50) {
          return fail('রেফার কমিশন সর্বোচ্চ ৫০% দেওয়া যাবে।');
        }
        if (k === 'referralCommission2Percent' && v > 20) {
          return fail('২য় লেভেল রেফার কমিশন সর্বোচ্চ ২০% দেওয়া যাবে।');
        }
        if (k === 'campaignBonusPercent' && v > 100) {
          return fail('ক্যাম্পেইন বোনাস সর্বোচ্চ ১০০% দেওয়া যাবে।');
        }
        if (/^plan.*BonusPercent$/.test(k) && v > 200) {
          return fail('প্ল্যান বোনাস সর্বোচ্চ ২০০% দেওয়া যাবে।');
        }
        if (k === 'taskCooldownSeconds' && v > 3600) {
          return fail('টাস্কের বিরতি সর্বোচ্চ ৩৬০০ সেকেন্ড দেওয়া যাবে।');
        }
        db.settings[k] = /Limit|Target|Days|Seconds|Referrals/.test(k) ? Math.floor(v) : round2(v);
      }
    }
    if (patch.telegramUrl !== undefined) {
      if (!validUrl(patch.telegramUrl)) return fail('সঠিক টেলিগ্রাম লিংক দিন।');
      db.settings.telegramUrl = String(patch.telegramUrl).trim();
    }
    if (patch.telegramBotUsername !== undefined) {
      var botName = String(patch.telegramBotUsername).trim().replace(/^@/, '');
      if (botName && !/^[A-Za-z0-9_]{5,32}$/.test(botName)) {
        return fail('সঠিক Telegram বটের ইউজারনেম দিন (যেমন: bd_income_bot)।');
      }
      db.settings.telegramBotUsername = botName;
    }
    if (patch.notice !== undefined) db.settings.notice = String(patch.notice).slice(0, 500);
    if (patch.supportWhatsapp !== undefined) {
      db.settings.supportWhatsapp = String(patch.supportWhatsapp).trim().slice(0, 200);
    }
    if (patch.supportTelegram !== undefined) {
      var st = String(patch.supportTelegram).trim();
      if (st && !validUrl(st)) return fail('সঠিক সাপোর্ট টেলিগ্রাম লিংক দিন।');
      db.settings.supportTelegram = st;
    }
    if (patch.campaignEnabled !== undefined) {
      db.settings.campaignEnabled = !!patch.campaignEnabled;
    }
    if (patch.campaignTitle !== undefined) {
      db.settings.campaignTitle = String(patch.campaignTitle).trim().slice(0, 120);
    }
    if (patch.campaignText !== undefined) {
      db.settings.campaignText = String(patch.campaignText).trim().slice(0, 500);
    }
    if (patch.planPaymentNumber !== undefined) {
      var payNum = String(patch.planPaymentNumber).trim();
      if (payNum && !validPhone(payNum)) {
        return fail('প্ল্যান পেমেন্টের সঠিক ১১ ডিজিটের নম্বর দিন অথবা খালি রাখুন।');
      }
      db.settings.planPaymentNumber = payNum;
    }
    if (patch.planPaymentMethod !== undefined) {
      var payMethod = String(patch.planPaymentMethod).trim();
      if (payMethod !== 'bKash' && payMethod !== 'Nagad') {
        return fail('প্ল্যান পেমেন্টের মাধ্যম bKash অথবা Nagad বেছে নিন।');
      }
      db.settings.planPaymentMethod = payMethod;
    }
    if (patch.adminPasswordHash) db.settings.adminPasswordHash = patch.adminPasswordHash;
    return ok({ settings: db.settings });
  }

  function upsertQuiz(db, input) {
    input = input || {};
    var options = (input.options || []).map(function (o) { return String(o || '').trim(); });
    if (!String(input.question || '').trim()) return fail('প্রশ্ন লিখুন।');
    if (options.length !== 4 || options.some(function (o) { return !o; })) return fail('৪টি অপশনই লিখুন।');
    var answer = Number(input.answer);
    if (!(answer >= 0 && answer <= 3)) return fail('সঠিক উত্তর বেছে নিন।');
    var existing = input.id ? db.quizQuestions.find(function (q) { return q.id === input.id; }) : null;
    if (existing) {
      existing.question = String(input.question).trim(); existing.options = options;
      existing.answer = answer; existing.active = input.active !== false;
      return ok({ question: existing });
    }
    var q = { id: uid('quiz'), question: String(input.question).trim(), options: options, answer: answer, active: input.active !== false };
    db.quizQuestions.push(q);
    return ok({ question: q });
  }
  function deleteQuiz(db, id) {
    var before = db.quizQuestions.length;
    db.quizQuestions = db.quizQuestions.filter(function (q) { return q.id !== id; });
    return db.quizQuestions.length < before ? ok({}) : fail('প্রশ্ন পাওয়া যায়নি।');
  }

  function upsertTask(db, kind, input) {
    input = input || {};
    var list = kind === 'ad' ? db.adTasks : db.ytTasks;
    if (!String(input.title || '').trim()) return fail('টাইটেল লিখুন।');
    if (!validUrl(input.url)) return fail('সঠিক লিংক দিন (https:// দিয়ে শুরু)।');
    var seconds = Math.floor(Number(input.seconds));
    if (!(seconds >= 3 && seconds <= 600)) return fail('অপেক্ষার সময় ৩–৬০০ সেকেন্ডের মধ্যে দিন।');
    var reward = round2(input.reward);
    if (!(reward > 0)) return fail('পুরস্কারের পরিমাণ সঠিক নয়।');
    var existing = input.id ? list.find(function (t) { return t.id === input.id; }) : null;
    var data = { title: String(input.title).trim(), url: String(input.url).trim(), seconds: seconds, reward: reward, active: input.active !== false };
    if (existing) { Object.assign(existing, data); return ok({ task: existing }); }
    var task = Object.assign({ id: uid(kind) }, data);
    list.push(task);
    return ok({ task: task });
  }
  function deleteTask(db, kind, id) {
    var key = kind === 'ad' ? 'adTasks' : 'ytTasks';
    var before = db[key].length;
    db[key] = db[key].filter(function (t) { return t.id !== id; });
    return db[key].length < before ? ok({}) : fail('টাস্ক পাওয়া যায়নি।');
  }

  function upsertExtraTask(db, kind, input) {
    input = input || {};
    if (kind !== 'social' && kind !== 'video') return fail('টাস্কের ধরন সঠিক নয়।');
    var list = kind === 'social' ? db.socialTasks : db.videoTasks;
    if (!String(input.title || '').trim()) return fail('টাইটেল লিখুন।');
    if (!validUrl(input.url)) return fail('সঠিক লিংক দিন (https:// দিয়ে শুরু)।');
    var seconds = Math.floor(Number(input.seconds));
    if (!(seconds >= 3 && seconds <= 600)) return fail('অপেক্ষার সময় ৩–৬০০ সেকেন্ডের মধ্যে দিন।');
    var reward = round2(input.reward);
    if (!(reward > 0)) return fail('পুরস্কারের পরিমাণ সঠিক নয়।');
    var data = {
      platform: String(input.platform || '').trim().slice(0, 40),
      title: String(input.title).trim(), url: String(input.url).trim(),
      seconds: seconds, reward: reward, active: input.active !== false,
      repeatMode: input.repeatMode === 'once' ? 'once' : 'daily',
      dailyLimit: Math.max(1, Math.floor(Number(input.dailyLimit)) || 1)
    };
    var existing = input.id ? list.find(function (t) { return t.id === input.id; }) : null;
    if (existing) { Object.assign(existing, data); return ok({ task: existing }); }
    var task = Object.assign({ id: uid(kind) }, data);
    list.push(task);
    return ok({ task: task });
  }
  function deleteExtraTask(db, kind, id) {
    var key = kind === 'social' ? 'socialTasks' : 'videoTasks';
    var before = db[key].length;
    db[key] = db[key].filter(function (t) { return t.id !== id; });
    return db[key].length < before ? ok({}) : fail('টাস্ক পাওয়া যায়নি।');
  }

  function upsertPromo(db, input) {
    input = input || {};
    var code = String(input.code || '').trim().toUpperCase();
    if (!/^[A-Z0-9_-]{3,30}$/.test(code)) return fail('কোড ৩–৩০ অক্ষরের ইংরেজি/সংখ্যা দিন।');
    var amount = round2(input.amount);
    if (!(amount > 0)) return fail('বোনাসের পরিমাণ সঠিক নয়।');
    var maxUses = Math.max(0, Math.floor(Number(input.maxUses)) || 0);
    var expiresAt = input.expiresAt ? String(input.expiresAt).slice(0, 10) : null;
    if (expiresAt && !/^\d{4}-\d{2}-\d{2}$/.test(expiresAt)) return fail('মেয়াদের তারিখ সঠিক নয়।');
    var clash = db.promoCodes.find(function (p) { return p.code === code && p.id !== input.id; });
    if (clash) return fail('এই কোড আগেই আছে।');
    var existing = input.id ? db.promoCodes.find(function (p) { return p.id === input.id; }) : null;
    var data = { code: code, amount: amount, maxUses: maxUses, expiresAt: expiresAt, active: input.active !== false };
    if (existing) { Object.assign(existing, data); return ok({ promo: existing }); }
    var promo = Object.assign({ id: uid('promo'), usedCount: 0, createdAt: new Date().toISOString() }, data);
    db.promoCodes.push(promo);
    return ok({ promo: promo });
  }
  function deletePromo(db, id) {
    var before = db.promoCodes.length;
    db.promoCodes = db.promoCodes.filter(function (p) { return p.id !== id; });
    return db.promoCodes.length < before ? ok({}) : fail('প্রোমো কোড পাওয়া যায়নি।');
  }

  function upsertProofTask(db, input) {
    input = input || {};
    if (!String(input.title || '').trim()) return fail('টাইটেল লিখুন।');
    var reward = round2(input.reward);
    if (!(reward > 0)) return fail('পুরস্কারের পরিমাণ সঠিক নয়।');
    var data = {
      title: String(input.title).trim(),
      instructions: String(input.instructions || '').trim().slice(0, 1000),
      reward: reward, active: input.active !== false
    };
    var existing = input.id ? db.proofTasks.find(function (t) { return t.id === input.id; }) : null;
    if (existing) { Object.assign(existing, data); return ok({ task: existing }); }
    var task = Object.assign({ id: uid('proof') }, data);
    db.proofTasks.push(task);
    return ok({ task: task });
  }
  function deleteProofTask(db, id) {
    var before = db.proofTasks.length;
    db.proofTasks = db.proofTasks.filter(function (t) { return t.id !== id; });
    return db.proofTasks.length < before ? ok({}) : fail('টাস্ক পাওয়া যায়নি।');
  }

  function stats(db, now) {
    var today = dhakaDate(now);
    return {
      totalUsers: db.users.length,
      totalBalance: round2(db.users.reduce(function (s, u) { return s + u.balance; }, 0)),
      totalEarned: round2(db.users.reduce(function (s, u) { return s + u.totalEarned; }, 0)),
      totalWithdrawn: round2(db.users.reduce(function (s, u) { return s + u.totalWithdrawn; }, 0)),
      pendingWithdraws: db.withdraws.filter(function (w) { return w.status === 'pending'; }).length,
      pendingAmount: round2(db.withdraws.filter(function (w) { return w.status === 'pending'; })
        .reduce(function (s, w) { return s + w.amount; }, 0)),
      todayClaims: db.claims.filter(function (c) { return c.dateDhaka === today; }).length,
      todayEarned: round2(db.claims.filter(function (c) { return c.dateDhaka === today; })
        .reduce(function (s, c) { return s + c.amount; }, 0)),
      pendingProofs: (db.proofSubmissions || []).filter(function (s) { return s.status === 'pending'; }).length,
      pendingReferrals: db.referrals.filter(function (r) { return r.status === 'pending'; }).length,
      openTickets: (db.supportTickets || []).filter(function (t) { return t.status === 'open'; }).length,
      drawTicketsThisWeek: luckyDrawInfo(db, null, now).totalTickets,
      pendingPlanOrders: (db.planOrders || []).filter(function (o) { return o.status === 'pending'; }).length,
      activePlans: db.users.filter(function (u) { return !!activePlan(db, u, now); }).length
    };
  }

  function validateDb(db) {
    return !!(db && (db.version === 1 || db.version === 2 || db.version === 3 || db.version === 4 || db.version === 5 || db.version === 6) &&
      Array.isArray(db.users) && Array.isArray(db.ledger) &&
      db.settings && Array.isArray(db.quizQuestions) && Array.isArray(db.adTasks) &&
      Array.isArray(db.ytTasks) && Array.isArray(db.withdraws) && Array.isArray(db.claims));
  }

  return {
    ADMIN_DEFAULT_HASH: ADMIN_DEFAULT_HASH, TELEGRAM_DEFAULT: TELEGRAM_DEFAULT,
    SPIN_SEGMENTS: SPIN_SEGMENTS, SCRATCH_PRIZES: SCRATCH_PRIZES,
    MYSTERY_PRIZES: MYSTERY_PRIZES,
    LEVEL_THRESHOLDS: LEVEL_THRESHOLDS,
    createDb: createDb, migrateDb: migrateDb, defaultSettings: defaultSettings, dhakaDate: dhakaDate,
    validPhone: validPhone, validEmail: validEmail, validUrl: validUrl,
    registerUser: registerUser, loginUser: loginUser, confirmTelegram: confirmTelegram,
    verifyTelegramBot: verifyTelegramBot, RECHARGE_OPERATORS: RECHARGE_OPERATORS,
    addNotification: addNotification, broadcastNotification: broadcastNotification,
    notificationsFor: notificationsFor, markNotificationsRead: markNotificationsRead,
    contestStandings: contestStandings, contestInfo: contestInfo, awardContest: awardContest,
    weekStartDhaka: weekStartDhaka,
    createTicket: createTicket, replyTicket: replyTicket,
    closeTicket: closeTicket, closeOwnTicket: closeOwnTicket,
    luckyDrawTickets: luckyDrawTickets, luckyDrawInfo: luckyDrawInfo, drawLucky: drawLucky,
    mysteryBox: mysteryBox,
    startMath: startMath, answerMath: answerMath,
    hourlyState: hourlyState, claimHourly: claimHourly,
    startMemory: startMemory, answerMemory: answerMemory,
    answerQuiz: answerQuiz, claimTimedTask: claimTimedTask, spin: spin,
    checkin: checkin, checkinState: checkinState,
    missionState: missionState, claimMission: claimMission,
    scratch: scratch, redeemPromo: redeemPromo,
    submitProof: submitProof, processProof: processProof,
    leaderboard: leaderboard, maskName: maskName, report7: report7,
    computeLevel: computeLevel, paidReferralCount: paidReferralCount,
    requestWithdraw: requestWithdraw, processWithdraw: processWithdraw,
    withdrawMinFor: withdrawMinFor, capInfo: capInfo, earnedToday: earnedToday,
    PLANS: PLANS, planDef: planDef, activePlan: activePlan, planInfo: planInfo,
    requestPlan: requestPlan, processPlanOrder: processPlanOrder,
    adminSetPlan: adminSetPlan,
    adminAdjust: adminAdjust, setBanned: setBanned, updateSettings: updateSettings,
    upsertQuiz: upsertQuiz, deleteQuiz: deleteQuiz,
    upsertTask: upsertTask, deleteTask: deleteTask,
    upsertExtraTask: upsertExtraTask, deleteExtraTask: deleteExtraTask,
    upsertPromo: upsertPromo, deletePromo: deletePromo,
    upsertProofTask: upsertProofTask, deleteProofTask: deleteProofTask,
    claimsToday: claimsToday, stats: stats, validateDb: validateDb, findUser: findUser, round2: round2
  };
});
