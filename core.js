/* BD INCOME — core business logic (pure, no DOM). UMD: browser + Node tests. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.BDCore = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var ADMIN_DEFAULT_HASH = '1151949572dedf6dcecae83642ec5c14c4adffe95ffa08e7ecbe313bd67d1867'; // sha256("BdIncome@2026")
  var TELEGRAM_DEFAULT = 'https://t.me/onlineincomefreetipsall';

  // Force-upgrade (v55): old APKs (UA "BDIncomeApp/x.y" below 1.3)
  // are blocked by the web app; browsers and 1.3+ pass through.
  function apkNeedsUpgrade(userAgent) {
    var m = /BDIncomeApp\/(\d+)\.(\d+)/.exec(String(userAgent || ''));
    if (!m) return false;
    var major = Number(m[1]), minor = Number(m[2]);
    return major < 1 || (major === 1 && minor < 3);
  }

  // Spin wheel: every segment pays — minimum prize 1 TK, top prize 10 TK.
  // Weights total 100 (1 TK: 58%, 2 TK: 24%, 3 TK: 10%, 5 TK: 5%, 10 TK: 3%).
  var SPIN_SEGMENTS = [
    { prize: 1, weight: 20 }, { prize: 2, weight: 14 }, { prize: 1, weight: 20 },
    { prize: 3, weight: 10 }, { prize: 1, weight: 18 }, { prize: 5, weight: 5 },
    { prize: 2, weight: 10 }, { prize: 10, weight: 3 }
  ];
  // Wheel geometry (single source of truth, unit-tested):
  // conic-gradient(from -22.5deg) puts segment i's centre at i*45deg
  // clockwise from the top pointer. Labels are placed with
  // rotate(labelAngle) translate(r) where 0deg points east, so the
  // label angle is centre-90. Final rotation brings the awarded
  // segment centre to the pointer (0deg), plus small jitter that
  // stays inside the 45deg segment.
  function spinSegmentCenterAngle(i) { return i * 45; }
  function spinLabelAngle(i) { return i * 45 - 90; }
  function spinFinalRotation(currentRotation, segmentIndex, jitter) {
    var j = Math.max(-12, Math.min(12, Number(jitter) || 0));
    var targetMod = ((360 - spinSegmentCenterAngle(segmentIndex) + j) % 360 + 360) % 360;
    var currentMod = ((currentRotation % 360) + 360) % 360;
    var delta = (targetMod - currentMod + 360) % 360;
    return currentRotation + 360 * 6 + delta;
  }


  // Quiz seed (v48): brand-new Bangla general knowledge set,
  // 20 easy / 20 medium / 20 hard, replacing the previous set.
  var SEED_QUIZ = [
    // ---- easy (20) ----
    { question: 'বাংলাদেশের জাতীয় ফল কোনটি?', options: ['কাঁঠাল', 'লিচু', 'কলা', 'আম'], answer: 0, difficulty: 'easy' },
    { question: 'বাংলাদেশের জাতীয় মাছ কোনটি?', options: ['কাতলা', 'ইলিশ', 'পাঙ্গাশ', 'রুই'], answer: 1, difficulty: 'easy' },
    { question: 'এক দিনে কত ঘণ্টা থাকে?', options: ['১২ ঘণ্টা', '১৮ ঘণ্টা', '২৪ ঘণ্টা', '৩৬ ঘণ্টা'], answer: 2, difficulty: 'easy' },
    { question: 'গাছের পাতা সবুজ হয় কোন রঞ্জকের কারণে?', options: ['হিমোগ্লোবিন', 'মেলানিন', 'ক্যারোটিন', 'ক্লোরোফিল'], answer: 3, difficulty: 'easy' },
    { question: '৯ × ৬ = কত?', options: ['৫৪', '৫৬', '৬৩', '৪৮'], answer: 0, difficulty: 'easy' },
    { question: 'ভারতের রাজধানী কোনটি?', options: ['চেন্নাই', 'নয়াদিল্লি', 'মুম্বাই', 'কলকাতা'], answer: 1, difficulty: 'easy' },
    { question: 'বাংলা বর্ণমালায় স্বরবর্ণ কয়টি?', options: ['৯টি', '১০টি', '১১টি', '১৩টি'], answer: 2, difficulty: 'easy' },
    { question: 'কম্পিউটারে লেখা টাইপ করতে কোনটি ব্যবহার হয়?', options: ['স্পিকার', 'স্ক্যানার', 'প্রিন্টার', 'কিবোর্ড'], answer: 3, difficulty: 'easy' },
    { question: 'মানবদেহে রক্ত পাম্প করে কোন অঙ্গ?', options: ['হৃৎপিণ্ড', 'বৃক্ক', 'ফুসফুস', 'যকৃত'], answer: 0, difficulty: 'easy' },
    { question: 'গাছ সালোকসংশ্লেষণে কোন গ্যাস ছাড়ে?', options: ['নাইট্রোজেন', 'অক্সিজেন', 'হাইড্রোজেন', 'মিথেন'], answer: 1, difficulty: 'easy' },
    { question: 'ত্রিভুজের বাহু কয়টি?', options: ['৫টি', '২টি', '৩টি', '৪টি'], answer: 2, difficulty: 'easy' },
    { question: '১০০-এর অর্ধেক কত?', options: ['৬০', '২৫', '৪০', '৫০'], answer: 3, difficulty: 'easy' },
    { question: 'বাংলাদেশের দক্ষিণে কোন সাগর অবস্থিত?', options: ['বঙ্গোপসাগর', 'লোহিত সাগর', 'কৃষ্ণ সাগর', 'আরব সাগর'], answer: 0, difficulty: 'easy' },
    { question: 'কক্সবাজার কীসের জন্য বিখ্যাত?', options: ['পাহাড়', 'সমুদ্রসৈকত', 'চা বাগান', 'মরুভূমি'], answer: 1, difficulty: 'easy' },
    { question: 'ফুটবল খেলায় প্রতি দলে মাঠে কতজন খেলোয়াড় থাকে?', options: ['৯ জন', '১০ জন', '১১ জন', '১২ জন'], answer: 2, difficulty: 'easy' },
    { question: 'সূর্য আসলে একটি কী?', options: ['ধূমকেতু', 'গ্রহ', 'উপগ্রহ', 'নক্ষত্র'], answer: 3, difficulty: 'easy' },
    { question: 'কোন প্রাণী ডিম পাড়ে?', options: ['মুরগি', 'ছাগল', 'কুকুর', 'গরু'], answer: 0, difficulty: 'easy' },
    { question: 'পানিতে বসবাসকারী প্রাণী কোনটি?', options: ['বাঘ', 'মাছ', 'ঘোড়া', 'হাতি'], answer: 1, difficulty: 'easy' },
    { question: 'এক কিলোগ্রামে কত গ্রাম থাকে?', options: ['১০০ গ্রাম', '৫০০ গ্রাম', '১০০০ গ্রাম', '১০০০০ গ্রাম'], answer: 2, difficulty: 'easy' },
    { question: 'বাংলাদেশের জাতীয় সংসদ ভবন কোন শহরে?', options: ['খুলনা', 'সিলেট', 'চট্টগ্রাম', 'ঢাকা'], answer: 3, difficulty: 'easy' },
    // ---- medium (20) ----
    { question: 'পদ্মা সেতু উদ্বোধন করা হয় কোন সালে?', options: ['২০২২', '২০২৩', '২০২০', '২০২১'], answer: 0, difficulty: 'medium' },
    { question: 'ঢাকার প্রথম মেট্রোরেল লাইন কোনটি?', options: ['MRT-5', 'MRT-6', 'MRT-2', 'MRT-1'], answer: 1, difficulty: 'medium' },
    { question: 'জাতিসংঘের সদর দপ্তর কোথায়?', options: ['জেনেভা', 'লন্ডন', 'নিউইয়র্ক', 'প্যারিস'], answer: 2, difficulty: 'medium' },
    { question: 'খাবার লবণের রাসায়নিক সংকেত কোনটি?', options: ['CaCO3', 'NaOH', 'KCl', 'NaCl'], answer: 3, difficulty: 'medium' },
    { question: '১৪৪-এর বর্গমূল কত?', options: ['১২', '১৩', '১৪', '১১'], answer: 0, difficulty: 'medium' },
    { question: '২০০-এর ১৫% কত?', options: ['২৫', '৩০', '৩৫', '২০'], answer: 1, difficulty: 'medium' },
    { question: 'বিশ্বের বৃহত্তম উষ্ণ মরুভূমি কোনটি?', options: ['আরব মরুভূমি', 'গোবি', 'সাহারা', 'কালাহারি'], answer: 2, difficulty: 'medium' },
    { question: 'অস্ট্রেলিয়ার রাজধানী কোনটি?', options: ['পার্থ', 'সিডনি', 'মেলবোর্ন', 'ক্যানবেরা'], answer: 3, difficulty: 'medium' },
    { question: 'রক্তে অক্সিজেন বহন করে কোন উপাদান?', options: ['হিমোগ্লোবিন', 'ইনসুলিন', 'ক্লোরোফিল', 'প্লাজমা প্রোটিন'], answer: 0, difficulty: 'medium' },
    { question: 'বাংলাদেশের প্রথম নারী প্রধানমন্ত্রী কে?', options: ['শেখ হাসিনা', 'খালেদা জিয়া', 'রওশন এরশাদ', 'মতিয়া চৌধুরী'], answer: 1, difficulty: 'medium' },
    { question: 'মুক্তিযুদ্ধে বাংলাদেশ বাহিনীর সর্বাধিনায়ক কে ছিলেন?', options: ['এ কে খন্দকার', 'মেজর জিয়াউর রহমান', 'জেনারেল আতাউল গনি ওসমানী', 'খালেদ মোশাররফ'], answer: 2, difficulty: 'medium' },
    { question: 'ওয়ার্ল্ড ওয়াইড ওয়েব (WWW) উদ্ভাবন করেন কে?', options: ['মার্ক জাকারবার্গ', 'বিল গেটস', 'স্টিভ জবস', 'টিম বার্নার্স-লি'], answer: 3, difficulty: 'medium' },
    { question: 'সূর্যালোক থেকে শরীরে কোন ভিটামিন তৈরি হয়?', options: ['ভিটামিন D', 'ভিটামিন K', 'ভিটামিন A', 'ভিটামিন C'], answer: 0, difficulty: 'medium' },
    { question: 'বাংলাদেশের একমাত্র প্রবাল দ্বীপ কোনটি?', options: ['হাতিয়া', 'সেন্ট মার্টিন', 'ভোলা', 'মহেশখালী'], answer: 1, difficulty: 'medium' },
    { question: '‘পদ্মা নদীর মাঝি’ উপন্যাসের লেখক কে?', options: ['বিভূতিভূষণ বন্দ্যোপাধ্যায়', 'শরৎচন্দ্র চট্টোপাধ্যায়', 'মানিক বন্দ্যোপাধ্যায়', 'তারাশঙ্কর বন্দ্যোপাধ্যায়'], answer: 2, difficulty: 'medium' },
    { question: 'বাংলাদেশ প্রথম ক্রিকেট বিশ্বকাপে অংশ নেয় কোন সালে?', options: ['২০০৩', '২০০৭', '১৯৯৬', '১৯৯৯'], answer: 3, difficulty: 'medium' },
    { question: 'হাইড্রোজেনের পারমাণবিক সংখ্যা কত?', options: ['১', '২', '৪', '৮'], answer: 0, difficulty: 'medium' },
    { question: 'বাতাসে শব্দের বেগ প্রায় কত?', options: ['২৪৩ মিটার/সেকেন্ড', '৩৪৩ মিটার/সেকেন্ড', '৪৪৩ মিটার/সেকেন্ড', '১৪৩ মিটার/সেকেন্ড'], answer: 1, difficulty: 'medium' },
    { question: 'DNA-এর পূর্ণরূপ কোনটি?', options: ['ডিঅক্সিজেন নিউক্লিক অ্যাসিড', 'ডাবল নিউক্লিক অ্যাসিড', 'ডিঅক্সিরাইবোনিউক্লিক অ্যাসিড', 'ডাইন্যামিক নিউক্লিক অ্যাসিড'], answer: 2, difficulty: 'medium' },
    { question: 'বাংলাদেশ ব্যাংক কোন সালে প্রতিষ্ঠিত হয়?', options: ['১৯৭২', '১৯৭৩', '১৯৭০', '১৯৭১'], answer: 3, difficulty: 'medium' },
    // ---- hard (20) ----
    { question: 'বাংলাদেশের সংবিধান গণপরিষদে গৃহীত হয় কবে?', options: ['৪ নভেম্বর ১৯৭২', '১৬ ডিসেম্বর ১৯৭২', '২৬ মার্চ ১৯৭৩', '১০ জানুয়ারি ১৯৭২'], answer: 0, difficulty: 'hard' },
    { question: 'জাতীয় সংসদ ভবনের স্থপতি কে?', options: ['মাজহারুল ইসলাম', 'লুই কান', 'ফজলুর রহমান খান', 'এফ আর খান'], answer: 1, difficulty: 'hard' },
    { question: 'চর্যাপদ আবিষ্কার করেন কে?', options: ['সুনীতিকুমার চট্টোপাধ্যায়', 'মুহম্মদ শহীদুল্লাহ', 'হরপ্রসাদ শাস্ত্রী', 'দীনেশচন্দ্র সেন'], answer: 2, difficulty: 'hard' },
    { question: '‘মেঘনাদবধ কাব্য’ কার রচনা?', options: ['কাজী নজরুল ইসলাম', 'বিহারীলাল চক্রবর্তী', 'রবীন্দ্রনাথ ঠাকুর', 'মাইকেল মধুসূদন দত্ত'], answer: 3, difficulty: 'hard' },
    { question: 'পানিপথের প্রথম যুদ্ধ কোন সালে হয়?', options: ['১৫২৬', '১৫৫৬', '১৭৬১', '১৪৯৮'], answer: 0, difficulty: 'hard' },
    { question: 'বঙ্গভঙ্গ কার্যকর হয় কোন সালে?', options: ['১৯০১', '১৯০৫', '১৯১১', '১৯১৯'], answer: 1, difficulty: 'hard' },
    { question: 'ফরায়েজি আন্দোলনের নেতা কে ছিলেন?', options: ['সৈয়দ আহমদ', 'তিতুমীর', 'হাজী শরীয়তুল্লাহ', 'দুদু মিয়া'], answer: 2, difficulty: 'hard' },
    { question: 'ভূ-পৃষ্ঠে অভিকর্ষজ ত্বরণের মান প্রায় কত?', options: ['১০.৮ মিটার/সেকেন্ড²', '৭.৮ মিটার/সেকেন্ড²', '৮.৮ মিটার/সেকেন্ড²', '৯.৮ মিটার/সেকেন্ড²'], answer: 3, difficulty: 'hard' },
    { question: 'ইলেকট্রন আবিষ্কার করেন কে?', options: ['জে জে থমসন', 'নিলস বোর', 'চ্যাডউইক', 'রাদারফোর্ড'], answer: 0, difficulty: 'hard' },
    { question: 'আধুনিক পর্যায় সারণির ভিত্তি তৈরি করেন কে?', options: ['ল্যাভয়সিয়ে', 'মেন্ডেলিফ', 'ডাল্টন', 'অ্যাভোগাড্রো'], answer: 1, difficulty: 'hard' },
    { question: '২-এর ১০ ঘাত (2^10) কত?', options: ['৫১২', '১০০০', '১০২৪', '২০৪৮'], answer: 2, difficulty: 'hard' },
    { question: 'log₁₀(১০০০) = কত?', options: ['৪', '১০', '২', '৩'], answer: 3, difficulty: 'hard' },
    { question: 'sin ৯০°-এর মান কত?', options: ['১', '√৩/২', '০', '০.৫'], answer: 0, difficulty: 'hard' },
    { question: 'পৃথিবীর গভীরতম মহাসাগরীয় খাত কোনটি?', options: ['টোঙ্গা খাত', 'মারিয়ানা খাত', 'জাভা খাত', 'পুয়ের্তো রিকো খাত'], answer: 1, difficulty: 'hard' },
    { question: 'আফ্রিকার সর্বোচ্চ পর্বত কোনটি?', options: ['রুয়েনজোরি', 'কেনিয়া পর্বত', 'কিলিমাঞ্জারো', 'অ্যাটলাস'], answer: 2, difficulty: 'hard' },
    { question: 'ইউরোপের দীর্ঘতম নদী কোনটি?', options: ['সিন', 'দানিউব', 'রাইন', 'ভলগা'], answer: 3, difficulty: 'hard' },
    { question: 'ড. মুহম্মদ ইউনূস নোবেল শান্তি পুরস্কার পান কোন সালে?', options: ['২০০৬', '২০০৭', '২০০৪', '২০০৫'], answer: 0, difficulty: 'hard' },
    { question: 'ঢাকা বিশ্ববিদ্যালয় প্রতিষ্ঠিত হয় কোন সালে?', options: ['১৯১১', '১৯২১', '১৯৪৭', '১৯০৫'], answer: 1, difficulty: 'hard' },
    { question: 'বাংলাদেশের বৃহত্তম হাওর কোনটি?', options: ['বাইক্কা বিল', 'টাঙ্গুয়ার হাওর', 'হাকালুকি হাওর', 'চলন বিল'], answer: 2, difficulty: 'hard' },
    { question: 'প্রথম বাংলা ব্যাকরণ গ্রন্থ রচনা করেন কে?', options: ['রামমোহন রায়', 'ঈশ্বরচন্দ্র বিদ্যাসাগর', 'উইলিয়াম কেরি', 'নাথানিয়েল ব্র্যাসি হ্যালহেড'], answer: 3, difficulty: 'hard' }
  ];
  SEED_QUIZ.forEach(function (q) { Object.freeze(q.options); Object.freeze(q); });
  Object.freeze(SEED_QUIZ);
  var QUIZ_DIFFICULTIES = ['easy', 'medium', 'hard'];
  function quizDifficulty(q) {
    return q && QUIZ_DIFFICULTIES.indexOf(q.difficulty) !== -1 ? q.difficulty : 'easy';
  }

  function uid(prefix) {
    return (prefix || 'id') + '_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
  }
  function round2(n) {
    var v = Number(n) || 0;
    var sign = v < 0 ? -1 : 1;
    // Decimal-string rounding avoids float errors (e.g. 0.145 -> 0.15,
    // matching SQL round(numeric, 2) half-up).
    var str = Math.abs(v).toFixed(10);
    var parts = str.split('.');
    var cents = Number(parts[0]) * 100 + Number(parts[1].slice(0, 2));
    if (Number(parts[1].charAt(2)) >= 5) cents += 1;
    return sign * cents / 100;
  }
  function fail(error) { return { ok: false, error: error }; }
  function ok(extra) { var r = { ok: true }; if (extra) for (var k in extra) r[k] = extra[k]; return r; }

  function dhakaDate(now) {
    var d = now ? new Date(now) : new Date();
    // en-CA gives YYYY-MM-DD
    return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Dhaka', year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);
  }

  // v82 New Year offer (2027-01-01 Asia/Dhaka only, user-
  // directed): referral bonus 20 TK released that day,
  // Premium bought/approved that day withdraws exactly
  // 1500 TK, promo NEWYEAR2027 pays random 100-600 TK to
  // the first 50 accounts. Everything is date-gated, so
  // it expires by itself the next day -- no manual revert.
  var NEW_YEAR_DATE = '2027-01-01';
  var NEW_YEAR_PROMO_CODE = 'NEWYEAR2027';
  var NEW_YEAR_PROMO_MAX_USES = 50;
  var NEW_YEAR_PROMO_FINISHED =
    'দুঃখিত, অফার শেষ — প্রথম ৫০ জন পেয়ে গেছেন।';
  // v83 (2027-01-01 only, user-directed): a user with no
  // active plan may withdraw referral money without buying
  // a package, but ONLY exactly 20 TK and only when the
  // referral balance itself is at least 20 TK. Any other
  // amount still needs a package (v69/v71). Date-gated,
  // so tomorrow the package gate covers everything again.
  var NEW_YEAR_REFERRAL_WITHDRAW = 20;
  var NEW_YEAR_REFERRAL_BALANCE_ERROR =
    'রেফারেল balance-এ অন্তত ২০ টাকা থাকতে হবে';
  function newYearOfferActive(now) {
    return dhakaDate(now) === NEW_YEAR_DATE;
  }
  // v85 (user-directed 2027-01-02): Premium 500 -> 1500
  // offer ON again for 2027-01-02 only. ONLY the Premium
  // offer extends -- referral 20, promo NEWYEAR2027 and
  // the no-plan 20 TK referral withdraw stay 2027-01-01
  // only (newYearOfferActive above). Tomorrow (01-03)
  // Premium is back to 990 by itself, no manual revert.
  var PREMIUM_OFFER_DATES = ['2027-01-01', '2027-01-02'];
  function premiumOfferActive(now) {
    return PREMIUM_OFFER_DATES.indexOf(dhakaDate(now)) >= 0;
  }
  // v84: Premium card display amount. Server settings keep
  // the stored 990 (and admin clients skip publicSettings),
  // so the card must apply today's 1500 offer itself,
  // date-gated -- tomorrow it shows the stored figure again.
  function planCardWithdrawMax(planId, storedValue, now) {
    if (planId === 'premium' && premiumOfferActive(now)) return 1500;
    return storedValue;
  }
  function referralBonusFor(db, now) {
    if (newYearOfferActive(now)) return 20;
    return round2(db.settings.referralBonus);
  }
  function ensureNewYearPromo(db) {
    if (!Array.isArray(db.promoCodes)) db.promoCodes = [];
    var promo = db.promoCodes.find(function (x) {
      return x.code === NEW_YEAR_PROMO_CODE;
    });
    if (!promo) {
      promo = { id: 'promo_newyear2027', code: NEW_YEAR_PROMO_CODE,
        amount: 100, maxUses: NEW_YEAR_PROMO_MAX_USES, usedCount: 0,
        expiresAt: NEW_YEAR_DATE, active: true,
        createdAt: '2027-01-01T00:00:00+06:00' };
      db.promoCodes.push(promo);
    }
    return promo;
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

  /* ---------- v10 task banks ---------- */
  // Word game: [word, Bangla meaning hint]. The scrambled form is
  // generated at challenge time; the word itself never leaves the
  // logic/server layer until the attempt is finished.
  var WORD_BANK = [
    ['apple', 'আপেল'], ['banana', 'কলা'], ['mango', 'আম'], ['orange', 'কমলা'],
    ['school', 'স্কুল'], ['teacher', 'শিক্ষক'], ['student', 'ছাত্র'],
    ['water', 'পানি'], ['river', 'নদী'], ['village', 'গ্রাম'], ['city', 'শহর'],
    ['market', 'বাজার'], ['morning', 'সকাল'], ['evening', 'সন্ধ্যা'],
    ['friend', 'বন্ধু'], ['family', 'পরিবার'], ['mother', 'মা'],
    ['father', 'বাবা'], ['sister', 'বোন'], ['brother', 'ভাই'],
    ['garden', 'বাগান'], ['flower', 'ফুল'], ['bird', 'পাখি'], ['fish', 'মাছ'],
    ['rice', 'ভাত'], ['milk', 'দুধ'], ['bread', 'রুটি'], ['sugar', 'চিনি'],
    ['money', 'টাকা'], ['mobile', 'মোবাইল'], ['computer', 'কম্পিউটার'],
    ['internet', 'ইন্টারনেট'], ['window', 'জানালা'], ['chair', 'চেয়ার'],
    ['table', 'টেবিল'], ['house', 'বাড়ি'], ['bridge', 'সেতু'],
    ['train', 'ট্রেন'], ['bicycle', 'সাইকেল'], ['boat', 'নৌকা'],
    ['rain', 'বৃষ্টি'], ['moon', 'চাঁদ'], ['star', 'তারা'], ['earth', 'পৃথিবী'],
    ['ocean', 'সাগর'], ['mountain', 'পাহাড়'], ['forest', 'বন'],
    ['animal', 'প্রাণী'], ['elephant', 'হাতি'], ['tiger', 'বাঘ'],
    ['monkey', 'বানর'], ['chicken', 'মুরগি'], ['doctor', 'ডাক্তার'],
    ['farmer', 'কৃষক'], ['worker', 'শ্রমিক'], ['police', 'পুলিশ'],
    ['hospital', 'হাসপাতাল'], ['library', 'লাইব্রেরি'],
    ['kitchen', 'রান্নাঘর'], ['happy', 'খুশি'], ['strong', 'শক্তিশালী'],
    ['beautiful', 'সুন্দর'], ['language', 'ভাষা'], ['country', 'দেশ'],
    ['capital', 'রাজধানী'], ['history', 'ইতিহাস'], ['science', 'বিজ্ঞান'],
    ['music', 'গান'], ['football', 'ফুটবল'], ['cricket', 'ক্রিকেট'],
    ['player', 'খেলোয়াড়'], ['winner', 'বিজয়ী'], ['journey', 'ভ্রমণ'],
    ['holiday', 'ছুটি'], ['birthday', 'জন্মদিন'], ['gift', 'উপহার'],
    ['pocket', 'পকেট'], ['umbrella', 'ছাতা'], ['glasses', 'চশমা'],
    ['watch', 'ঘড়ি'], ['camera', 'ক্যামেরা'], ['picture', 'ছবি'],
    ['story', 'গল্প'], ['letter', 'চিঠি'], ['question', 'প্রশ্ন'],
    ['answer', 'উত্তর'], ['problem', 'সমস্যা'], ['success', 'সফলতা'],
    ['future', 'ভবিষ্যৎ']
  ];
  // True/False: [statement, correct boolean].
  var TRUE_FALSE_BANK = [
    ['Dhaka is the capital of Bangladesh.', true],
    ['Bangladesh became independent in 1971.', true],
    ['The Padma is a river in Bangladesh.', true],
    ['The sun rises in the west.', false],
    ['Water boils at 100 degrees Celsius at sea level.', true],
    ['The Earth is flat.', false],
    ['Humans need oxygen to live.', true],
    ['Two plus two equals five.', false],
    ['Ten is greater than nine.', true],
    ['A week has seven days.', true],
    ['A year has thirteen months.', false],
    ['February always has 30 days.', false],
    ['Ice is frozen water.', true],
    ['Fire is cold.', false],
    ['All birds can fly.', false],
    ['Penguins are birds.', true],
    ['Spiders have six legs.', false],
    ['Insects have six legs.', true],
    ['A triangle has three sides.', true],
    ['A square has five sides.', false],
    ['A circle has four corners.', false],
    ['The Moon is a star.', false],
    ['The Sun is a star.', true],
    ['The Earth goes around the Sun.', true],
    ['The Moon goes around the Earth.', true],
    ['Mars is known as the Red Planet.', true],
    ['Jupiter is the smallest planet.', false],
    ['Ocean water is salty.', true],
    ['All deserts are hot.', false],
    ['The currency of Bangladesh is the taka.', true],
    ['New Delhi is the capital of India.', true],
    ['Seoul is the capital of Japan.', false],
    ['Paris is the capital of France.', true],
    ['London is in France.', false],
    ['The Amazon is a river.', true],
    ['The Sahara is a desert.', true],
    ['Mount Everest is the highest mountain on Earth.', true],
    ['The Bay of Bengal is to the south of Bangladesh.', true],
    ["Cox's Bazar has a long sea beach.", true],
    ['The Sundarbans is a mangrove forest.', true],
    ['The Royal Bengal tiger lives in the Sundarbans.', true],
    ['Jackfruit is the national fruit of Bangladesh.', true],
    ['The shapla is the national flower of Bangladesh.', true],
    ['Bangla is the official language of Bangladesh.', true],
    ['The English alphabet has 26 letters.', true],
    ['The English vowels are a, e, i, o and u.', true],
    ['Plants need sunlight to grow.', true],
    ['Trees give out oxygen.', true],
    ['Plastic waste is good for the environment.', false],
    ['Washing hands helps stop germs.', true],
    ['Smoking is good for health.', false],
    ['Regular exercise is good for health.', true],
    ['The human body is mostly water.', true],
    ['An adult human has 206 bones.', true],
    ['The heart pumps blood around the body.', true],
    ['The brain is inside the chest.', false],
    ['One litre is 1000 millilitres.', true],
    ['One hour has 90 minutes.', false],
    ['One kilometre is 1000 metres.', true],
    ['Ice melts when it is heated.', true],
    ['A magnet can attract iron.', true],
    ['Glass is made mainly from sand.', true]
  ];
  // Picture quiz: [visual, question, correct option, wrong options].
  // Emoji only — no external images. Options are shuffled when a
  // challenge starts, so the correct position is not fixed here.
  var PICTURE_BANK = [
    ['🇧🇩', 'Which country flag is this?', 'Bangladesh', ['India', 'Pakistan', 'Nepal']],
    ['🇮🇳', 'Which country flag is this?', 'India', ['Bangladesh', 'Sri Lanka', 'Bhutan']],
    ['🇵🇰', 'Which country flag is this?', 'Pakistan', ['Iran', 'Turkey', 'Bangladesh']],
    ['🇺🇸', 'Which country flag is this?', 'United States', ['United Kingdom', 'Canada', 'Australia']],
    ['🇬🇧', 'Which country flag is this?', 'United Kingdom', ['France', 'Germany', 'Italy']],
    ['🇯🇵', 'Which country flag is this?', 'Japan', ['China', 'South Korea', 'Thailand']],
    ['🇨🇳', 'Which country flag is this?', 'China', ['Japan', 'Vietnam', 'Malaysia']],
    ['🇧🇷', 'Which country flag is this?', 'Brazil', ['Argentina', 'Mexico', 'Spain']],
    ['🇦🇷', 'Which country flag is this?', 'Argentina', ['Brazil', 'Chile', 'Peru']],
    ['🇫🇷', 'Which country flag is this?', 'France', ['Italy', 'Belgium', 'Netherlands']],
    ['🇩🇪', 'Which country flag is this?', 'Germany', ['Spain', 'Poland', 'Austria']],
    ['🇮🇹', 'Which country flag is this?', 'Italy', ['France', 'Greece', 'Portugal']],
    ['🇪🇸', 'Which country flag is this?', 'Spain', ['Italy', 'Mexico', 'France']],
    ['🇨🇦', 'Which country flag is this?', 'Canada', ['United States', 'Australia', 'New Zealand']],
    ['🇦🇺', 'Which country flag is this?', 'Australia', ['New Zealand', 'United Kingdom', 'Canada']],
    ['🇸🇦', 'Which country flag is this?', 'Saudi Arabia', ['UAE', 'Qatar', 'Kuwait']],
    ['🇦🇪', 'Which country flag is this?', 'UAE', ['Saudi Arabia', 'Oman', 'Bahrain']],
    ['🇹🇷', 'Which country flag is this?', 'Turkey', ['Pakistan', 'Egypt', 'Iran']],
    ['🇰🇷', 'Which country flag is this?', 'South Korea', ['Japan', 'China', 'Taiwan']],
    ['🇳🇵', 'Which country flag is this?', 'Nepal', ['Bhutan', 'Bangladesh', 'India']],
    ['🐘', 'Which animal is this?', 'Elephant', ['Rhino', 'Hippo', 'Buffalo']],
    ['🦁', 'Which animal is this?', 'Lion', ['Tiger', 'Leopard', 'Cheetah']],
    ['🐯', 'Which animal is this?', 'Tiger', ['Lion', 'Cat', 'Dog']],
    ['🐼', 'Which animal is this?', 'Panda', ['Bear', 'Koala', 'Monkey']],
    ['🦒', 'Which animal is this?', 'Giraffe', ['Camel', 'Horse', 'Deer']],
    ['🐧', 'Which animal is this?', 'Penguin', ['Duck', 'Owl', 'Crow']],
    ['🦋', 'Which animal is this?', 'Butterfly', ['Bee', 'Ant', 'Spider']],
    ['🐝', 'Which animal is this?', 'Bee', ['Butterfly', 'Fly', 'Mosquito']],
    ['🐠', 'Which animal is this?', 'Fish', ['Shark', 'Whale', 'Octopus']],
    ['🦉', 'Which animal is this?', 'Owl', ['Eagle', 'Parrot', 'Pigeon']],
    ['🍎', 'Which fruit is this?', 'Apple', ['Orange', 'Mango', 'Banana']],
    ['🍌', 'Which fruit is this?', 'Banana', ['Apple', 'Grapes', 'Pineapple']],
    ['🍇', 'Which fruit is this?', 'Grapes', ['Strawberry', 'Cherry', 'Orange']],
    ['🍉', 'Which fruit is this?', 'Watermelon', ['Mango', 'Papaya', 'Guava']],
    ['🥭', 'Which fruit is this?', 'Mango', ['Apple', 'Peach', 'Lemon']],
    ['🍍', 'Which fruit is this?', 'Pineapple', ['Coconut', 'Banana', 'Orange']],
    ['🗼', 'Which famous place is this?', 'Eiffel Tower', ['Big Ben', 'Burj Khalifa', 'Taj Mahal']],
    ['🗽', 'Which famous place is this?', 'Statue of Liberty', ['Eiffel Tower', 'London Bridge', 'Great Wall']],
    ['🕌', 'What building is this?', 'Mosque', ['Church', 'Temple', 'School']],
    ['🏰', 'What building is this?', 'Castle', ['Hospital', 'Station', 'Market']],
    ['🚂', 'Which vehicle is this?', 'Train', ['Bus', 'Truck', 'Boat']],
    ['✈️', 'Which vehicle is this?', 'Airplane', ['Helicopter', 'Rocket', 'Ship']],
    ['🚲', 'Which vehicle is this?', 'Bicycle', ['Motorbike', 'Car', 'Rickshaw']],
    ['⚽', 'Which sport uses this ball?', 'Football', ['Cricket', 'Tennis', 'Basketball']],
    ['🏏', 'Which sport is this?', 'Cricket', ['Football', 'Hockey', 'Badminton']]
  ];
  // Typing task sentences (typed exactly, case-insensitive).
  var TYPING_BANK = [
    'Practice makes a person perfect.',
    'Honesty is the best policy.',
    'Time is more valuable than money.',
    'Reading books makes us wise.',
    'Hard work brings success in life.',
    'We should respect our parents.',
    'Clean water is important for health.',
    'The early bird catches the worm.',
    'Knowledge is power for everyone.',
    'A friend in need is a friend indeed.',
    'Never give up on your dreams.',
    'Small steps lead to big results.',
    'Learning English opens many doors.',
    'We must keep our environment clean.',
    'Good habits build a bright future.',
    'Patience helps us solve problems.',
    'The sun rises in the east.',
    'Bangladesh is a beautiful country.',
    'Rivers flow to the sea.',
    'Farmers grow rice in the field.',
    'Children love to play outside.',
    'Music makes the mind fresh.',
    'Exercise keeps the body strong.',
    'We learn something new every day.',
    'Kind words cost nothing at all.',
    'A healthy mind lives in a healthy body.',
    'Teamwork makes the dream work.',
    'Save money for the future.',
    'Technology is changing the world fast.',
    'Always tell the truth to others.'
  ];
  // Daily puzzle riddles: [question, accepted answers]. Matching is
  // normalized (case, spaces and ending punctuation ignored), and
  // every listed variant is accepted.
  var PUZZLE_BANK = [
    ['I have keys but open no locks. I have space but no room. What am I?', ['keyboard', 'a keyboard']],
    ['What has hands but cannot clap?', ['clock', 'a clock']],
    ['What gets wetter the more it dries?', ['towel', 'a towel']],
    ['What has a neck but no head?', ['bottle', 'a bottle']],
    ['What has teeth but cannot bite?', ['comb', 'a comb']],
    ['What has a bark but no bite?', ['tree', 'a tree']],
    ['What has an eye but cannot see?', ['needle', 'a needle']],
    ['What belongs to you, but other people use it more than you?', ['name', 'your name', 'my name']],
    ['What can you catch, but never throw?', ['cold', 'a cold']],
    ['What has legs but cannot walk?', ['table', 'chair', 'a table', 'a chair']],
    ['What is full of holes but still holds water?', ['sponge', 'a sponge']],
    ['What goes up but never comes down?', ['age', 'your age']],
    ['What can fill a room without taking up any space?', ['light']],
    ['What is always in front of you but cannot be seen?', ['future', 'the future']],
    ['What has words but never speaks?', ['book', 'a book']],
    ['What can be cracked, made, told and played?', ['joke', 'a joke']],
    ['What has a head and a tail but no body?', ['coin', 'a coin']],
    ['Which month has 28 days?', ['all', 'all of them', 'every month', 'all months']],
    ['What is harder to catch the faster you run?', ['breath', 'your breath']],
    ['Which building has the most stories?', ['library', 'the library', 'a library']],
    ['What question can you never answer yes to?', ['are you asleep', 'asleep', 'are you sleeping']],
    ['What goes through cities and fields but never moves?', ['road', 'a road']],
    ['What has a thumb and four fingers but is not alive?', ['glove', 'a glove']],
    ['What can you keep after giving it to someone?', ['word', 'your word', 'my word']],
    ['What is black when it is clean and white when it is dirty?', ['blackboard', 'chalkboard', 'a blackboard']],
    ['What has to be broken before you can use it?', ['egg', 'an egg']],
    ['I am tall when I am young and short when I am old. What am I?', ['candle', 'a candle']],
    ['What gets bigger the more you take away from it?', ['hole', 'a hole']],
    ['What has ears but cannot hear?', ['corn']],
    ['What can travel all around the world without leaving its corner?', ['stamp', 'a stamp']],
    ['What has many rings but no fingers?', ['tree', 'a tree']],
    ['What kind of band never plays music?', ['rubber band', 'a rubber band']],
    ['What has branches but no fruit, trunk or leaves?', ['bank', 'a bank']],
    ['What invention lets you look through a wall?', ['window', 'a window']],
    ['What is seen in the middle of March and April?', ['r', 'letter r', 'the letter r']],
    ['What starts with T, ends with T, and is filled with T?', ['teapot', 'a teapot']],
    ['What has 13 hearts but no other organs?', ['deck of cards', 'cards', 'a deck of cards']],
    ['What room has no doors or windows?', ['mushroom', 'a mushroom']],
    ['I speak without a mouth and hear without ears. I have no body, but I come alive with wind. What am I?', ['echo', 'an echo']],
    ['The more of me you take, the more you leave behind. What am I?', ['footsteps', 'steps']],
    ['What loses its head in the morning and gets it back at night?', ['pillow', 'a pillow']],
    ['What has lakes with no water and cities with no buildings?', ['map', 'a map']],
    ['What is always coming but never arrives?', ['tomorrow']],
    ['What has lots of eyes but cannot see?', ['potato', 'a potato']],
    ['What kind of coat is best put on wet?', ['paint', 'coat of paint', 'a coat of paint']],
    ['What has four wheels and flies?', ['garbage truck', 'a garbage truck']],
    ['If 5 machines make 5 toys in 5 minutes, how many minutes do 100 machines need to make 100 toys?', ['5', 'five', '5 minutes']],
    ['A farmer has 17 sheep and all but 9 run away. How many sheep are left?', ['9', 'nine']],
    ['What number comes next: 2, 4, 8, 16, ?', ['32', 'thirty two', 'thirty-two']],
    ['What number comes next: 1, 1, 2, 3, 5, 8, ?', ['13', 'thirteen']],
    ['How many months have 31 days?', ['7', 'seven']],
    ['If you have 3 apples and you take away 2, how many apples do you have?', ['2', 'two']],
    ['A dozen eggs: you break 3, fry the same 3 and eat the same 3. How many eggs are left?', ['9', 'nine']],
    ['How many sides does a hexagon have?', ['6', 'six']],
    ['What colour do you get when you mix blue and yellow paint?', ['green']],
    ['Which is heavier: 1 kg of iron or 1 kg of cotton?', ['same', 'equal', 'both same', 'both are same', 'neither']],
    ['কোন পাখি উড়তে পারে না কিন্তু সাঁতার কাটতে পারে?', ['পেঙ্গুইন', 'penguin']],
    ['কোন প্রাণীকে বনের রাজা বলা হয়?', ['সিংহ', 'lion']],
    ['বাংলাদেশের জাতীয় ফল কোনটি?', ['কাঁঠাল', 'jackfruit']],
    ['আমি সবসময় আসি কিন্তু কখনো পৌঁছাই না। আমি কে?', ['আগামীকাল', 'tomorrow']],
    ['কোন জিনিসের মুখ আছে কিন্তু কথা বলতে পারে না, হাত আছে কিন্তু ধরতে পারে না?', ['ঘড়ি', 'clock']],
    ['কোন মাসে সবচেয়ে কম দিন থাকে?', ['ফেব্রুয়ারি', 'february']]
  ];
  // Captcha pixel font (5x7). The challenge returns only filled
  // cell coordinates — never the code text — so the answer is not
  // sitting in client state or the DOM as readable text.
  var CAPTCHA_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  var CAPTCHA_FONT = {
    A: ['01110','10001','10001','11111','10001','10001','10001'],
    B: ['11110','10001','10001','11110','10001','10001','11110'],
    C: ['01110','10001','10000','10000','10000','10001','01110'],
    D: ['11100','10010','10001','10001','10001','10010','11100'],
    E: ['11111','10000','10000','11110','10000','10000','11111'],
    F: ['11111','10000','10000','11110','10000','10000','10000'],
    G: ['01110','10001','10000','10111','10001','10001','01111'],
    H: ['10001','10001','10001','11111','10001','10001','10001'],
    J: ['00111','00010','00010','00010','00010','10010','01100'],
    K: ['10001','10010','10100','11000','10100','10010','10001'],
    L: ['10000','10000','10000','10000','10000','10000','11111'],
    M: ['10001','11011','10101','10101','10001','10001','10001'],
    N: ['10001','11001','10101','10011','10001','10001','10001'],
    P: ['11110','10001','10001','11110','10000','10000','10000'],
    Q: ['01110','10001','10001','10001','10101','10010','01101'],
    R: ['11110','10001','10001','11110','10100','10010','10001'],
    S: ['01111','10000','10000','01110','00001','00001','11110'],
    T: ['11111','00100','00100','00100','00100','00100','00100'],
    U: ['10001','10001','10001','10001','10001','10001','01110'],
    V: ['10001','10001','10001','10001','10001','01010','00100'],
    W: ['10001','10001','10001','10101','10101','10101','01010'],
    X: ['10001','01010','00100','00100','00100','01010','10001'],
    Y: ['10001','10001','01010','00100','00100','00100','00100'],
    Z: ['11111','00001','00010','00100','01000','10000','11111'],
    '2': ['01110','10001','00001','00110','01000','10000','11111'],
    '3': ['11110','00001','00001','01110','00001','00001','11110'],
    '4': ['00010','00110','01010','10010','11111','00010','00010'],
    '5': ['11111','10000','11110','00001','00001','10001','01110'],
    '6': ['00110','01000','10000','11110','10001','10001','01110'],
    '7': ['11111','00001','00010','00100','01000','01000','01000'],
    '8': ['01110','10001','10001','01110','10001','10001','01110'],
    '9': ['01110','10001','10001','01111','00001','00010','01100']
  };
  function captchaCells(code, rand) {
    var rnd = typeof rand === 'function' ? rand : Math.random;
    var cells = [], noise = [];
    var width = code.length * 6 + 1, height = 9;
    for (var i = 0; i < code.length; i++) {
      var glyph = CAPTCHA_FONT[code[i]] || CAPTCHA_FONT.A;
      var dx = (rnd() - 0.5) * 0.7;
      var dy = (rnd() - 0.5) * 0.9;
      var shear = (rnd() - 0.5) * 0.16;
      for (var row = 0; row < 7; row++) {
        for (var col = 0; col < 5; col++) {
          if (glyph[row][col] === '1') {
            cells.push([
              Math.round((0.5 + i * 6 + col + dx + (row - 3) * shear) * 100) / 100,
              Math.round((1 + row + dy) * 100) / 100
            ]);
          }
        }
      }
    }
    for (var n = 0; n < 42; n++) {
      noise.push([Math.round(rnd() * width * 100) / 100,
        Math.round(rnd() * height * 100) / 100]);
    }
    return { cells: cells, noise: noise, width: width, height: height };
  }

  function defaultSettings() {
    return {
      referralBonus: 10, refPlanBonus: 30,
      telegramBonusMin: 7, telegramBonusMax: 10, quizReward: 1, quizRewardMedium: 2, quizRewardHard: 3,
      quizDailyFree: 10, quizDailyPlus: 15, quizDailyPro: 20,
      quizDailyPremium: 25, quizDailyUltra: 30,
      quizDailyProUltra: 35, quizDailyProUltraXd: 40,
      adDailyLimit: 60, adRewardMin: 1, adRewardMax: 2,
      spinDailyLimit: 3,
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
      firstWithdrawMin: 20, firstWithdrawMax: 20, minWithdraw: 200, // v69 referral minimum
      requirePlanAfterFirstWithdraw: false, // v59: free earning
      planPlusPrice: 100, planProPrice: 200,
      planPremiumPrice: 500, planUltraPrice: 1000,
      planProUltraPrice: 2000, planProUltraXdPrice: 5000,
      planPlusBonusPercent: 10, planProBonusPercent: 25,
      planPremiumBonusPercent: 50, planUltraBonusPercent: 100,
      planProUltraBonusPercent: 150, planProUltraXdBonusPercent: 200,
      // v72: plan-wise daily earning limit, shown to users
      // (Free = dailyEarningCap below). Watch Ads category
      // still shows Unlimited (its own hidden cap).
      dailyCapPlus: 190, dailyCapPro: 390, dailyCapPremium: 990,
      dailyCapUltra: 1990, dailyCapProUltra: 3990,
      dailyCapProUltraXd: 8500,
      // v51: exact withdraw amount per plan.
      withdrawMaxPlus: 190, withdrawMaxPro: 390,
      withdrawMaxPremium: 990, withdrawMaxUltra: 1990,
      withdrawMaxProUltra: 3990, withdrawMaxProUltraXd: 8500,
      // v39: withdraw opens 4 days after registration, and for
      // existing users 4 days after the v39 go-live moment
      // (withdrawUnlockAt, set by the migration / local upgrade;
      // whichever is later wins). Referral withdraw too.
      withdrawWaitDays: 0, withdrawUnlockAt: null,
      balanceResetV39At: null,
      // v39: email OTP forgot-password (Resend). Off until the
      // owner configures the Resend key + send-otp function and
      // turns this on in Admin -> Settings.
      otpEnabled: false,
      planDurationDays: 30, planPaymentNumber: '', planPaymentMethod: 'bKash',
      planBkashNumber: '', planNagadNumber: '',
      dailyEarningCap: 50, withdrawMinAccountDays: 0, // v75 Free daily limit
      withdrawMinReferrals: 0, withdrawCooldownDays: 0,
      taskCooldownSeconds: 10, quizWrongLimit: 3,
      refContestPrize1: 300, refContestPrize2: 150, refContestPrize3: 75,
      welcomeBonus: 0, welcomeDays: 7, // welcome bonus removed (v26)
      shareReward: 1, birthdayBonus: 10,
      captchaReward: 0.5, captchaDailyLimit: 10,
      wordReward: 1, wordDailyLimit: 5,
      trueFalseReward: 0.5, trueFalseDailyLimit: 10,
      pictureReward: 1, pictureDailyLimit: 5,
      typingReward: 1, typingDailyLimit: 5,
      puzzleReward: 5, puzzleDailyAttempts: 3,
      pollReward: 0.5, pollDailyLimit: 10,
      tickerEnabled: true,
      tickerText: 'Welcome to BD INCOME — complete tasks, refer friends and earn every day!',
      tickerSpeed: 24,
      telegramUrl: TELEGRAM_DEFAULT, telegramBotUsername: '',
      notice: '', supportWhatsapp: '', supportTelegram: '',
      adminPasswordHash: ADMIN_DEFAULT_HASH
    };
  }


  // v80: settings whitelist for non-admin clients. Internal
  // figures (hidden ad cap, admin hash, old withdraw rules,
  // quiz tier limits) never leave the server / local db.
  var PUBLIC_SETTING_KEYS = [
      'referralBonus',
      'refPlanBonus',
      'telegramBonusMin',
      'telegramBonusMax',
      'quizReward',
      'quizRewardMedium',
      'quizRewardHard',
      'adRewardMin',
      'adRewardMax',
      'spinDailyLimit',
      'checkinReward',
      'checkinStreakBonus',
      'missionBonus',
      'missionQuizTarget',
      'missionSpinTarget',
      'scratchDailyLimit',
      'levelBonus',
      'referralCommissionPercent',
      'referralCommission2Percent',
      'contestPrize1',
      'contestPrize2',
      'contestPrize3',
      'luckyDrawPrize',
      'mysteryDailyLimit',
      'mysteryMaxPrize',
      'campaignEnabled',
      'campaignTitle',
      'campaignText',
      'campaignBonusPercent',
      'mathReward',
      'mathDailyLimit',
      'hourlyBonus',
      'hourlyDailyLimit',
      'memoryReward',
      'memoryDailyLimit',
      'minWithdraw',
      'planPlusPrice',
      'planProPrice',
      'planPremiumPrice',
      'planUltraPrice',
      'planProUltraPrice',
      'planProUltraXdPrice',
      'planPlusBonusPercent',
      'planProBonusPercent',
      'planPremiumBonusPercent',
      'planUltraBonusPercent',
      'planProUltraBonusPercent',
      'planProUltraXdBonusPercent',
      'dailyCapPlus',
      'dailyCapPro',
      'dailyCapPremium',
      'dailyCapUltra',
      'dailyCapProUltra',
      'dailyCapProUltraXd',
      'withdrawMaxPlus',
      'withdrawMaxPro',
      'withdrawMaxPremium',
      'withdrawMaxUltra',
      'withdrawMaxProUltra',
      'withdrawMaxProUltraXd',
      'withdrawWaitDays',
      'withdrawUnlockAt',
      'otpEnabled',
      'planDurationDays',
      'planPaymentNumber',
      'planPaymentMethod',
      'planBkashNumber',
      'planNagadNumber',
      'dailyEarningCap',
      'taskCooldownSeconds',
      'refContestPrize1',
      'refContestPrize2',
      'refContestPrize3',
      'shareReward',
      'birthdayBonus',
      'captchaReward',
      'captchaDailyLimit',
      'wordReward',
      'wordDailyLimit',
      'trueFalseReward',
      'trueFalseDailyLimit',
      'pictureReward',
      'pictureDailyLimit',
      'typingReward',
      'typingDailyLimit',
      'puzzleReward',
      'puzzleDailyAttempts',
      'pollReward',
      'pollDailyLimit',
      'tickerEnabled',
      'tickerText',
      'tickerSpeed',
      'telegramUrl',
      'telegramBotUsername',
      'notice',
      'supportWhatsapp',
      'supportTelegram'];
  function publicSettings(settings, now) {
    var out = {};
    PUBLIC_SETTING_KEYS.forEach(function (k) {
      if (settings && settings[k] !== undefined) out[k] = settings[k];
    });
    // v82: today-only offer figures for the client UI
    // (referral card + Premium plan card). Stored settings
    // stay 10 / 990, so tomorrow shows the normal figures
    // again with no revert. A holder's own exact withdraw
    // amount still comes from withdrawMinFor / server
    // state, never from this display value.
    if (newYearOfferActive(now)) out.referralBonus = 20;
    // v85: Premium offer also on 2027-01-02 (only Premium).
    if (premiumOfferActive(now)) out.withdrawMaxPremium = 1500;
    return out;
  }
  // v80: OTP bombing guard (local parity): at most 500 code
  // emails per rolling 24 hours across signup + forgot.
  var OTP_GLOBAL_DAILY_CAP = 500;
  function otpRateOk(db, nowMs) {
    if (!Array.isArray(db.otpSendLog)) db.otpSendLog = [];
    db.otpSendLog = db.otpSendLog.filter(function (t) {
      return nowMs - t < 24 * 3600000;
    });
    return db.otpSendLog.length < OTP_GLOBAL_DAILY_CAP;
  }

  function createDb() {
    return {
      version: 33, settings: defaultSettings(), users: [], ledger: [],
      referrals: [], claims: [], withdraws: [],
      quizQuestions: SEED_QUIZ.map(function (q, i) {
        return { id: 'quiz_' + (i + 1), question: q.question, options: q.options.slice(),
          answer: q.answer, difficulty: q.difficulty, active: true };
      }),
      adTasks: [], ytTasks: [], socialTasks: [], videoTasks: [], visitTasks: [],
      searchTasks: [], taskChallenges: [], adRewardSessions: [], doubleAdSessions: [],
      polls: [], pollVotes: [],
      puzzleOverride: null, puzzleOverrides: {},
      articles: [], articleSessions: [], giftItems: [], giftOrders: [],
      refContestAwards: [],
      promoCodes: [{ id: 'promo_newyear2027', code: NEW_YEAR_PROMO_CODE,
        amount: 100, maxUses: NEW_YEAR_PROMO_MAX_USES, usedCount: 0,
        expiresAt: NEW_YEAR_DATE, active: true,
        createdAt: '2027-01-01T00:00:00+06:00' }],
      promoRedemptions: [], promoAttempts: [],
      proofTasks: [], proofSubmissions: [], levelClaims: [],
      notifications: [], notificationReads: [], contestAwards: [],
      supportTickets: [], luckyDraws: [],
      mathChallenges: [], memoryChallenges: [], planOrders: [],
      pushSubscriptions: [], pushQueue: [], fcmTokens: [], pushConfig: { publicKey: '' },
      passwordOtps: [], signupOtps: [], signupVerifications: [],
      otpSendLog: []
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
    // v25: withdraw is immediate now (first 20 TK any time after
    // earning). The old 2-day account-age default becomes 0 on
    // upgrade; an admin who later sets a wait on purpose keeps it.
    if (oldVersion < 11 && Number(db.settings.withdrawMinAccountDays) === 2) {
      db.settings.withdrawMinAccountDays = 0;
    }
    // v35: withdraw minimum is 20 for everyone (plan maximum
    // replaces the old first-20-then-300 rule); no cooldown.
    if (oldVersion < 12) {
      if (Number(db.settings.minWithdraw) === 300) db.settings.minWithdraw = 20;
      db.settings.withdrawCooldownDays = 0;
      db.settings.withdrawMinAccountDays = 0;
      db.settings.withdrawMinReferrals = 0;
    }
    // v7: quiz daily limit is per plan now (free 10, plus 15, pro 20,
    // premium 25, ultra 30); the old single quizDailyLimit is dropped
    // and a mission quiz target above 5 is pulled back to 5 so free
    // users can complete it easily. A local DB that still holds the
    // earlier v7 draft defaults (5/6/7/8/10) exactly is moved to the
    // new defaults; admin-customized values are kept.
    if (oldVersion < 7) {
      delete db.settings.quizDailyLimit;
      if (Number(db.settings.missionQuizTarget) > 5) db.settings.missionQuizTarget = 5;
    }
    if (Number(db.settings.quizDailyFree) === 5 &&
        Number(db.settings.quizDailyPlus) === 6 &&
        Number(db.settings.quizDailyPro) === 7 &&
        Number(db.settings.quizDailyPremium) === 8 &&
        Number(db.settings.quizDailyUltra) === 10) {
      db.settings.quizDailyFree = 10; db.settings.quizDailyPlus = 15;
      db.settings.quizDailyPro = 20; db.settings.quizDailyPremium = 25;
      db.settings.quizDailyUltra = 30;
    }
    Object.keys(defaults).forEach(function (k) {
      if (db.settings[k] === undefined) db.settings[k] = defaults[k];
    });
    // v26: welcome bonus removed by owner -- always off, even if an
    // old stored setting still carries the old amount.
    db.settings.welcomeBonus = 0;
    // v12: the channel username was once doubled by mistake; repair
    // that exact old value (admin-customised links are untouched).
    if (db.settings.telegramUrl ===
        'https://t.me/onlineincomefreetipsallonlineincomefreetipsall') {
      db.settings.telegramUrl = TELEGRAM_DEFAULT;
    }
    db.settings.tickerEnabled = db.settings.tickerEnabled === true ||
      db.settings.tickerEnabled === 1 || db.settings.tickerEnabled === '1' ||
      db.settings.tickerEnabled === 'true';
    // v59: task earning is free for everyone; the old plan-lock
    // setting is kept only for stored-data compatibility.
    db.settings.requirePlanAfterFirstWithdraw = false;
    db.settings.minWithdraw = 200; // v69: referral withdraw minimum
    db.settings.otpEnabled = db.settings.otpEnabled === true ||
      db.settings.otpEnabled === 1 || db.settings.otpEnabled === '1' ||
      db.settings.otpEnabled === 'true';
    db.settings.tickerText = String(db.settings.tickerText == null
      ? defaults.tickerText : db.settings.tickerText)
      .replace(/\s+/g, ' ').trim().slice(0, 300);
    var tickerSpeed = Math.floor(Number(db.settings.tickerSpeed));
    db.settings.tickerSpeed = isNaN(tickerSpeed) ? defaults.tickerSpeed
      : Math.min(120, Math.max(8, tickerSpeed));
    ['users', 'ledger', 'referrals', 'claims', 'withdraws', 'quizQuestions',
     'adTasks', 'ytTasks', 'socialTasks', 'videoTasks', 'promoCodes',
     'promoRedemptions', 'promoAttempts', 'proofTasks', 'proofSubmissions', 'levelClaims',
     'notifications', 'notificationReads', 'contestAwards',
     'supportTickets', 'luckyDraws', 'mathChallenges', 'memoryChallenges',
     'planOrders', 'pushSubscriptions', 'pushQueue',
     'visitTasks', 'articles', 'articleSessions', 'giftItems',
     'giftOrders', 'refContestAwards',
     'searchTasks', 'taskChallenges', 'polls', 'pollVotes',
     'passwordOtps', 'signupOtps', 'signupVerifications', 'otpSendLog'
    ].forEach(function (k) { if (!Array.isArray(db[k])) db[k] = []; });
    db.users.forEach(function (u) {
      if (!u.telegramVerifyCode) u.telegramVerifyCode = makeVerifyCode(db);
      if (u.level === undefined) u.level = 1;
      if (u.checkinStreak === undefined) u.checkinStreak = 0;
      if (u.lastCheckinDate === undefined) u.lastCheckinDate = null;
      if (!u.plan) u.plan = 'free';
      if (u.planExpiresAt === undefined) u.planExpiresAt = null;
      if (u.doubleAdsEligible === undefined) u.doubleAdsEligible = false;
      if (u.dailyCapOverride === undefined) u.dailyCapOverride = null;
      if (u.signupIpHash === undefined) u.signupIpHash = null;
      if (u.signupDeviceHash === undefined) u.signupDeviceHash = null;
      if (u.dateOfBirth === undefined) u.dateOfBirth = null;
      if (u.birthdayLastGrantedYear === undefined) u.birthdayLastGrantedYear = null;
      if (u.welcomeGrantedAt === undefined) u.welcomeGrantedAt = null;
      if (u.telegramBonusGrantedAt === undefined) {
        // v35: users who already joined before the join bonus
        // existed are marked granted (0) -- no retroactive grant.
        u.telegramBonusGrantedAt = u.telegramJoined
          ? (u.telegramJoinedAt || u.createdAt || null) : null;
        u.telegramBonusAmount = 0;
      }
      if (u.refPlanBonusPaidAt === undefined) u.refPlanBonusPaidAt = null;
      if (u.referralBalance === undefined) {
        // v35 backfill: referral earnings minus past withdraws
        // (withdraws are assumed to have used referral money
        // first), clamped to the current balance.
        var refEarned = (db.ledger || []).filter(function (l) {
          return l.userId === u.id && l.amount > 0 &&
            REFERRAL_TYPES[l.type];
        }).reduce(function (sum, l) { return sum + l.amount; }, 0);
        var withdrawn = (db.withdraws || []).filter(function (w) {
          return w.userId === u.id &&
            (w.status === 'pending' || w.status === 'paid');
        }).reduce(function (sum, w) { return sum + w.amount; }, 0);
        u.referralBalance = Math.max(0, Math.min(round2(u.balance || 0),
          round2(refEarned - withdrawn)));
      }
    });
    db.claims.forEach(function (c) {
      if (c.correct === undefined) c.correct = c.kind === 'quiz' && c.amount > 0;
    });
    // v7 quiz settings: keep stored values inside their valid range.
    ['quizReward', 'quizRewardMedium', 'quizRewardHard'].forEach(function (k) {
      var v = Number(db.settings[k]);
      db.settings[k] = isNaN(v) || v < 0 ? defaults[k] : round2(v);
    });
    ['quizDailyFree', 'quizDailyPlus', 'quizDailyPro',
     'quizDailyPremium', 'quizDailyUltra', 'quizDailyProUltra',
     'quizDailyProUltraXd'].forEach(function (k) {
      var v = Math.floor(Number(db.settings[k]));
      db.settings[k] = isNaN(v) ? defaults[k] : Math.min(50, Math.max(1, v));
    });
    // v48: quiz set replaced wholesale -- stored questions
    // (old seed + admin-added) are dropped for the new 60.
    // Claims/contest history keep their own records.
    if (oldVersion < 16) {
      db.quizQuestions = SEED_QUIZ.map(function (q, i) {
        return { id: 'quiz_' + (i + 1), question: q.question,
          options: q.options.slice(), answer: q.answer,
          difficulty: q.difficulty, active: true };
      });
    }
    db.withdraws.forEach(function (w) {
      if (w.operator === undefined) w.operator = null;
      if (w.referralAmount === undefined) w.referralAmount = 0;
      if (w.workAmount === undefined) w.workAmount = w.amount;
    });
    db.referrals.forEach(function (r) {
      if (!r.status) { r.status = 'paid'; r.paidAt = r.createdAt; }
      if (r.sameNetwork === undefined) r.sameNetwork = false;
      if (r.sameDevice === undefined) r.sameDevice = false;
      if (r.clawbackAt === undefined) r.clawbackAt = null;
      if (r.clawbackAmount === undefined) r.clawbackAmount = 0;
    });
    db.ledger.forEach(function (l) {
      if (l.clawedBackAt === undefined) l.clawedBackAt = null;
    });
    if (!db.pushConfig || typeof db.pushConfig !== 'object') {
      db.pushConfig = { publicKey: '' };
    }
    if (typeof db.pushConfig.publicKey !== 'string') db.pushConfig.publicKey = '';
    if (!db.puzzleOverride || typeof db.puzzleOverride !== 'object' ||
        !db.puzzleOverride.date || !db.puzzleOverride.question ||
        !Array.isArray(db.puzzleOverride.answers)) {
      db.puzzleOverride = null;
    }
    if (!db.puzzleOverrides || typeof db.puzzleOverrides !== 'object') {
      db.puzzleOverrides = {};
      if (db.puzzleOverride) {
        db.puzzleOverrides[db.puzzleOverride.date] = db.puzzleOverride;
      }
    }
    // v38: one-time clawback of referral money already paid for
    // same-device referrals (markers make it idempotent).
    if (oldVersion < 13) clawbackSameDeviceReferrals(db);
    // v39: one-time balance reset + slower earning + withdraw
    // wait. Guarded by the balanceResetV39At marker so re-running
    // the upgrade never resets balances twice.
    if (oldVersion < 14 && !db.settings.balanceResetV39At) {
      var v39Now = Date.now();
      var v39Stamp = new Date(v39Now).toISOString();
      db.settings.dailyCapPlus = 10; db.settings.dailyCapPro = 20;
      db.settings.dailyCapPremium = 40; db.settings.dailyCapUltra = 80;
      db.settings.dailyCapProUltra = 100;
      db.settings.dailyCapProUltraXd = 233;
      if (!db.settings.withdrawUnlockAt) {
        db.settings.withdrawUnlockAt =
          new Date(v39Now + 4 * 86400000).toISOString();
      }
      db.users.forEach(function (u) {
        if (u.isAdmin) return; // owner account is excluded
        var oldBalance = round2(u.balance || 0);
        u.referralBalance = Math.min(20,
          Math.max(0, round2(u.referralBalance || 0)));
        u.balance = 20;
        db.ledger.push({
          id: uid('led'), userId: u.id, type: 'balance_reset',
          amount: round2(20 - oldBalance), balanceAfter: 20,
          note: 'Balance reset to 20 TK (v39 update)',
          referredId: null, clawedBackAt: null,
          createdAt: v39Stamp
        });
      });
      db.settings.balanceResetV39At = v39Stamp;
    }
    // v51: new plan prices; daily cap = full plan amount.
    if (oldVersion < 17) {
      db.settings.planPlusPrice = 100; db.settings.planProPrice = 200;
      db.settings.planPremiumPrice = 500;
      db.settings.planUltraPrice = 1000;
      db.settings.planProUltraPrice = 2000;
      db.settings.planProUltraXdPrice = 5000;
      db.settings.dailyCapPlus = 150; db.settings.dailyCapPro = 300;
      db.settings.dailyCapPremium = 800;
      db.settings.dailyCapUltra = 1800;
      db.settings.dailyCapProUltra = 3600;
      db.settings.dailyCapProUltraXd = 8500;
      db.settings.withdrawMaxPlus = 150;
      db.settings.withdrawMaxPro = 300;
      db.settings.withdrawMaxPremium = 800;
      db.settings.withdrawMaxUltra = 1800;
      db.settings.withdrawMaxProUltra = 3600;
      db.settings.withdrawMaxProUltraXd = 8500;
    }
    if (!Array.isArray(db.fcmTokens)) db.fcmTokens = [];
    // v58: five plans from 300 (XD hidden, existing holders keep 8500).
    if (oldVersion < 20) {
      db.settings.planPlusPrice = 300; db.settings.planProPrice = 500;
      db.settings.planPremiumPrice = 1000;
      db.settings.planUltraPrice = 2000;
      db.settings.planProUltraPrice = 5000;
      db.settings.dailyCapPlus = 500; db.settings.dailyCapPro = 900;
      db.settings.dailyCapPremium = 1900;
      db.settings.dailyCapUltra = 3800;
      db.settings.dailyCapProUltra = 9500;
      db.settings.withdrawMaxPlus = 500;
      db.settings.withdrawMaxPro = 900;
      db.settings.withdrawMaxPremium = 1900;
      db.settings.withdrawMaxUltra = 3800;
      db.settings.withdrawMaxProUltra = 9500;
    }
    // v53: referral bonus now releases on Telegram join only, so
    // release any pending bonus whose referred user already joined.
    if (oldVersion < 19) {
      db.users.forEach(function (u) {
        if (u.telegramJoined) maybePayReferral(db, u);
      });
    }
    // v60: hidden daily cap 500 for free + every plan.
    if (oldVersion < 22) {
      db.settings.dailyEarningCap = 500;
      db.settings.dailyCapPlus = 500; db.settings.dailyCapPro = 500;
      db.settings.dailyCapPremium = 500;
      db.settings.dailyCapUltra = 500;
      db.settings.dailyCapProUltra = 500;
      db.settings.dailyCapProUltraXd = 500;
    }
    // v63: Watch Ads reward sessions + reward range defaults.
    if (!Array.isArray(db.adRewardSessions)) db.adRewardSessions = [];
    if (db.settings.adRewardMin == null) db.settings.adRewardMin = 1;
    if (db.settings.adRewardMax == null) db.settings.adRewardMax = 2;
    // v66: Watch Ads shows Unlimited; hidden cap is 60/day
    // for everyone (no plan multiplier on ads).
    if (oldVersion < 24) db.settings.adDailyLimit = 60;
    // v67: double-reward ad sessions.
    if (!Array.isArray(db.doubleAdSessions)) db.doubleAdSessions = [];
    // v70: plan prices/amounts 100->190, 200->390, 500->990,
    // 1000->1990, 2000->3990 (XD hidden, holders keep 8500).
    if (oldVersion < 26) {
      db.settings.planPlusPrice = 100; db.settings.planProPrice = 200;
      db.settings.planPremiumPrice = 500;
      db.settings.planUltraPrice = 1000;
      db.settings.planProUltraPrice = 2000;
      db.settings.withdrawMaxPlus = 190;
      db.settings.withdrawMaxPro = 390;
      db.settings.withdrawMaxPremium = 990;
      db.settings.withdrawMaxUltra = 1990;
      db.settings.withdrawMaxProUltra = 3990;
    }
    // v72: plan-wise daily limits (Free 20, Plus 190, Pro 390,
    // Premium 990, Ultra 1990, Pro Ultra 3990, XD 8500); the UI
    // shows the real limit. Watch Ads stays Unlimited.
    if (oldVersion < 27) {
      db.settings.dailyEarningCap = 20;
      db.settings.dailyCapPlus = 190; db.settings.dailyCapPro = 390;
      db.settings.dailyCapPremium = 990;
      db.settings.dailyCapUltra = 1990;
      db.settings.dailyCapProUltra = 3990;
      db.settings.dailyCapProUltraXd = 8500;
    }
    // v75: Free daily limit 20 -> 50 (expired plan = Free 50).
    if (oldVersion < 28) db.settings.dailyEarningCap = 50;
    // v76: unlimited quizzes; quizDaily*/quizWrongLimit settings
    // are dormant and no longer enforced.
    // v77: double ads income only for plans bought from now on;
    // existing holders are NOT eligible until they buy again
    // (flag backfilled false in the users loop below).
    // v78: anti-bot -- quiz answer cooldown, one active ad
    // session, promo guess cooldown (promoAttempts above).
    if (!Array.isArray(db.promoAttempts)) db.promoAttempts = [];
    // v79: OTP-verified signup marker (single-use, 30 minutes).
    if (!Array.isArray(db.signupVerifications)) db.signupVerifications = [];
    // v82: New Year promo row (usedCount preserved on re-run).
    ensureNewYearPromo(db);
    db.version = 33;
    return db;
  }

  function findUser(db, userId) { return db.users.find(function (u) { return u.id === userId; }) || null; }
  function validPhone(phone) { return /^01[3-9]\d{8}$/.test(String(phone || '').trim()); }
  function validEmail(email) { return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(String(email || '').trim()); }
// v68: disposable/temporary email domains blocked at NEW
  // signup only (exact domain + subdomains). Existing accounts
  // and login/forgot-password are untouched.
  var DISPOSABLE_EMAIL_DOMAINS = ['konceptuel.com', 'miaak.com', 'gmeenramy.com', '5ivedom.com', 'vtmpj.net', 'blogwoman.com', 'ripelane.com', 'suboys.com', 'indoroot.com', 'tapi.re', 'dfwzm.net', 'bwmyga.com', 'tanpony.com', 'rankbro.com', 'addrin.uk', 'f5.si', 'getslabel.com', 'choco.la', 'adadad.uk', 'bangban.uk', 'obcma.com', 'ooynib.com', 'nspremium.com', 'ruutukf.com', 'olipii.com'];
  var DISPOSABLE_EMAIL_ERROR =
    'অস্থায়ী ইমেইল দিয়ে অ্যাকাউন্ট খোলা যাবে না। আপনার আসল Gmail ব্যবহার করুন।';
  function isDisposableEmail(email) {
    var clean = String(email || '').trim().toLowerCase();
    var at = clean.lastIndexOf('@');
    if (at < 0) return false;
    var domain = clean.slice(at + 1).replace(/\.+$/, '');
    return DISPOSABLE_EMAIL_DOMAINS.some(function (d) {
      return domain === d || domain.slice(-(d.length + 1)) === '.' + d;
    });
  }
  // v79: Gmail/googlemail aliases are the same inbox: dots in
  // the local part and any +tag are ignored by Gmail, so
  // duplicate checks compare this normalized form. The stored
  // email stays exactly as entered (login unchanged).
  function normalizeEmail(email) {
    var clean = String(email || '').trim().toLowerCase();
    var at = clean.lastIndexOf('@');
    if (at < 0) return clean;
    var local = clean.slice(0, at), domain = clean.slice(at + 1);
    if (domain === 'gmail.com' || domain === 'googlemail.com') {
      local = local.split('+')[0].replace(/\./g, '');
      domain = 'gmail.com';
    }
    return local + '@' + domain;
  }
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
    math: 1, hourly: 1, memory: 1, campaign: 1, plan: 1,
    visit: 1, article: 1, share: 1, refcontest: 1, welcome: 1, birthday: 1,
    captcha: 1, word: 1, truefalse: 1, picture: 1, typing: 1,
    search: 1, puzzle: 1, poll: 1, refplan: 1, telegram: 1, double: 1,
    newyear: 1 // v82 promo gift: counts as earned, cap-exempt
  };
  // Referral-money bucket (v35): these credits form the separate
  // referral balance (spent first on a plan withdraw).
  var REFERRAL_TYPES = { referral: 1, commission: 1, commission2: 1, refplan: 1 };
  // Referrer earns a % of these. NOT referral bonus / commission itself
  // (no recursion) / level bonus / admin adjust / withdraw refund /
  // campaign bonus itself.
  var COMMISSION_TYPES = {
    quiz: 1, ad: 1, youtube: 1, social: 1, video: 1, spin: 1,
    checkin: 1, scratch: 1, mission: 1, promo: 1, proof: 1, contest: 1,
    luckydraw: 1, mystery: 1, math: 1, hourly: 1, memory: 1,
    visit: 1, article: 1, share: 1, refcontest: 1,
    captcha: 1, word: 1, truefalse: 1, picture: 1, typing: 1,
    search: 1, puzzle: 1, poll: 1, double: 1
  };
  // Campaign pays an extra % on these (same base earnings). NOT referral
  // bonus / commission / level bonus / admin adjust / withdraw refund,
  // and never on the campaign bonus itself.
  var CAMPAIGN_TYPES = COMMISSION_TYPES;
  // Paid plans: while active, base earnings get an extra % as a
  // separate 'plan' ledger entry (stacks with campaign; neither the
  // campaign nor the plan bonus earns commission or further bonus).
  var PLAN_TYPES = COMMISSION_TYPES;
  // Daily earning cap counts task earnings INCLUDING the plan and
  // campaign bonus paid on them, so a user's total task income for
  // the day never passes the cap. The cap itself scales with the
  // plan (Plus 10, Pro 20, Premium 40, Ultra 80, Pro Ultra 100,
  // Pro Ultra XD 233 TK/day since v39; Free task earning needs a
  // plan). Referral bonus, commission,
  // contest/lucky-draw/refcontest prizes, level, welcome, birthday
  // and admin adjustments are not task options and stay exempt.
  var CAP_TYPES = {
    quiz: 1, ad: 1, youtube: 1, social: 1, video: 1, spin: 1,
    scratch: 1, mystery: 1, checkin: 1, mission: 1, math: 1,
    hourly: 1, memory: 1, proof: 1, promo: 1,
    visit: 1, article: 1, share: 1,
    captcha: 1, word: 1, truefalse: 1, picture: 1, typing: 1,
    search: 1, puzzle: 1, poll: 1, campaign: 1, plan: 1, double: 1
  };
  // Minimum spacing between earning claims (anti-bot clicking).
  // Check-in, hourly, mission and promo are exempt.
  // Started-challenge ANSWERS are also exempt (quiz, math, memory,
  // captcha/word/truefalse/picture/typing, article): the challenge
  // start is already gated (guardEarn + daily limit at start for
  // math/memory/challenge; daily limit, per-question/once rule,
  // wrong-answer lock and daily cap re-checked at answer time for
  // all of them, and a wrong answer still consumes the attempt),
  // so a cooldown must not eat an answer the user already worked
  // on. Their claims still count as the previous claim for the
  // cooldown on non-answer claims (spin, scratch, mystery, timed
  // task, share, puzzle, poll), which keep the spacing rule.
  var COOLDOWN_KINDS = {
    quiz: 1, math: 1, memory: 1, spin: 1, scratch: 1, mystery: 1,
    ad: 1, youtube: 1, social: 1, video: 1, visit: 1, article: 1, share: 1,
    captcha: 1, word: 1, truefalse: 1, picture: 1, typing: 1,
    search: 1, puzzle: 1, poll: 1
  };
  function earnedToday(db, userId, now) {
    var today = dhakaDate(now);
    return round2(db.ledger.filter(function (l) {
      return l.userId === userId && l.amount > 0 && CAP_TYPES[l.type] &&
        dhakaDate(l.createdAt) === today;
    }).reduce(function (sum, l) { return sum + l.amount; }, 0));
  }
  function capInfo(db, userId, now) {
    var cap = effectiveEarningCap(db, userId, now);
    return { earnedToday: earnedToday(db, userId, now),
      dailyEarningCap: cap > 0 ? cap : 0 };
  }
  // Error string if crediting `amount` of task earning would pass
  // today's cap, else null. Cap 0 = unlimited.
  function capError(db, userId, amount, now) {
    var cap = effectiveEarningCap(db, userId, now);
    if (!(cap > 0) || !(amount > 0)) return null;
    if (earnedToday(db, userId, now) + amount > cap) {
      return 'Please try again tomorrow.';
    }
    return null;
  }
  // Plan/campaign bonus counts toward the daily cap: trim it to
  // the room left today so base + bonuses never pass the cap
  // (the base earning itself is hard-checked by capError). Cap 0
  // = unlimited, bonus paid in full.
  function capTrimmedBonus(db, user, bonus, now) {
    var cap = effectiveEarningCap(db, user.id, now);
    if (!(cap > 0)) return bonus;
    var room = round2(cap - earnedToday(db, user.id, now));
    return Math.max(0, Math.min(bonus, room));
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
      return 'Please wait a moment, then try again.';
    }
    return null;
  }
  var PLANS = [
    { id: 'plus', name: 'Plus', priceKey: 'planPlusPrice', bonusKey: 'planPlusBonusPercent', capKey: 'dailyCapPlus', capDefault: 190, withdrawMaxKey: 'withdrawMaxPlus', withdrawMaxDefault: 190 },
    { id: 'pro', name: 'Pro', priceKey: 'planProPrice', bonusKey: 'planProBonusPercent', capKey: 'dailyCapPro', capDefault: 390, withdrawMaxKey: 'withdrawMaxPro', withdrawMaxDefault: 390 },
    { id: 'premium', name: 'Premium', priceKey: 'planPremiumPrice', bonusKey: 'planPremiumBonusPercent', capKey: 'dailyCapPremium', capDefault: 990, withdrawMaxKey: 'withdrawMaxPremium', withdrawMaxDefault: 990 },
    { id: 'ultra', name: 'Ultra', priceKey: 'planUltraPrice', bonusKey: 'planUltraBonusPercent', capKey: 'dailyCapUltra', capDefault: 1990, withdrawMaxKey: 'withdrawMaxUltra', withdrawMaxDefault: 1990 },
    { id: 'proultra', name: 'Pro Ultra', priceKey: 'planProUltraPrice', bonusKey: 'planProUltraBonusPercent', capKey: 'dailyCapProUltra', capDefault: 3990, withdrawMaxKey: 'withdrawMaxProUltra', withdrawMaxDefault: 3990 },
    { id: 'proultraxd', name: 'Pro Ultra XD', priceKey: 'planProUltraXdPrice', bonusKey: 'planProUltraXdBonusPercent', capKey: 'dailyCapProUltraXd', capDefault: 8500, withdrawMaxKey: 'withdrawMaxProUltraXd', withdrawMaxDefault: 8500 }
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
  // Plan payment numbers per method. Legacy single number+method
  // still works: it fills its own method until the admin sets the
  // per-method numbers in Settings.
  function planPaymentNumbers(settings) {
    var st = settings || {};
    var legacy = String(st.planPaymentNumber || '').trim();
    var legacyMethod = st.planPaymentMethod === 'Nagad' ? 'Nagad' : 'bKash';
    var bkash = String(st.planBkashNumber || '').trim();
    var nagad = String(st.planNagadNumber || '').trim();
    if (!bkash && legacy && legacyMethod === 'bKash') bkash = legacy;
    if (!nagad && legacy && legacyMethod === 'Nagad') nagad = legacy;
    return { bKash: bkash, Nagad: nagad };
  }
  function normalizePayMethod(m) {
    var v = String(m || '').trim().toLowerCase();
    if (v === 'bkash') return 'bKash';
    if (v === 'nagad') return 'Nagad';
    return null;
  }
  // Active plan id for badges ('free' when none/expired).
  function userPlanId(db, user, now) {
    var a = activePlan(db, user, now);
    return a ? a.id : 'free';
  }
  // Daily earning cap (TK/day, admin-editable settings): v72
  // plan-wise limit (Free 50, Plus 190, Pro 390, Premium 990,
  // Ultra 1990, Pro Ultra 3990, XD 8500), shown to users.
  // Plan/campaign bonus counts toward the cap
  // and is trimmed at it. Daily task-count limits scale by the
  // plan withdraw maximum /100, capped at x3 (Free x1, Plus x1.5,
  // Pro and above x3), so lowering the daily cap did not shrink
  // task counts. Quiz has its own per-plan settings.
  function planDailyCap(db, planId) {
    var base = round2(db.settings.dailyEarningCap);
    if (!(base > 0)) return 0;
    var def = planDef(planId);
    if (!def) return base;
    var v = round2(db.settings[def.capKey]);
    return v > 0 ? v : def.capDefault;
  }
  function planLimitMultiplier(plan, settings) {
    var id = typeof plan === 'string' ? plan : plan && plan.id;
    var def = planDef(id);
    if (!def) return 1;
    var cap = settings ? round2(settings[def.withdrawMaxKey]) : 0;
    if (!(cap > 0)) cap = def.withdrawMaxDefault;
    return Math.min(3, Math.max(1, cap / 100));
  }
  // Effective daily limit for a base (free) limit. `user` may be a
  // user object or null; expired plan = free.
  function effectiveDailyLimit(db, user, baseLimit, now) {
    var base = Math.max(0, Math.floor(Number(baseLimit)) || 0);
    if (!base) return 0;
    var plan = user ? activePlan(db, user, now) : null;
    return Math.ceil(base * planLimitMultiplier(plan, db.settings));
  }
  function effectiveEarningCap(db, userId, now) {
    var user = userId ? findUser(db, userId) : null;
    // Admin per-user override wins over the plan cap.
    var override = user ? round2(user.dailyCapOverride) : 0;
    if (override > 0) return override;
    var plan = user ? activePlan(db, user, now) : null;
    return planDailyCap(db, plan ? plan.id : 'free');
  }
  // Admin: set a user's custom daily earning limit (TK/day).
  // null / '' / 0 resets to the plan default. Valid range
  // 0..100000.
  function adminSetUserCap(db, userId, cap) {
    var user = findUser(db, userId);
    if (!user) return fail('User not found.');
    if (cap === null || cap === undefined || cap === '') {
      user.dailyCapOverride = null;
      return ok({ user: user, dailyCapOverride: null });
    }
    var v = round2(cap);
    if (isNaN(v) || v < 0 || v > 100000) {
      return fail('Enter a daily limit between 0 and 100000, or reset it.');
    }
    user.dailyCapOverride = v > 0 ? v : null;
    return ok({ user: user, dailyCapOverride: user.dailyCapOverride });
  }
  // Effective limits snapshot for state/UI left-counts.
  function effectiveDailyLimits(db, userId, now) {
    var user = userId ? findUser(db, userId) : null;
    var s = db.settings;
    return {
      quiz: quizDailyLimitForUser(db, userId, now),
      ad: null, // v80: hidden ad cap never sent to clients
      spin: effectiveDailyLimit(db, user, s.spinDailyLimit, now),
      scratch: effectiveDailyLimit(db, user, s.scratchDailyLimit, now),
      mystery: effectiveDailyLimit(db, user, s.mysteryDailyLimit, now),
      math: effectiveDailyLimit(db, user, s.mathDailyLimit, now),
      memory: effectiveDailyLimit(db, user, s.memoryDailyLimit, now),
      hourly: effectiveDailyLimit(db, user, s.hourlyDailyLimit, now),
      captcha: effectiveDailyLimit(db, user,
        s.captchaDailyLimit == null ? 10 : s.captchaDailyLimit, now),
      word: effectiveDailyLimit(db, user,
        s.wordDailyLimit == null ? 5 : s.wordDailyLimit, now),
      truefalse: effectiveDailyLimit(db, user,
        s.trueFalseDailyLimit == null ? 10 : s.trueFalseDailyLimit, now),
      picture: effectiveDailyLimit(db, user,
        s.pictureDailyLimit == null ? 5 : s.pictureDailyLimit, now),
      typing: effectiveDailyLimit(db, user,
        s.typingDailyLimit == null ? 5 : s.typingDailyLimit, now),
      puzzleAttempts: effectiveDailyLimit(db, user,
        s.puzzleDailyAttempts == null ? 3 : s.puzzleDailyAttempts, now),
      poll: effectiveDailyLimit(db, user,
        s.pollDailyLimit == null ? 10 : s.pollDailyLimit, now),
      dailyEarningCap: effectiveEarningCap(db, userId, now),
      planLimitMultiplier: planLimitMultiplier(
        user ? activePlan(db, user, now) : null, db.settings)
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
  // v69: referral withdraw minimum is 200 TK and a package
  // (active plan) is required to withdraw at all -- this
  // replaces the v59 plan-less referral 20-100 TK withdraw.
  // Plan holders withdraw exactly the plan amount (500+),
  // which already satisfies the 200 minimum; referral money
  // is spent first and the split is recorded. An expired
  // plan counts as no plan (no benefits) until re-bought.
  var REFERRAL_WITHDRAW_MIN = 200;
  // v71: message no longer names 200 (a 100 TK attempt read
  // wrong); any package unlocks withdraw.
  var PACKAGE_REQUIRED_ERROR =
    'Withdraw করতে হলে যেকোনো একটা package কিনতে হবে';
  // v71: payment-method minimums -- bKash/Nagad 50 TK,
  // mobile recharge 20 TK.
  var WITHDRAW_METHOD_MIN = { bKash: 50, Nagad: 50, recharge: 20 };
  function withdrawMethodMin(method) {
    return WITHDRAW_METHOD_MIN[method] || null;
  }
  function withdrawMethodMinError(method, amount) {
    var min = withdrawMethodMin(method);
    if (min == null || !(Number(amount) < min)) return null;
    if (method === 'bKash') {
      return 'বিকাশে withdraw করতে হলে সর্বনিম্ন ৫০ টাকা লাগবে';
    }
    if (method === 'Nagad') {
      return 'নগদে withdraw করতে হলে সর্বনিম্ন ৫০ টাকা লাগবে';
    }
    return 'মোবাইল রিচার্জে withdraw করতে হলে সর্বনিম্ন ২০ টাকা লাগবে';
  }
  // v39 wait: withdraw (referral money too) opens 4 days after
  // registration and, for users who already existed at the v39
  // update, 4 days after it (settings.withdrawUnlockAt);
  // whichever moment is later wins.
  function referralBalanceOf(user) {
    if (!user) return 0;
    var v = round2(user.referralBalance);
    if (isNaN(v) || v < 0) v = 0;
    return Math.min(v, round2(user.balance || 0));
  }
  function balanceSplit(db, userId) {
    var user = findUser(db, userId);
    var referral = referralBalanceOf(user);
    var total = user ? round2(user.balance || 0) : 0;
    return { balance: total, referralBalance: referral,
      workBalance: round2(total - referral) };
  }
  function withdrawUnlockMs(db, user) {
    if (!user) return null;
    var waitDays = db.settings.withdrawWaitDays == null
      ? 4 : Math.max(0, Math.floor(Number(
          db.settings.withdrawWaitDays)) || 0);
    var unlock = 0;
    if (waitDays > 0 && user.createdAt) {
      var created = new Date(user.createdAt).getTime();
      if (!isNaN(created)) {
        unlock = Math.max(unlock, created + waitDays * 86400000);
      }
    }
    if (db.settings.withdrawUnlockAt) {
      var globalUnlock = new Date(
        db.settings.withdrawUnlockAt).getTime();
      if (!isNaN(globalUnlock)) {
        unlock = Math.max(unlock, globalUnlock);
      }
    }
    return unlock || null;
  }
  // v45 helper kept for state compatibility: a paid or pending
  // withdraw that included referral money. (See withdrawMinFor
  // for the current v59 rule.)
  function referralWithdrawUsed(db, userId) {
    return db.withdraws.some(function (w) {
      var ref = w.referralAmount == null ? w.amount : w.referralAmount;
      return w.userId === userId && ref > 0 &&
        (w.status === 'paid' || w.status === 'pending');
    });
  }
  // Counted withdraws = pending or paid; rejected never counts.
  function countedWithdraws(db, userId) {
    return db.withdraws.filter(function (w) {
      return w.userId === userId &&
        (w.status === 'pending' || w.status === 'paid');
    });
  }
  function withdrawMinFor(db, userId, now) {
    var user = userId ? findUser(db, userId) : null;
    var plan = user ? activePlan(db, user, now) : null;
    var split = balanceSplit(db, userId);
    var def = plan ? planDef(plan.id) : null;
    var planMax = def ? round2(db.settings[def.withdrawMaxKey]) : 0;
    if (def && !(planMax > 0)) planMax = def.withdrawMaxDefault;
    // v82: Premium bought/approved on 2027-01-01 keeps its
    // exact 1500 TK withdraw for the plan's whole validity;
    // existing holders (no stored amount) stay at 990.
    if (plan && plan.id === 'premium' && user &&
        round2(user.planWithdrawAmount) > 0) {
      planMax = round2(user.planWithdrawAmount);
    }
    var refUsed = referralWithdrawUsed(db, userId);
    var counted = countedWithdraws(db, userId);
    var todayDhaka = dhakaDate(now || Date.now());
    var todayUsed = counted.some(function (w) {
      return dhakaDate(w.createdAt) === todayDhaka;
    });
    // v69: no active plan (never bought or expired) = no
    // withdraw at all; minimum shown is the 200 TK referral
    // minimum, maximum 0 until a package is bought.
    var max = plan ? planMax : 0;
    var unlockMs = withdrawUnlockMs(db, user);
    // v46: with an active plan the withdraw amount is EXACTLY
    // the plan amount (Plus 150 ... XD 8500), not 1 TK more
    // or less.
    return { minWithdrawForUser: plan ? planMax
        : REFERRAL_WITHDRAW_MIN,
      referralWithdrawMin: REFERRAL_WITHDRAW_MIN,
      packageRequiredForWithdraw: !plan,
      // v83: today-only no-plan referral withdraw amount
      // (exactly 20 TK); null for plan holders / other days.
      newYearReferralWithdrawAmount: !plan &&
        newYearOfferActive(now) ? NEW_YEAR_REFERRAL_WITHDRAW
        : null,
      maxWithdrawForUser: max,
      exactWithdrawAmount: plan ? planMax : null,
      withdrawUnlockAt: unlockMs
        ? new Date(unlockMs).toISOString() : null,
      withdrawLocked: !!(unlockMs &&
        unlockMs > (now || Date.now())),
      hasWithdrawnBefore: counted.length > 0,
      referralBalance: split.referralBalance,
      workBalance: split.workBalance,
      referralWithdrawUsed: refUsed,
      withdrawTodayUsed: todayUsed,
      withdrawPlan: plan ? plan.id : 'free' };
  }
  var RECHARGE_OPERATORS = ['Grameenphone', 'Banglalink', 'Robi', 'Airtel', 'Teletalk'];
  var FIRST_EARN_KINDS = { quiz: 1, spin: 1, checkin: 1, scratch: 1, ad: 1, youtube: 1, social: 1, video: 1, mystery: 1, math: 1, hourly: 1, memory: 1, visit: 1, article: 1, share: 1, captcha: 1, word: 1, truefalse: 1, picture: 1, typing: 1, search: 1, puzzle: 1, poll: 1 };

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
        if (bonus > 0) addLedger(db, user, 'level', bonus, 'Level ' + user.level + ' bonus', now);
      }
    }
  }
  // v53: referral bonus is held until the referred user confirms
  // Telegram join — that alone releases it, plan or no plan. (Task
  // earning needs a plan, so requiring a first earning action left
  // bonuses stuck forever for plan-less referred users.)
  function maybePayReferral(db, user, now) {
    if (!user || !user.telegramJoined) return;
    var pending = db.referrals.find(function (r) {
      return r.referredId === user.id && r.status === 'pending';
    });
    if (!pending) return;
    var referrer = findUser(db, pending.referrerId);
    // Re-check at release time, not only at signup: same IP or same
    // device as the referrer = fake-referral protection, never paid.
    if (referrer && user.signupIpHash && referrer.signupIpHash &&
        user.signupIpHash === referrer.signupIpHash) pending.sameNetwork = true;
    if (referrer && user.signupDeviceHash && referrer.signupDeviceHash &&
        user.signupDeviceHash === referrer.signupDeviceHash) pending.sameDevice = true;
    if (pending.sameNetwork || pending.sameDevice) return; // stays pending, never paid
    if (!referrer || referrer.banned) return; // stays pending
    // Pay the current referral bonus (10 TK; 20 TK when the
    // release happens on 2027-01-01, v82), not whatever
    // amount was stored at signup.
    pending.amount = referralBonusFor(db, now);
    pending.status = 'paid';
    pending.paidAt = new Date(now || Date.now()).toISOString();
    if (pending.amount > 0) {
      addLedger(db, referrer, 'referral', pending.amount, 'Referral bonus — ' + user.name, now, { referredId: user.id });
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
    if (!String(title || '').trim()) return fail('Enter a notification title.');
    if (!String(body || '').trim()) return fail('Enter the notification text.');
    var n = addNotification(db, null, title, body, 'broadcast', now);
    // Queue a Web Push for installed/site users. Local mode has no
    // push sender, so the queue entry simply stays 'queued' here;
    // in Supabase mode pg_net triggers the send-push Edge Function.
    if (!Array.isArray(db.pushQueue)) db.pushQueue = [];
    var q = {
      id: uid('pushq'), notificationId: n.id,
      title: n.title, body: n.body, status: 'queued',
      createdAt: n.createdAt, sentAt: null
    };
    db.pushQueue.push(q);
    return ok({ notification: n, pushQueue: q });
  }

  /* ---------------- Web Push subscriptions (v8) ----------------
     A subscription is one browser/device endpoint for one user.
     Real delivery needs VAPID keys + the send-push Edge Function
     (Supabase mode) and works for PWA/site users on Android Chrome;
     it does NOT work inside the WebView APK (that needs Firebase
     FCM). With no public key configured the feature is disabled. */
  function pushPublicKey(db) {
    return (db && db.pushConfig && db.pushConfig.publicKey) || '';
  }
  function setPushConfig(db, publicKey) {
    if (!db.pushConfig || typeof db.pushConfig !== 'object') {
      db.pushConfig = { publicKey: '' };
    }
    db.pushConfig.publicKey = String(publicKey || '').trim();
    return ok({ pushPublicKey: db.pushConfig.publicKey });
  }
  function savePushSubscription(db, userId, sub, now) {
    var user = findUser(db, userId);
    if (!user) return fail('User not found.');
    if (!pushPublicKey(db)) return fail('Push notifications are not set up yet.');
    sub = sub || {};
    var endpoint = String(sub.endpoint || '').trim();
    var p256dh = String(sub.p256dh || '').trim();
    var auth = String(sub.auth || '').trim();
    if (!/^https:\/\/[^\s]+$/.test(endpoint) || endpoint.length > 2000) {
      return fail('Invalid push subscription.');
    }
    if (p256dh.length < 20 || p256dh.length > 500 ||
        auth.length < 8 || auth.length > 200) {
      return fail('Invalid push subscription.');
    }
    if (!Array.isArray(db.pushSubscriptions)) db.pushSubscriptions = [];
    // One row per endpoint: re-saving (same device, maybe a new
    // account) moves the endpoint to the current user.
    db.pushSubscriptions = db.pushSubscriptions.filter(function (x) {
      return x.endpoint !== endpoint;
    });
    var row = {
      id: uid('pushsub'), userId: userId, endpoint: endpoint,
      p256dh: p256dh, auth: auth,
      createdAt: new Date(now || Date.now()).toISOString()
    };
    db.pushSubscriptions.push(row);
    return ok({ subscription: row });
  }
  function deletePushSubscription(db, userId, endpoint) {
    if (!Array.isArray(db.pushSubscriptions)) db.pushSubscriptions = [];
    var before = db.pushSubscriptions.length;
    db.pushSubscriptions = db.pushSubscriptions.filter(function (x) {
      return !(x.userId === userId && x.endpoint === String(endpoint || ''));
    });
    return ok({ removed: before - db.pushSubscriptions.length });
  }
  function pushState(db, userId) {
    var subs = (db.pushSubscriptions || []).filter(function (x) {
      return x.userId === userId;
    });
    return {
      pushPublicKey: pushPublicKey(db),
      pushEnabled: !!pushPublicKey(db),
      pushSubscribed: subs.length > 0,
      pushSubscriptionCount: subs.length
    };
  }
  /* ---------- FCM device tokens (Android APK push) ----------
     The APK's native shell hands the Firebase token to the web app
     (BDIncomeNative bridge / bd-fcm-token event); the web app
     registers it against the signed-in account. Delivery is by the
     send-fcm Edge Function (Supabase mode). */
  function saveFcmToken(db, userId, token, now) {
    var user = findUser(db, userId);
    if (!user) return fail('User not found.');
    token = String(token || '').trim();
    if (token.length < 20 || token.length > 512 || /\s/.test(token)) {
      return fail('Invalid device token.');
    }
    if (!Array.isArray(db.fcmTokens)) db.fcmTokens = [];
    db.fcmTokens = db.fcmTokens.filter(function (x) {
      return x.token !== token;
    });
    var row = { id: uid('fcmtok'), userId: userId, token: token,
      platform: 'android',
      createdAt: new Date(now || Date.now()).toISOString() };
    db.fcmTokens.push(row);
    return ok({ fcmToken: row });
  }
  function deleteFcmToken(db, userId, token) {
    if (!Array.isArray(db.fcmTokens)) db.fcmTokens = [];
    var before = db.fcmTokens.length;
    db.fcmTokens = db.fcmTokens.filter(function (x) {
      return !(x.userId === userId && x.token === String(token || ''));
    });
    return ok({ removed: before - db.fcmTokens.length });
  }
  function notificationsFor(db, userId) {
    var user = findUser(db, userId);
    if (!user) return { list: [], unread: 0 };
    var readIds = {};
    db.notificationReads.forEach(function (r) {
      if (r.userId === userId) readIds[r.notificationId] = true;
    });
    var visible = db.notifications.filter(function (n) {
      return n.userId === userId ||
        (n.userId === null && n.createdAt >= user.createdAt);
    });
    var list = visible.slice().reverse().slice(0, 50).map(function (n) {
      return Object.assign({}, n, { read: !!readIds[n.id] });
    });
    var unread = visible.filter(function (n) {
      return !readIds[n.id];
    }).length;
    return { list: list, unread: unread, visibleIds: visible.map(function (n) { return n.id; }) };
  }
  function markNotificationsRead(db, userId, now) {
    var info = notificationsFor(db, userId);
    var readIds = {};
    db.notificationReads.forEach(function (r) {
      if (r.userId === userId) readIds[r.notificationId] = true;
    });
    info.visibleIds.forEach(function (id) {
      if (!readIds[id]) db.notificationReads.push({
        userId: userId, notificationId: id,
        readAt: new Date(now || Date.now()).toISOString()
      });
    });
    return ok({ marked: info.unread });
  }

  function addLedger(db, user, type, amount, note, now, meta) {
    user.balance = round2(user.balance + amount);
    // v35 referral-money bucket: referral credits grow it; any
    // spending (withdraw request, gift, admin deduction) uses
    // referral money first. Refunds restore their split in the
    // process functions, not here.
    if (user.referralBalance === undefined) user.referralBalance = 0;
    if (amount > 0 && REFERRAL_TYPES[type]) {
      user.referralBalance = round2(user.referralBalance + amount);
    } else if (amount < 0) {
      user.referralBalance = Math.max(0,
        round2(user.referralBalance + amount));
    }
    if (user.referralBalance > user.balance) {
      user.referralBalance = Math.max(0, user.balance);
    }
    if (amount > 0 && EARN_TYPES[type]) user.totalEarned = round2(user.totalEarned + amount);
    var entry = {
      id: uid('led'), userId: user.id, type: type, amount: round2(amount),
      balanceAfter: user.balance, note: note || '',
      referredId: meta && meta.referredId ? meta.referredId : null,
      doubleOf: meta && meta.doubleOf ? meta.doubleOf : null,
      clawedBackAt: null,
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
      var sameDev1 = !!(user.signupDeviceHash && referrer &&
        referrer.signupDeviceHash === user.signupDeviceHash);
      if (referrer && !referrer.banned && !sameNet1 && !sameDev1 && commission >= 0.01) {
        addLedger(db, referrer, 'commission', commission,
          'Referral commission — ' + user.name, now, { referredId: user.id });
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
        var sameDev2 = !!(user.signupDeviceHash && referrer2 &&
          referrer2.signupDeviceHash === user.signupDeviceHash);
        if (referrer2 && !referrer2.banned && !sameNet2 && !sameDev2 && commission2 >= 0.01) {
          addLedger(db, referrer2, 'commission2', commission2,
            'Level 2 referral commission — ' + user.name, now, { referredId: user.id });
        }
      }
    }
    if (amount > 0 && CAMPAIGN_TYPES[type] && db.settings.campaignEnabled) {
      var campPct = Math.min(100, Math.max(0,
        Number(db.settings.campaignBonusPercent) || 0));
      var campBonus = capTrimmedBonus(db, user,
        round2(amount * campPct / 100), now);
      if (campBonus >= 0.01) {
        addLedger(db, user, 'campaign', campBonus,
          'Campaign bonus' + (db.settings.campaignTitle
            ? ' — ' + db.settings.campaignTitle : ''), now);
      }
    }
    if (amount > 0 && PLAN_TYPES[type]) {
      var plan = activePlan(db, user, now);
      if (plan && plan.bonusPercent > 0) {
        var planBonus = capTrimmedBonus(db, user,
          round2(amount * plan.bonusPercent / 100), now);
        if (planBonus >= 0.01) {
          addLedger(db, user, 'plan', planBonus,
            plan.name + ' plan bonus', now);
        }
      }
    }
    // Welcome checklist / birthday auto-grants piggyback on earning
    // actions (their own types never re-trigger this).
    if (amount > 0 && type !== 'welcome' && type !== 'birthday') {
      maybeWelcome(db, user, now);
      maybeBirthday(db, user, now);
    }
    return entry;
  }

  function credit(db, userId, amount, type, note, now) {
    var user = findUser(db, userId);
    if (!user) return fail('User not found.');
    amount = round2(amount);
    if (!(amount > 0)) return fail('The amount is not valid.');
    var entry = addLedger(db, user, type, amount, note, now);
    return ok({ user: user, entry: entry });
  }

  function registerUser(db, input, now) {
    input = input || {};
    var name = String(input.name || '').trim();
    var phone = String(input.phone || '').trim();
    var email = String(input.email || '').trim().toLowerCase();
    if (name.length < 3) return fail('Enter a valid name (at least 3 characters).');
    if (!validPhone(phone)) return fail('Enter a valid 11-digit mobile number (starting with 01).');
    if (!validEmail(email)) return fail('Enter a valid email address.');
    if (isDisposableEmail(email)) return fail(DISPOSABLE_EMAIL_ERROR);
    if (!input.passHash) return fail('Enter a password.');
    if (db.users.some(function (u) {
      return normalizeEmail(u.email) === normalizeEmail(email);
    })) return fail('An account with this email already exists. Please log in.');
    if (db.users.some(function (u) { return u.phone === phone; })) return fail('An account with this mobile number already exists. Please log in.');
    // v79: with OTP on, profile creation needs a fresh
    // OTP-verified marker for this exact email (single-use,
    // 30 minutes) -- direct signup without the code cannot
    // create an account. OTP off keeps the old direct flow.
    var nowMs = now || Date.now();
    if (!Array.isArray(db.signupVerifications)) db.signupVerifications = [];
    var marker = db.signupVerifications.find(function (m) {
      return m.email === email && !m.usedAt &&
        new Date(m.expiresAt).getTime() > nowMs;
    }) || null;
    if (db.settings.otpEnabled && !marker) {
      return fail('Email verification required. Please verify your email with the code we sent, then try again.');
    }

    var referrer = null;
    var refCode = String(input.referralCode || '').trim().toUpperCase();
    if (refCode) {
      referrer = db.users.find(function (u) { return u.referralCode === refCode; }) || null;
      if (!referrer) return fail('The referral code is not valid. Leave the field empty if you want to register without a code.');
      if (referrer.email === email || referrer.phone === phone) return fail('You cannot use your own referral code.');
    }

    var user = {
      id: uid('user'), name: name, phone: phone, email: email, passHash: input.passHash,
      referralCode: makeReferralCode(db, name), telegramVerifyCode: makeVerifyCode(db),
      referredBy: referrer ? referrer.id : null,
      telegramJoined: false, telegramJoinedAt: null, banned: false,
      balance: 0, totalEarned: 0, totalWithdrawn: 0,
      level: 1, checkinStreak: 0, lastCheckinDate: null,
      plan: 'free', planExpiresAt: null, doubleAdsEligible: false, dailyCapOverride: null,
      planWithdrawAmount: null,
      dateOfBirth: null, birthdayLastGrantedYear: null, welcomeGrantedAt: null,
      referralBalance: 0, telegramBonusGrantedAt: null,
      telegramBonusAmount: 0, refPlanBonusPaidAt: null,
      signupIpHash: input.signupIpHash ? String(input.signupIpHash) : null,
      signupDeviceHash: /^[0-9a-f]{64}$/i.test(String(input.signupDeviceHash || ''))
        ? String(input.signupDeviceHash).toLowerCase() : null,
      createdAt: new Date(now || Date.now()).toISOString()
    };
    db.users.push(user);
    if (marker) marker.usedAt = new Date(nowMs).toISOString();
    addNotification(db, user.id, 'BD INCOME',
      'স্বাগতম! 🎉 Telegram join করে bonus নিন, কাজ করুন এবং ইনকাম শুরু করুন', 'system', now);

    // Bonus is PENDING until the new user joins Telegram and earns once.
    var referralBonus = 0;
    if (referrer) {
      referralBonus = referralBonusFor(db, now);
      db.referrals.push({
        id: uid('ref'), referrerId: referrer.id, referredId: user.id,
        referredName: name, amount: referralBonus, status: 'pending',
        paidAt: null,
        sameNetwork: !!(user.signupIpHash && referrer.signupIpHash &&
          referrer.signupIpHash === user.signupIpHash),
        sameDevice: !!(user.signupDeviceHash && referrer.signupDeviceHash &&
          referrer.signupDeviceHash === user.signupDeviceHash),
        clawbackAt: null, clawbackAmount: 0,
        createdAt: new Date(now || Date.now()).toISOString()
      });
    }
    return ok({ user: user, referralBonus: referralBonus, referralPending: referralBonus > 0 });
  }

  function loginUser(db, input) {
    input = input || {};
    var idf = String(input.emailOrPhone || '').trim().toLowerCase();
    var user = db.users.find(function (u) { return u.email === idf || u.phone === idf; });
    if (!user || user.passHash !== input.passHash) return fail('Incorrect email/number or password. Please try again.');
    if (user.banned) return fail('Your account has been banned. Please contact support.');
    return ok({ user: user });
  }

  // v35: joining Telegram grants a one-time random bonus
  // (settings telegramBonusMin..telegramBonusMax, default 7-10
  // TK, whole taka). Only a first join after this update counts;
  // users who joined earlier are marked granted (0) in migrateDb.
  function maybeTelegramBonus(db, user, now, rand) {
    if (!user || !user.telegramJoined || user.telegramBonusGrantedAt) {
      return 0;
    }
    var lo = Math.max(0, Math.floor(Number(
      db.settings.telegramBonusMin == null ? 7
        : db.settings.telegramBonusMin)) || 0);
    var hi = Math.max(lo, Math.floor(Number(
      db.settings.telegramBonusMax == null ? 10
        : db.settings.telegramBonusMax)) || lo);
    var r = typeof rand === 'function' ? rand() : Math.random();
    var amount = lo + Math.floor(Math.min(0.999999, Math.max(0, r)) *
      (hi - lo + 1));
    user.telegramBonusGrantedAt =
      new Date(now || Date.now()).toISOString();
    user.telegramBonusAmount = amount;
    if (amount > 0) {
      addLedger(db, user, 'telegram', amount,
        'Telegram join bonus', now);
      addNotification(db, user.id, 'Telegram join bonus',
        'You received ' + amount + ' TK for joining our Telegram channel.',
        'telegram', now);
    }
    return amount;
  }
  function confirmTelegram(db, userId, now, rand) {
    var user = findUser(db, userId);
    if (!user) return fail('User not found.');
    var wasJoined = user.telegramJoined;
    user.telegramJoined = true;
    if (!wasJoined || !user.telegramJoinedAt) {
      user.telegramJoinedAt = new Date(now || Date.now()).toISOString();
    }
    var bonus = wasJoined ? 0 : maybeTelegramBonus(db, user, now, rand);
    maybePayReferral(db, user, now);
    maybeWelcome(db, user, now);
    return ok({ user: user, telegramBonus: bonus });
  }

  function verifyTelegramBot(db, code, now) {
    var clean = String(code || '').trim().toUpperCase();
    var user = db.users.find(function (u) { return u.telegramVerifyCode === clean; });
    if (!user) return fail('The verification code is not valid.');
    var wasJoined = user.telegramJoined;
    user.telegramJoined = true;
    user.telegramJoinedAt = user.telegramJoinedAt || new Date(now || Date.now()).toISOString();
    var bonus = wasJoined ? 0 : maybeTelegramBonus(db, user, now);
    if (!wasJoined) {
      addNotification(db, user.id, 'Telegram verification complete',
        'Your Telegram join has been verified. You can start earning now.', 'telegram', now);
    }
    maybePayReferral(db, user, now);
    maybeWelcome(db, user, now);
    return ok({ user: user, alreadyJoined: wasJoined, telegramBonus: bonus });
  }

  // v59: everyone can earn from tasks free, plan or no plan.
  // v69: withdrawing (referral money included, minimum
  // 200 TK) needs an active package/plan, exact plan amount.
  // The old requirePlanAfterFirstWithdraw key is kept for
  // compatibility and no longer locks earning.
  function hasPaidWithdraw(db, userId) {
    return (db.withdraws || []).some(function (w) {
      return w.userId === userId && w.status === 'paid';
    });
  }
  function planRequiredLock(db, userId, now) {
    return false; // v59: free earning, no plan lock
  }
  var PLAN_LOCK_ERROR = PACKAGE_REQUIRED_ERROR;

  function guardEarn(db, userId, now) {
    var user = findUser(db, userId);
    if (!user) return { error: 'User not found.' };
    if (user.banned) return { error: 'Your account has been banned.' };
    if (!user.telegramJoined) return { error: 'Join the Telegram channel first, then you can start earning.' };
    var cap = effectiveEarningCap(db, userId, now);
    if (cap > 0 && earnedToday(db, userId, now) >= cap) {
      return { error: 'Please try again tomorrow.' };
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

  // Lifetime correct answers decide the tier: 0-19 easy,
  // 20-49 medium, 50+ hard.
  function quizCorrectTotal(db, userId) {
    if (!userId) return 0;
    return db.claims.filter(function (c) {
      return c.userId === userId && c.kind === 'quiz' && c.correct;
    }).length;
  }
  function quizTierFor(correctTotal) {
    var n = Math.max(0, Math.floor(Number(correctTotal)) || 0);
    return n >= 50 ? 'hard' : n >= 20 ? 'medium' : 'easy';
  }
  function quizRewardFor(db, difficulty) {
    var defaults = { easy: 1, medium: 2, hard: 3 };
    var key = difficulty === 'medium' ? 'quizRewardMedium'
      : difficulty === 'hard' ? 'quizRewardHard' : 'quizReward';
    var v = db && db.settings ? Number(db.settings[key]) : NaN;
    if (isNaN(v)) v = defaults[QUIZ_DIFFICULTIES.indexOf(difficulty) !== -1 ? difficulty : 'easy'];
    return Math.max(0, round2(v));
  }
  var QUIZ_DAILY_KEYS = { free: 'quizDailyFree', plus: 'quizDailyPlus',
    pro: 'quizDailyPro', premium: 'quizDailyPremium', ultra: 'quizDailyUltra',
    proultra: 'quizDailyProUltra', proultraxd: 'quizDailyProUltraXd' };
  var QUIZ_DAILY_DEFAULTS = { free: 10, plus: 15, pro: 20, premium: 25,
    ultra: 30, proultra: 35, proultraxd: 40 };
  // v76: quizzes are Unlimited for everyone (free and plan).
  // No daily quiz count limit; the plan-wise daily earning cap
  // still bounds earnings. null = unlimited.
  function quizDailyLimitForUser(db, userId, now) { return null; }
  // State for the quiz screen: tier, lifetime correct count, next
  // tier threshold, today's plan limit/remaining, and the questions
  // to offer (active, not answered today, current tier first; other
  // tiers only as fallback when the current tier is exhausted today,
  // nearest tier first). Answers are never exposed here.
  function quizState(db, userId, now) {
    var total = quizCorrectTotal(db, userId);
    var tier = quizTierFor(total);
    var answeredToday = userId ? claimsToday(db, userId, 'quiz', now) : [];
    var answeredIds = {};
    answeredToday.forEach(function (c) { answeredIds[c.refId] = true; });
    var pool = db.quizQuestions.filter(function (q) {
      return q.active && !answeredIds[q.id];
    });
    // v76: bank exhausted today -> questions repeat.
    if (!pool.length) pool = db.quizQuestions.filter(function (q) { return q.active; });
    var inTier = pool.filter(function (q) { return quizDifficulty(q) === tier; });
    var offered = inTier;
    if (!offered.length) {
      // Fallback: nearest other tier that still has questions today
      // (lower tier first on a tie), never every tier at once.
      var tierIdx = QUIZ_DIFFICULTIES.indexOf(tier);
      var order = QUIZ_DIFFICULTIES.slice().sort(function (a, b) {
        return Math.abs(QUIZ_DIFFICULTIES.indexOf(a) - tierIdx) -
          Math.abs(QUIZ_DIFFICULTIES.indexOf(b) - tierIdx) ||
          QUIZ_DIFFICULTIES.indexOf(a) - QUIZ_DIFFICULTIES.indexOf(b);
      });
      for (var i = 0; i < order.length && !offered.length; i++) {
        offered = pool.filter(function (q) {
          return quizDifficulty(q) === order[i];
        });
      }
    }
    return {
      quizTier: tier,
      quizCorrectTotal: total,
      quizNextTierAt: tier === 'easy' ? 20 : tier === 'medium' ? 50 : null,
      quizTierReward: quizRewardFor(db, tier),
      quizDailyLimitForUser: null,
      quizLeftToday: null,
      quizUnlimited: true,
      quizDoneToday: answeredToday.length,
      quizQuestions: offered.map(function (q) {
        return { id: q.id, question: q.question, options: q.options.slice(),
          difficulty: quizDifficulty(q) };
      })
    };
  }

  var QUIZ_ANSWER_COOLDOWN_MS = 3000;
  function answerQuiz(db, userId, questionId, optionIndex, now) {
    // v78 anti-bot: minimum 3 seconds between quiz answers.
    // Unlimited quizzes (v76); cap still applies.
    var g = guardEarn(db, userId, now); if (g.error) return fail(g.error);
    var nowMs = now || Date.now();
    var lastQuizAt = 0;
    db.claims.forEach(function (c) {
      if (c.userId === userId && c.kind === 'quiz') {
        var t = new Date(c.createdAt).getTime();
        if (t > lastQuizAt) lastQuizAt = t;
      }
    });
    if (lastQuizAt && nowMs - lastQuizAt < QUIZ_ANSWER_COOLDOWN_MS) {
      return fail('Please wait a moment, then try again.');
    }

    var q = db.quizQuestions.find(function (x) { return x.id === questionId && x.active; });
    if (!q) return fail('Question not found.');
    var today = claimsToday(db, userId, 'quiz', now);
    // v76: unlimited quizzes. Same question once until the whole
    // bank is answered today, then questions repeat. No daily
    // count limit and no wrong-answer lock; daily earning cap
    // below still applies.
    var activeCount = db.quizQuestions.filter(function (q) { return q.active; }).length;
    var distinctToday = {};
    today.forEach(function (c) { distinctToday[c.refId] = true; });
    if (distinctToday[questionId] &&
        Object.keys(distinctToday).length < activeCount) {
      return fail('You have already answered this question today.');
    }
    var correct = Number(optionIndex) === q.answer;
    var difficulty = quizDifficulty(q);
    var reward = correct ? quizRewardFor(db, difficulty) : 0;
    var capErr = capError(db, userId, reward, now); if (capErr) return fail(capErr);
    addClaim(db, userId, 'quiz', questionId, reward, now, { correct: correct });
    var quizEntry = reward > 0
      ? addLedger(db, g.user, 'quiz', reward, 'Quiz — correct answer', now) : null;
    maybePayReferral(db, g.user, now);
    maybeWelcome(db, g.user, now); maybeBirthday(db, g.user, now);
    var st = quizState(db, userId, now);
    // v78: never return the correct option (answer leak).
    return ok({ correct: correct, reward: reward,
      doubleToken: quizEntry ? quizEntry.id : null,
      balance: g.user.balance, difficulty: difficulty,
      quizTier: st.quizTier, quizCorrectTotal: st.quizCorrectTotal,
      quizNextTierAt: st.quizNextTierAt,
      quizDailyLimitForUser: st.quizDailyLimitForUser,
      quizLeftToday: st.quizLeftToday });
  }

  var TASK_LISTS = { ad: 'adTasks', youtube: 'ytTasks', social: 'socialTasks', video: 'videoTasks', visit: 'visitTasks', search: 'searchTasks' };
  var TASK_LABELS = { ad: 'Watch ad — ', youtube: 'YouTube task — ', social: 'Social task — ', video: 'Watch video — ', visit: 'Website visit — ', search: 'Search task — ' };

  function canStartTimedTask(db, userId, kind, taskId, now) {
    var g = guardEarn(db, userId, now); if (g.error) return fail(g.error);
    var list = db[TASK_LISTS[kind]] || [];
    var task = list.find(function (t) { return t.id === taskId && t.active; });
    if (!task) return fail('Task not found or inactive.');
    var today = claimsToday(db, userId, kind, now);
    var todayThis = today.filter(function (c) { return c.refId === taskId; });
    if (kind === 'ad') {
      if (todayThis.length) return fail('You have already claimed the reward for this ad today.');
      if (today.length >= adDailyLimitFor(db, g.user, now)) return fail('You have reached today\'s ad watching limit.');
    } else if (kind === 'youtube') {
      if (db.claims.some(function (c) { return c.userId === userId && c.kind === 'youtube' && c.refId === taskId; })) {
        return fail('You have already claimed the reward for this channel.');
      }
    } else if (kind === 'social') {
      if (task.repeatMode === 'once') {
        if (db.claims.some(function (c) { return c.userId === userId && c.kind === 'social' && c.refId === taskId; })) {
          return fail('You have already claimed the reward for this task.');
        }
      } else if (todayThis.length >= effectiveDailyLimit(db, g.user, 1, now)) return fail('You have already claimed the reward for this task today.');
    } else if (kind === 'video' || kind === 'visit' || kind === 'search') {
      var limit = effectiveDailyLimit(db, g.user,
        Math.max(1, Math.floor(task.dailyLimit) || 1), now);
      if (todayThis.length >= limit) return fail('You have reached today\'s limit for this task.');
    }
    return ok({});
  }
  function claimTimedTask(db, userId, kind, taskId, startedAt, now) {
    var g = guardEarn(db, userId, now); if (g.error) return fail(g.error);
    var cdErr = cooldownError(db, userId, now); if (cdErr) return fail(cdErr);

    var list = db[TASK_LISTS[kind]] || [];
    var task = list.find(function (t) { return t.id === taskId && t.active; });
    if (!task) return fail('Task not found or inactive.');
    var elapsed = (new Date(now || Date.now()).getTime() - new Date(startedAt).getTime()) / 1000;
    if (!startedAt || isNaN(elapsed) || elapsed < task.seconds) {
      return fail('Wait for the full time first, then claim.');
    }
    var today = claimsToday(db, userId, kind, now);
    var todayThis = today.filter(function (c) { return c.refId === taskId; });
    if (kind === 'ad') {
      if (todayThis.length) return fail('You have already claimed the reward for this ad today.');
      if (today.length >= adDailyLimitFor(db, g.user, now)) return fail('You have reached today\'s ad watching limit.');
    } else if (kind === 'youtube') {
      if (db.claims.some(function (c) { return c.userId === userId && c.kind === 'youtube' && c.refId === taskId; })) {
        return fail('You have already claimed the reward for this channel.');
      }
    } else if (kind === 'social') {
      if (task.repeatMode === 'once') {
        if (db.claims.some(function (c) { return c.userId === userId && c.kind === 'social' && c.refId === taskId; })) {
          return fail('You have already claimed the reward for this task.');
        }
      } else if (todayThis.length >= effectiveDailyLimit(db, g.user, 1, now)) return fail('You have already claimed the reward for this task today.');
    } else if (kind === 'video' || kind === 'visit' || kind === 'search') {
      var limit = effectiveDailyLimit(db, g.user,
        Math.max(1, Math.floor(task.dailyLimit) || 1), now);
      if (todayThis.length >= limit) {
        return fail(kind === 'visit'
          ? 'You have reached today\'s limit for this website.'
          : kind === 'search'
            ? 'You have reached today\'s limit for this search task.'
            : 'You have reached today\'s limit for this video.');
      }
    }
    var reward = round2(task.reward);
    if (!(reward > 0)) return fail('The task reward is not valid.');
    var capErr = capError(db, userId, reward, now); if (capErr) return fail(capErr);
    addClaim(db, userId, kind, taskId, reward, now);
    addLedger(db, g.user, kind, reward, TASK_LABELS[kind] + task.title, now);
    maybePayReferral(db, g.user, now);
    return ok({ reward: reward, balance: g.user.balance });
  }


  var AD_WATCH_SECONDS = 30;
  function adRewardRange(db, user, now) {
    var lo = round2(db.settings.adRewardMin == null ? 1 : db.settings.adRewardMin);
    var hi = round2(db.settings.adRewardMax == null ? 2 : db.settings.adRewardMax);
    if (!(lo > 0)) lo = 1;
    if (!(hi >= lo)) hi = lo;
    // v77: double ads income (2-4) only for plans bought from
    // v77 on; existing holders stay 1-2 until they buy again.
    // Free/expired always 1-2.
    if (user && user.doubleAdsEligible && activePlan(db, user, now)) {
      lo = round2(lo * 2); hi = round2(hi * 2);
    }
    return { min: lo, max: hi };
  }
  function adDailyLimitFor(db, user, now) {
    // v66: exact hidden cap for everyone, plan does not raise it.
    var base = db.settings.adDailyLimit == null ? 60 : db.settings.adDailyLimit;
    return Math.max(0, Math.floor(base) || 0);
  }
  // v78: one active ad session per user across Watch Ads and
  // double-reward ads, so sessions cannot run in parallel.
  function liveAdRewardSession(db, userId, now) {
    if (!Array.isArray(db.adRewardSessions)) return null;
    var nowMs = now || Date.now();
    return db.adRewardSessions.find(function (x) {
      return x.userId === userId && !x.claimed &&
        nowMs - new Date(x.startedAt).getTime() <= 600000;
    }) || null;
  }
  function liveDoubleAdSession(db, userId, now) {
    if (!Array.isArray(db.doubleAdSessions)) return null;
    var nowMs = now || Date.now();
    return db.doubleAdSessions.find(function (x) {
      return x.userId === userId && !x.completedAt &&
        nowMs - new Date(x.startedAt).getTime() <= 600000;
    }) || null;
  }
  function startAdReward(db, userId, now) {
    var g = guardEarn(db, userId, now); if (g.error) return fail(g.error);
    var today = claimsToday(db, userId, 'ad', now);
    var limit = adDailyLimitFor(db, g.user, now);
    if (today.length >= limit) {
      return fail('Please try again tomorrow.');
    }
    if (!Array.isArray(db.adRewardSessions)) db.adRewardSessions = [];
    // v78/v81: only ONE active ad session per user. Starting
    // again returns the live session as-is (retry/second tab
    // safe, v64 bug stays fixed) instead of opening a parallel
    // one. v81: starting Watch Ads abandons any unclaimed
    // double-reward ad session instead of blocking the user
    // (screenshot: quiz double stuck behind a Watch Ads
    // session and vice versa). Abandoned sessions are removed
    // so they can never be claimed later.
    if (Array.isArray(db.doubleAdSessions)) {
      db.doubleAdSessions = db.doubleAdSessions.filter(function (x) {
        return !(x.userId === userId && !x.completedAt);
      });
    }
    db.adRewardSessions.forEach(function (x) {
      if (x.userId === userId && !x.claimed &&
          (new Date(now || Date.now()).getTime() -
           new Date(x.startedAt).getTime()) > 600000) x.claimed = true;
    });
    var range = adRewardRange(db, g.user, now);
    var live = liveAdRewardSession(db, userId, now);
    if (live) {
      var liveElapsed = Math.floor(((now || Date.now()) -
        new Date(live.startedAt).getTime()) / 1000);
      return ok({ sessionId: live.id,
        seconds: Math.max(0, AD_WATCH_SECONDS - liveElapsed),
        rewardMin: range.min, rewardMax: range.max,
        leftToday: Math.max(0, limit - today.length) });
    }
    var session = { id: uid('ad'), userId: userId,
      startedAt: new Date(now || Date.now()).toISOString(), claimed: false };
    db.adRewardSessions.push(session);
    return ok({ sessionId: session.id, seconds: AD_WATCH_SECONDS,
      rewardMin: range.min, rewardMax: range.max,
      leftToday: Math.max(0, limit - today.length) });
  }
  function claimAdReward(db, userId, sessionId, randValue, now) {
    var g = guardEarn(db, userId, now); if (g.error) return fail(g.error);
    if (!Array.isArray(db.adRewardSessions)) db.adRewardSessions = [];
    var session = db.adRewardSessions.find(function (x) {
      return x.id === sessionId && x.userId === userId;
    });
    if (!session) return fail('Ad session not found. Please start again.');
    // v64 idempotent claim: already paid -> return the same
    // reward, never pay twice and never "not found".
    var paid = db.claims.find(function (c) {
      return c.userId === userId && c.kind === 'ad' && c.refId === session.id;
    });
    if (paid) return ok({ reward: paid.amount, balance: g.user.balance,
      alreadyClaimed: true,
      leftToday: Math.max(0, adDailyLimitFor(db, g.user, now) -
        claimsToday(db, userId, 'ad', now).length) });
    var cdErr = cooldownError(db, userId, now); if (cdErr) return fail(cdErr);
    var elapsed = (new Date(now || Date.now()).getTime() -
      new Date(session.startedAt).getTime()) / 1000;
    if (isNaN(elapsed) || elapsed < AD_WATCH_SECONDS) {
      return fail('Watch the ad for the full time first, then claim.');
    }
    if (elapsed > 600) return fail('Ad session expired. Please start again.');
    var today = claimsToday(db, userId, 'ad', now);
    var limit = adDailyLimitFor(db, g.user, now);
    if (today.length >= limit) {
      return fail('Please try again tomorrow.');
    }
    var range = adRewardRange(db, g.user, now);
    var r = (typeof randValue === 'number' && randValue >= 0 && randValue <= 1)
      ? randValue : Math.random();
    var reward = round2(range.min + r * (range.max - range.min));
    if (reward < range.min) reward = range.min;
    if (reward > range.max) reward = range.max;
    var capErr = capError(db, userId, reward, now); if (capErr) return fail(capErr);
    session.claimed = true;
    addClaim(db, userId, 'ad', session.id, reward, now);
    addLedger(db, g.user, 'ad', reward, 'Watch ad reward', now);
    maybePayReferral(db, g.user, now);
    return ok({ reward: reward, balance: g.user.balance,
      leftToday: Math.max(0, limit - today.length - 1) });
  }

  /* ---------- v67 double reward by watching 2 ads ----------
     After a check-in / spin / mystery / quiz reward the user
     may watch 2 ads (15s each, sequential server sessions)
     to receive the same amount again. The token is the
     original ledger entry id; with no token the latest
     eligible entry (10 minutes, not yet doubled) is used,
     which is how Supabase mode starts (its reward RPCs do
     not return the ledger id). One double per reward,
     idempotent final claim. */
  var DOUBLE_TYPES = { checkin: 1, spin: 1, mystery: 1, quiz: 1 };
  var DOUBLE_AD_SECONDS = 15;
  function doubleEntry(db, userId, token, now) {
    var nowMs = now || Date.now();
    var doubled = {};
    db.claims.forEach(function (c) {
      if (c.userId === userId && c.kind === 'double') doubled[c.refId] = c;
    });
    if (token) {
      var e = db.ledger.find(function (l) {
        return l.id === token && l.userId === userId;
      });
      if (!e || !DOUBLE_TYPES[e.type] || !(e.amount > 0)) return null;
      return { entry: e, paid: doubled[e.id] || null };
    }
    var best = null;
    db.ledger.forEach(function (l) {
      if (l.userId !== userId || !DOUBLE_TYPES[l.type] ||
          !(l.amount > 0) || doubled[l.id]) return;
      var t = new Date(l.createdAt).getTime();
      if (nowMs - t > 600000) return;
      if (!best || t >= new Date(best.createdAt).getTime()) best = l;
    });
    return best ? { entry: best, paid: null } : null;
  }
  function doubleReward(db, userId, token, sessionId, now) {
    var g = guardEarn(db, userId, now); if (g.error) return fail(g.error);
    if (!Array.isArray(db.doubleAdSessions)) db.doubleAdSessions = [];
    var nowMs = now || Date.now();
    var found = doubleEntry(db, userId, token, now);
    if (!found) return fail('This reward can no longer be doubled.');
    var entry = found.entry;
    if (found.paid) {
      return ok({ reward: found.paid.amount, balance: g.user.balance,
        doubled: true, alreadyClaimed: true, doubleToken: entry.id });
    }
    if (nowMs - new Date(entry.createdAt).getTime() > 600000) {
      return fail('This reward can no longer be doubled.');
    }
    var sessions = db.doubleAdSessions.filter(function (x) {
      return x.userId === userId && x.token === entry.id;
    });
    var completed = sessions.filter(function (x) { return x.completedAt; });
    if (!sessionId) {
      // v78/v81: one active ad session across both ad kinds.
      // v81: starting a double ad abandons any unclaimed Watch
      // Ads session and any live double ad for another reward
      // instead of blocking (user never stuck). Removed
      // sessions can never be claimed later; completed double
      // steps for this reward are kept.
      if (Array.isArray(db.adRewardSessions)) {
        db.adRewardSessions = db.adRewardSessions.filter(function (x) {
          return !(x.userId === userId && !x.claimed);
        });
      }
      db.doubleAdSessions = db.doubleAdSessions.filter(function (x) {
        return !(x.userId === userId && !x.completedAt &&
          x.token !== entry.id);
      });
      // Start the next ad. A live uncompleted session is
      // returned as-is, so the 2 ads cannot run in parallel.
      var live = sessions.find(function (x) {
        return !x.completedAt &&
          nowMs - new Date(x.startedAt).getTime() <= 600000;
      });
      if (live) {
        return ok({ sessionId: live.id, seconds: DOUBLE_AD_SECONDS,
          step: completed.length + 1, amount: entry.amount,
          source: entry.type, doubleToken: entry.id });
      }
      if (completed.length >= 2) {
        return fail('Please claim your double reward.');
      }
      var session = { id: uid('dbl'), userId: userId, token: entry.id,
        startedAt: new Date(nowMs).toISOString(), completedAt: null };
      db.doubleAdSessions.push(session);
      return ok({ sessionId: session.id, seconds: DOUBLE_AD_SECONDS,
        step: completed.length + 1, amount: entry.amount,
        source: entry.type, doubleToken: entry.id });
    }
    var sess = sessions.find(function (x) { return x.id === sessionId; });
    if (!sess) return fail('Ad session not found. Please start again.');
    if (!sess.completedAt) {
      var elapsed = (nowMs - new Date(sess.startedAt).getTime()) / 1000;
      if (isNaN(elapsed) || elapsed < DOUBLE_AD_SECONDS) {
        return fail('Watch the ad for the full time first, then continue.');
      }
      if (elapsed > 600) return fail('Ad session expired. Please start again.');
      sess.completedAt = new Date(nowMs).toISOString();
      completed = sessions.filter(function (x) { return x.completedAt; });
    }
    if (completed.length < 2) {
      return ok({ needMore: true, step: completed.length,
        amount: entry.amount, source: entry.type,
        doubleToken: entry.id });
    }
    var capErr = capError(db, userId, entry.amount, now);
    if (capErr) return fail(capErr);
    addClaim(db, userId, 'double', entry.id, entry.amount, now);
    addLedger(db, g.user, 'double', entry.amount,
      'Double reward — ' + entry.type, now, { doubleOf: entry.id });
    maybePayReferral(db, g.user, now);
    return ok({ reward: entry.amount, balance: g.user.balance,
      doubled: true, doubleToken: entry.id });
  }

  function spin(db, userId, randValue, now) {
    var g = guardEarn(db, userId, now); if (g.error) return fail(g.error);
    var cdErr = cooldownError(db, userId, now); if (cdErr) return fail(cdErr);

    var today = claimsToday(db, userId, 'spin', now);
    var spinLimit = effectiveDailyLimit(db, g.user, db.settings.spinDailyLimit, now);
    if (today.length >= spinLimit) return fail('You have reached today\'s spin limit. Please try again tomorrow.');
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
    var spinEntry = addLedger(db, g.user, 'spin', prize, 'Spin reward', now); // prize is always >= 1
    maybePayReferral(db, g.user, now);
    maybeWelcome(db, g.user, now); maybeBirthday(db, g.user, now);
    return ok({ prize: prize, segmentIndex: idx, balance: g.user.balance, doubleToken: spinEntry.id, spinsLeft: spinLimit - today.length - 1 });
  }

  function dhakaDateOffset(now, days) {
    var d = now ? new Date(now) : new Date();
    return dhakaDate(new Date(d.getTime() + days * 86400000));
  }

  function checkin(db, userId, now) {
    var g = guardEarn(db, userId, now); if (g.error) return fail(g.error);
    var today = dhakaDate(now);
    if (g.user.lastCheckinDate === today) return fail('You have already checked in today. Come back tomorrow.');
    var yesterday = dhakaDateOffset(now, -1);
    var newStreak = g.user.lastCheckinDate === yesterday
      ? (g.user.checkinStreak || 0) + 1 : 1;
    var reward = round2(db.settings.checkinReward);
    var streakBonus = newStreak % 7 === 0
      ? round2(db.settings.checkinStreakBonus) : 0;
    var total = round2(reward + streakBonus);
    var capErr = capError(db, userId, total, now); if (capErr) return fail(capErr);
    g.user.checkinStreak = newStreak;
    g.user.lastCheckinDate = today;
    addClaim(db, userId, 'checkin', null, total, now);
    var checkinEntry = total > 0 ? addLedger(db, g.user, 'checkin', total,
      'Daily check-in (' + g.user.checkinStreak + '-day streak)' + (streakBonus ? ' + 7-day bonus' : ''), now) : null;
    maybePayReferral(db, g.user, now);
    maybeWelcome(db, g.user, now); maybeBirthday(db, g.user, now);
    return ok({ reward: total, streak: g.user.checkinStreak, streakBonus: streakBonus, balance: g.user.balance, doubleToken: checkinEntry ? checkinEntry.id : null });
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
    if (m.claimedToday) return fail('You have already claimed today\'s mission bonus.');
    if (!m.complete) return fail('The mission is not complete yet. Complete the check-in, quiz and spin targets.');
    var reward = round2(db.settings.missionBonus);
    var capErr = capError(db, userId, reward, now); if (capErr) return fail(capErr);
    addClaim(db, userId, 'mission', null, reward, now);
    if (reward > 0) addLedger(db, g.user, 'mission', reward, 'Daily mission bonus', now);
    return ok({ reward: reward, balance: g.user.balance });
  }

  function scratch(db, userId, randValue, now) {
    var g = guardEarn(db, userId, now); if (g.error) return fail(g.error);
    var cdErr = cooldownError(db, userId, now); if (cdErr) return fail(cdErr);

    var today = claimsToday(db, userId, 'scratch', now);
    var scratchLimit = effectiveDailyLimit(db, g.user, db.settings.scratchDailyLimit, now);
    if (today.length >= scratchLimit) return fail('You have used today\'s scratch cards. Come back tomorrow.');
    var totalWeight = SCRATCH_PRIZES.reduce(function (s, x) { return s + x.weight; }, 0);
    var r = (typeof randValue === 'number' ? randValue : Math.random()) * totalWeight;
    var prize = 0;
    for (var i = 0; i < SCRATCH_PRIZES.length; i++) {
      if (r < SCRATCH_PRIZES[i].weight) { prize = SCRATCH_PRIZES[i].prize; break; }
      r -= SCRATCH_PRIZES[i].weight;
    }
    var capErr = capError(db, userId, prize, now); if (capErr) return fail(capErr);
    addClaim(db, userId, 'scratch', null, prize, now);
    if (prize > 0) addLedger(db, g.user, 'scratch', prize, 'Scratch card reward', now);
    maybePayReferral(db, g.user, now);
    maybeWelcome(db, g.user, now); maybeBirthday(db, g.user, now);
    return ok({ prize: prize, balance: g.user.balance, left: scratchLimit - today.length - 1 });
  }

  var PROMO_MAX_WRONG = 5;
  var PROMO_WRONG_WINDOW_MS = 600000; // 10 minutes
  function redeemPromo(db, userId, code, now) {
    var clean = String(code || '').trim().toUpperCase();
    if (!clean) return fail('Enter a promo code.');
    // v82: NEWYEAR2027 gift is exempt from the daily earning
    // cap (100-600 TK would pass the Free 50 TK cap and
    // nobody could redeem), so the cap guard is skipped for
    // it on the offer day only. Banned / Telegram gates and
    // the v78 anti-guess lock still apply.
    var isNewYear = clean === NEW_YEAR_PROMO_CODE &&
      newYearOfferActive(now);
    var user = findUser(db, userId);
    if (!user) return fail('User not found.');
    if (user.banned) return fail('Your account has been banned.');
    if (!user.telegramJoined) {
      return fail('Join the Telegram channel first, then you can start earning.');
    }
    if (!isNewYear) {
      var cap = effectiveEarningCap(db, userId, now);
      if (cap > 0 && earnedToday(db, userId, now) >= cap) {
        return fail('Please try again tomorrow.');
      }
    }
    var g = { user: user };
    // v78 anti-guess: 5 wrong codes in 10 minutes locks promo
    // redeeming until the window passes.
    if (!Array.isArray(db.promoAttempts)) db.promoAttempts = [];
    var nowMs = now || Date.now();
    db.promoAttempts = db.promoAttempts.filter(function (a) {
      return nowMs - new Date(a.createdAt).getTime() < PROMO_WRONG_WINDOW_MS;
    });
    var wrongRecent = db.promoAttempts.filter(function (a) {
      return a.userId === userId;
    }).length;
    if (wrongRecent >= PROMO_MAX_WRONG) {
      return fail('Too many wrong promo codes. Please try again later.');
    }
    if (clean === NEW_YEAR_PROMO_CODE) ensureNewYearPromo(db);
    var promo = db.promoCodes.find(function (p) { return p.code === clean; });
    if (!promo || !promo.active) {
      db.promoAttempts.push({ id: uid('promoatt'), userId: userId,
        createdAt: new Date(nowMs).toISOString() });
      return fail('The promo code is not valid or is inactive.');
    }
    if (clean === NEW_YEAR_PROMO_CODE && !newYearOfferActive(now)) {
      return fail(NEW_YEAR_PROMO_FINISHED);
    }
    if (promo.expiresAt && promo.expiresAt < dhakaDate(now)) return fail('This promo code has expired.');
    if (db.promoRedemptions.some(function (r) { return r.promoId === promo.id && r.userId === userId; })) {
      return fail('You have already used this promo code.');
    }
    if (promo.maxUses > 0 && promo.usedCount >= promo.maxUses) {
      return fail(clean === NEW_YEAR_PROMO_CODE
        ? NEW_YEAR_PROMO_FINISHED
        : 'This promo code has reached its usage limit.');
    }
    // v82: random whole-taka gift 100-600, once per account,
    // first 50 accounts only (usedCount checked above).
    var amount = isNewYear
      ? 100 + Math.floor(Math.random() * 501)
      : round2(promo.amount);
    if (!isNewYear) {
      var capErr = capError(db, userId, amount, now);
      if (capErr) return fail(capErr);
    }
    promo.usedCount = (promo.usedCount || 0) + 1;
    db.promoRedemptions.push({
      id: uid('promo'), promoId: promo.id, userId: userId, amount: amount,
      createdAt: new Date(now || Date.now()).toISOString()
    });
    addLedger(db, g.user, isNewYear ? 'newyear' : 'promo', amount,
      'Promo code — ' + clean, now);
    db.promoAttempts = db.promoAttempts.filter(function (a) {
      return a.userId !== userId;
    });
    return ok({ amount: amount, balance: g.user.balance });
  }
  function submitProof(db, userId, input, now) {
    var g = guardEarn(db, userId, now); if (g.error) return fail(g.error);
    input = input || {};
    var task = db.proofTasks.find(function (t) { return t.id === input.taskId && t.active; });
    if (!task) return fail('Task not found or inactive.');
    var text = String(input.proofText || '').trim().slice(0, 2000);
    var url = String(input.proofUrl || '').trim();
    var image = typeof input.proofImage === 'string' &&
      /^data:image\/(png|jpe?g|gif|webp);base64,[A-Za-z0-9+/=]+$/.test(input.proofImage)
      ? input.proofImage : '';
    if (image.length > 1500000) return fail('The screenshot is too large. Use a smaller image or provide a link.');
    if (!text && !url && !image) return fail('Write proof, provide a link, or add a screenshot.');
    if (url && !validUrl(url)) return fail('Enter a valid proof link (starting with https://).');
    if (db.proofSubmissions.some(function (s) {
      return s.taskId === task.id && s.userId === userId && s.status === 'pending';
    })) return fail('Proof for this task is waiting for review.');
    if (db.proofSubmissions.some(function (s) {
      return s.taskId === task.id && s.userId === userId && s.status === 'approved';
    })) return fail('You have already received the reward for this task.');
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
    if (!sub) return fail('Proof submission not found.');
    if (sub.status !== 'pending') return fail('This proof has already been reviewed.');
    var task = db.proofTasks.find(function (t) { return t.id === sub.taskId; });
    var user = findUser(db, sub.userId);
    if (approve && !task) {
      return fail('The proof task was deleted — reject this submission instead.');
    }
    if (approve && user && user.banned) {
      return fail('The user account is banned — it cannot be approved.');
    }
    if (approve && user && task) {
      var capErr = capError(db, user.id, round2(task.reward), now);
      if (capErr) return fail('The user has reached today\'s earning limit — approve it tomorrow.');
    }
    sub.status = approve ? 'approved' : 'rejected';
    sub.adminNote = String(note || '').slice(0, 500);
    sub.processedAt = new Date(now || Date.now()).toISOString();
    if (approve && user && task && round2(task.reward) > 0) {
      addLedger(db, user, 'proof', round2(task.reward), 'Proof task — ' + task.title, now);
    }
    if (user) {
      addNotification(db, user.id,
        approve ? 'Proof approved' : 'Proof rejected',
        approve
          ? ('The reward for “' + (task ? task.title : 'Proof task') + '” has been added to your balance.')
          : ('The proof for “' + (task ? task.title : 'Proof task') + '” was rejected.' +
             (sub.adminNote ? ' Reason: ' + sub.adminNote : '')),
        'proof', now);
    }
    return ok({ submission: sub });
  }

  function maskName(name) {
    var first = String(name || '').trim().split(/\s+/)[0] || 'User';
    return first + ' ***';
  }
  function weekStartDhaka(now) {
    // Monday of the current Dhaka week, as YYYY-MM-DD
    var today = dhakaDate(now);
    var d = new Date(today + 'T00:00:00Z');
    var dow = (d.getUTCDay() + 6) % 7; // Mon=0
    return new Date(d.getTime() - dow * 86400000).toISOString().slice(0, 10);
  }
  // Top Earners counts task/bonus earnings only: one-off welcome
  // and birthday bonuses and admin adjustments never rank a user.
  // (totalEarned is unchanged and still counts every credit type
  // in EARN_TYPES, welcome/birthday included.)
  var LEADERBOARD_EXCLUDED = { welcome: 1, birthday: 1, admin_adjust: 1 };
  function leaderboard(db, userId, now) {
    var start = weekStartDhaka(now);
    var earnMap = {}, refMap = {};
    db.ledger.forEach(function (l) {
      if (l.amount > 0 && EARN_TYPES[l.type] &&
          !LEADERBOARD_EXCLUDED[l.type] && dhakaDate(l.createdAt) >= start) {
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
        var row = { userId: id, name: maskName(u ? u.name : ''),
          plan: userPlanId(db, u, now) };
        row[key] = map[id];
        return row;
      }).sort(function (a, b) { return b[key] - a[key]; });
      var myRank = null;
      rows.forEach(function (r) {
        if (r.userId === userId) {
          myRank = 1 + rows.filter(function (x) {
            return x[key] > r[key];
          }).length;
        }
      });
      return {
        top: rows.slice(0, 10).map(function (r) {
          var out = { name: r.name, plan: r.plan }; out[key] = r[key]; return out;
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
  function contestStandings(db, weekStart, userId, now) {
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
      .filter(function (r) {
        var u = findUser(db, r.userId);
        return u && !u.banned;
      })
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
        return { rank: i + 1, name: maskName(u ? u.name : ''), points: r.points,
          plan: userPlanId(db, u, now) };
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
    var current = contestStandings(db, weekStart, userId, now);
    current.prizes = prizes;
    current.previousWeekStart = prevStart;
    current.previousWinners = prevAwards;
    current.previousAwarded = prevAwards.length > 0;
    return current;
  }
  function validWeekStart(target) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(target)) return false;
    var d = new Date(target + 'T00:00:00Z');
    if (isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== target) {
      return false;
    }
    return d.getUTCDay() === 1; // Monday
  }
  function awardContest(db, weekStart, now) {
    var currentWeek = weekStartDhaka(now);
    var target = weekStart || addDaysStr(currentWeek, -7);
    if (!validWeekStart(target)) return fail('The week date is not valid.');
    if (target >= currentWeek) return fail('Prizes can be awarded after the current week ends.');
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
      .filter(function (r) {
        var u = findUser(db, r.userId);
        return u && !u.banned;
      })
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
          'Weekly quiz contest — prize ' + (i + 1), now);
        addNotification(db, user.id, 'You won a quiz contest prize!',
          'Your position in the weekly quiz contest was ' + (i + 1) + '. ' +
          amount + ' TK has been added to your balance.', 'contest', now);
      }
    });
    return ok({ alreadyAwarded: false, awards: awards, weekStart: target });
  }

  /* ---------- support tickets ---------- */
  var TICKET_OPEN_LIMIT = 3;
  function createTicket(db, userId, input, now) {
    var user = findUser(db, userId);
    if (!user) return fail('User not found.');
    input = input || {};
    var subject = String(input.subject || '').trim();
    var message = String(input.message || '').trim();
    if (subject.length < 3 || subject.length > 120) {
      return fail('Write a subject between 3 and 120 characters.');
    }
    if (message.length < 5 || message.length > 1000) {
      return fail('Write a message between 5 and 1000 characters.');
    }
    var open = db.supportTickets.filter(function (t) {
      return t.userId === userId && t.status !== 'closed';
    }).length;
    if (open >= TICKET_OPEN_LIMIT) {
      return fail('You have ' + TICKET_OPEN_LIMIT + ' open tickets. You can open a new ticket once the previous ones are closed.');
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
    if (!ticket) return fail('Ticket not found.');
    if (ticket.status === 'closed') return fail('This ticket has been closed.');
    var text = String(reply || '').trim();
    if (text.length < 1 || text.length > 1000) return fail('Write a reply between 1 and 1000 characters.');
    ticket.adminReply = text;
    ticket.status = 'answered';
    ticket.repliedAt = new Date(now || Date.now()).toISOString();
    ticket.updatedAt = ticket.repliedAt;
    addNotification(db, ticket.userId, 'You have a reply to your support ticket',
      '“' + ticket.subject + '” — ' + text.slice(0, 200), 'support', now);
    return ok({ ticket: ticket });
  }
  function closeTicket(db, ticketId, now) {
    var ticket = db.supportTickets.find(function (t) { return t.id === ticketId; });
    if (!ticket) return fail('Ticket not found.');
    if (ticket.status === 'closed') return ok({ ticket: ticket, alreadyClosed: true });
    ticket.status = 'closed';
    ticket.closedAt = new Date(now || Date.now()).toISOString();
    ticket.updatedAt = ticket.closedAt;
    return ok({ ticket: ticket });
  }
  function closeOwnTicket(db, userId, ticketId, now) {
    var ticket = db.supportTickets.find(function (t) { return t.id === ticketId; });
    if (!ticket || ticket.userId !== userId) return fail('Ticket not found.');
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
    if (!validWeekStart(target)) return fail('The week date is not valid.');
    if (target >= currentWeek) return fail('The draw can be held after the current week ends.');
    var existing = db.luckyDraws.find(function (d) { return d.weekStart === target; });
    if (existing) return ok({ alreadyDrawn: true, draw: existing });
    var tickets = luckyDrawTickets(db, target);
    var ids = Object.keys(tickets).sort();
    var total = ids.reduce(function (s, id) { return s + tickets[id]; }, 0);
    if (!total) return fail('Nobody had any tickets that week — the draw cannot be held.');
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
      addLedger(db, winner, 'luckydraw', amount, 'Weekly lucky draw prize', now);
      addNotification(db, winner.id, 'You won the lucky draw!',
        'Congratulations! You won ' + amount +
        ' TK in the weekly lucky draw. The money has been added to your balance.', 'luckydraw', now);
    }
    return ok({ alreadyDrawn: false, draw: draw });
  }

  /* ---------- mystery box ---------- */
  function mysteryBox(db, userId, randValue, now) {
    var g = guardEarn(db, userId, now); if (g.error) return fail(g.error);
    var cdErr = cooldownError(db, userId, now); if (cdErr) return fail(cdErr);

    var limit = effectiveDailyLimit(db, g.user, db.settings.mysteryDailyLimit, now);
    var today = claimsToday(db, userId, 'mystery', now);
    if (today.length >= limit) return fail('You have used today\'s mystery box. Come back tomorrow.');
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
    var mysteryEntry = prize > 0 ? addLedger(db, g.user, 'mystery', prize, 'Mystery box reward', now) : null;
    maybePayReferral(db, g.user, now);
    return ok({ prize: prize, balance: g.user.balance, doubleToken: mysteryEntry ? mysteryEntry.id : null, left: limit - today.length - 1 });
  }

  /* ---------- math task ---------- */
  // The challenge (with its answer) stays in logic/server state; the
  // caller only receives the question. Wrong answer still consumes
  // one of the daily attempts. Challenges expire after 10 minutes and
  // starting a new one invalidates the previous unused challenge.
  function startMath(db, userId, now, rand) {
    var g = guardEarn(db, userId, now); if (g.error) return fail(g.error);
    var limit = effectiveDailyLimit(db, g.user, db.settings.mathDailyLimit, now);
    if (claimsToday(db, userId, 'math', now).length >= limit) {
      return fail('You have reached today\'s math task limit. Come back tomorrow.');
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
    // No cooldown: started-challenge answer (see COOLDOWN_KINDS).
    var g = guardEarn(db, userId, now); if (g.error) return fail(g.error);

    var challenge = db.mathChallenges.find(function (c) { return c.id === challengeId; });
    if (!challenge || challenge.userId !== userId || challenge.used) {
      return fail('This question is no longer valid. Get a new question.');
    }
    if ((now || Date.now()) - new Date(challenge.createdAt).getTime() > 10 * 60 * 1000) {
      challenge.used = true;
      return fail('This question has expired. Get a new question.');
    }
    var limit = effectiveDailyLimit(db, g.user, db.settings.mathDailyLimit, now);
    var today = claimsToday(db, userId, 'math', now);
    if (today.length >= limit) return fail('You have reached today\'s math task limit. Come back tomorrow.');
    var correct = Number(given) === challenge.answer;
    var reward = correct ? round2(db.settings.mathReward) : 0;
    var capErr = capError(db, userId, reward, now);
    if (capErr) return fail(capErr);
    challenge.used = true;
    addClaim(db, userId, 'math', null, reward, now, { correct: correct });
    if (reward > 0) addLedger(db, g.user, 'math', reward, 'Math task — correct answer', now);
    maybePayReferral(db, g.user, now);
    return ok({ correct: correct, reward: reward, correctAnswer: challenge.answer,
      balance: g.user.balance, left: limit - today.length - 1 });
  }

  /* ---------- hourly bonus ---------- */
  function hourlyState(db, userId, now) {
    var limit = effectiveDailyLimit(db, findUser(db, userId),
      db.settings.hourlyDailyLimit, now);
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
      return fail('You have reached today\'s hourly bonus limit. Come back tomorrow.');
    }
    if (!st.canClaim) {
      var mins = Math.ceil((new Date(st.nextAvailableAt).getTime() - (now || Date.now())) / 60000);
      return fail('Please wait ' + mins + ' more minutes for the next bonus.');
    }
    var reward = round2(db.settings.hourlyBonus);
    var capErr = capError(db, userId, reward, now); if (capErr) return fail(capErr);
    addClaim(db, userId, 'hourly', null, reward, now);
    if (reward > 0) addLedger(db, g.user, 'hourly', reward, 'Hourly bonus', now);
    maybePayReferral(db, g.user, now);
    return ok({ reward: reward, balance: g.user.balance,
      left: st.limit - st.claimedToday - 1 });
  }

  /* ---------- memory game ---------- */
  // A 5-digit sequence is shown briefly; the stored sequence is
  // checked logic/server-side. Wrong answer consumes an attempt.
  function startMemory(db, userId, now, rand) {
    var g = guardEarn(db, userId, now); if (g.error) return fail(g.error);
    var limit = effectiveDailyLimit(db, g.user, db.settings.memoryDailyLimit, now);
    if (claimsToday(db, userId, 'memory', now).length >= limit) {
      return fail('You have reached today\'s memory game limit. Come back tomorrow.');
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
    // No cooldown: started-challenge answer (see COOLDOWN_KINDS).
    var g = guardEarn(db, userId, now); if (g.error) return fail(g.error);

    var challenge = db.memoryChallenges.find(function (c) { return c.id === challengeId; });
    if (!challenge || challenge.userId !== userId || challenge.used) {
      return fail('This round is no longer valid. Start a new round.');
    }
    if ((now || Date.now()) - new Date(challenge.createdAt).getTime() > 5 * 60 * 1000) {
      challenge.used = true;
      return fail('This round has expired. Start a new round.');
    }
    var limit = effectiveDailyLimit(db, g.user, db.settings.memoryDailyLimit, now);
    var today = claimsToday(db, userId, 'memory', now);
    if (today.length >= limit) return fail('You have reached today\'s memory game limit. Come back tomorrow.');
    var clean = String(given || '').replace(/[^0-9]/g, '');
    var correct = clean === challenge.sequence;
    var reward = correct ? round2(db.settings.memoryReward) : 0;
    var capErr = capError(db, userId, reward, now);
    if (capErr) return fail(capErr);
    challenge.used = true;
    addClaim(db, userId, 'memory', null, reward, now, { correct: correct });
    if (reward > 0) addLedger(db, g.user, 'memory', reward, 'Memory game — correct answer', now);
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
    if (!user) return fail('User not found.');
    if (user.banned) return fail('Your account has been banned.');
    var method = String(input.method || '');
    if (method !== 'bKash' && method !== 'Nagad' && method !== 'recharge') {
      return fail('Choose bKash, Nagad, or mobile recharge.');
    }
    var operator = method === 'recharge' ? String(input.operator || '').trim() : null;
    if (method === 'recharge' && RECHARGE_OPERATORS.indexOf(operator) === -1) {
      return fail('Choose a mobile operator.');
    }
    if (!validPhone(input.number)) {
      return fail('Enter a valid 11-digit ' + (method === 'recharge' ? 'mobile' : method) + ' number.');
    }
    var amount = round2(input.amount);
    if (!(amount > 0)) return fail('Enter a valid amount.');
    // v69: without an active plan (never bought or expired)
    // no withdraw at all -- referral minimum is 200 TK and a
    // package is required. Exact message, shown on submit.
    // v39 wait and one-pending rules still apply with a plan.
    var wdLimits = withdrawMinFor(db, userId, now);
    // v83: today (2027-01-01) only, no-plan users may
    // withdraw exactly 20 TK of referral money without a
    // package. Every other amount keeps the package gate.
    var newYearReferralWithdraw =
      wdLimits.withdrawPlan === 'free' &&
      wdLimits.newYearReferralWithdrawAmount != null &&
      amount === wdLimits.newYearReferralWithdrawAmount;
    if (wdLimits.withdrawPlan === 'free' &&
        !newYearReferralWithdraw) {
      return fail(PACKAGE_REQUIRED_ERROR);
    }
    // v71: method minimum (bKash/Nagad 50, recharge 20),
    // checked after the package gate. So the v83 20 TK
    // goes through recharge; bKash/Nagad show their
    // 50 TK minimum message.
    var methodMinError = withdrawMethodMinError(method, amount);
    if (methodMinError) return fail(methodMinError);
    // v83: the 20 TK must come from the referral balance
    // itself -- work money cannot top it up.
    if (newYearReferralWithdraw &&
        wdLimits.referralBalance < amount) {
      return fail(NEW_YEAR_REFERRAL_BALANCE_ERROR);
    }
    if (wdLimits.withdrawLocked) {
      return fail('Withdraw will open on ' +
        String(wdLimits.withdrawUnlockAt).slice(0, 10) +
        '. Please wait until then.');
    }
    if (!newYearReferralWithdraw &&
        wdLimits.exactWithdrawAmount != null &&
        amount !== wdLimits.exactWithdrawAmount) {
      return fail('Withdraw amount must be exactly ' +
        wdLimits.exactWithdrawAmount + ' TK for your plan.');
    }
    if (!newYearReferralWithdraw &&
        amount < wdLimits.minWithdrawForUser) {
      return fail('The minimum withdrawal amount is ' +
        wdLimits.minWithdrawForUser + ' TK.');
    }
    if (amount > user.balance) return fail('You do not have that much in your balance. Your balance is ' + user.balance + ' TK.');
    if (!newYearReferralWithdraw &&
        wdLimits.maxWithdrawForUser != null &&
        wdLimits.maxWithdrawForUser > 0 &&
        amount > wdLimits.maxWithdrawForUser) {
      return fail('Maximum withdrawal for your plan is ' +
        wdLimits.maxWithdrawForUser + ' TK.');
    }
    if (db.withdraws.some(function (w) {
      return w.userId === userId && w.status === 'pending';
    })) {
      return fail('You have a withdrawal request waiting for review. You can request again once it is processed.');
    }
    // Referral money is used first; the split is recorded so the
    // admin panel can show Referral vs Plan-work amounts.
    var referralAmount = Math.min(amount, wdLimits.referralBalance);
    var w = {
      id: uid('wd'), userId: userId, method: method, operator: operator,
      number: String(input.number).trim(),
      amount: amount, referralAmount: round2(referralAmount),
      workAmount: round2(amount - referralAmount),
      status: 'pending', note: '',
      createdAt: new Date(now || Date.now()).toISOString(), processedAt: null
    };
    db.withdraws.push(w);
    addLedger(db, user, 'withdraw_request', -amount,
      'Withdraw request — ' + (method === 'recharge' ? 'Recharge ' + operator : method) + ' ' + w.number, now);
    // v43: one withdraw request ends the active plan at once
    // (validity is 1 month, but a withdraw finishes it early).
    // A rejected withdraw does NOT restore the plan.
    // (No-plan withdraw is blocked above since v69.)
    var planEnded = false;
    if (activePlan(db, user, now)) {
      user.planExpiresAt = new Date((now || Date.now()) - 1000).toISOString();
      user.planWithdrawAmount = null;
      planEnded = true;
    }
    return ok({ withdraw: w, balance: user.balance, planEnded: planEnded });
  }

  function processWithdraw(db, withdrawId, approve, note, now) {
    var w = db.withdraws.find(function (x) { return x.id === withdrawId; });
    if (!w) return fail('Withdrawal request not found.');
    if (w.status !== 'pending') return fail('This request has already been processed.');
    var user = findUser(db, w.userId);
    w.status = approve ? 'paid' : 'rejected';
    w.note = String(note || '');
    w.processedAt = new Date(now || Date.now()).toISOString();
    if (user) {
      if (approve) user.totalWithdrawn = round2(user.totalWithdrawn + w.amount);
      else {
        addLedger(db, user, 'withdraw_refund', w.amount, 'Withdrawal cancelled — money refunded', now);
        // Restore the referral portion of the split (v35).
        // v43: the plan that ended on request is NOT restored.
        user.referralBalance = Math.min(user.balance,
          round2((user.referralBalance || 0) + (w.referralAmount || 0)));
      }
      addNotification(db, user.id,
        approve ? 'Withdrawal paid' : 'Withdrawal cancelled',
        approve
          ? (w.amount + ' TK has been sent to ' + (w.method === 'recharge'
              ? ('recharge (' + w.operator + ')') : w.method) + ' ' + w.number + '.')
          : ('Your ' + w.amount + ' TK withdrawal was cancelled and the money was refunded to your balance.'),
        'withdraw', now);
    }
    return ok({ withdraw: w });
  }

  /* ---------- paid plans ---------- */
  function activatePlan(db, user, planId, now) {
    var def = planDef(planId);
    var days = Math.max(1, Math.floor(Number(db.settings.planDurationDays)) || 1);
    var nowMs = now || Date.now();
    var current = activePlan(db, user, now);
    // Same plan still active: extend from its expiry. Anything else
    // (free, expired, or switching plan) starts from now.
    var base = current && current.id === planId
      ? new Date(user.planExpiresAt).getTime() : nowMs;
    user.plan = planId;
    user.planExpiresAt = new Date(base + days * 86400000).toISOString();
    // v82: Premium bought/approved on 2027-01-01 withdraws
    // exactly 1500 TK; any other activation clears the
    // stored amount back to the normal plan figure.
    user.planWithdrawAmount = planId === 'premium' &&
      premiumOfferActive(now) ? 1500 : null;
    // v77: buying/renewing (incl. admin grant) from now on
    // makes the holder eligible for double ads income.
    user.doubleAdsEligible = true;
    return { plan: planId, planName: def.name, expiresAt: user.planExpiresAt };
  }
  function requestPlan(db, userId, input, now) {
    var user = findUser(db, userId);
    if (!user) return fail('User not found.');
    if (user.banned) return fail('Your account has been banned.');
    input = input || {};
    var def = planDef(String(input.plan || '').toLowerCase());
    if (!def || def.id === 'proultraxd') return fail('Choose a valid plan.');
    var method = normalizePayMethod(input.method) ||
      (db.settings.planPaymentMethod === 'Nagad' ? 'Nagad' : 'bKash');
    if (input.method && !normalizePayMethod(input.method)) {
      return fail('Choose bKash or Nagad to pay with.');
    }
    if (!planPaymentNumbers(db.settings)[method]) {
      return fail('The ' + method + ' payment number has not been set yet. Please contact support.');
    }
    var sender = String(input.senderNumber || '').trim();
    if (!validPhone(sender)) return fail('Enter the valid 11-digit number you sent the money from.');
    var trxId = String(input.trxId || '').trim().toUpperCase();
    if (!/^[A-Z0-9]{6,30}$/.test(trxId)) return fail('Enter a valid TrxID.');
    if (db.planOrders.some(function (o) {
      return o.userId === userId && o.status === 'pending';
    })) return fail('You have a plan order waiting for review.');
    if (db.planOrders.some(function (o) { return o.trxId === trxId; })) {
      return fail('An order has already been placed with this TrxID.');
    }
    var order = {
      id: uid('plan'), userId: userId, plan: def.id,
      amount: round2(db.settings[def.priceKey]),
      method: method, senderNumber: sender, trxId: trxId, status: 'pending',
      createdAt: new Date(now || Date.now()).toISOString(), processedAt: null
    };
    if (!(order.amount > 0)) return fail('The plan price is not valid. Please contact support.');
    db.planOrders.push(order);
    return ok({ order: order });
  }
  // v35: when a referred user buys a plan for the first time
  // (approved order, not an admin-set plan), the referrer gets a
  // one-time bonus (settings.refPlanBonus, default 30 TK) into
  // the referral balance. Same-IP/device and banned referrers
  // are skipped, same as the referral bonus.
  function maybeRefPlanBonus(db, user, now) {
    if (!user || !user.referredBy || user.refPlanBonusPaidAt) return 0;
    var firstBuy = db.planOrders.filter(function (o) {
      return o.userId === user.id && o.status === 'approved';
    }).length <= 1;
    if (!firstBuy) {
      user.refPlanBonusPaidAt = new Date(now || Date.now()).toISOString();
      return 0;
    }
    var referrer = findUser(db, user.referredBy);
    user.refPlanBonusPaidAt = new Date(now || Date.now()).toISOString();
    if (!referrer || referrer.banned) return 0;
    if (user.signupIpHash && referrer.signupIpHash &&
        user.signupIpHash === referrer.signupIpHash) return 0;
    if (user.signupDeviceHash && referrer.signupDeviceHash &&
        user.signupDeviceHash === referrer.signupDeviceHash) return 0;
    var bonus = round2(db.settings.refPlanBonus == null
      ? 30 : db.settings.refPlanBonus);
    if (!(bonus > 0)) return 0;
    addLedger(db, referrer, 'refplan', bonus,
      'Referral plan bonus — ' + user.name + ' bought a plan', now,
      { referredId: user.id });
    addNotification(db, referrer.id, 'Referral plan bonus',
      user.name + ' bought a plan. You received ' + bonus +
      ' TK referral plan bonus.', 'referral', now);
    return bonus;
  }
  function processPlanOrder(db, orderId, approve, now) {
    var order = db.planOrders.find(function (o) { return o.id === orderId; });
    if (!order) return fail('Plan order not found.');
    if (order.status !== 'pending') return fail('This order has already been processed.');
    var user = findUser(db, order.userId);
    var def = planDef(order.plan);
    order.status = approve ? 'approved' : 'rejected';
    order.processedAt = new Date(now || Date.now()).toISOString();
    if (approve && user && def) {
      var activated = activatePlan(db, user, order.plan, now);
      addNotification(db, user.id, def.name + ' plan activated',
        'Your ' + def.name + ' plan is now active. Valid until: ' +
        activated.expiresAt.slice(0, 10) + '. You will earn an extra ' +
        Math.min(200, Math.max(0, Number(db.settings[def.bonusKey]) || 0)) +
        '% bonus on every earning.', 'plan', now);
      maybeRefPlanBonus(db, user, now);
      maybePayReferral(db, user, now);
    } else if (user && def) {
      addNotification(db, user.id, 'Plan order cancelled',
        'Your ' + def.name + ' plan order was cancelled. ' +
        'If you have already paid, contact support with your TrxID.', 'plan', now);
    }
    return ok({ order: order });
  }
  function adminSetPlan(db, userId, planId, now) {
    var user = findUser(db, userId);
    if (!user) return fail('User not found.');
    var clean = String(planId || '').toLowerCase();
    if (clean === 'free' || clean === '') {
      user.plan = 'free'; user.planExpiresAt = null; user.doubleAdsEligible = false;
      user.planWithdrawAmount = null;
      return ok({ user: user, plan: 'free', expiresAt: null });
    }
    var def = planDef(clean);
    if (!def) return fail('Choose a valid plan.');
    var activated = activatePlan(db, user, clean, now);
    addNotification(db, user.id, def.name + ' plan activated',
      'Your ' + def.name + ' plan is now active. Valid until: ' +
      activated.expiresAt.slice(0, 10) + '.', 'plan', now);
    return ok({ user: user, plan: clean, expiresAt: activated.expiresAt });
  }

  function adminAdjust(db, userId, amount, reason, now) {
    var user = findUser(db, userId);
    if (!user) return fail('User not found.');
    amount = round2(amount);
    if (amount === 0 || isNaN(amount)) return fail('Enter an amount other than zero.');
    if (user.balance + amount < 0) return fail('The balance would go below zero — that much cannot be deducted.');
    addLedger(db, user, 'admin_adjust', amount, 'Admin adjustment' + (reason ? ' — ' + reason : ''), now);
    return ok({ user: user });
  }

  // v38 clawback: take back referral money (bonus + commission +
  // commission2 + refplan) that one referred user generated, from
  // whoever received it. Each paid item is marked (referral row /
  // ledger entry) so it can never be taken twice. The deduction
  // floors at the recipient's current balance (referral balance
  // is spent first, like any other deduction); the ledger entry
  // records the amount actually taken. Unbanning never restores.
  function clawbackReferralEarnings(db, referredId, reason, now) {
    var earner = findUser(db, referredId);
    var stamp = new Date(now || Date.now()).toISOString();
    var due = {}; // recipientId -> amount due back
    var ref = db.referrals.find(function (r) {
      return r.referredId === referredId;
    });
    if (ref && ref.status === 'paid' && !ref.clawbackAt &&
        round2(ref.amount) > 0) {
      ref.clawbackAt = stamp;
      ref.clawbackAmount = round2(ref.amount);
      due[ref.referrerId] = round2((due[ref.referrerId] || 0) +
        ref.clawbackAmount);
    }
    db.ledger.forEach(function (l) {
      if (l.referredId === referredId && l.amount > 0 &&
          !l.clawedBackAt &&
          (l.type === 'commission' || l.type === 'commission2' ||
           l.type === 'refplan')) {
        l.clawedBackAt = stamp;
        due[l.userId] = round2((due[l.userId] || 0) + l.amount);
      }
    });
    var results = [];
    Object.keys(due).forEach(function (recipientId) {
      var recipient = findUser(db, recipientId);
      if (!recipient || !(due[recipientId] > 0)) return;
      var actual = Math.min(round2(recipient.balance || 0),
        due[recipientId]);
      if (actual > 0) {
        addLedger(db, recipient, 'clawback', -actual,
          'Referral earnings removed — ' +
          (earner ? earner.name : 'referred user') +
          (reason ? ' (' + reason + ')' : ''), now,
          { referredId: referredId });
      }
      addNotification(db, recipient.id, 'Referral earnings removed',
        actual + ' TK referral earnings from ' +
        (earner ? earner.name : 'a referred user') +
        ' were removed from your balance' +
        (reason ? ' (' + reason + ')' : '') + '.', 'referral', now);
      results.push({ userId: recipientId, due: due[recipientId],
        deducted: actual });
    });
    return results;
  }
  // Same-device sweep: referral money already paid where the
  // referred account used the referrer's device is taken back.
  // Same-IP alone is NOT swept (carrier NAT shares IPs between
  // real users); same-IP bonus/commission is already never paid.
  function clawbackSameDeviceReferrals(db, now) {
    var results = [];
    db.referrals.forEach(function (r) {
      var referred = findUser(db, r.referredId);
      var referrer = findUser(db, r.referrerId);
      var sameDevice = r.sameDevice || !!(referred && referrer &&
        referred.signupDeviceHash && referrer.signupDeviceHash &&
        referred.signupDeviceHash === referrer.signupDeviceHash);
      if (!sameDevice) return;
      if (!r.sameDevice) r.sameDevice = true;
      clawbackReferralEarnings(db, r.referredId,
        'same-device referral', now).forEach(function (x) {
        results.push(x);
      });
    });
    return results;
  }

  function setBanned(db, userId, banned, now) {
    var user = findUser(db, userId);
    if (!user) return fail('User not found.');
    user.banned = !!banned;
    // Banning takes back the referral money this account
    // generated for its referrer; unbanning does not restore it.
    var clawback = banned
      ? clawbackReferralEarnings(db, userId, 'banned account', now)
      : [];
    return ok({ user: user, clawback: clawback });
  }

  var NUMERIC_SETTINGS = ['referralBonus', 'refPlanBonus',
    'telegramBonusMin', 'telegramBonusMax', 'quizReward', 'quizRewardMedium',
    'quizRewardHard', 'quizDailyFree', 'quizDailyPlus', 'quizDailyPro',
    'quizDailyPremium', 'quizDailyUltra', 'quizDailyProUltra',
    'quizDailyProUltraXd', 'adDailyLimit', 'adRewardMin', 'adRewardMax',
    'spinDailyLimit', 'minWithdraw', 'checkinReward', 'checkinStreakBonus',
    'missionBonus', 'missionQuizTarget', 'missionSpinTarget', 'scratchDailyLimit', 'levelBonus',
    'referralCommissionPercent', 'referralCommission2Percent',
    'contestPrize1', 'contestPrize2', 'contestPrize3',
    'luckyDrawPrize',
    'mysteryDailyLimit', 'mysteryMaxPrize', 'campaignBonusPercent',
    'mathReward', 'mathDailyLimit', 'hourlyBonus', 'hourlyDailyLimit',
    'memoryReward', 'memoryDailyLimit', 'firstWithdrawMin', 'firstWithdrawMax',
    'planPlusPrice', 'planProPrice', 'planPremiumPrice', 'planUltraPrice',
    'planProUltraPrice', 'planProUltraXdPrice',
    'planPlusBonusPercent', 'planProBonusPercent',
    'planPremiumBonusPercent', 'planUltraBonusPercent',
    'planProUltraBonusPercent', 'planProUltraXdBonusPercent',
    'dailyCapPlus', 'dailyCapPro', 'dailyCapPremium', 'dailyCapUltra',
    'dailyCapProUltra', 'dailyCapProUltraXd',
    'withdrawMaxPlus', 'withdrawMaxPro', 'withdrawMaxPremium',
    'withdrawMaxUltra', 'withdrawMaxProUltra',
    'withdrawMaxProUltraXd', 'withdrawWaitDays', 'planDurationDays',
    'dailyEarningCap', 'withdrawMinAccountDays', 'withdrawMinReferrals',
    'withdrawCooldownDays', 'taskCooldownSeconds', 'quizWrongLimit',
    'refContestPrize1', 'refContestPrize2', 'refContestPrize3',
    'shareReward', 'birthdayBonus', 'tickerSpeed',
    'captchaReward', 'captchaDailyLimit', 'wordReward', 'wordDailyLimit',
    'trueFalseReward', 'trueFalseDailyLimit', 'pictureReward',
    'pictureDailyLimit', 'typingReward', 'typingDailyLimit',
    'puzzleReward', 'puzzleDailyAttempts', 'pollReward', 'pollDailyLimit'];
  function updateSettings(db, patch) {
    patch = patch || {};
    var clean = {};
    var applyClean = function () {
      Object.keys(clean).forEach(function (k) { db.settings[k] = clean[k]; });
    };
    for (var i = 0; i < NUMERIC_SETTINGS.length; i++) {
      var k = NUMERIC_SETTINGS[i];
      if (patch[k] !== undefined) {
        var v = Number(patch[k]);
        if (isNaN(v) || v < 0) return fail(k + ' has an invalid value.');
        if (k === 'referralCommissionPercent' && v > 50) {
          return fail('Referral commission can be at most 50%.');
        }
        if (k === 'referralCommission2Percent' && v > 20) {
          return fail('Level 2 referral commission can be at most 20%.');
        }
        if (k === 'campaignBonusPercent' && v > 100) {
          return fail('Campaign bonus can be at most 100%.');
        }
        if (/^plan.*BonusPercent$/.test(k) && v > 200) {
          return fail('Plan bonus can be at most 200%.');
        }
        if (k === 'taskCooldownSeconds' && v > 3600) {
          return fail('Task cooldown can be at most 3600 seconds.');
        }
        if (/^quizDaily(Free|Plus|Pro|Premium|Ultra|ProUltra|ProUltraXd)$/.test(k) && (v < 1 || v > 50)) {
          return fail(k + ' must be between 1 and 50.');
        }
        if ((k === 'planDurationDays' || k === 'welcomeDays') && v < 1) {
          return fail(k + ' must be at least 1.');
        }
        if (k === 'tickerSpeed' && (v < 8 || v > 120)) {
          return fail('Ticker speed must be between 8 and 120 seconds.');
        }
        clean[k] = k === 'minWithdraw' ? REFERRAL_WITHDRAW_MIN
          : /Limit|Target|Days|Seconds|Referrals|Attempts|^quizDaily|^welcomeDays$|^tickerSpeed$/.test(k) ? Math.floor(v) : round2(v);
      }
    }
    if (patch.telegramUrl !== undefined) {
      if (!validUrl(patch.telegramUrl)) return fail('Enter a valid Telegram link.');
      clean.telegramUrl = String(patch.telegramUrl).trim();
    }
    if (patch.telegramBotUsername !== undefined) {
      var botName = String(patch.telegramBotUsername).trim().replace(/^@/, '');
      if (botName && !/^[A-Za-z0-9_]{5,32}$/.test(botName)) {
        return fail('Enter a valid Telegram bot username (for example: bd_income_bot).');
      }
      clean.telegramBotUsername = botName;
    }
    if (patch.notice !== undefined) clean.notice = String(patch.notice).slice(0, 500);
    if (patch.supportWhatsapp !== undefined) {
      clean.supportWhatsapp = String(patch.supportWhatsapp).trim().slice(0, 200);
    }
    if (patch.supportTelegram !== undefined) {
      var st = String(patch.supportTelegram).trim();
      if (st && !validUrl(st)) return fail('Enter a valid support Telegram link.');
      clean.supportTelegram = st;
    }
    if (patch.campaignEnabled !== undefined) {
      clean.campaignEnabled = !!patch.campaignEnabled;
    }
    if (patch.otpEnabled !== undefined) {
      clean.otpEnabled = patch.otpEnabled === true ||
        patch.otpEnabled === 1 || patch.otpEnabled === '1' ||
        patch.otpEnabled === 'true';
    }
    if (patch.requirePlanAfterFirstWithdraw !== undefined) {
      clean.requirePlanAfterFirstWithdraw = false; // v59 free earning
    }
    if (patch.campaignTitle !== undefined) {
      clean.campaignTitle = String(patch.campaignTitle).trim().slice(0, 120);
    }
    if (patch.campaignText !== undefined) {
      clean.campaignText = String(patch.campaignText).trim().slice(0, 500);
    }
    if (patch.tickerEnabled !== undefined) {
      clean.tickerEnabled = patch.tickerEnabled === true ||
        patch.tickerEnabled === 1 || patch.tickerEnabled === '1' ||
        patch.tickerEnabled === 'true';
    }
    if (patch.tickerText !== undefined) {
      clean.tickerText = String(patch.tickerText == null ? '' : patch.tickerText)
        .replace(/\s+/g, ' ').trim().slice(0, 300);
    }
    if (patch.planPaymentNumber !== undefined) {
      var payNum = String(patch.planPaymentNumber).trim();
      if (payNum && !validPhone(payNum)) {
        return fail('Enter a valid 11-digit plan payment number or leave it empty.');
      }
      clean.planPaymentNumber = payNum;
    }
    ['planBkashNumber', 'planNagadNumber'].forEach(function (k) {
      if (patch[k] !== undefined) {
        var num = String(patch[k]).trim();
        if (num && !validPhone(num)) {
          clean.__error = 'Enter a valid 11-digit ' +
            (k === 'planBkashNumber' ? 'bKash' : 'Nagad') +
            ' plan payment number or leave it empty.';
        } else clean[k] = num;
      }
    });
    if (clean.__error) return fail(clean.__error);
    var mergedFirstMin = clean.firstWithdrawMin !== undefined
      ? clean.firstWithdrawMin
      : round2(db.settings.firstWithdrawMin == null ? 20 : db.settings.firstWithdrawMin);
    var mergedFirstMax = clean.firstWithdrawMax !== undefined
      ? clean.firstWithdrawMax
      : round2(db.settings.firstWithdrawMax == null ? 20 : db.settings.firstWithdrawMax);
    var mergedTgMin = clean.telegramBonusMin !== undefined
      ? clean.telegramBonusMin
      : round2(db.settings.telegramBonusMin == null ? 7 : db.settings.telegramBonusMin);
    var mergedTgMax = clean.telegramBonusMax !== undefined
      ? clean.telegramBonusMax
      : round2(db.settings.telegramBonusMax == null ? 10 : db.settings.telegramBonusMax);
    if (mergedTgMax < mergedTgMin) {
      return fail('Telegram bonus maximum cannot be less than the minimum.');
    }
    var mergedAdMin = clean.adRewardMin !== undefined
      ? clean.adRewardMin
      : round2(db.settings.adRewardMin == null ? 1 : db.settings.adRewardMin);
    var mergedAdMax = clean.adRewardMax !== undefined
      ? clean.adRewardMax
      : round2(db.settings.adRewardMax == null ? 2 : db.settings.adRewardMax);
    if (!(mergedAdMin > 0) || mergedAdMax < mergedAdMin) {
      return fail('Watch ad reward maximum cannot be less than the minimum.');
    }
    if (mergedFirstMax > 0 && mergedFirstMax < mergedFirstMin) {
      return fail('First withdraw maximum cannot be less than the first withdraw minimum (set 0 for no maximum).');
    }
    if (patch.planPaymentMethod !== undefined) {
      var payMethod = String(patch.planPaymentMethod).trim();
      if (payMethod !== 'bKash' && payMethod !== 'Nagad') {
        return fail('Choose bKash or Nagad as the plan payment method.');
      }
      clean.planPaymentMethod = payMethod;
    }
    if (patch.adminPasswordHash) clean.adminPasswordHash = patch.adminPasswordHash;
    applyClean();
    return ok({ settings: db.settings });
  }

  function upsertQuiz(db, input) {
    input = input || {};
    var options = (input.options || []).map(function (o) { return String(o || '').trim(); });
    if (!String(input.question || '').trim()) return fail('Enter a question.');
    if (options.length !== 4 || options.some(function (o) { return !o; })) return fail('Enter all 4 options.');
    var answer = Number(input.answer);
    if (!(answer >= 0 && answer <= 3)) return fail('Choose the correct answer.');
    if (input.difficulty !== undefined &&
        QUIZ_DIFFICULTIES.indexOf(input.difficulty) === -1) {
      return fail('Choose a valid difficulty (easy, medium or hard).');
    }
    var existing = input.id ? db.quizQuestions.find(function (q) { return q.id === input.id; }) : null;
    if (existing) {
      existing.question = String(input.question).trim(); existing.options = options;
      existing.answer = answer; existing.active = input.active !== false;
      existing.difficulty = input.difficulty !== undefined
        ? input.difficulty : quizDifficulty(existing);
      return ok({ question: existing });
    }
    var q = { id: uid('quiz'), question: String(input.question).trim(), options: options,
      answer: answer, difficulty: input.difficulty || 'easy', active: input.active !== false };
    db.quizQuestions.push(q);
    return ok({ question: q });
  }
  function deleteQuiz(db, id) {
    var before = db.quizQuestions.length;
    db.quizQuestions = db.quizQuestions.filter(function (q) { return q.id !== id; });
    return db.quizQuestions.length < before ? ok({}) : fail('Question not found.');
  }

  function upsertTask(db, kind, input) {
    input = input || {};
    if (kind !== 'ad' && kind !== 'youtube') return fail('The task type is not valid.');
    var list = kind === 'ad' ? db.adTasks : db.ytTasks;
    if (!String(input.title || '').trim()) return fail('Enter a title.');
    if (!validUrl(input.url)) return fail('Enter a valid link (starting with https://).');
    var seconds = Math.floor(Number(input.seconds));
    if (!(seconds >= 3 && seconds <= 600)) return fail('Set the wait time between 3 and 600 seconds.');
    var reward = round2(input.reward);
    if (!(reward > 0)) return fail('The reward amount is not valid.');
    var existing = input.id ? list.find(function (t) { return t.id === input.id; }) : null;
    var data = { title: String(input.title).trim(), url: String(input.url).trim(), seconds: seconds, reward: reward, active: input.active !== false };
    if (existing) { Object.assign(existing, data); return ok({ task: existing }); }
    var task = Object.assign({ id: uid(kind) }, data);
    list.push(task);
    return ok({ task: task });
  }
  function deleteTask(db, kind, id) {
    if (kind !== 'ad' && kind !== 'youtube') return fail('The task type is not valid.');
    var key = kind === 'ad' ? 'adTasks' : 'ytTasks';
    var before = db[key].length;
    db[key] = db[key].filter(function (t) { return t.id !== id; });
    return db[key].length < before ? ok({}) : fail('Task not found.');
  }

  function upsertExtraTask(db, kind, input) {
    input = input || {};
    if (['social', 'video', 'visit', 'search'].indexOf(kind) === -1) return fail('The task type is not valid.');
    var list = kind === 'social' ? db.socialTasks
      : kind === 'video' ? db.videoTasks
      : kind === 'search' ? db.searchTasks : db.visitTasks;
    if (kind === 'search' && !String(input.platform || '').trim()) {
      return fail('Enter the search keyword.');
    }
    if (!String(input.title || '').trim()) return fail('Enter a title.');
    if (!validUrl(input.url)) return fail('Enter a valid link (starting with https://).');
    var seconds = Math.floor(Number(input.seconds));
    if (!(seconds >= 3 && seconds <= 600)) return fail('Set the wait time between 3 and 600 seconds.');
    var reward = round2(input.reward);
    if (!(reward > 0)) return fail('The reward amount is not valid.');
    var data = {
      platform: String(input.platform || '').trim().slice(0, 50),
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
    if (['social', 'video', 'visit', 'search'].indexOf(kind) === -1) {
      return fail('The task type is not valid.');
    }
    var key = kind === 'social' ? 'socialTasks' : kind === 'video' ? 'videoTasks' : kind === 'search' ? 'searchTasks' : 'visitTasks';
    var before = db[key].length;
    db[key] = db[key].filter(function (t) { return t.id !== id; });
    return db[key].length < before ? ok({}) : fail('Task not found.');
  }

  function upsertPromo(db, input) {
    input = input || {};
    var code = String(input.code || '').trim().toUpperCase();
    if (!/^[A-Z0-9_-]{1,50}$/.test(code)) return fail('Enter a code of 1-50 English letters/numbers.');
    var amount = round2(input.amount);
    if (!(amount > 0)) return fail('The bonus amount is not valid.');
    var maxUses = Math.max(0, Math.floor(Number(input.maxUses)) || 0);
    var expiresAt = input.expiresAt ? String(input.expiresAt).slice(0, 10) : null;
    if (expiresAt && !/^\d{4}-\d{2}-\d{2}$/.test(expiresAt)) return fail('The expiry date is not valid.');
    var clash = db.promoCodes.find(function (p) { return p.code === code && p.id !== input.id; });
    if (clash) return fail('This code already exists.');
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
    return db.promoCodes.length < before ? ok({}) : fail('Promo code not found.');
  }

  function upsertProofTask(db, input) {
    input = input || {};
    if (!String(input.title || '').trim()) return fail('Enter a title.');
    var reward = round2(input.reward);
    if (!(reward > 0)) return fail('The reward amount is not valid.');
    var data = {
      title: String(input.title).trim(),
      instructions: String(input.instructions || '').trim().slice(0, 2000),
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
    return db.proofTasks.length < before ? ok({}) : fail('Task not found.');
  }


  /* ---------- v9: article reading task ---------- */
  function startArticle(db, userId, articleId, now) {
    var g = guardEarn(db, userId, now); if (g.error) return fail(g.error);
    var art = (db.articles || []).find(function (a) { return a.id === articleId && a.active; });
    if (!art) return fail('Article not found or it is turned off.');
    var session = {
      id: uid('artsess'), userId: userId, articleId: articleId,
      startedAt: new Date(now || Date.now()).toISOString(), claimed: false
    };
    db.articleSessions.push(session);
    // Answer is never included in what the client receives.
    return ok({ sessionId: session.id, seconds: art.seconds, reward: art.reward,
      title: art.title, body: art.body, question: art.question,
      options: (art.options || []).slice() });
  }
  function answerArticle(db, userId, sessionId, optionIndex, now) {
    // No cooldown: started-challenge answer (see COOLDOWN_KINDS).
    // Reading-time, once/daily limit and cap still apply below.
    var g = guardEarn(db, userId, now); if (g.error) return fail(g.error);
    var session = (db.articleSessions || []).find(function (x) {
      return x.id === sessionId && x.userId === userId && !x.claimed;
    });
    if (!session) return fail('Reading session not found. Please start again.');
    var art = (db.articles || []).find(function (a) { return a.id === session.articleId && a.active; });
    if (!art) return fail('Article not found or it is turned off.');
    var elapsed = ((now || Date.now()) - new Date(session.startedAt).getTime()) / 1000;
    if (elapsed < art.seconds) return fail('Read for the full time first, then answer.');
    var todayThis = claimsToday(db, userId, 'article', now)
      .filter(function (c) { return c.refId === art.id; });
    if (art.repeatMode === 'once') {
      if (db.claims.some(function (c) {
        return c.userId === userId && c.kind === 'article' && c.refId === art.id;
      })) return fail('You have already completed this article.');
    } else if (todayThis.length >= effectiveDailyLimit(db, g.user,
        Math.max(1, Math.floor(art.dailyLimit) || 1), now)) {
      return fail('You have reached today\'s limit for this article.');
    }
    var correct = Number(optionIndex) === art.answer;
    var reward = correct ? round2(art.reward) : 0;
    if (correct && !(reward > 0)) return fail('The task reward is not valid.');
    var capErr = capError(db, userId, reward, now); if (capErr) return fail(capErr);
    session.claimed = true;
    addClaim(db, userId, 'article', art.id, reward, now, { correct: correct });
    if (reward > 0) {
      addLedger(db, g.user, 'article', reward, 'Article reading — ' + art.title, now);
      maybePayReferral(db, g.user, now);
    }
    return ok({ correct: correct, reward: reward, balance: g.user.balance });
  }
  function upsertArticle(db, input) {
    input = input || {};
    if (!String(input.title || '').trim()) return fail('Enter a title.');
    if (String(input.body || '').trim().length < 20) {
      return fail('Write the article text (at least 20 characters).');
    }
    if (!String(input.question || '').trim()) return fail('Enter the question.');
    var options = (input.options || []).map(function (o) { return String(o || '').trim(); });
    if (options.length !== 4 || options.some(function (o) { return !o; })) {
      return fail('Enter all 4 options.');
    }
    var answer = Number(input.answer);
    if (!(answer >= 0 && answer <= 3)) return fail('Choose the correct answer.');
    var seconds = Math.floor(Number(input.seconds));
    if (!(seconds >= 3 && seconds <= 600)) return fail('Set the reading time between 3 and 600 seconds.');
    var reward = round2(input.reward);
    if (!(reward > 0)) return fail('The reward amount is not valid.');
    var data = {
      title: String(input.title).trim().slice(0, 200),
      body: String(input.body).trim().slice(0, 20000),
      question: String(input.question).trim().slice(0, 500),
      options: options, answer: answer, seconds: seconds, reward: reward,
      repeatMode: input.repeatMode === 'once' ? 'once' : 'daily',
      dailyLimit: Math.max(1, Math.floor(Number(input.dailyLimit)) || 1),
      active: input.active !== false
    };
    var existing = input.id ? (db.articles || []).find(function (a) { return a.id === input.id; }) : null;
    if (existing) { Object.assign(existing, data); return ok({ article: existing }); }
    var art = Object.assign({ id: uid('article') }, data);
    db.articles.push(art);
    return ok({ article: art });
  }
  function deleteArticle(db, id) {
    var before = db.articles.length;
    db.articles = db.articles.filter(function (a) { return a.id !== id; });
    return db.articles.length < before ? ok({}) : fail('Article not found.');
  }

  /* ---------- v9: daily share task ----------
     Honest limit: a real share cannot be verified. The user must
     open the share sheet (or copy the link) and wait 10 seconds;
     the reward is once per Dhaka day, enforced here/server. */
  var SHARE_WAIT_SECONDS = 10;
  function claimShare(db, userId, startedAt, now) {
    var g = guardEarn(db, userId, now); if (g.error) return fail(g.error);
    var cdErr = cooldownError(db, userId, now); if (cdErr) return fail(cdErr);
    var elapsed = ((now || Date.now()) - new Date(startedAt).getTime()) / 1000;
    if (!startedAt || isNaN(elapsed) || elapsed < SHARE_WAIT_SECONDS) {
      return fail('Share first, wait a few seconds, then claim.');
    }
    if (claimsToday(db, userId, 'share', now).length) {
      return fail('You have already claimed today\'s share reward.');
    }
    var reward = round2(db.settings.shareReward);
    if (!(reward > 0)) return fail('The share reward is not set.');
    var capErr = capError(db, userId, reward, now); if (capErr) return fail(capErr);
    addClaim(db, userId, 'share', null, reward, now);
    addLedger(db, g.user, 'share', reward, 'Daily share reward', now);
    maybePayReferral(db, g.user, now);
    return ok({ reward: reward, balance: g.user.balance });
  }

  /* ---------- v9: weekly referral contest ---------- */
  function refContestRows(db, weekStart) {
    var weekEnd = addDaysStr(weekStart, 6), map = {};
    db.referrals.forEach(function (r) {
      if (r.status !== 'paid' || !r.paidAt) return;
      var d = dhakaDate(r.paidAt);
      if (d < weekStart || d > weekEnd) return;
      if (!map[r.referrerId]) {
        map[r.referrerId] = { userId: r.referrerId, count: 0, reachedAt: r.paidAt };
      }
      map[r.referrerId].count += 1;
      if (r.paidAt > map[r.referrerId].reachedAt) map[r.referrerId].reachedAt = r.paidAt;
    });
    return Object.keys(map).map(function (id) { return map[id]; })
      .filter(function (r) {
        var u = findUser(db, r.userId);
        return u && !u.banned;
      })
      .sort(function (a, b) {
        return b.count - a.count ||
          (a.reachedAt < b.reachedAt ? -1 : a.reachedAt > b.reachedAt ? 1 : 0) ||
          (a.userId < b.userId ? -1 : 1);
      });
  }
  function refContestStandings(db, weekStart, userId) {
    var rows = refContestRows(db, weekStart);
    var myRank = null, myCount = 0;
    rows.forEach(function (r, i) {
      if (r.userId === userId) { myRank = i + 1; myCount = r.count; }
    });
    return {
      weekStart: weekStart, weekEnd: addDaysStr(weekStart, 6),
      standings: rows.slice(0, 10).map(function (r, i) {
        var u = findUser(db, r.userId);
        return { rank: i + 1, name: maskName(u ? u.name : ''), count: r.count };
      }),
      myRank: myRank, myCount: myCount
    };
  }
  function refContestInfo(db, userId, now) {
    var weekStart = weekStartDhaka(now);
    var prevStart = addDaysStr(weekStart, -7);
    var prevAwards = (db.refContestAwards || [])
      .filter(function (a) { return a.weekStart === prevStart; })
      .sort(function (a, b) { return a.rank - b.rank; })
      .map(function (a) {
        var u = findUser(db, a.userId);
        return { rank: a.rank, name: maskName(u ? u.name : ''),
          count: a.count, amount: a.amount };
      });
    var current = refContestStandings(db, weekStart, userId);
    current.prizes = [round2(db.settings.refContestPrize1),
      round2(db.settings.refContestPrize2), round2(db.settings.refContestPrize3)];
    current.previousWeekStart = prevStart;
    current.previousWinners = prevAwards;
    current.previousAwarded = prevAwards.length > 0;
    return current;
  }
  function awardRefContest(db, weekStart, now) {
    var currentWeek = weekStartDhaka(now);
    var target = weekStart || addDaysStr(currentWeek, -7);
    if (!validWeekStart(target)) return fail('The week date is not valid.');
    if (target >= currentWeek) return fail('Prizes can be awarded after the current week ends.');
    var existing = (db.refContestAwards || [])
      .filter(function (a) { return a.weekStart === target; });
    if (existing.length) return ok({ alreadyAwarded: true, awards: existing });
    var prizes = [round2(db.settings.refContestPrize1),
      round2(db.settings.refContestPrize2), round2(db.settings.refContestPrize3)];
    var winners = refContestRows(db, target).slice(0, 3);
    var awards = [];
    winners.forEach(function (w, i) {
      var user = findUser(db, w.userId);
      var award = {
        id: uid('refcontest'), weekStart: target, rank: i + 1,
        userId: w.userId, count: w.count, amount: prizes[i],
        createdAt: new Date(now || Date.now()).toISOString()
      };
      db.refContestAwards.push(award);
      awards.push(award);
      if (user && prizes[i] > 0) {
        addLedger(db, user, 'refcontest', prizes[i],
          'Weekly referral contest — prize ' + (i + 1), now);
        addNotification(db, user.id, 'You won a referral contest prize!',
          'Your position in the weekly referral contest was ' + (i + 1) +
          '. ' + prizes[i] + ' TK has been added to your balance.',
          'refcontest', now);
      }
    });
    return ok({ alreadyAwarded: false, awards: awards, weekStart: target });
  }

  /* ---------- welcome bonus removed (v26): state kept for compat, never shows/grants ---------- */
  function welcomeState(db, userId, now) {
    var user = findUser(db, userId);
    if (!user) return null;
    var has = function (kind, correctOnly) {
      return db.claims.some(function (c) {
        return c.userId === userId && c.kind === kind &&
          (!correctOnly || c.correct);
      });
    };
    var steps = [
      { id: 'telegram', label: 'Join the Telegram channel', done: !!user.telegramJoined },
      { id: 'checkin', label: 'First daily check-in', done: has('checkin') },
      { id: 'quiz', label: 'First correct quiz answer', done: has('quiz', true) },
      { id: 'spin', label: 'First spin', done: has('spin') },
      { id: 'scratch', label: 'First scratch card', done: has('scratch') }
    ];
    var days = Math.max(1, Math.floor(Number(db.settings.welcomeDays)) || 1);
    var ageDays = Math.floor((new Date(dhakaDate(now) + 'T00:00:00Z') -
      new Date(dhakaDate(user.createdAt) + 'T00:00:00Z')) / 86400000);
    var granted = !!user.welcomeGrantedAt;
    var complete = steps.every(function (s) { return s.done; });
    return {
      steps: steps,
      doneCount: steps.filter(function (s) { return s.done; }).length,
      totalSteps: steps.length, complete: complete,
      bonus: 0, days: days,
      ageDays: ageDays, daysLeft: Math.max(0, days - ageDays),
      eligible: false,
      granted: granted,
      show: false
    };
  }
  function maybeWelcome(db, user, now) {
    // v26: welcome bonus removed -- never grants. Historical
    // 'welcome' ledger rows are untouched.
    return false;
  }

  /* ---------- v9: birthday bonus ---------- */
  // Specific DOB error, or null when valid. Age is the year
  // difference (5..120) and the date must be before today (Dhaka),
  // matching bd_set_dob in SQL. A generic 'invalid' message left
  // users guessing why saving did nothing, so each failure mode
  // names itself.
  function dobError(dob, now) {
    var clean = String(dob == null ? '' : dob).trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(clean)) {
      return 'Enter your date of birth in YYYY-MM-DD format.';
    }
    var d = new Date(clean + 'T00:00:00Z');
    if (isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== clean) {
      return 'Enter a valid date of birth (YYYY-MM-DD).';
    }
    var today = dhakaDate(now);
    if (clean > today) return 'Date of birth cannot be in the future.';
    var age = Number(today.slice(0, 4)) - Number(clean.slice(0, 4));
    if (clean >= today || age < 5 || age > 120) {
      return 'Date of birth must show an age between 5 and 120 years.';
    }
    return null;
  }
  function validDob(dob, now) { return dobError(dob, now) === null; }
  function isBirthdayToday(dob, now) {
    if (!dob) return false;
    var today = dhakaDate(now);
    var md = dob.slice(5), tmd = today.slice(5);
    if (md === tmd) return true;
    // Feb 29 birthdays are celebrated on Feb 28 in non-leap years.
    if (md === '02-29' && tmd === '02-28') {
      var y = Number(today.slice(0, 4));
      return !(y % 4 === 0 && (y % 100 !== 0 || y % 400 === 0));
    }
    return false;
  }
  function birthdayState(db, userId, now) {
    var user = findUser(db, userId);
    if (!user) return null;
    var year = Number(dhakaDate(now).slice(0, 4));
    return {
      dateOfBirth: user.dateOfBirth || null,
      bonus: round2(db.settings.birthdayBonus),
      isBirthday: isBirthdayToday(user.dateOfBirth, now),
      grantedThisYear: user.birthdayLastGrantedYear === year
    };
  }
  function maybeBirthday(db, user, now) {
    if (!user || user.banned || !user.dateOfBirth) return false;
    var year = Number(dhakaDate(now).slice(0, 4));
    if (user.birthdayLastGrantedYear === year) return false;
    if (!isBirthdayToday(user.dateOfBirth, now)) return false;
    user.birthdayLastGrantedYear = year;
    var bonus = round2(db.settings.birthdayBonus);
    if (bonus > 0) {
      addLedger(db, user, 'birthday', bonus, 'Birthday bonus', now);
      addNotification(db, user.id, 'Happy birthday!',
        'Your birthday bonus of ' + bonus +
        ' TK has been added to your balance.', 'birthday', now);
    }
    return true;
  }
  function setDateOfBirth(db, userId, dob, now) {
    // No Telegram gate: saving a DOB is profile setup, not earning.
    // Banned accounts are refused, like bd_set_dob in SQL.
    var user = findUser(db, userId);
    if (!user) return fail('User not found.');
    if (user.banned) return fail('Your account has been banned.');
    if (user.dateOfBirth) {
      return fail('Your date of birth is already set. Contact support to change it.');
    }
    var clean = String(dob == null ? '' : dob).trim();
    var err = dobError(clean, now);
    if (err) return fail(err);
    user.dateOfBirth = clean;
    maybeBirthday(db, user, now);
    return ok({ dateOfBirth: clean, balance: user.balance });
  }
  // Admin: set a new password for a user who forgot theirs.
  // passHash is the SHA-256 hash computed by the app (local mode);
  // the plain password never reaches core/storage.
  function adminResetPassword(db, userId, passHash) {
    var user = findUser(db, userId);
    if (!user) return fail('User not found.');
    if (!passHash || String(passHash).length < 16) {
      return fail('Password must be at least 6 characters.');
    }
    user.passHash = String(passHash);
    return ok({});
  }
  // v39 email OTP forgot-password. Supabase mode sends the code
  // by email (Resend, send-otp Edge Function) and verifies it
  // server-side; the code is stored only as a hash there. Local
  // mode has no email, so the code is returned to the app and
  // shown as a test code (local preview only). Codes expire in
  // 10 minutes, allow 5 attempts, and a new request replaces
  // the old code. Unknown emails get the same generic answer.
  function otpCodeHash(email, code) {
    var text = String(email || '').toLowerCase() + ':' +
      String(code || '');
    var h1 = 5381, h2 = 52711;
    for (var i = 0; i < text.length; i++) {
      h1 = ((h1 * 33) ^ text.charCodeAt(i)) >>> 0;
      h2 = ((h2 * 31) + text.charCodeAt(i)) >>> 0;
    }
    return h1.toString(16) + '-' + h2.toString(16);
  }
  function requestPasswordOtp(db, email, now, rand) {
    var clean = String(email || '').trim().toLowerCase();
    if (!validEmail(clean)) return fail('Enter a valid email address.');
    if (!Array.isArray(db.passwordOtps)) db.passwordOtps = [];
    var user = db.users.find(function (u) {
      return u.email === clean;
    }) || null;
    if (!user || user.banned) return ok({ sent: true });
    var nowMs = now || Date.now();
    var recent = db.passwordOtps.filter(function (o) {
      return o.userId === user.id && !o.usedAt &&
        nowMs - new Date(o.createdAt).getTime() < 60000;
    });
    if (recent.length) {
      return fail('Please wait a minute before asking for a new code.');
    }
    if (!otpRateOk(db, nowMs)) {
      return fail('Too many code requests. Please try again later.');
    }
    var r = typeof rand === 'function' ? rand() : Math.random();
    var code = String(100000 + Math.floor(
      Math.min(0.999999, Math.max(0, r)) * 900000));
    db.otpSendLog.push(nowMs);
    db.passwordOtps = db.passwordOtps.filter(function (o) {
      return o.userId !== user.id || o.usedAt;
    });
    db.passwordOtps.push({
      id: uid('otp'), userId: user.id, email: clean,
      codeHash: otpCodeHash(clean, code), attempts: 0,
      createdAt: new Date(nowMs).toISOString(),
      expiresAt: new Date(nowMs + 10 * 60000).toISOString(),
      usedAt: null
    });
    // Local mode only: the app shows this as a test code.
    return ok({ sent: true, code: code,
      expiresAt: new Date(nowMs + 10 * 60000).toISOString() });
  }
  function resetPasswordWithOtp(db, email, code, passHash, now) {
    var clean = String(email || '').trim().toLowerCase();
    if (!validEmail(clean)) return fail('Enter a valid email address.');
    if (!passHash || String(passHash).length < 16) {
      return fail('Password must be at least 6 characters.');
    }
    var user = db.users.find(function (u) {
      return u.email === clean;
    }) || null;
    var row = user && (db.passwordOtps || []).find(function (o) {
      return o.userId === user.id && !o.usedAt;
    });
    if (!user || !row) {
      return fail('This code is not valid. Ask for a new code.');
    }
    var nowMs = now || Date.now();
    if (new Date(row.expiresAt).getTime() <= nowMs) {
      row.usedAt = new Date(nowMs).toISOString();
      return fail('This code has expired. Ask for a new code.');
    }
    if (row.attempts >= 5) {
      row.usedAt = new Date(nowMs).toISOString();
      return fail('Too many wrong tries. Ask for a new code.');
    }
    if (row.codeHash !== otpCodeHash(clean,
        String(code || '').trim())) {
      row.attempts += 1;
      if (row.attempts >= 5) {
        row.usedAt = new Date(nowMs).toISOString();
      }
      return fail('This code is not valid. Check the code and try again.');
    }
    row.usedAt = new Date(nowMs).toISOString();
    user.passHash = String(passHash);
    return ok({});
  }

  // v41 email OTP on NEW account signup. Same rules as the
  // forgot-password code: 10-minute expiry, 5 attempts, one
  // request per minute, a new request replaces the old code.
  // Local mode shows the code as a test code (no email here).
  function requestSignupOtp(db, email, phone, now, rand) {
    var clean = String(email || '').trim().toLowerCase();
    if (!validEmail(clean)) return fail('Enter a valid email address.');
    if (isDisposableEmail(clean)) return fail(DISPOSABLE_EMAIL_ERROR);
    if (!Array.isArray(db.signupOtps)) db.signupOtps = [];
    if (db.users.some(function (u) {
      return normalizeEmail(u.email) === normalizeEmail(clean);
    })) {
      return fail('An account with this email already exists. Please log in.');
    }
    if (phone && db.users.some(function (u) {
      return u.phone === String(phone).trim();
    })) {
      return fail('An account with this mobile number already exists. Please log in.');
    }
    var nowMs = now || Date.now();
    var recent = db.signupOtps.filter(function (o) {
      return o.email === clean && !o.usedAt &&
        nowMs - new Date(o.createdAt).getTime() < 60000;
    });
    if (recent.length) {
      return fail('Please wait a minute before asking for a new code.');
    }
    if (!otpRateOk(db, nowMs)) {
      return fail('Too many code requests. Please try again later.');
    }
    var r = typeof rand === 'function' ? rand() : Math.random();
    var code = String(100000 + Math.floor(
      Math.min(0.999999, Math.max(0, r)) * 900000));
    db.otpSendLog.push(nowMs);
    db.signupOtps = db.signupOtps.filter(function (o) {
      return o.email !== clean || o.usedAt;
    });
    db.signupOtps.push({
      id: uid('sotp'), email: clean,
      codeHash: otpCodeHash('signup:' + clean, code), attempts: 0,
      createdAt: new Date(nowMs).toISOString(),
      expiresAt: new Date(nowMs + 10 * 60000).toISOString(),
      usedAt: null
    });
    return ok({ sent: true, code: code,
      expiresAt: new Date(nowMs + 10 * 60000).toISOString() });
  }
  function verifySignupOtp(db, email, code, now) {
    var clean = String(email || '').trim().toLowerCase();
    var row = (db.signupOtps || []).find(function (o) {
      return o.email === clean && !o.usedAt;
    });
    if (!row) {
      return fail('This code is not valid. Ask for a new code.');
    }
    var nowMs = now || Date.now();
    if (new Date(row.expiresAt).getTime() <= nowMs) {
      row.usedAt = new Date(nowMs).toISOString();
      return fail('This code has expired. Ask for a new code.');
    }
    if (row.attempts >= 5) {
      row.usedAt = new Date(nowMs).toISOString();
      return fail('Too many wrong tries. Ask for a new code.');
    }
    if (row.codeHash !== otpCodeHash('signup:' + clean,
        String(code || '').trim())) {
      row.attempts += 1;
      if (row.attempts >= 5) {
        row.usedAt = new Date(nowMs).toISOString();
      }
      return fail('This code is not valid. Check the code and try again.');
    }
    row.usedAt = new Date(nowMs).toISOString();
    // v79: single-use verified marker (30 minutes) that
    // registerUser requires when OTP is on.
    if (!Array.isArray(db.signupVerifications)) db.signupVerifications = [];
    db.signupVerifications = db.signupVerifications.filter(function (m) {
      return m.email !== clean || m.usedAt;
    });
    db.signupVerifications.push({
      id: uid('sver'), email: clean,
      verifiedAt: new Date(nowMs).toISOString(),
      expiresAt: new Date(nowMs + 30 * 60000).toISOString(),
      usedAt: null
    });
    return ok({});
  }
  function adminResetDob(db, userId) {
    var user = findUser(db, userId);
    if (!user) return fail('User not found.');
    user.dateOfBirth = null;
    return ok({});
  }
  function claimBirthday(db, userId, now) {
    var user = findUser(db, userId);
    if (!user) return fail('User not found.');
    if (user.banned) return fail('Your account has been banned.');
    if (!user.dateOfBirth) return fail('Set your date of birth first.');
    if (!isBirthdayToday(user.dateOfBirth, now)) {
      return fail('The birthday bonus is available on your birthday.');
    }
    if (!maybeBirthday(db, user, now)) {
      return fail('You have already received this year\'s birthday bonus.');
    }
    return ok({ reward: round2(db.settings.birthdayBonus), balance: user.balance });
  }

  /* ---------- v9: gift shop ---------- */
  function upsertGiftItem(db, input) {
    input = input || {};
    if (!String(input.name || '').trim()) return fail('Enter a gift name.');
    var price = round2(input.price);
    if (!(price > 0)) return fail('Enter a valid price.');
    var stock = Math.floor(Number(input.stock));
    if (isNaN(stock) || stock < 0) return fail('Enter a valid stock amount.');
    var data = {
      name: String(input.name).trim().slice(0, 120),
      description: String(input.description || '').trim().slice(0, 1000),
      price: price, stock: stock, active: input.active !== false
    };
    var existing = input.id ? (db.giftItems || []).find(function (x) { return x.id === input.id; }) : null;
    if (existing) { Object.assign(existing, data); return ok({ item: existing }); }
    var item = Object.assign({ id: uid('gift') }, data);
    db.giftItems.push(item);
    return ok({ item: item });
  }
  function deleteGiftItem(db, id) {
    var before = db.giftItems.length;
    db.giftItems = db.giftItems.filter(function (x) { return x.id !== id; });
    return db.giftItems.length < before ? ok({}) : fail('Gift item not found.');
  }
  function buyGift(db, userId, itemId, now) {
    var user = findUser(db, userId);
    if (!user) return fail('User not found.');
    if (user.banned) return fail('Your account has been banned.');
    var item = (db.giftItems || []).find(function (x) { return x.id === itemId && x.active; });
    if (!item) return fail('Gift item not found or it is turned off.');
    if ((item.stock || 0) <= 0) return fail('This gift is out of stock.');
    var price = round2(item.price);
    if (user.balance < price) return fail('Insufficient balance for this gift.');
    item.stock -= 1;
    var order = {
      id: uid('giftorder'), userId: userId, itemId: item.id,
      itemName: item.name, price: price, status: 'pending',
      referralAmount: Math.min(price, referralBalanceOf(user)),
      createdAt: new Date(now || Date.now()).toISOString(), processedAt: null
    };
    db.giftOrders.push(order);
    addLedger(db, user, 'gift', -price, 'Gift shop — ' + item.name, now);
    return ok({ order: order, balance: user.balance });
  }
  function processGiftOrder(db, orderId, approve, now) {
    var order = (db.giftOrders || []).find(function (o) { return o.id === orderId; });
    if (!order) return fail('Gift order not found.');
    if (order.status !== 'pending') return fail('This order has already been processed.');
    var user = findUser(db, order.userId);
    order.status = approve ? 'fulfilled' : 'rejected';
    order.processedAt = new Date(now || Date.now()).toISOString();
    if (approve) {
      if (user) addNotification(db, user.id, 'Gift order delivered',
        'Your gift order (' + order.itemName + ') has been delivered.',
        'gift', now);
    } else {
      var item = (db.giftItems || []).find(function (x) { return x.id === order.itemId; });
      if (item) item.stock = (item.stock || 0) + 1;
      if (user) {
        addLedger(db, user, 'gift_refund', order.price,
          'Gift order refund — ' + order.itemName, now);
        user.referralBalance = Math.min(user.balance,
          round2((user.referralBalance || 0) +
            (order.referralAmount || 0)));
        addNotification(db, user.id, 'Gift order cancelled',
          'Your gift order (' + order.itemName + ') was cancelled and ' +
          order.price + ' TK has been refunded.', 'gift', now);
      }
    }
    return ok({ order: order });
  }

  /* ---------- v10: captcha / word / true-false / picture / typing ---------- */
  // One generic challenge engine, like math/memory: the answer is
  // stored only in the logic/server layer, challenges expire after
  // 10 minutes, a wrong answer consumes one of the day's attempts,
  // and daily cap + commission/campaign/plan bonus all
  // apply through the normal claim/ledger path. Daily limits are
  // the Free-plan base values and scale with the plan multiplier.
  var CHALLENGE_KINDS = {
    captcha: { rewardKey: 'captchaReward', limitKey: 'captchaDailyLimit',
      rewardDefault: 0.5, limitDefault: 10, title: 'Captcha task',
      note: 'Captcha task — correct code' },
    word: { rewardKey: 'wordReward', limitKey: 'wordDailyLimit',
      rewardDefault: 1, limitDefault: 5, title: 'Word game',
      note: 'Word game — correct word' },
    truefalse: { rewardKey: 'trueFalseReward', limitKey: 'trueFalseDailyLimit',
      rewardDefault: 0.5, limitDefault: 10, title: 'True / False',
      note: 'True / False — correct answer' },
    picture: { rewardKey: 'pictureReward', limitKey: 'pictureDailyLimit',
      rewardDefault: 1, limitDefault: 5, title: 'Picture quiz',
      note: 'Picture quiz — correct answer' },
    typing: { rewardKey: 'typingReward', limitKey: 'typingDailyLimit',
      rewardDefault: 1, limitDefault: 5, title: 'Typing task',
      note: 'Typing task — correct typing' }
  };
  var CHALLENGE_EXPIRY_MS = 10 * 60 * 1000;
  function challengeReward(db, kind) {
    var cfg = CHALLENGE_KINDS[kind];
    var v = Number(db.settings[cfg.rewardKey]);
    return Math.max(0, round2(isNaN(v) ? cfg.rewardDefault : v));
  }
  function challengeLimit(db, user, kind, now) {
    var cfg = CHALLENGE_KINDS[kind];
    var base = db.settings[cfg.limitKey] == null
      ? cfg.limitDefault : db.settings[cfg.limitKey];
    return effectiveDailyLimit(db, user, base, now);
  }
  function pickIndex(rand, len) {
    var rnd = typeof rand === 'function' ? rand : Math.random;
    return Math.floor(rnd() * len) % len;
  }
  function scrambleWord(word, rand) {
    var rnd = typeof rand === 'function' ? rand : Math.random;
    var letters = word.split('');
    for (var tries = 0; tries < 20; tries++) {
      for (var i = letters.length - 1; i > 0; i--) {
        var j = Math.floor(rnd() * (i + 1)) % (i + 1);
        var tmp = letters[i]; letters[i] = letters[j]; letters[j] = tmp;
      }
      if (letters.join('') !== word) break;
    }
    if (letters.join('') === word && letters.length > 1) {
      var t = letters[0]; letters[0] = letters[1]; letters[1] = t;
    }
    return letters.join('').toUpperCase();
  }
  function startChallenge(db, userId, kind, now, rand) {
    var cfg = CHALLENGE_KINDS[kind];
    if (!cfg) return fail('The task type is not valid.');
    var g = guardEarn(db, userId, now); if (g.error) return fail(g.error);
    var limit = challengeLimit(db, g.user, kind, now);
    if (claimsToday(db, userId, kind, now).length >= limit) {
      return fail('You have reached today\'s ' + cfg.title.toLowerCase() +
        ' limit. Come back tomorrow.');
    }
    var rnd = typeof rand === 'function' ? rand : Math.random;
    var answer, correctText, payload = {};
    if (kind === 'captcha') {
      var len = rnd() < 0.5 ? 5 : 6;
      var code = '';
      for (var i = 0; i < len; i++) {
        code += CAPTCHA_CHARS[Math.floor(rnd() * CAPTCHA_CHARS.length) %
          CAPTCHA_CHARS.length];
      }
      answer = code; correctText = code;
      var drawn = captchaCells(code, rnd);
      payload = { cells: drawn.cells, noise: drawn.noise,
        width: drawn.width, height: drawn.height, length: len };
    } else if (kind === 'word') {
      var w = WORD_BANK[pickIndex(rnd, WORD_BANK.length)];
      answer = w[0]; correctText = w[0];
      payload = { scrambled: scrambleWord(w[0], rnd), hint: w[1],
        length: w[0].length };
    } else if (kind === 'truefalse') {
      var tf = TRUE_FALSE_BANK[pickIndex(rnd, TRUE_FALSE_BANK.length)];
      answer = tf[1] ? 'true' : 'false';
      correctText = tf[1] ? 'True' : 'False';
      payload = { statement: tf[0] };
    } else if (kind === 'picture') {
      var pic = PICTURE_BANK[pickIndex(rnd, PICTURE_BANK.length)];
      var options = [pic[2]].concat(pic[3]);
      for (var k = options.length - 1; k > 0; k--) {
        var j2 = Math.floor(rnd() * (k + 1)) % (k + 1);
        var tmp2 = options[k]; options[k] = options[j2]; options[j2] = tmp2;
      }
      answer = String(options.indexOf(pic[2])); correctText = pic[2];
      payload = { visual: pic[0], question: pic[1], options: options };
    } else { // typing
      var sentence = TYPING_BANK[pickIndex(rnd, TYPING_BANK.length)];
      answer = sentence; correctText = sentence;
      payload = { sentence: sentence };
    }
    db.taskChallenges = (db.taskChallenges || []).filter(function (c) {
      return !(c.userId === userId && c.kind === kind && !c.used);
    });
    var challenge = {
      id: uid(kind), userId: userId, kind: kind, answer: answer,
      correctText: correctText, used: false,
      createdAt: new Date(now || Date.now()).toISOString()
    };
    db.taskChallenges.push(challenge);
    var out = { challengeId: challenge.id, kind: kind,
      reward: challengeReward(db, kind),
      left: limit - claimsToday(db, userId, kind, now).length };
    Object.keys(payload).forEach(function (key) { out[key] = payload[key]; });
    return ok(out);
  }
  function normalizeAnswer(kind, given) {
    var s = String(given == null ? '' : given);
    if (kind === 'captcha') return s.toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (kind === 'truefalse') {
      if (given === true) return 'true';
      if (given === false) return 'false';
      return s.trim().toLowerCase();
    }
    if (kind === 'picture') {
      var t = s.trim();
      return /^\d+$/.test(t) ? String(Number(t)) : t.toLowerCase();
    }
    // word + typing: case, extra spaces and punctuation are all
    // forgiven (missing/extra full stops, commas, quotes, etc.).
    // Apostrophes vanish (don't = dont); other punctuation becomes
    // a space so hyphenated words still match their spaced form.
    return s.toLowerCase()
      .replace(/['’‘"]/g, '')
      .replace(/[.,!?;:()\[\]{}<>\-_/\\|@#$%^&*+=~`]/g, ' ')
      .replace(/\s+/g, ' ').trim();
  }
  function answerChallenge(db, userId, kind, challengeId, given, now) {
    var cfg = CHALLENGE_KINDS[kind];
    if (!cfg) return fail('The task type is not valid.');
    // No cooldown: started-challenge answer (see COOLDOWN_KINDS).
    var g = guardEarn(db, userId, now); if (g.error) return fail(g.error);
    var challenge = (db.taskChallenges || []).find(function (c) {
      return c.id === challengeId;
    });
    if (!challenge || challenge.userId !== userId ||
        challenge.kind !== kind || challenge.used) {
      return fail('This round is no longer valid. Start a new round.');
    }
    if ((now || Date.now()) - new Date(challenge.createdAt).getTime() >
        CHALLENGE_EXPIRY_MS) {
      challenge.used = true;
      return fail('This round has expired. Start a new round.');
    }
    var limit = challengeLimit(db, g.user, kind, now);
    var today = claimsToday(db, userId, kind, now);
    if (today.length >= limit) {
      return fail('You have reached today\'s ' + cfg.title.toLowerCase() +
        ' limit. Come back tomorrow.');
    }
    var correct = normalizeAnswer(kind, given) ===
      normalizeAnswer(kind, challenge.answer);
    var reward = correct ? challengeReward(db, kind) : 0;
    var capErr = capError(db, userId, reward, now);
    if (capErr) return fail(capErr);
    challenge.used = true;
    addClaim(db, userId, kind, null, reward, now, { correct: correct });
    if (reward > 0) addLedger(db, g.user, kind, reward, cfg.note, now);
    maybePayReferral(db, g.user, now);
    return ok({ correct: correct, reward: reward,
      correctAnswer: challenge.correctText, balance: g.user.balance,
      left: limit - today.length - 1 });
  }

  /* ---------- v10: daily puzzle ---------- */
  // One riddle per Dhaka day for everyone, picked deterministically
  // from the bank by date. The admin can override today's puzzle.
  // Correct answer pays once per day; wrong answers use up one of
  // the day's attempts (Free base 3, scaled by plan multiplier).
  function puzzleIndexForDate(dateStr) {
    var parts = String(dateStr).split('-');
    var days = Math.floor(Date.UTC(Number(parts[0]), Number(parts[1]) - 1,
      Number(parts[2])) / 86400000);
    return ((days % PUZZLE_BANK.length) + PUZZLE_BANK.length) %
      PUZZLE_BANK.length;
  }
  function puzzleForDate(db, dateStr) {
    var ov = db && db.puzzleOverrides && db.puzzleOverrides[dateStr]
      ? db.puzzleOverrides[dateStr]
      : (db && db.puzzleOverride);
    if (ov && ov.date === dateStr && ov.question &&
        Array.isArray(ov.answers) && ov.answers.length) {
      return { question: ov.question, answers: ov.answers.slice(),
        overridden: true };
    }
    var item = PUZZLE_BANK[puzzleIndexForDate(dateStr)];
    return { question: item[0], answers: item[1].slice(), overridden: false };
  }
  function normalizePuzzleAnswer(given) {
    // Forgiving: case, punctuation and extra spaces ignored, and a
    // leading your/the/a/an is dropped on BOTH sides, so 'shadow',
    // 'your shadow' and 'The Shadow!' all match an answer stored
    // as 'shadow' (or as 'a shadow'). The last word is never
    // dropped, so a one-word answer like 'a' stays 'a'.
    var clean = String(given == null ? '' : given).toLowerCase()
      .replace(/['’‘"]/g, '')
      .replace(/[.,!?;:()\[\]{}<>\-_/\\|@#$%^&*+=~`“”]/g, ' ')
      .replace(/\s+/g, ' ').trim();
    var words = clean ? clean.split(' ') : [];
    while (words.length > 1 &&
           (words[0] === 'your' || words[0] === 'the' ||
            words[0] === 'a' || words[0] === 'an')) {
      words.shift();
    }
    return words.join(' ');
  }
  function puzzleReward(db) {
    var v = Number(db.settings.puzzleReward);
    return Math.max(0, round2(isNaN(v) ? 5 : v));
  }
  function puzzleAttemptsLimit(db, user, now) {
    var base = db.settings.puzzleDailyAttempts == null
      ? 3 : db.settings.puzzleDailyAttempts;
    return effectiveDailyLimit(db, user, base, now);
  }
  function puzzleState(db, userId, now) {
    var today = dhakaDate(now);
    var yesterday = dhakaDateOffset(now, -1);
    var user = userId ? findUser(db, userId) : null;
    var todayPuzzle = puzzleForDate(db, today);
    var yPuzzle = puzzleForDate(db, yesterday);
    var claims = userId ? claimsToday(db, userId, 'puzzle', now) : [];
    var solved = claims.some(function (c) { return c.amount > 0 || c.correct; });
    var limit = puzzleAttemptsLimit(db, user, now);
    return {
      date: today, question: todayPuzzle.question,
      reward: puzzleReward(db), solved: solved,
      attemptsUsed: claims.length, attemptsLimit: limit,
      attemptsLeft: solved ? 0 : Math.max(0, limit - claims.length),
      yesterday: { date: yesterday, question: yPuzzle.question,
        answer: yPuzzle.answers[0] }
    };
  }
  function answerPuzzle(db, userId, given, now) {
    var g = guardEarn(db, userId, now); if (g.error) return fail(g.error);
    var cdErr = cooldownError(db, userId, now); if (cdErr) return fail(cdErr);
    var st = puzzleState(db, userId, now);
    if (st.solved) {
      return fail('You have already solved today\'s puzzle. ' +
        'A new puzzle comes tomorrow.');
    }
    if (st.attemptsUsed >= st.attemptsLimit) {
      return fail('No puzzle attempts left today. Come back tomorrow.');
    }
    var clean = normalizePuzzleAnswer(given);
    if (!clean) return fail('Write your answer first.');
    var puzzle = puzzleForDate(db, st.date);
    var correct = puzzle.answers.some(function (a) {
      return normalizePuzzleAnswer(a) === clean;
    });
    var reward = correct ? puzzleReward(db) : 0;
    var capErr = capError(db, userId, reward, now);
    if (capErr) return fail(capErr);
    addClaim(db, userId, 'puzzle', null, reward, now, { correct: correct });
    if (reward > 0) {
      addLedger(db, g.user, 'puzzle', reward, 'Daily puzzle — correct answer', now);
    }
    maybePayReferral(db, g.user, now);
    var after = puzzleState(db, userId, now);
    return ok({ correct: correct, reward: reward, balance: g.user.balance,
      attemptsLeft: after.attemptsLeft,
      correctAnswer: correct || after.attemptsLeft <= 0
        ? puzzle.answers[0] : null });
  }
  function setPuzzleOverride(db, input, now) {
    input = input || {};
    var question = String(input.question || '').trim().slice(0, 500);
    var answers = (Array.isArray(input.answers) ? input.answers
      : String(input.answers || '').split(','))
      .map(function (a) { return String(a || '').trim().slice(0, 120); })
      .filter(function (a) { return a; }).slice(0, 10);
    if (!question) return fail('Enter the puzzle question.');
    if (!answers.length) {
      return fail('Enter at least one accepted answer (comma separated).');
    }
    if (!db.puzzleOverrides || typeof db.puzzleOverrides !== 'object') {
      db.puzzleOverrides = {};
    }
    db.puzzleOverride = { date: dhakaDate(now), question: question,
      answers: answers };
    db.puzzleOverrides[db.puzzleOverride.date] = db.puzzleOverride;
    return ok({ puzzleOverride: db.puzzleOverride });
  }
  function clearPuzzleOverride(db, now) {
    var today = dhakaDate(now);
    if (db.puzzleOverrides) delete db.puzzleOverrides[today];
    if (db.puzzleOverride) {
      // Also remove the stored entry for the override's own date so
      // clearing works even when called without a clock.
      if (db.puzzleOverrides) delete db.puzzleOverrides[db.puzzleOverride.date];
      db.puzzleOverride = null;
    }
    return ok({});
  }

  /* ---------- v10: poll / vote task ---------- */
  // Admin-created polls only — nothing is seeded. One vote per poll
  // per user; results (%) show after voting (or after the poll
  // ends). Votes per day are capped by a Free-plan base limit that
  // scales with the plan multiplier.
  function pollDailyLimit(db, user, now) {
    var base = db.settings.pollDailyLimit == null
      ? 10 : db.settings.pollDailyLimit;
    return effectiveDailyLimit(db, user, base, now);
  }
  function pollResults(db, poll) {
    var votes = (db.pollVotes || []).filter(function (v) {
      return v.pollId === poll.id;
    });
    var counts = poll.options.map(function (opt, i) {
      return votes.filter(function (v) { return v.optionIndex === i; }).length;
    });
    var total = votes.length;
    return { totalVotes: total, counts: counts,
      percents: counts.map(function (c) {
        return total ? Math.round(c * 100 / total) : 0;
      }) };
  }
  function pollsForUser(db, userId, now) {
    var nowMs = now || Date.now();
    return (db.polls || []).filter(function (p) { return p.active; })
      .slice().reverse()
      .map(function (p) {
        var mine = (db.pollVotes || []).find(function (v) {
          return v.pollId === p.id && v.userId === userId;
        }) || null;
        var ended = !!(p.endsAt && new Date(p.endsAt).getTime() <= nowMs);
        var showResults = !!mine || ended;
        var res = showResults ? pollResults(db, p) : null;
        return {
          id: p.id, question: p.question, options: p.options.slice(),
          reward: p.reward, endsAt: p.endsAt || null, ended: ended,
          voted: !!mine,
          myOption: mine ? mine.optionIndex : null,
          totalVotes: res ? res.totalVotes : null,
          counts: res ? res.counts : null,
          percents: res ? res.percents : null
        };
      });
  }
  function votePoll(db, userId, pollId, optionIndex, now) {
    var g = guardEarn(db, userId, now); if (g.error) return fail(g.error);
    var cdErr = cooldownError(db, userId, now); if (cdErr) return fail(cdErr);
    var poll = (db.polls || []).find(function (p) {
      return p.id === pollId && p.active;
    });
    if (!poll) return fail('Poll not found or it is turned off.');
    if (poll.endsAt && new Date(poll.endsAt).getTime() <= (now || Date.now())) {
      return fail('This poll has ended.');
    }
    var idx = Math.floor(Number(optionIndex));
    if (!(idx >= 0 && idx < poll.options.length)) {
      return fail('Choose a valid option.');
    }
    if ((db.pollVotes || []).some(function (v) {
      return v.pollId === pollId && v.userId === userId;
    })) return fail('You have already voted in this poll.');
    var limit = pollDailyLimit(db, g.user, now);
    if (claimsToday(db, userId, 'poll', now).length >= limit) {
      return fail('You have reached today\'s poll voting limit. ' +
        'Come back tomorrow.');
    }
    var reward = Math.max(0, round2(poll.reward));
    var capErr = capError(db, userId, reward, now);
    if (capErr) return fail(capErr);
    db.pollVotes.push({ id: uid('pollvote'), pollId: pollId,
      userId: userId, optionIndex: idx,
      createdAt: new Date(now || Date.now()).toISOString() });
    addClaim(db, userId, 'poll', pollId, reward, now, { correct: true });
    if (reward > 0) {
      addLedger(db, g.user, 'poll', reward, 'Poll vote — ' + poll.question, now);
    }
    maybePayReferral(db, g.user, now);
    var res = pollResults(db, poll);
    return ok({ reward: reward, balance: g.user.balance,
      totalVotes: res.totalVotes, counts: res.counts,
      percents: res.percents, myOption: idx });
  }
  function upsertPoll(db, input) {
    input = input || {};
    var question = String(input.question || '').trim().slice(0, 300);
    if (!question) return fail('Enter the poll question.');
    var options = (input.options || [])
      .map(function (o) { return String(o || '').trim().slice(0, 80); })
      .filter(function (o) { return o; });
    if (options.length < 2 || options.length > 4) {
      return fail('Enter 2 to 4 poll options.');
    }
    var reward = input.reward == null || input.reward === ''
      ? round2(db.settings.pollReward == null ? 0.5 : db.settings.pollReward)
      : round2(input.reward);
    if (!(reward >= 0)) return fail('The reward amount is not valid.');
    var endsAt = input.endsAt ? String(input.endsAt) : null;
    if (endsAt && isNaN(new Date(endsAt).getTime())) {
      return fail('The end date is not valid.');
    }
    var data = { question: question, options: options, reward: reward,
      active: input.active !== false,
      endsAt: endsAt ? new Date(endsAt).toISOString() : null };
    var existing = input.id ? (db.polls || []).find(function (p) {
      return p.id === input.id;
    }) : null;
    if (existing) {
      // Changing options after votes exist would corrupt results.
      var hasVotes = (db.pollVotes || []).some(function (v) {
        return v.pollId === existing.id;
      });
      if (hasVotes && JSON.stringify(existing.options) !==
          JSON.stringify(options)) {
        return fail('Options cannot be changed after votes have been cast.');
      }
      Object.assign(existing, data);
      return ok({ poll: existing });
    }
    var poll = Object.assign({ id: uid('poll'),
      createdAt: new Date().toISOString() }, data);
    db.polls.push(poll);
    return ok({ poll: poll });
  }
  function deletePoll(db, id) {
    var before = (db.polls || []).length;
    db.polls = (db.polls || []).filter(function (p) { return p.id !== id; });
    db.pollVotes = (db.pollVotes || []).filter(function (v) {
      return v.pollId !== id;
    });
    return db.polls.length < before ? ok({}) : fail('Poll not found.');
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
      activePlans: db.users.filter(function (u) { return !!activePlan(db, u, now); }).length,
      pendingGiftOrders: (db.giftOrders || []).filter(function (o) { return o.status === 'pending'; }).length,
      activePolls: (db.polls || []).filter(function (p) { return p.active; }).length,
      searchTasks: (db.searchTasks || []).filter(function (t) { return t.active; }).length
    };
  }

  function validateDb(db) {
    return !!(db && (db.version === 1 || db.version === 2 || db.version === 3 || db.version === 4 || db.version === 5 || db.version === 6 || db.version === 7 || db.version === 8 || db.version === 9 || db.version === 10 || db.version === 11 || db.version === 12 || db.version === 13 || db.version === 14 || db.version === 15 || db.version === 16 || db.version === 17 || db.version === 18 || db.version === 19 || db.version === 20 || db.version === 21 || db.version === 22 || db.version === 23 || db.version === 24 || db.version === 25 || db.version === 26 || db.version === 27 || db.version === 28 || db.version === 29 || db.version === 30 || db.version === 31 || db.version === 32 || db.version === 33) &&
      Array.isArray(db.users) && Array.isArray(db.ledger) &&
      db.settings && Array.isArray(db.quizQuestions) && Array.isArray(db.adTasks) &&
      Array.isArray(db.ytTasks) && Array.isArray(db.withdraws) && Array.isArray(db.claims));
  }

  return {
    ADMIN_DEFAULT_HASH: ADMIN_DEFAULT_HASH, TELEGRAM_DEFAULT: TELEGRAM_DEFAULT,
    SPIN_SEGMENTS: SPIN_SEGMENTS, spinSegmentCenterAngle: spinSegmentCenterAngle,
    spinLabelAngle: spinLabelAngle, spinFinalRotation: spinFinalRotation, SCRATCH_PRIZES: SCRATCH_PRIZES,
    MYSTERY_PRIZES: MYSTERY_PRIZES,
    LEVEL_THRESHOLDS: LEVEL_THRESHOLDS,
    createDb: createDb, migrateDb: migrateDb, defaultSettings: defaultSettings,
    publicSettings: publicSettings, PUBLIC_SETTING_KEYS: PUBLIC_SETTING_KEYS, dhakaDate: dhakaDate,
    NEW_YEAR_DATE: NEW_YEAR_DATE, NEW_YEAR_PROMO_CODE: NEW_YEAR_PROMO_CODE,
    NEW_YEAR_PROMO_MAX_USES: NEW_YEAR_PROMO_MAX_USES,
    NEW_YEAR_PROMO_FINISHED: NEW_YEAR_PROMO_FINISHED,
    newYearOfferActive: newYearOfferActive,
    premiumOfferActive: premiumOfferActive,
    planCardWithdrawMax: planCardWithdrawMax,
    referralBonusFor: referralBonusFor,
    validPhone: validPhone, validEmail: validEmail, validUrl: validUrl,
    isDisposableEmail: isDisposableEmail, normalizeEmail: normalizeEmail,
    DISPOSABLE_EMAIL_ERROR: DISPOSABLE_EMAIL_ERROR,
    registerUser: registerUser, loginUser: loginUser, confirmTelegram: confirmTelegram,
    verifyTelegramBot: verifyTelegramBot, RECHARGE_OPERATORS: RECHARGE_OPERATORS,
    addNotification: addNotification, broadcastNotification: broadcastNotification,
    notificationsFor: notificationsFor, markNotificationsRead: markNotificationsRead,
    pushPublicKey: pushPublicKey, setPushConfig: setPushConfig,
    savePushSubscription: savePushSubscription,
    deletePushSubscription: deletePushSubscription, pushState: pushState,
    saveFcmToken: saveFcmToken, deleteFcmToken: deleteFcmToken,
    contestStandings: contestStandings, contestInfo: contestInfo, awardContest: awardContest,
    weekStartDhaka: weekStartDhaka,
    createTicket: createTicket, replyTicket: replyTicket,
    closeTicket: closeTicket, closeOwnTicket: closeOwnTicket,
    luckyDrawTickets: luckyDrawTickets, luckyDrawInfo: luckyDrawInfo, drawLucky: drawLucky,
    mysteryBox: mysteryBox,
    startMath: startMath, answerMath: answerMath,
    hourlyState: hourlyState, claimHourly: claimHourly,
    startMemory: startMemory, answerMemory: answerMemory,
    SEED_QUIZ: SEED_QUIZ, QUIZ_DIFFICULTIES: QUIZ_DIFFICULTIES,
    quizState: quizState, quizTierFor: quizTierFor,
    quizCorrectTotal: quizCorrectTotal, quizRewardFor: quizRewardFor,
    quizDailyLimitForUser: quizDailyLimitForUser,
    answerQuiz: answerQuiz, claimTimedTask: claimTimedTask, canStartTimedTask: canStartTimedTask,
    AD_WATCH_SECONDS: AD_WATCH_SECONDS, startAdReward: startAdReward,
    claimAdReward: claimAdReward, doubleReward: doubleReward,
    DOUBLE_AD_SECONDS: DOUBLE_AD_SECONDS, spin: spin,
    checkin: checkin, checkinState: checkinState,
    missionState: missionState, claimMission: claimMission,
    scratch: scratch, redeemPromo: redeemPromo,
    submitProof: submitProof, processProof: processProof,
    leaderboard: leaderboard, maskName: maskName, report7: report7,
    computeLevel: computeLevel, paidReferralCount: paidReferralCount,
    requestWithdraw: requestWithdraw, processWithdraw: processWithdraw,
    withdrawMinFor: withdrawMinFor, capInfo: capInfo, earnedToday: earnedToday,
    hasPaidWithdraw: hasPaidWithdraw, planRequiredLock: planRequiredLock,
    balanceSplit: balanceSplit, referralBalanceOf: referralBalanceOf,
    maybeTelegramBonus: maybeTelegramBonus,
    maybeRefPlanBonus: maybeRefPlanBonus, REFERRAL_TYPES: REFERRAL_TYPES,
    PLAN_LOCK_ERROR: PLAN_LOCK_ERROR,
    REFERRAL_WITHDRAW_MIN: REFERRAL_WITHDRAW_MIN,
    PACKAGE_REQUIRED_ERROR: PACKAGE_REQUIRED_ERROR,
    NEW_YEAR_REFERRAL_WITHDRAW: NEW_YEAR_REFERRAL_WITHDRAW,
    NEW_YEAR_REFERRAL_BALANCE_ERROR:
      NEW_YEAR_REFERRAL_BALANCE_ERROR,
    WITHDRAW_METHOD_MIN: WITHDRAW_METHOD_MIN,
    withdrawMethodMin: withdrawMethodMin,
    withdrawMethodMinError: withdrawMethodMinError,
    PLANS: PLANS, planDef: planDef, activePlan: activePlan, planInfo: planInfo,
    planPaymentNumbers: planPaymentNumbers, userPlanId: userPlanId,
    planLimitMultiplier: planLimitMultiplier,
    effectiveDailyLimit: effectiveDailyLimit,
    effectiveDailyLimits: effectiveDailyLimits,
    effectiveEarningCap: effectiveEarningCap, planDailyCap: planDailyCap,
    requestPlan: requestPlan, processPlanOrder: processPlanOrder,
    adminSetPlan: adminSetPlan, adminSetUserCap: adminSetUserCap,
    adminResetPassword: adminResetPassword,
    requestPasswordOtp: requestPasswordOtp,
    resetPasswordWithOtp: resetPasswordWithOtp,
    requestSignupOtp: requestSignupOtp,
    verifySignupOtp: verifySignupOtp,
    withdrawUnlockMs: withdrawUnlockMs,
    adminAdjust: adminAdjust, credit: credit, setBanned: setBanned, updateSettings: updateSettings,
    clawbackReferralEarnings: clawbackReferralEarnings,
    clawbackSameDeviceReferrals: clawbackSameDeviceReferrals,
    upsertQuiz: upsertQuiz, deleteQuiz: deleteQuiz,
    upsertTask: upsertTask, deleteTask: deleteTask,
    upsertExtraTask: upsertExtraTask, deleteExtraTask: deleteExtraTask,
    upsertPromo: upsertPromo, deletePromo: deletePromo,
    upsertProofTask: upsertProofTask, deleteProofTask: deleteProofTask,
    startArticle: startArticle, answerArticle: answerArticle,
    upsertArticle: upsertArticle, deleteArticle: deleteArticle,
    claimShare: claimShare, SHARE_WAIT_SECONDS: SHARE_WAIT_SECONDS,
    refContestStandings: refContestStandings,
    refContestInfo: refContestInfo, awardRefContest: awardRefContest,
    welcomeState: welcomeState, maybeWelcome: maybeWelcome,
    birthdayState: birthdayState, maybeBirthday: maybeBirthday,
    setDateOfBirth: setDateOfBirth, adminResetDob: adminResetDob,
    claimBirthday: claimBirthday, isBirthdayToday: isBirthdayToday,
    upsertGiftItem: upsertGiftItem, deleteGiftItem: deleteGiftItem,
    buyGift: buyGift, processGiftOrder: processGiftOrder,
    WORD_BANK: WORD_BANK, TRUE_FALSE_BANK: TRUE_FALSE_BANK,
    PICTURE_BANK: PICTURE_BANK, TYPING_BANK: TYPING_BANK,
    PUZZLE_BANK: PUZZLE_BANK, CAPTCHA_CHARS: CAPTCHA_CHARS,
    CAPTCHA_FONT: CAPTCHA_FONT, captchaCells: captchaCells,
    CHALLENGE_KINDS: CHALLENGE_KINDS,
    startChallenge: startChallenge, answerChallenge: answerChallenge,
    puzzleState: puzzleState, answerPuzzle: answerPuzzle,
    puzzleForDate: puzzleForDate, setPuzzleOverride: setPuzzleOverride,
    clearPuzzleOverride: clearPuzzleOverride,
    pollsForUser: pollsForUser, votePoll: votePoll,
    upsertPoll: upsertPoll, deletePoll: deletePoll,
    claimsToday: claimsToday, stats: stats, validateDb: validateDb, findUser: findUser, round2: round2,
    apkNeedsUpgrade: apkNeedsUpgrade
  };
});
