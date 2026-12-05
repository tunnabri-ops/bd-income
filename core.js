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


  // Quiz seed: Bangla general knowledge, 20 easy / 20 medium / 20 hard.
  // The original 20 Bangla questions are kept (tagged by content tier);
  // the rest are new. Bangla text lives ONLY in this seed.
  var SEED_QUIZ = [
    // ---- easy (20) ----
    { question: 'বাংলাদেশের রাজধানী কোনটি?', options: ['ঢাকা', 'চট্টগ্রাম', 'খুলনা', 'রাজশাহী'], answer: 0, difficulty: 'easy' },
    { question: 'বাংলাদেশের জাতীয় ফুল কোনটি?', options: ['গোলাপ', 'শাপলা', 'জবা', 'সূর্যমুখী'], answer: 1, difficulty: 'easy' },
    { question: 'বাংলাদেশের জাতীয় পাখি কোনটি?', options: ['কাক', 'শালিক', 'দোয়েল', 'টিয়া'], answer: 2, difficulty: 'easy' },
    { question: 'বাংলাদেশের স্বাধীনতা দিবস কবে?', options: ['১৬ ডিসেম্বর', '২৬ মার্চ', '২১ ফেব্রুয়ারি', '১৪ এপ্রিল'], answer: 1, difficulty: 'easy' },
    { question: 'বাংলাদেশের বিজয় দিবস কবে?', options: ['২৬ মার্চ', '১৫ আগস্ট', '১৬ ডিসেম্বর', '৭ মার্চ'], answer: 2, difficulty: 'easy' },
    { question: 'বাংলা নববর্ষ কোন তারিখে পালিত হয়?', options: ['১ বৈশাখ', '১ জানুয়ারি', '১০ বৈশাখ', '৩০ চৈত্র'], answer: 0, difficulty: 'easy' },
    { question: 'বাংলাদেশের মুদ্রার নাম কী?', options: ['রুপি', 'ডলার', 'টাকা', 'পাউন্ড'], answer: 2, difficulty: 'easy' },
    { question: 'পানির রাসায়নিক সংকেত কোনটি?', options: ['CO2', 'H2O', 'O2', 'NaCl'], answer: 1, difficulty: 'easy' },
    { question: 'সূর্য কোন দিকে ওঠে?', options: ['পশ্চিম', 'উত্তর', 'দক্ষিণ', 'পূর্ব'], answer: 3, difficulty: 'easy' },
    { question: 'এক সপ্তাহে কত দিন থাকে?', options: ['৫ দিন', '৬ দিন', '৭ দিন', '৮ দিন'], answer: 2, difficulty: 'easy' },
    { question: 'বাংলাদেশের জাতীয় খেলা কোনটি?', options: ['ক্রিকেট', 'ফুটবল', 'কাবাডি', 'ব্যাডমিন্টন'], answer: 2, difficulty: 'easy' },
    { question: 'ঢাকা কোন নদীর তীরে অবস্থিত?', options: ['বুড়িগঙ্গা', 'পদ্মা', 'মেঘনা', 'কর্ণফুলী'], answer: 0, difficulty: 'easy' },
    { question: '১০০০ মিলিলিটারে কত লিটার হয়?', options: ['১ লিটার', '২ লিটার', '১০ লিটার', '০.৫ লিটার'], answer: 0, difficulty: 'easy' },
    { question: 'বাংলাদেশের জাতীয় সংগীতের রচয়িতা কে?', options: ['কাজী নজরুল ইসলাম', 'রবীন্দ্রনাথ ঠাকুর', 'জসীমউদ্দীন', 'সুকান্ত ভট্টাচার্য'], answer: 1, difficulty: 'easy' },
    { question: 'কম্পিউটারের মস্তিষ্ক বলা হয় কোনটিকে?', options: ['মনিটর', 'কিবোর্ড', 'CPU', 'মাউস'], answer: 2, difficulty: 'easy' },
    { question: 'বাংলাদেশে মোট কয়টি বিভাগ আছে?', options: ['৬', '৭', '৮', '৯'], answer: 2, difficulty: 'easy' },
    { question: 'বাংলাদেশের জাতীয় পশু কোনটি?', options: ['সিংহ', 'রয়েল বেঙ্গল টাইগার', 'হরিণ', 'হাতি'], answer: 1, difficulty: 'easy' },
    { question: 'এক বছরে কত মাস থাকে?', options: ['১০ মাস', '১১ মাস', '১২ মাস', '১৩ মাস'], answer: 2, difficulty: 'easy' },
    { question: 'পৃথিবীর সবচেয়ে বড় মহাসাগর কোনটি?', options: ['আটলান্টিক মহাসাগর', 'ভারত মহাসাগর', 'প্রশান্ত মহাসাগর', 'আর্কটিক মহাসাগর'], answer: 2, difficulty: 'easy' },
    { question: '১৫ + ২৫ = কত?', options: ['৩০', '৩৫', '৪০', '৪৫'], answer: 2, difficulty: 'easy' },
    // ---- medium (20) ----
    { question: 'বাংলাদেশের সবচেয়ে বড় নদী কোনটি?', options: ['যমুনা', 'মেঘনা', 'পদ্মা', 'ব্রহ্মপুত্র'], answer: 1, difficulty: 'medium' },
    { question: 'বাংলাদেশের সর্বোচ্চ পর্বতশৃঙ্গ কোনটি?', options: ['কেওক্রাডং', 'সাকা হাফং', 'তাজিংডং', 'মারায়ং তং'], answer: 1, difficulty: 'medium' },
    { question: 'মানবদেহের সবচেয়ে বড় অঙ্গ কোনটি?', options: ['হৃৎপিণ্ড', 'যকৃত', 'ত্বক', 'মস্তিষ্ক'], answer: 2, difficulty: 'medium' },
    { question: 'চাঁদ পৃথিবীর চারদিকে ঘুরতে প্রায় কত দিন লাগে?', options: ['৭ দিন', '১৫ দিন', '২৭ দিন', '৩৬৫ দিন'], answer: 2, difficulty: 'medium' },
    { question: 'বাংলাদেশের প্রথম রাষ্ট্রপতি কে ছিলেন?', options: ['তাজউদ্দীন আহমদ', 'শেখ মুজিবুর রহমান', 'জিয়াউর রহমান', 'হুসেইন মুহাম্মদ এরশাদ'], answer: 1, difficulty: 'medium' },
    { question: 'বাংলাদেশের সংবিধান কার্যকর হয় কোন সালে?', options: ['১৯৭১', '১৯৭২', '১৯৭৩', '১৯৭৫'], answer: 1, difficulty: 'medium' },
    { question: 'ভাষা আন্দোলন কোন সালে হয়েছিল?', options: ['১৯৫২', '১৯৪৮', '১৯৬৯', '১৯৭১'], answer: 0, difficulty: 'medium' },
    { question: 'সুন্দরবন কোন দুটি দেশে বিস্তৃত?', options: ['বাংলাদেশ ও মিয়ানমার', 'ভারত ও নেপাল', 'বাংলাদেশ ও ভারত', 'বাংলাদেশ ও ভুটান'], answer: 2, difficulty: 'medium' },
    { question: 'আয়তনে বাংলাদেশের সবচেয়ে বড় জেলা কোনটি?', options: ['ঢাকা', 'চট্টগ্রাম', 'খুলনা', 'রাঙামাটি'], answer: 3, difficulty: 'medium' },
    { question: 'সালোকসংশ্লেষণের জন্য উদ্ভিদ কোন গ্যাস গ্রহণ করে?', options: ['অক্সিজেন', 'নাইট্রোজেন', 'কার্বন ডাই-অক্সাইড', 'হাইড্রোজেন'], answer: 2, difficulty: 'medium' },
    { question: 'মানবদেহে ইনসুলিন কোন অঙ্গ থেকে নিঃসৃত হয়?', options: ['যকৃত', 'বৃক্ক', 'প্লীহা', 'অগ্ন্যাশয়'], answer: 3, difficulty: 'medium' },
    { question: 'পৃথিবীর সবচেয়ে দীর্ঘ নদী কোনটি?', options: ['আমাজন', 'নীল', 'ইয়াংসি', 'মিসিসিপি'], answer: 1, difficulty: 'medium' },
    { question: '১২ × ৮ = কত?', options: ['৯৬', '৮৮', '১০৪', '১০৮'], answer: 0, difficulty: 'medium' },
    { question: 'একটি ত্রিভুজের তিন কোণের সমষ্টি কত?', options: ['৯০ ডিগ্রি', '১৮০ ডিগ্রি', '২৭০ ডিগ্রি', '৩৬০ ডিগ্রি'], answer: 1, difficulty: 'medium' },
    { question: '‘সোনার তরী’ কাব্যগ্রন্থের রচয়িতা কে?', options: ['কাজী নজরুল ইসলাম', 'জীবনানন্দ দাশ', 'রবীন্দ্রনাথ ঠাকুর', 'সুকান্ত ভট্টাচার্য'], answer: 2, difficulty: 'medium' },
    { question: 'বাংলাদেশের জাতীয় কবি কে?', options: ['রবীন্দ্রনাথ ঠাকুর', 'কাজী নজরুল ইসলাম', 'জসীমউদ্দীন', 'শামসুর রাহমান'], answer: 1, difficulty: 'medium' },
    { question: 'কোনটি বাংলাদেশের একটি সমুদ্রবন্দর?', options: ['নারায়ণগঞ্জ', 'আরিচা', 'সিরাজগঞ্জ', 'মোংলা'], answer: 3, difficulty: 'medium' },
    { question: 'সৌরজগতের সবচেয়ে বড় গ্রহ কোনটি?', options: ['শনি', 'নেপচুন', 'বৃহস্পতি', 'পৃথিবী'], answer: 2, difficulty: 'medium' },
    { question: 'স্বাভাবিক চাপে পানির স্ফুটনাঙ্ক কত?', options: ['৮০ ডিগ্রি সেলসিয়াস', '৯০ ডিগ্রি সেলসিয়াস', '১০০ ডিগ্রি সেলসিয়াস', '১২০ ডিগ্রি সেলসিয়াস'], answer: 2, difficulty: 'medium' },
    { question: 'বাংলাদেশের মুক্তিযুদ্ধ প্রায় কত মাস স্থায়ী হয়েছিল?', options: ['৩ মাস', '৬ মাস', '৯ মাস', '১২ মাস'], answer: 2, difficulty: 'medium' },
    // ---- hard (20) ----
    { question: 'বাংলাদেশের সংবিধানের কোন অনুচ্ছেদে রাষ্ট্রভাষা বাংলা বলা হয়েছে?', options: ['অনুচ্ছেদ ২', 'অনুচ্ছেদ ৩', 'অনুচ্ছেদ ৪', 'অনুচ্ছেদ ৫'], answer: 1, difficulty: 'hard' },
    { question: 'ছয় দফা দাবি কোন সালে উত্থাপিত হয়?', options: ['১৯৬৬', '১৯৬৪', '১৯৬৯', '১৯৭০'], answer: 0, difficulty: 'hard' },
    { question: 'ঐতিহাসিক আগরতলা মামলা কোন সালে দায়ের করা হয়?', options: ['১৯৬৬', '১৯৬৮', '১৯৭০', '১৯৭১'], answer: 1, difficulty: 'hard' },
    { question: 'বাংলাদেশের প্রথম প্রধানমন্ত্রী কে ছিলেন?', options: ['তাজউদ্দীন আহমদ', 'শেখ মুজিবুর রহমান', 'ক্যাপ্টেন মনসুর আলী', 'খন্দকার মোশতাক আহমদ'], answer: 0, difficulty: 'hard' },
    { question: 'মুক্তিযুদ্ধে বীরশ্রেষ্ঠ উপাধি পেয়েছেন মোট কতজন?', options: ['৫ জন', '৭ জন', '৯ জন', '১১ জন'], answer: 1, difficulty: 'hard' },
    { question: 'আয়তনে বাংলাদেশের সবচেয়ে ছোট জেলা কোনটি?', options: ['মুন্সীগঞ্জ', 'ঢাকা', 'নারায়ণগঞ্জ', 'ফেনী'], answer: 2, difficulty: 'hard' },
    { question: 'কর্ণফুলী নদীর উৎপত্তি কোন পাহাড় থেকে?', options: ['গারো পাহাড়', 'খাসিয়া পাহাড়', 'চিম্বুক পাহাড়', 'লুসাই পাহাড়'], answer: 3, difficulty: 'hard' },
    { question: 'বাংলাদেশের কোন জেলায় চা বাগানের সংখ্যা সবচেয়ে বেশি?', options: ['সিলেট', 'হবিগঞ্জ', 'মৌলভীবাজার', 'চট্টগ্রাম'], answer: 2, difficulty: 'hard' },
    { question: '‘হাজার বছর ধরে’ উপন্যাসের রচয়িতা কে?', options: ['জহির রায়হান', 'শওকত ওসমান', 'সৈয়দ ওয়ালীউল্লাহ', 'আখতারুজ্জামান ইলিয়াস'], answer: 0, difficulty: 'hard' },
    { question: '‘লালসালু’ উপন্যাসের লেখক কে?', options: ['মানিক বন্দ্যোপাধ্যায়', 'তারাশঙ্কর বন্দ্যোপাধ্যায়', 'বিভূতিভূষণ বন্দ্যোপাধ্যায়', 'সৈয়দ ওয়ালীউল্লাহ'], answer: 3, difficulty: 'hard' },
    { question: 'কাজী নজরুল ইসলামের প্রথম কাব্যগ্রন্থ কোনটি?', options: ['বিষের বাঁশি', 'সাম্যবাদী', 'অগ্নিবীণা', 'দোলনচাঁপা'], answer: 2, difficulty: 'hard' },
    { question: 'রবীন্দ্রনাথ ঠাকুর কোন সালে নোবেল পুরস্কার পান?', options: ['১৯০১', '১৯১৩', '১৯২১', '১৯৩০'], answer: 1, difficulty: 'hard' },
    { question: 'কোন মৌলের পারমাণবিক সংখ্যা ২৬?', options: ['তামা', 'নিকেল', 'দস্তা', 'লোহা'], answer: 3, difficulty: 'hard' },
    { question: 'মানবদেহের সবচেয়ে ছোট হাড় কোনটি?', options: ['ফিমার', 'স্টেপিস', 'টিবিয়া', 'হিউমেরাস'], answer: 1, difficulty: 'hard' },
    { question: 'শূন্য মাধ্যমে আলোর বেগ প্রায় কত?', options: ['সেকেন্ডে প্রায় ৩০ হাজার কিলোমিটার', 'সেকেন্ডে প্রায় ১ লাখ কিলোমিটার', 'সেকেন্ডে প্রায় ৩ লাখ কিলোমিটার', 'সেকেন্ডে প্রায় ১০ লাখ কিলোমিটার'], answer: 2, difficulty: 'hard' },
    { question: '১৭-এর বর্গ কত?', options: ['২৭৯', '২৮৯', '২৯৯', '৩০৯'], answer: 1, difficulty: 'hard' },
    { question: 'একটি সংখ্যার ২০% = ৫০ হলে সংখ্যাটি কত?', options: ['২৫০', '২০০', '৩০০', '৪০০'], answer: 0, difficulty: 'hard' },
    { question: 'পৃথিবীর বায়ুমণ্ডলে সবচেয়ে বেশি পরিমাণে থাকা গ্যাস কোনটি?', options: ['অক্সিজেন', 'কার্বন ডাই-অক্সাইড', 'আর্গন', 'নাইট্রোজেন'], answer: 3, difficulty: 'hard' },
    { question: 'বাংলাদেশের প্রথম স্যাটেলাইটের নাম কী?', options: ['বাংলাদেশ-১', 'বিজয়-১', 'বঙ্গবন্ধু-১', 'স্বাধীনতা-১'], answer: 2, difficulty: 'hard' },
    { question: 'উলানবাটার কোন দেশের রাজধানী?', options: ['কাজাখস্তান', 'মঙ্গোলিয়া', 'কিরগিজস্তান', 'তাজিকিস্তান'], answer: 1, difficulty: 'hard' }
  ];
  SEED_QUIZ.forEach(function (q) { Object.freeze(q.options); Object.freeze(q); });
  Object.freeze(SEED_QUIZ);
  var QUIZ_DIFFICULTIES = ['easy', 'medium', 'hard'];
  // English text of the original 20 seed questions (briefly shipped
  // before the quiz went back to Bangla) -> index into SEED_QUIZ.
  // Lets migration restore those stored questions to Bangla instead
  // of duplicating them. Answer index is unchanged by the mapping.
  var LEGACY_ENGLISH_QUIZ = {
    'What is the capital of Bangladesh?': 0,
    'What is the national flower of Bangladesh?': 1,
    'What is the national bird of Bangladesh?': 2,
    'When is the Independence Day of Bangladesh?': 3,
    'When is the Victory Day of Bangladesh?': 4,
    'On which date is Bengali New Year celebrated?': 5,
    'Which is the largest river in Bangladesh?': 20,
    'What is the currency of Bangladesh?': 6,
    'What is the chemical formula of water?': 7,
    'In which direction does the sun rise?': 8,
    'How many days are there in a week?': 9,
    'What is the national sport of Bangladesh?': 10,
    'Dhaka is located on the bank of which river?': 11,
    'Which is the highest peak in Bangladesh?': 21,
    'What is the largest organ of the human body?': 22,
    'How many liters are there in 1000 milliliters?': 12,
    'Who wrote the national anthem of Bangladesh?': 13,
    'Which part is called the brain of the computer?': 14,
    'How many divisions are there in Bangladesh in total?': 15,
    'About how many days does the Moon take to orbit the Earth?': 23
  };
  function quizDifficulty(q) {
    return q && QUIZ_DIFFICULTIES.indexOf(q.difficulty) !== -1 ? q.difficulty : 'easy';
  }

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
      referralBonus: 10, quizReward: 1, quizRewardMedium: 2, quizRewardHard: 3,
      quizDailyFree: 10, quizDailyPlus: 15, quizDailyPro: 20,
      quizDailyPremium: 25, quizDailyUltra: 30,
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
      version: 7, settings: defaultSettings(), users: [], ledger: [],
      referrals: [], claims: [], withdraws: [],
      quizQuestions: SEED_QUIZ.map(function (q, i) {
        return { id: 'quiz_' + (i + 1), question: q.question, options: q.options.slice(),
          answer: q.answer, difficulty: q.difficulty, active: true };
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
    // v7 quiz settings: keep stored values inside their valid range.
    ['quizReward', 'quizRewardMedium', 'quizRewardHard'].forEach(function (k) {
      var v = Number(db.settings[k]);
      db.settings[k] = isNaN(v) || v < 0 ? defaults[k] : round2(v);
    });
    ['quizDailyFree', 'quizDailyPlus', 'quizDailyPro',
     'quizDailyPremium', 'quizDailyUltra'].forEach(function (k) {
      var v = Math.floor(Number(db.settings[k]));
      db.settings[k] = isNaN(v) ? defaults[k] : Math.min(50, Math.max(1, v));
    });
    // v7 quiz seed: tag stored questions with difficulty (matched by
    // seed text; a valid admin-set difficulty is kept, anything else
    // defaults to easy), restore the briefly-English originals to
    // Bangla, and on upgrade add any seed questions still missing.
    var seedByText = {};
    SEED_QUIZ.forEach(function (q) { seedByText[q.question] = q; });
    db.quizQuestions.forEach(function (q) {
      var legacyIdx = LEGACY_ENGLISH_QUIZ[q.question];
      var seedQ = seedByText[q.question] ||
        (legacyIdx !== undefined ? SEED_QUIZ[legacyIdx] : undefined);
      if (seedQ && q.question !== seedQ.question) {
        q.question = seedQ.question;
        q.options = seedQ.options.slice();
        if (!(q.answer >= 0 && q.answer <= 3)) q.answer = seedQ.answer;
      }
      if (QUIZ_DIFFICULTIES.indexOf(q.difficulty) === -1) {
        q.difficulty = seedQ ? seedQ.difficulty : 'easy';
      }
    });
    if (oldVersion < 7) {
      var haveText = {}, haveId = {};
      db.quizQuestions.forEach(function (q) { haveText[q.question] = true; haveId[q.id] = true; });
      SEED_QUIZ.forEach(function (q, i) {
        if (haveText[q.question]) return;
        var id = 'quiz_' + (i + 1);
        if (haveId[id]) id = uid('quiz');
        haveId[id] = true;
        db.quizQuestions.push({ id: id, question: q.question,
          options: q.options.slice(), answer: q.answer,
          difficulty: q.difficulty, active: true });
      });
    }
    db.withdraws.forEach(function (w) { if (w.operator === undefined) w.operator = null; });
    db.referrals.forEach(function (r) {
      if (!r.status) { r.status = 'paid'; r.paidAt = r.createdAt; }
      if (r.sameNetwork === undefined) r.sameNetwork = false;
    });
    db.version = 7;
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
      return 'You have reached today\'s earning limit. You can earn again tomorrow.';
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
      return 'Please wait a moment, then try again.';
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
  // Daily task limits scale with the active plan: free x1,
  // plus x1.5, pro x2, premium x2.5, ultra x3 (rounded up).
  // Admin settings hold the free (base) values. The daily earning
  // cap scales the same way (ultra: 100 x3 = 300). Quiz has its own
  // per-plan settings (10/15/20/25/30) and is not multiplied.
  var PLAN_LIMIT_MULTIPLIERS = {
    free: 1, plus: 1.5, pro: 2, premium: 2.5, ultra: 3
  };
  function planLimitMultiplier(plan) {
    var id = typeof plan === 'string' ? plan : plan && plan.id;
    return PLAN_LIMIT_MULTIPLIERS[id] || 1;
  }
  // Effective daily limit for a base (free) limit. `user` may be a
  // user object or null; expired plan = free.
  function effectiveDailyLimit(db, user, baseLimit, now) {
    var base = Math.max(0, Math.floor(Number(baseLimit)) || 0);
    if (!base) return 0;
    var plan = user ? activePlan(db, user, now) : null;
    return Math.ceil(base * planLimitMultiplier(plan));
  }
  function effectiveEarningCap(db, userId, now) {
    var cap = round2(db.settings.dailyEarningCap);
    if (!(cap > 0)) return 0;
    var user = userId ? findUser(db, userId) : null;
    var plan = user ? activePlan(db, user, now) : null;
    return round2(cap * planLimitMultiplier(plan));
  }
  // Effective limits snapshot for state/UI left-counts.
  function effectiveDailyLimits(db, userId, now) {
    var user = userId ? findUser(db, userId) : null;
    var s = db.settings;
    return {
      quiz: quizDailyLimitForUser(db, userId, now),
      ad: effectiveDailyLimit(db, user, s.adDailyLimit, now),
      spin: effectiveDailyLimit(db, user, s.spinDailyLimit, now),
      scratch: effectiveDailyLimit(db, user, s.scratchDailyLimit, now),
      mystery: effectiveDailyLimit(db, user, s.mysteryDailyLimit, now),
      math: effectiveDailyLimit(db, user, s.mathDailyLimit, now),
      memory: effectiveDailyLimit(db, user, s.memoryDailyLimit, now),
      hourly: effectiveDailyLimit(db, user, s.hourlyDailyLimit, now),
      dailyEarningCap: effectiveEarningCap(db, userId, now),
      planLimitMultiplier: planLimitMultiplier(
        user ? activePlan(db, user, now) : null)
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
        if (bonus > 0) addLedger(db, user, 'level', bonus, 'Level ' + user.level + ' bonus', now);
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
      addLedger(db, referrer, 'referral', pending.amount, 'Referral bonus — ' + user.name, now);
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
        if (referrer2 && !referrer2.banned && !sameNet2 && commission2 >= 0.01) {
          addLedger(db, referrer2, 'commission2', commission2,
            'Level 2 referral commission — ' + user.name, now, { referredId: user.id });
        }
      }
    }
    if (amount > 0 && CAMPAIGN_TYPES[type] && db.settings.campaignEnabled) {
      var campPct = Math.min(100, Math.max(0,
        Number(db.settings.campaignBonusPercent) || 0));
      var campBonus = round2(amount * campPct / 100);
      if (campBonus >= 0.01) {
        addLedger(db, user, 'campaign', campBonus,
          'Campaign bonus' + (db.settings.campaignTitle
            ? ' — ' + db.settings.campaignTitle : ''), now);
      }
    }
    if (amount > 0 && PLAN_TYPES[type]) {
      var plan = activePlan(db, user, now);
      if (plan && plan.bonusPercent > 0) {
        var planBonus = round2(amount * plan.bonusPercent / 100);
        if (planBonus >= 0.01) {
          addLedger(db, user, 'plan', planBonus,
            plan.name + ' plan bonus', now);
        }
      }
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
    if (!input.passHash) return fail('Enter a password.');
    if (db.users.some(function (u) { return u.email === email; })) return fail('An account with this email already exists. Please log in.');
    if (db.users.some(function (u) { return u.phone === phone; })) return fail('An account with this mobile number already exists. Please log in.');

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
    if (!user || user.passHash !== input.passHash) return fail('Incorrect email/number or password. Please try again.');
    if (user.banned) return fail('Your account has been banned. Please contact support.');
    return ok({ user: user });
  }

  function confirmTelegram(db, userId, now) {
    var user = findUser(db, userId);
    if (!user) return fail('User not found.');
    user.telegramJoined = true;
    user.telegramJoinedAt = new Date(now || Date.now()).toISOString();
    maybePayReferral(db, user, now);
    return ok({ user: user });
  }

  function verifyTelegramBot(db, code, now) {
    var clean = String(code || '').trim().toUpperCase();
    var user = db.users.find(function (u) { return u.telegramVerifyCode === clean; });
    if (!user) return fail('The verification code is not valid.');
    var wasJoined = user.telegramJoined;
    user.telegramJoined = true;
    user.telegramJoinedAt = user.telegramJoinedAt || new Date(now || Date.now()).toISOString();
    if (!wasJoined) {
      addNotification(db, user.id, 'Telegram verification complete',
        'Your Telegram join has been verified. You can start earning now.', 'telegram', now);
    }
    maybePayReferral(db, user, now);
    return ok({ user: user, alreadyJoined: wasJoined });
  }

  function guardEarn(db, userId, now) {
    var user = findUser(db, userId);
    if (!user) return { error: 'User not found.' };
    if (user.banned) return { error: 'Your account has been banned.' };
    if (!user.telegramJoined) return { error: 'Join the Telegram channel first, then you can start earning.' };
    var cap = effectiveEarningCap(db, userId, now);
    if (cap > 0 && earnedToday(db, userId, now) >= cap) {
      return { error: 'You have reached today\'s earning limit. You can earn again tomorrow.' };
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
    pro: 'quizDailyPro', premium: 'quizDailyPremium', ultra: 'quizDailyUltra' };
  var QUIZ_DAILY_DEFAULTS = { free: 10, plus: 15, pro: 20, premium: 25, ultra: 30 };
  // Daily quiz questions for this user, by active plan (expired = free).
  function quizDailyLimitForUser(db, userId, now) {
    var user = userId ? findUser(db, userId) : null;
    var plan = user ? activePlan(db, user, now) : null;
    var planId = plan ? plan.id : 'free';
    var v = Math.floor(Number(db.settings[QUIZ_DAILY_KEYS[planId]]));
    if (isNaN(v)) return QUIZ_DAILY_DEFAULTS[planId];
    return Math.min(50, Math.max(1, v));
  }
  // State for the quiz screen: tier, lifetime correct count, next
  // tier threshold, today's plan limit/remaining, and the questions
  // to offer (active, not answered today, current tier first; other
  // tiers only as fallback when the current tier is exhausted today,
  // nearest tier first). Answers are never exposed here.
  function quizState(db, userId, now) {
    var total = quizCorrectTotal(db, userId);
    var tier = quizTierFor(total);
    var limit = quizDailyLimitForUser(db, userId, now);
    var answeredToday = userId ? claimsToday(db, userId, 'quiz', now) : [];
    var answeredIds = {};
    answeredToday.forEach(function (c) { answeredIds[c.refId] = true; });
    var pool = db.quizQuestions.filter(function (q) {
      return q.active && !answeredIds[q.id];
    });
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
      quizDailyLimitForUser: limit,
      quizLeftToday: Math.max(0, limit - answeredToday.length),
      quizDoneToday: answeredToday.length,
      quizQuestions: offered.map(function (q) {
        return { id: q.id, question: q.question, options: q.options.slice(),
          difficulty: quizDifficulty(q) };
      })
    };
  }

  function answerQuiz(db, userId, questionId, optionIndex, now) {
    var g = guardEarn(db, userId, now); if (g.error) return fail(g.error);
    var cdErr = cooldownError(db, userId, now); if (cdErr) return fail(cdErr);

    var q = db.quizQuestions.find(function (x) { return x.id === questionId && x.active; });
    if (!q) return fail('Question not found.');
    var today = claimsToday(db, userId, 'quiz', now);
    if (today.some(function (c) { return c.refId === questionId; })) return fail('You have already answered this question today.');
    if (today.length >= quizDailyLimitForUser(db, userId, now)) return fail('You have reached today\'s quiz limit. Please try again tomorrow.');
    var wrongLimit = Math.max(0, Math.floor(Number(db.settings.quizWrongLimit)) || 0);
    if (wrongLimit > 0 &&
        today.filter(function (c) { return !c.correct; }).length >= wrongLimit) {
      return fail('You have given too many wrong answers today. You can play the quiz again tomorrow.');
    }
    var correct = Number(optionIndex) === q.answer;
    var difficulty = quizDifficulty(q);
    var reward = correct ? quizRewardFor(db, difficulty) : 0;
    var capErr = capError(db, userId, reward, now); if (capErr) return fail(capErr);
    addClaim(db, userId, 'quiz', questionId, reward, now, { correct: correct });
    if (reward > 0) addLedger(db, g.user, 'quiz', reward, 'Quiz — correct answer', now);
    maybePayReferral(db, g.user, now);
    var st = quizState(db, userId, now);
    return ok({ correct: correct, reward: reward, correctOption: q.answer,
      balance: g.user.balance, difficulty: difficulty,
      quizTier: st.quizTier, quizCorrectTotal: st.quizCorrectTotal,
      quizNextTierAt: st.quizNextTierAt,
      quizDailyLimitForUser: st.quizDailyLimitForUser,
      quizLeftToday: st.quizLeftToday });
  }

  var TASK_LISTS = { ad: 'adTasks', youtube: 'ytTasks', social: 'socialTasks', video: 'videoTasks' };
  var TASK_LABELS = { ad: 'Watch ad — ', youtube: 'YouTube task — ', social: 'Social task — ', video: 'Watch video — ' };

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
      if (today.length >= effectiveDailyLimit(db, g.user, db.settings.adDailyLimit, now)) return fail('You have reached today\'s ad watching limit.');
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
    } else if (kind === 'video') {
      var limit = effectiveDailyLimit(db, g.user,
        Math.max(1, Math.floor(task.dailyLimit) || 1), now);
      if (todayThis.length >= limit) return fail('You have reached today\'s limit for this video.');
    }
    var reward = round2(task.reward);
    if (!(reward > 0)) return fail('The task reward is not valid.');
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
    if (prize > 0) addLedger(db, g.user, 'spin', prize, 'Spin reward', now);
    maybePayReferral(db, g.user, now);
    return ok({ prize: prize, segmentIndex: idx, balance: g.user.balance, spinsLeft: spinLimit - today.length - 1 });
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
    g.user.checkinStreak = g.user.lastCheckinDate === yesterday ? (g.user.checkinStreak || 0) + 1 : 1;
    g.user.lastCheckinDate = today;
    var reward = round2(db.settings.checkinReward);
    var streakBonus = g.user.checkinStreak % 7 === 0 ? round2(db.settings.checkinStreakBonus) : 0;
    var total = round2(reward + streakBonus);
    var capErr = capError(db, userId, total, now); if (capErr) return fail(capErr);
    addClaim(db, userId, 'checkin', null, total, now);
    if (total > 0) addLedger(db, g.user, 'checkin', total,
      'Daily check-in (' + g.user.checkinStreak + '-day streak)' + (streakBonus ? ' + 7-day bonus' : ''), now);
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
    return ok({ prize: prize, balance: g.user.balance, left: scratchLimit - today.length - 1 });
  }

  function redeemPromo(db, userId, code, now) {
    var g = guardEarn(db, userId, now); if (g.error) return fail(g.error);
    var clean = String(code || '').trim().toUpperCase();
    if (!clean) return fail('Enter a promo code.');
    var promo = db.promoCodes.find(function (p) { return p.code === clean; });
    if (!promo || !promo.active) return fail('The promo code is not valid or is inactive.');
    if (promo.expiresAt && promo.expiresAt < dhakaDate(now)) return fail('This promo code has expired.');
    if (db.promoRedemptions.some(function (r) { return r.promoId === promo.id && r.userId === userId; })) {
      return fail('You have already used this promo code.');
    }
    if (promo.maxUses > 0 && promo.usedCount >= promo.maxUses) return fail('This promo code has reached its usage limit.');
    var amount = round2(promo.amount);
    var capErr = capError(db, userId, amount, now); if (capErr) return fail(capErr);
    promo.usedCount = (promo.usedCount || 0) + 1;
    db.promoRedemptions.push({
      id: uid('promo'), promoId: promo.id, userId: userId, amount: amount,
      createdAt: new Date(now || Date.now()).toISOString()
    });
    addLedger(db, g.user, 'promo', amount, 'Promo code — ' + clean, now);
    return ok({ amount: amount, balance: g.user.balance });
  }

  function submitProof(db, userId, input, now) {
    var g = guardEarn(db, userId, now); if (g.error) return fail(g.error);
    input = input || {};
    var task = db.proofTasks.find(function (t) { return t.id === input.taskId && t.active; });
    if (!task) return fail('Task not found or inactive.');
    var text = String(input.proofText || '').trim().slice(0, 1000);
    var url = String(input.proofUrl || '').trim();
    var image = typeof input.proofImage === 'string' && input.proofImage.indexOf('data:image/') === 0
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
    if (approve && user && user.banned) {
      return fail('The user account is banned — it cannot be approved.');
    }
    if (approve && user && task) {
      var capErr = capError(db, user.id, round2(task.reward), now);
      if (capErr) return fail('The user has reached today\'s earning limit — approve it tomorrow.');
    }
    sub.status = approve ? 'approved' : 'rejected';
    sub.adminNote = String(note || '').slice(0, 300);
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
    if (!/^\d{4}-\d{2}-\d{2}$/.test(target)) return fail('The week date is not valid.');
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
    if (!/^\d{4}-\d{2}-\d{2}$/.test(target)) return fail('The week date is not valid.');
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
    if (prize > 0) addLedger(db, g.user, 'mystery', prize, 'Mystery box reward', now);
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
    var g = guardEarn(db, userId, now); if (g.error) return fail(g.error);
    var cdErr = cooldownError(db, userId, now); if (cdErr) return fail(cdErr);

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
    var g = guardEarn(db, userId, now); if (g.error) return fail(g.error);
    var cdErr = cooldownError(db, userId, now); if (cdErr) return fail(cdErr);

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
    var minAmount = withdrawMinFor(db, userId).minWithdrawForUser;
    if (amount < minAmount) {
      return fail('The minimum withdrawal amount is ' + minAmount + ' TK.');
    }
    if (amount > user.balance) return fail('You do not have that much in your balance. Your balance is ' + user.balance + ' TK.');
    var nowMs = now || Date.now();
    if (db.withdraws.some(function (w) {
      return w.userId === userId && w.status === 'pending';
    })) {
      return fail('You have a withdrawal request waiting for review. You can request again once it is processed.');
    }
    var minDays = Math.max(0, Math.floor(Number(db.settings.withdrawMinAccountDays)) || 0);
    if (minDays > 0 &&
        nowMs - new Date(user.createdAt).getTime() < minDays * 86400000) {
      return fail('You can withdraw ' + minDays +
        ' days after opening your account. Please wait.');
    }
    var minRefs = Math.max(0, Math.floor(Number(db.settings.withdrawMinReferrals)) || 0);
    if (minRefs > 0 && paidReferralCount(db, userId) < minRefs) {
      return fail('You need at least ' + minRefs +
        ' successful referrals to withdraw. Your successful referrals: ' +
        paidReferralCount(db, userId) + '.');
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
        return fail('Please wait ' + waitDays + ' more days before withdrawing again.');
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
      'Withdraw request — ' + (method === 'recharge' ? 'Recharge ' + operator : method) + ' ' + w.number, now);
    return ok({ withdraw: w, balance: user.balance });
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
      else addLedger(db, user, 'withdraw_refund', w.amount, 'Withdrawal cancelled — money refunded', now);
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
    if (!user) return fail('User not found.');
    if (user.banned) return fail('Your account has been banned.');
    input = input || {};
    var def = planDef(String(input.plan || '').toLowerCase());
    if (!def) return fail('Choose a valid plan.');
    if (!String(db.settings.planPaymentNumber || '').trim()) {
      return fail('The payment number has not been set yet. Please contact support.');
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
      senderNumber: sender, trxId: trxId, status: 'pending',
      createdAt: new Date(now || Date.now()).toISOString(), processedAt: null
    };
    if (!(order.amount > 0)) return fail('The plan price is not valid. Please contact support.');
    db.planOrders.push(order);
    return ok({ order: order });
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
      user.plan = 'free'; user.planExpiresAt = null;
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

  function setBanned(db, userId, banned) {
    var user = findUser(db, userId);
    if (!user) return fail('User not found.');
    user.banned = !!banned;
    return ok({ user: user });
  }

  var NUMERIC_SETTINGS = ['referralBonus', 'quizReward', 'quizRewardMedium',
    'quizRewardHard', 'quizDailyFree', 'quizDailyPlus', 'quizDailyPro',
    'quizDailyPremium', 'quizDailyUltra', 'adDailyLimit',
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
        if (/^quizDaily(Free|Plus|Pro|Premium|Ultra)$/.test(k) && (v < 1 || v > 50)) {
          return fail(k + ' must be between 1 and 50.');
        }
        db.settings[k] = /Limit|Target|Days|Seconds|Referrals|^quizDaily/.test(k) ? Math.floor(v) : round2(v);
      }
    }
    if (patch.telegramUrl !== undefined) {
      if (!validUrl(patch.telegramUrl)) return fail('Enter a valid Telegram link.');
      db.settings.telegramUrl = String(patch.telegramUrl).trim();
    }
    if (patch.telegramBotUsername !== undefined) {
      var botName = String(patch.telegramBotUsername).trim().replace(/^@/, '');
      if (botName && !/^[A-Za-z0-9_]{5,32}$/.test(botName)) {
        return fail('Enter a valid Telegram bot username (for example: bd_income_bot).');
      }
      db.settings.telegramBotUsername = botName;
    }
    if (patch.notice !== undefined) db.settings.notice = String(patch.notice).slice(0, 500);
    if (patch.supportWhatsapp !== undefined) {
      db.settings.supportWhatsapp = String(patch.supportWhatsapp).trim().slice(0, 200);
    }
    if (patch.supportTelegram !== undefined) {
      var st = String(patch.supportTelegram).trim();
      if (st && !validUrl(st)) return fail('Enter a valid support Telegram link.');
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
        return fail('Enter a valid 11-digit plan payment number or leave it empty.');
      }
      db.settings.planPaymentNumber = payNum;
    }
    if (patch.planPaymentMethod !== undefined) {
      var payMethod = String(patch.planPaymentMethod).trim();
      if (payMethod !== 'bKash' && payMethod !== 'Nagad') {
        return fail('Choose bKash or Nagad as the plan payment method.');
      }
      db.settings.planPaymentMethod = payMethod;
    }
    if (patch.adminPasswordHash) db.settings.adminPasswordHash = patch.adminPasswordHash;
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
    var key = kind === 'ad' ? 'adTasks' : 'ytTasks';
    var before = db[key].length;
    db[key] = db[key].filter(function (t) { return t.id !== id; });
    return db[key].length < before ? ok({}) : fail('Task not found.');
  }

  function upsertExtraTask(db, kind, input) {
    input = input || {};
    if (kind !== 'social' && kind !== 'video') return fail('The task type is not valid.');
    var list = kind === 'social' ? db.socialTasks : db.videoTasks;
    if (!String(input.title || '').trim()) return fail('Enter a title.');
    if (!validUrl(input.url)) return fail('Enter a valid link (starting with https://).');
    var seconds = Math.floor(Number(input.seconds));
    if (!(seconds >= 3 && seconds <= 600)) return fail('Set the wait time between 3 and 600 seconds.');
    var reward = round2(input.reward);
    if (!(reward > 0)) return fail('The reward amount is not valid.');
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
    return db[key].length < before ? ok({}) : fail('Task not found.');
  }

  function upsertPromo(db, input) {
    input = input || {};
    var code = String(input.code || '').trim().toUpperCase();
    if (!/^[A-Z0-9_-]{3,30}$/.test(code)) return fail('Enter a code of 3-30 English letters/numbers.');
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
    return db.proofTasks.length < before ? ok({}) : fail('Task not found.');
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
    return !!(db && (db.version === 1 || db.version === 2 || db.version === 3 || db.version === 4 || db.version === 5 || db.version === 6 || db.version === 7) &&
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
    SEED_QUIZ: SEED_QUIZ, QUIZ_DIFFICULTIES: QUIZ_DIFFICULTIES,
    quizState: quizState, quizTierFor: quizTierFor,
    quizCorrectTotal: quizCorrectTotal, quizRewardFor: quizRewardFor,
    quizDailyLimitForUser: quizDailyLimitForUser,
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
    planLimitMultiplier: planLimitMultiplier,
    effectiveDailyLimit: effectiveDailyLimit,
    effectiveDailyLimits: effectiveDailyLimits,
    effectiveEarningCap: effectiveEarningCap,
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
