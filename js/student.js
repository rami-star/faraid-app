/* ==========================================================================
   js/student.js — نظام حسابات الطلاب ومزامنة التقدم ونقاط المتصدرين مع Supabase
   متوافق مع تعدد اللغات (js/i18n.js) واتجاهي RTL / LTR
   ========================================================================== */
(function () {
  "use strict";

  const I = () => window.MirasI18n;
  const tr = (k, v, fb) => (I() ? I().t(k, v) : fb);
  const getDir = () => (I() ? I().getDir() : "rtl");
  const nFmt = s => (I() ? I().num(s) : String(s ?? "").replace(/\d/g, d => "٠١٢٣٤٥٦٧٨٩"[d]));

  let isRedirectingToAdmin = false;
  const isCertPreview = /exam(?:\.html)?$/i.test(location.pathname) &&
    new URLSearchParams(location.search).has("cert_id");

  /* تنظيف أي نسخة قديمة عالقة للمالك في ذاكرة الطلاب المؤقتة */
  try {
    const cachedProfile = JSON.parse(localStorage.getItem("miras_cached_profile") || "null");
    if (cachedProfile && cachedProfile.role === "owner") {
      localStorage.removeItem("miras_cached_profile");
    }
  } catch (_) {}

  /* منع المالك من دخول واجهة الطلاب وتحويله للوحة التحكم مع تنظيف جلسة الطلاب فقط */
  async function redirectOwnerIfNeeded(profile) {
    if (!profile || profile.role !== "owner") return false;
    const isAdminPage = /admin(?:\.html)?$/i.test(location.pathname);
    if (!isAdminPage && !isCertPreview) {
      isRedirectingToAdmin = true;
      try {
        if (window.sb) await window.sb.auth.signOut({ scope: "local" });
      } catch (_) {}
      saveCachedProfile(null);
      localStorage.removeItem("miras_last_uid");
      currentUser = null;
      currentProfile = null;
      bestExamScore = null;
      bestTrainingPercent = 0;
      location.replace("admin.html");
      return true;
    }
    return false;
  }

  let currentUser = null;
  let currentProfile = null;
  let bestExamScore = null;
  let bestTrainingPercent = 0;
  let installedAppVersion = "";
  let appSettings = {
    announcement: "",
    min_exam_score: 90,
    registration_open: true
  };

  const PLAY_STORE_URL = "https://play.google.com/store/apps/details?id=com.rami.faraid";

  const nv = s => parseInt(String(s).replace(/[٠-٩]/g, d => "٠١٢٣٤٥٦٧٨٩".indexOf(d)), 10);
  const toEnDigits = s => String(s ?? "")
    .replace(/[٠-٩]/g, d => "٠١٢٣٤٥٦٧٨٩".indexOf(d))
    .replace(/[۰-۹]/g, d => "۰۱۲۳۴۵۶۷۸۹".indexOf(d));
  const esc = s => String(s ?? "").replace(/[&<>"']/g, m => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  }[m]));

  function extractVersion(text) {
    const normalized = toEnDigits(text);
    const m = normalized.match(/(?:^|[^\d.])(\d+\.\d+(?:\.\d+)?)(?=$|[^\d.])/);
    return m ? m[1] : "";
  }

  function compareSemver(a, b) {
    const pa = String(a || "").split(".").map(n => parseInt(n, 10) || 0);
    const pb = String(b || "").split(".").map(n => parseInt(n, 10) || 0);
    const len = Math.max(pa.length, pb.length);
    for (let i = 0; i < len; i++) {
      const na = pa[i] || 0;
      const nb = pb[i] || 0;
      if (na > nb) return 1;
      if (na < nb) return -1;
    }
    return 0;
  }

  async function loadInstalledVersion() {
    const isNativeAndroid =
      !!window.Capacitor?.isNativePlatform?.() &&
      (window.Capacitor?.getPlatform?.() === "android" || /Android/i.test(navigator.userAgent));
    if (!isNativeAndroid) return;
    try {
      if (window.Capacitor?.Plugins?.App?.getInfo) {
        const info = await withTimeout(window.Capacitor.Plugins.App.getInfo(), 3000);
        installedAppVersion = extractVersion(info?.version || "");
      }
    } catch (_) {}
  }

  function getAnnouncementInfo() {
    const raw = String(appSettings.announcement || "").trim();
    if (!raw) return null;
    const isPlay = /play\.google\.com|google\s*play|جوجل\s*بلاي|قوقل\s*بلاي/i.test(raw);
    const urlMatch = raw.match(/https?:\/\/\S+/i);
    const linkUrl = urlMatch ? urlMatch[0].replace(/[.,،؛)\]]+$/, "") : "";
    const textOnly = raw.replace(/https?:\/\/\S+/gi, "").replace(/\s{2,}/g, " ").trim();
    const version = isPlay ? extractVersion(textOnly) : "";
    return { raw, isPlay, linkUrl, textOnly, version };
  }

  /* فحص تكرار رقم الجوال عبر دالة Supabase قبل التسجيل أو التعديل */
  async function checkPhoneTaken(phone, excludeId = null) {
    const cleanPhone = String(phone || "").trim();
    if (!cleanPhone || !window.sb || !navigator.onLine) {
      return { ok: true, taken: false };
    }
    const { data, error } = await window.sb.rpc("is_phone_taken", {
      p_phone: cleanPhone,
      p_exclude_id: excludeId
    });
    if (error) return { ok: false, error };
    return { ok: true, taken: !!data };
  }

  function unitNum(name) {
    try { name = decodeURIComponent(name); } catch (_) {}
    const m = /(?:الباب|الوحدة)[_\s-]*([٠-٩0-9]+)/.exec(name);
    return m ? nv(m[1]) : null;
  }

  function isUnitCompleted(n) {
    if (localStorage.getItem("miras_done_" + n) === "1") return true;
    if (localStorage.getItem("faraid_ch_done_" + n) === "1") return true;
    if (localStorage.getItem("ch_done_" + n) === "1") return true;

    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (!k || !k.startsWith("miras_prog_") || unitNum(k.slice(11)) !== n) continue;
      try {
        const st = JSON.parse(localStorage.getItem(k) || "{}");
        const ks = Object.keys(st);
        if (ks.length && ks.every(g => st[g] && ((st[g].total && st[g].ok === st[g].total) || st[g].done))) {
          return true;
        }
      } catch (_) {}
    }
    return false;
  }

  function countCompletedChapters() {
    let count = 0;
    for (let i = 1; i <= 25; i++) {
      if (isUnitCompleted(i)) count++;
    }
    return count;
  }

  const EXAM_DRAFT_PREFIX = "miras_cert_exam_v5_";
  const EXAM_CLEARED_PREFIX = "miras_cert_exam_cleared_v5_";

  function collectLocalProgress() {
    const doneChapters = [];
    const groups = {};
    for (let i = 1; i <= 25; i++) {
      if (isUnitCompleted(i)) doneChapters.push(i);
    }
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && k.startsWith("miras_prog_")) {
        try { groups[k] = JSON.parse(localStorage.getItem(k) || "{}"); } catch (_) {}
      }
    }

    let examDraft = null;
    let examDraftClearedAt = 0;
    if (currentUser && currentUser.id) {
      try {
        const rawDraft = localStorage.getItem(EXAM_DRAFT_PREFIX + currentUser.id);
        if (rawDraft) examDraft = JSON.parse(rawDraft);
      } catch (_) {}
      examDraftClearedAt = Number(localStorage.getItem(EXAM_CLEARED_PREFIX + currentUser.id) || 0);
    }

    let bab1Quiz = null;
    try {
      const rawBab1 = localStorage.getItem("miras_quiz_bab1_v1");
      if (rawBab1) bab1Quiz = JSON.parse(rawBab1);
    } catch (_) {}

    return { doneChapters, groups, examDraft, examDraftClearedAt, bab1Quiz };
  }

  function applyCloudProgress(progressData) {
    if (!progressData || typeof progressData !== "object") return;
    if (Array.isArray(progressData.doneChapters)) {
      progressData.doneChapters.forEach(n => {
        if (n >= 1 && n <= 25) localStorage.setItem("miras_done_" + n, "1");
      });
    }
    if (progressData.groups && typeof progressData.groups === "object") {
      Object.entries(progressData.groups).forEach(([k, val]) => {
        if (k.startsWith("miras_prog_") && val && typeof val === "object") {
          try {
            const existing = JSON.parse(localStorage.getItem(k) || "{}");
            const merged = Object.assign({}, existing);
            Object.entries(val).forEach(([g, cloudItem]) => {
              const localItem = existing[g];
              if (cloudItem && typeof cloudItem === "object" && localItem && typeof localItem === "object") {
                const total = Number(cloudItem.total || localItem.total || 0);
                const done = !!(localItem.done || cloudItem.done);
                const maxOk = Math.max(Number(localItem.ok || 0), Number(cloudItem.ok || 0));
                merged[g] = Object.assign({}, localItem, cloudItem, {
                  total: total || cloudItem.total || localItem.total,
                  ok: (done && total > 0) ? total : maxOk,
                  done
                });
              } else if (typeof cloudItem === "boolean" && typeof localItem === "boolean") {
                merged[g] = localItem || cloudItem;
              } else if (localItem === undefined) {
                merged[g] = cloudItem;
              } else if (cloudItem && typeof cloudItem === "object") {
                merged[g] = cloudItem;
              }
            });
            localStorage.setItem(k, JSON.stringify(merged));
          } catch (_) {}
        }
      });
    }

    if (currentUser && currentUser.id) {
      const draftKey = EXAM_DRAFT_PREFIX + currentUser.id;
      const clearedKey = EXAM_CLEARED_PREFIX + currentUser.id;
      let localDraft = null;
      try { localDraft = JSON.parse(localStorage.getItem(draftKey) || "null"); } catch (_) {}
      const localTs = Number(localDraft?.updatedAt || 0);
      const localClearedAt = Number(localStorage.getItem(clearedKey) || 0);
      const cloudDraft = (progressData.examDraft && typeof progressData.examDraft === "object")
        ? progressData.examDraft
        : null;
      const cloudTs = Number(cloudDraft?.updatedAt || 0);
      const cloudClearedAt = Number(progressData.examDraftClearedAt || 0);

      if (cloudClearedAt > Math.max(localTs, cloudTs, localClearedAt)) {
        localStorage.removeItem(draftKey);
        localStorage.setItem(clearedKey, String(cloudClearedAt));
      } else if (cloudDraft && cloudTs > Math.max(localTs, localClearedAt)) {
        try { localStorage.setItem(draftKey, JSON.stringify(cloudDraft)); } catch (_) {}
      }
    }

    if (progressData.bab1Quiz && typeof progressData.bab1Quiz === "object") {
      try {
        const localBab1 = JSON.parse(localStorage.getItem("miras_quiz_bab1_v1") || "{}");
        if (Object.keys(progressData.bab1Quiz).length > Object.keys(localBab1).length) {
          localStorage.setItem("miras_quiz_bab1_v1", JSON.stringify(progressData.bab1Quiz));
        }
      } catch (_) {}
    }

    if (countCompletedChapters() >= 25) {
      localStorage.setItem("miras_book_completed", "1");
    }
  }

  // مسح التقدم المحلي فقط عند الخروج أو تبديل الحساب (دون المساس ببصمة لوحة الإدارة)
  function clearLocalProgress(includeExamDrafts = false) {
    const toRemove = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (!k) continue;
      if (
        k.startsWith("miras_done_") ||
        k.startsWith("miras_prog_") ||
        k.startsWith("miras_draft_") ||
        k.startsWith("faraid_ch_done_") ||
        k.startsWith("ch_done_") ||
        k === "miras_book_completed" ||
        k === "miras_quiz_bab1_v1" ||
        k === "faraid_user" ||
        (includeExamDrafts && (k.startsWith("miras_cert_exam_") || k.startsWith("miras_daily_xp_") || k.startsWith("miras_pending_xp_")))
      ) {
        toRemove.push(k);
      }
    }
    toRemove.forEach(k => localStorage.removeItem(k));
  }

  const CACHE_PROFILE_KEY = "miras_cached_profile";
  const CACHE_SETTINGS_KEY = "miras_cached_settings";

  function saveCachedProfile(profile, email = "") {
    try {
      if (profile && profile.role !== "owner") {
        const toSave = Object.assign({}, profile, {
          _cached_email: email || currentUser?.email || profile._cached_email || ""
        });
        localStorage.setItem(CACHE_PROFILE_KEY, JSON.stringify(toSave));
      } else {
        localStorage.removeItem(CACHE_PROFILE_KEY);
      }
    } catch (_) {}
  }

  function loadCachedProfile(uid = null) {
    try {
      const p = JSON.parse(localStorage.getItem(CACHE_PROFILE_KEY) || "null");
      if (!p || p.role === "owner" || p.is_active === false || p.deleted_at) return null;
      if (uid && p.id !== uid) return null;
      return p;
    } catch (_) {
      return null;
    }
  }

  /* قراءة جلسة Supabase المحفوظة في localStorage مباشرة عند انقطاع الإنترنت (حتى لو انتهت صلاحية رمز الوصول المؤقت) */
  function readStoredSupabaseSession() {
    try {
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (!k || !/^sb-[a-z0-9_-]+-auth-token$/i.test(k)) continue;
        const parsed = JSON.parse(localStorage.getItem(k) || "null");
        const sess = parsed?.currentSession || parsed?.session || parsed;
        if (sess && sess.user && sess.user.id && (sess.refresh_token || sess.access_token)) {
          return sess;
        }
      }
    } catch (_) {}
    return null;
  }

  function withTimeout(promise, ms = 6000) {
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error("Network timeout")), ms);
      Promise.resolve(promise).then(
        val => { clearTimeout(timer); resolve(val); },
        err => { clearTimeout(timer); reject(err); }
      );
    });
  }

  function restoreOfflineSession(fallbackUser = null) {
    const storedSess = readStoredSupabaseSession();
    const userObj = fallbackUser || storedSess?.user || null;
    const uid = userObj?.id || localStorage.getItem("miras_last_uid") || null;
    const cached = loadCachedProfile(uid);
    if (!cached) return false;
    currentProfile = cached;
    currentUser = userObj || { id: cached.id, email: cached._cached_email || "" };
    return true;
  }

  function isNetworkAuthError(err) {
    if (!err) return false;
    const name = String(err.name || "");
    const msg = String(err.message || "");
    return /retryable|fetch|network|offline|timeout|abort|failed to fetch|load failed|networkerror/i.test(name + " " + msg);
  }

  /* استعادة الإعدادات والجلسة المحفوظة محلياً فوراً وبشكل متزامن قبل تحميل بقية الملفات (يمنع قفل التدريبات أو ظهور شريط الزائر بدون إنترنت أو مع شبكة بطيئة) */
  try {
    const cachedSettings = JSON.parse(localStorage.getItem(CACHE_SETTINGS_KEY) || "null");
    if (cachedSettings && typeof cachedSettings === "object") {
      appSettings = Object.assign({}, appSettings, cachedSettings);
    }
  } catch (_) {}
  if (!isCertPreview) {
    restoreOfflineSession();
  }

  /* ==================== حقن التنسيقات ==================== */
  if (!document.getElementById("st-inline-css")) {
    const style = document.createElement("style");
    style.id = "st-inline-css";
    style.textContent = `
      #st-announce{margin:0 0 14px;padding:12px 14px;background:#fff8e1;border:1px solid #f5d061;border-radius:16px;color:#7a4f01;font-size:13.5px;font-weight:700;line-height:1.6;text-align:start;font-family:"Tajawal","Segoe UI",sans-serif;display:flex;align-items:center;justify-content:space-between;gap:10px;text-decoration:none;box-shadow:0 4px 12px rgba(0,0,0,.02)}
      a#st-announce{cursor:pointer;transition:background .15s ease,transform .15s ease}
      a#st-announce:active{transform:scale(.99);background:#fef0c7}
      #st-announce .st-ann-cta{flex-shrink:0;background:#1b4d3e;color:#fff;padding:5px 11px;border-radius:8px;font-size:12px;font-weight:800;white-space:nowrap}
      #st-bar{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px;max-width:960px;margin:8px auto 6px;padding:10px 14px;background:#f0f5fc;border:1px solid #b8c9e8;border-radius:12px;font-size:13.5px;color:#17375e;direction:rtl;font-family:"Tajawal","Segoe UI",sans-serif}
      #st-bar .st-info{display:flex;flex-wrap:wrap;align-items:center;gap:8px}
      #st-bar .st-name{font-weight:800}
      #st-bar .st-actions{display:flex;gap:6px;flex-wrap:wrap}
      #st-bar .st-actions button{padding:6px 12px;border:1px solid #1d56d8;background:#1d56d8;color:#fff;border-radius:8px;font-size:12.5px;font-weight:700;cursor:pointer;font-family:inherit}
      #st-overlay{position:fixed;inset:0;z-index:10000;background:rgba(15,28,46,.65);backdrop-filter:blur(3px);display:flex;align-items:center;justify-content:center;padding:16px;font-family:"Tajawal","Segoe UI",sans-serif}
      .st-modal{width:min(94vw,420px);max-height:92vh;overflow-y:auto;background:#fff;border-radius:16px;padding:22px 22px 18px;box-shadow:0 16px 40px rgba(0,0,0,.28);direction:rtl;text-align:right}
      .st-modal[dir="ltr"]{direction:ltr;text-align:left}
      .st-head{display:flex;align-items:center;justify-content:space-between;margin-bottom:8px;gap:8px}
      .st-head h3{margin:0;color:#17375e;font-size:18px;font-weight:800}
      .st-close{border:none;background:#f1f5f9;color:#333;width:30px;height:30px;border-radius:50%;cursor:pointer;font-weight:700;font-size:15px;flex-shrink:0}
      .st-sub{margin:0 0 14px;font-size:13px;color:#555;line-height:1.6}
      .st-google-btn{width:100%;display:flex;align-items:center;justify-content:center;flex-wrap:wrap;gap:8px;padding:11px 14px;border:1.5px solid #d5e0f2;background:#fff;color:#1f2937;border-radius:10px;font-size:14.5px;font-weight:700;cursor:pointer;font-family:inherit;margin-bottom:12px;transition:.15s}
      .st-google-btn:hover{background:#f8faff;border-color:#1d56d8}
      .st-google-tag{font-size:11px;font-weight:700;color:#1e8449;background:#eafaf1;padding:2px 8px;border-radius:999px}
      .st-divider{display:flex;align-items:center;gap:10px;color:#8c96a9;font-size:12px;margin:10px 0 14px}
      .st-divider::before,.st-divider::after{content:"";flex:1;height:1px;background:#e5e7eb}
      .st-tabs{display:flex;gap:6px;margin-bottom:14px;background:#f1f5f9;padding:4px;border-radius:10px}
      .st-tab{flex:1;border:none;background:transparent;padding:8px;border-radius:8px;font-size:13.5px;font-weight:700;color:#64748b;cursor:pointer;font-family:inherit}
      .st-tab.active{background:#fff;color:#17375e;box-shadow:0 1px 4px rgba(0,0,0,.08)}
      .st-form{display:flex;flex-direction:column;gap:11px}
      .st-form label{display:flex;flex-direction:column;gap:4px;font-size:13px;font-weight:700;color:#17375e}
      .st-form input{width:100%;box-sizing:border-box;padding:10px 12px;border:1px solid #cbd5e1;border-radius:9px;font-size:16px;font-family:inherit}
      .st-form input:focus{outline:2px solid #1d56d8;border-color:transparent}
      .st-pw-wrap{position:relative;display:flex;align-items:center}
      .st-pw-wrap input{padding-left:44px}
      .st-pw-toggle{position:absolute;left:6px;top:50%;transform:translateY(-50%);border:none;background:transparent;color:#64748b;cursor:pointer;padding:4px 8px;font-size:15px;border-radius:6px;line-height:1}
      .st-pw-toggle:hover{background:#f1f5f9;color:#17375e}
      .st-modal[dir="ltr"] .st-pw-wrap input{padding-left:12px;padding-right:44px}
      .st-modal[dir="ltr"] .st-pw-toggle{left:auto;right:6px}
      .st-modal[dir="ltr"] .st-form input[dir="ltr"]{text-align:left !important}
      .st-forgot-row{display:flex;justify-content:flex-end;margin-top:-4px}
      .st-link-btn{border:none;background:transparent;color:#1d56d8;font-size:13px;font-weight:700;cursor:pointer;padding:4px 2px;font-family:inherit;text-decoration:underline;text-underline-offset:3px}
      .st-link-btn:disabled{color:#94a3b8;text-decoration:none;cursor:not-allowed}
      .st-otp-input{text-align:center !important;letter-spacing:6px;font-weight:800;font-size:20px !important}
      .st-reset-note{background:#f0f5fc;border:1px solid #cddff8;border-radius:10px;padding:10px 12px;font-size:12.5px;color:#17375e;line-height:1.65;margin-bottom:4px}
      .st-reset-actions{display:flex;align-items:center;justify-content:space-between;gap:8px;margin-top:6px;flex-wrap:wrap}
      .st-submit{margin-top:4px;padding:11px;background:#1d56d8;color:#fff;border:none;border-radius:10px;font-size:15px;font-weight:700;cursor:pointer;font-family:inherit}
      .st-submit:disabled{opacity:.65;cursor:wait}
      .st-msg{font-size:13px;font-weight:700;text-align:center;min-height:18px;margin-top:4px;line-height:1.55}
      .st-msg.err{color:#c0392b}
      .st-msg.ok{color:#1e8449}
      #st-upd-overlay{position:fixed;inset:0;z-index:10050;background:rgba(15,28,46,.65);backdrop-filter:blur(3px);display:flex;align-items:center;justify-content:center;padding:18px;font-family:"Tajawal","Segoe UI",sans-serif}
      .st-upd-card{width:min(92vw,390px);background:#fff;border-radius:20px;padding:24px 20px 20px;text-align:center;box-shadow:0 16px 40px rgba(0,0,0,.28)}
      .st-upd-icon{width:56px;height:56px;margin:0 auto 12px;border-radius:16px;background:#e3edff;color:#1d56d8;font-size:28px;display:flex;align-items:center;justify-content:center}
      .st-upd-title{font-size:1.15rem;font-weight:800;color:#121826;margin:0 0 8px}
      .st-upd-desc{font-size:.92rem;color:#52607a;line-height:1.65;margin:0 0 16px}
      .st-upd-go{display:block;width:100%;box-sizing:border-box;padding:13px 16px;border-radius:12px;background:#1d56d8;color:#fff;font-weight:700;font-size:.96rem;text-decoration:none;margin-bottom:8px}
      .st-upd-later{width:100%;padding:10px 16px;border-radius:12px;border:1px solid #d8e0f0;background:#f8faff;color:#475569;font-weight:700;font-size:.9rem;cursor:pointer;font-family:inherit}
    `;
    document.head.appendChild(style);
  }

  /* ==================== تحميل الإعدادات والجلسة ==================== */
  async function loadAppSettings() {
    try {
      const cached = JSON.parse(localStorage.getItem(CACHE_SETTINGS_KEY) || "null");
      if (cached && typeof cached === "object") {
        appSettings = Object.assign({}, appSettings, cached);
      }
    } catch (_) {}

    if (!window.sb || !navigator.onLine) return;
    try {
      const { data } = await withTimeout(window.sb.from("app_settings").select("*").eq("id", 1).single(), 5000);
      if (data) {
        appSettings = {
          announcement: data.announcement || "",
          min_exam_score: Number(data.min_exam_score ?? 90),
          registration_open: data.registration_open !== false
        };
        try { localStorage.setItem(CACHE_SETTINGS_KEY, JSON.stringify(appSettings)); } catch (_) {}
      }
    } catch (_) {}
  }

  async function loadUserAndProfile() {
    // في وضع عدم الاتصال نستخدم الجلسة والبيانات المحفوظة محلياً مباشرةً دون محاولة تجديد تفشل بالشبكة
    if (!navigator.onLine) {
      if (!restoreOfflineSession()) {
        currentUser = null;
        currentProfile = null;
      }
      return;
    }

    if (!window.sb) {
      restoreOfflineSession();
      return;
    }

    let session = null;
    let sessionErr = null;
    try {
      const res = await withTimeout(window.sb.auth.getSession(), 6000);
      session = res?.data?.session || null;
      sessionErr = res?.error || null;
    } catch (e) {
      sessionErr = e;
    }

    if (!session || !session.user) {
      // إذا فشل الاتصال أو انتهت المهلة أو ما زالت جلسة Supabase محفوظة على الجهاز: نُبقي الطالب مسجّلاً محلياً ولا نحذف الكاش
      if (!navigator.onLine || isNetworkAuthError(sessionErr) || readStoredSupabaseSession()) {
        restoreOfflineSession();
        return;
      }
      currentUser = null;
      currentProfile = null;
      saveCachedProfile(null);
      localStorage.removeItem("miras_last_uid");
      return;
    }

    currentUser = session.user;

    let profile = null;
    let error = null;
    try {
      const res = await withTimeout(
        window.sb
          .from("profiles")
          .select("*")
          .eq("id", currentUser.id)
          .single(),
        6000
      );
      profile = res.data;
      error = res.error;
    } catch (e) {
      error = e;
    }

    if (error || !profile) {
      // في حال فشل الشبكة المؤقت نحتفظ بالنسخة المحفوظة محلياً
      if (!restoreOfflineSession(currentUser)) {
        currentProfile = loadCachedProfile(currentUser.id);
      }
      return;
    }

    // منع الحسابات الموقوفة أو المؤرشفة في سلة المحذوفات
    if (!profile.is_active || profile.deleted_at) {
      await window.sb.auth.signOut();
      clearLocalProgress();
      saveCachedProfile(null);
      localStorage.removeItem("miras_last_uid");
      currentUser = null;
      currentProfile = null;
      bestExamScore = null;
      bestTrainingPercent = 0;
      alert("عذراً، هذا الحساب موقوف حالياً. يرجى التواصل مع الإدارة.");
      return;
    }

    // تحويل المالك مباشرة إلى لوحة التحكم دون حفظه في واجهة الطلاب
    if (await redirectOwnerIfNeeded(profile)) return;

    if (isCertPreview) {
      currentProfile = profile;
      return;
    }

    currentProfile = profile;
    saveCachedProfile(profile, currentUser?.email || "");

    // عزل التقدم المحلي عند تبديل الحساب على نفس الجهاز
    const lastUid = localStorage.getItem("miras_last_uid");
    if (lastUid && lastUid !== currentUser.id) {
      clearLocalProgress();
      bestExamScore = null;
      bestTrainingPercent = 0;
    }
    localStorage.setItem("miras_last_uid", currentUser.id);

    // جلب التقدم المحفوظ في السحابة ودمجه محلياً
    try {
      const { data: prog } = await withTimeout(
        window.sb
          .from("student_progress")
          .select("*")
          .eq("user_id", currentUser.id)
          .single(),
        6000
      );
      if (prog) {
        if (prog.exam_score !== null && prog.exam_score !== undefined && !isNaN(Number(prog.exam_score))) {
          const cloudExam = Number(prog.exam_score);
          bestExamScore = (bestExamScore === null) ? cloudExam : Math.max(bestExamScore, cloudExam);
        }
        if (prog.training_percent !== null && prog.training_percent !== undefined && !isNaN(Number(prog.training_percent))) {
          bestTrainingPercent = Math.max(bestTrainingPercent, Number(prog.training_percent));
        }
        if (prog.progress_data) {
          applyCloudProgress(prog.progress_data);
        }
      }
    } catch (_) {}
  }

  /* ==================== تحديث بيانات الطالب ==================== */
  async function updateProfile({ full_name, nationality, phone }) {
    if (!window.sb || !currentUser || !currentProfile) {
      return { ok: false, error: "يرجى تسجيل الدخول أولاً." };
    }
    const clean = {
      full_name: String(full_name || "").trim(),
      nationality: String(nationality || "").trim(),
      phone: String(phone || "").trim()
    };
    if (!clean.full_name || !clean.nationality || !clean.phone) {
      return { ok: false, error: "يرجى تعبئة جميع الحقول المطلوبة." };
    }

    // التحقق من عدم تكرار رقم الجوال (مع استثناء حساب الطالب الحالي)
    const phoneCheck = await checkPhoneTaken(clean.phone, currentUser.id);
    if (!phoneCheck.ok) {
      return { ok: false, error: "تعذّر التحقق من رقم الجوال حالياً، حاول مرة أخرى." };
    }
    if (phoneCheck.taken) {
      return { ok: false, error: "رقم الجوال مسجّل مسبقاً بحساب آخر، يُرجى استخدام رقم آخر أو تسجيل الدخول بحسابك السابق." };
    }

    const { data, error } = await window.sb
      .from("profiles")
      .update(clean)
      .eq("id", currentUser.id)
      .select()
      .single();

    if (error || !data) {
      const raw = String(error?.message || "");
      if (error?.code === "23505" || /profiles_unique_active_phone_idx|duplicate key/i.test(raw)) {
        return { ok: false, error: "رقم الجوال مسجّل مسبقاً بحساب آخر، يُرجى استخدام رقم آخر." };
      }
      return { ok: false, error: error ? ("تعذّر حفظ البيانات: " + raw) : "تعذّر تحديث البيانات في قاعدة البيانات." };
    }

    currentProfile = data;
    saveCachedProfile(data, currentUser?.email || "");
    onAuthUpdated();
    return { ok: true, profile: data };
  }

  /* ==================== المزامنة مع Supabase ==================== */
  async function syncProgress(extra = {}) {
    if (isCertPreview) return false;
    if (!window.sb || !currentUser || !currentProfile || !navigator.onLine) return false;
    if (["owner", "super_admin"].includes(currentProfile.role)) return false;

    const doneCount = countCompletedChapters();
    const trainingPercent = Math.max(Math.round((doneCount / 25) * 100), bestTrainingPercent);
    bestTrainingPercent = trainingPercent;
    const progressData = collectLocalProgress();

    const payload = {
      user_id: currentUser.id,
      training_percent: trainingPercent,
      progress_data: progressData,
      updated_at: new Date().toISOString()
    };

    if (extra.examScore !== undefined && extra.examScore !== null && extra.examScore !== "") {
      const numScore = Number(String(extra.examScore).replace(/[^\d.]/g, ""));
      if (!isNaN(numScore)) {
        let prevScore = (bestExamScore !== null && !isNaN(bestExamScore)) ? bestExamScore : null;
        try {
          const { data: curRow } = await window.sb
            .from("student_progress")
            .select("exam_score, training_percent")
            .eq("user_id", currentUser.id)
            .single();
          if (curRow) {
            if (curRow.exam_score !== null && curRow.exam_score !== undefined && !isNaN(Number(curRow.exam_score))) {
              const cloudScore = Number(curRow.exam_score);
              prevScore = (prevScore === null) ? cloudScore : Math.max(prevScore, cloudScore);
            }
            if (curRow.training_percent !== null && curRow.training_percent !== undefined && !isNaN(Number(curRow.training_percent))) {
              payload.training_percent = Math.max(payload.training_percent, Number(curRow.training_percent));
              bestTrainingPercent = payload.training_percent;
            }
          }
        } catch (_) {}
        const finalScore = (prevScore === null) ? numScore : Math.max(numScore, prevScore);
        payload.exam_score = finalScore;
        bestExamScore = finalScore;
      }
    }

    try {
      const { error } = await window.sb
        .from("student_progress")
        .upsert(payload, { onConflict: "user_id" });
      if (!error && payload.exam_score !== undefined) {
        awardExamXp(payload.exam_score);
      }
      return !error;
    } catch (_) {
      return false;
    }
  }

  /* ==================== طلبات الشهادات ==================== */
  async function getCertificate() {
    if (!window.sb || !currentUser) return null;
    try {
      const { data } = await window.sb
        .from("certificate_requests")
        .select("*")
        .eq("user_id", currentUser.id)
        .order("requested_at", { ascending: false })
        .limit(1);
      return (data && data.length) ? data[0] : null;
    } catch (_) {
      return null;
    }
  }

  async function requestCertificate(examScore) {
    if (!window.sb || !currentUser) {
      return { ok: false, error: "يرجى تسجيل الدخول أولاً." };
    }
    const existing = await getCertificate();
    if (existing && (existing.status === "pending" || existing.status === "approved")) {
      return { ok: true, alreadyExists: true, cert: existing };
    }
    const { data, error } = await window.sb
      .from("certificate_requests")
      .insert({
        user_id: currentUser.id,
        exam_score: Number(examScore) || 0,
        status: "pending"
      })
      .select()
      .single();

    if (error) {
      return { ok: false, error: error.message };
    }
    return { ok: true, cert: data };
  }

  /* ==================== الحذف النهائي لحساب الطالب ==================== */
  async function deleteAccount() {
    if (!window.sb || !currentUser || !currentProfile) {
      return { ok: false, error: "يرجى تسجيل الدخول أولاً." };
    }
    if (["owner", "super_admin"].includes(currentProfile.role)) {
      return { ok: false, error: "لا يمكن حذف حساب المالك أو المدير العام من واجهة الطلاب." };
    }
    if (!navigator.onLine) {
      return { ok: false, error: "يتطلب حذف الحساب اتصالاً بالإنترنت." };
    }

    try {
      const { error } = await window.sb.rpc("delete_my_account");
      if (error) {
        return { ok: false, error: error.message || "تعذّر حذف الحساب حالياً." };
      }

      // تنظيف الجلسة والبيانات المحلية بالكامل بعد الحذف من السحابة
      try { await window.sb.auth.signOut({ scope: "local" }); } catch (_) {}
      clearLocalProgress(true);
      saveCachedProfile(null);
      localStorage.removeItem("miras_last_uid");
      currentUser = null;
      currentProfile = null;
      bestExamScore = null;
      bestTrainingPercent = 0;
      return { ok: true };
    } catch (err) {
      return { ok: false, error: (err && err.message) ? err.message : "تعذّر الاتصال بالخادم." };
    }
  }

  /* ==================== نظام النقاط ولوحة المتصدرين ==================== */
  function riyadhDateKey() {
    return new Date(Date.now() + 3 * 3600 * 1000).toISOString().slice(0, 10);
  }

  function showXpToast(text) {
    if (!text) return;
    let el = document.getElementById("miras-xp-toast");
    if (!el) {
      el = document.createElement("div");
      el.id = "miras-xp-toast";
      el.style.cssText =
        "position:fixed;bottom:86px;left:50%;transform:translateX(-50%) translateY(16px);z-index:10060;" +
        "background:#17375e;color:#fff;padding:10px 18px;border-radius:999px;font-size:13.5px;font-weight:800;" +
        "box-shadow:0 8px 22px rgba(23,55,94,.28);opacity:0;pointer-events:none;transition:.25s ease;" +
        "font-family:'Tajawal','Segoe UI',sans-serif;max-width:calc(100vw - 24px);text-align:center;";
      document.body.appendChild(el);
    }
    el.style.direction = getDir();
    el.textContent = text;
    el.style.opacity = "1";
    el.style.transform = "translateX(-50%) translateY(0)";
    clearTimeout(el._t);
    el._t = setTimeout(() => {
      el.style.opacity = "0";
      el.style.transform = "translateX(-50%) translateY(16px)";
    }, 2800);
  }

  async function claimDailyXp() {
    if (isCertPreview || !window.sb || !currentUser || !currentProfile || !navigator.onLine) return null;
    if (["owner", "super_admin", "moderator"].includes(currentProfile.role)) return null;

    const today = riyadhDateKey();
    const cacheKey = "miras_daily_xp_" + currentUser.id;
    if (localStorage.getItem(cacheKey) === today) return null;

    try {
      const { data, error } = await window.sb.rpc("claim_daily_xp");
      if (error || !data?.ok) return null;
      localStorage.setItem(cacheKey, data.today || today);
      if (data.signup_awarded > 0 && data.daily_awarded > 0) {
        showXpToast(tr("st_xp_welcome_daily", null, "⚡ +٢٥ نقطة (ترحيب ودخول يومي)"));
      } else if (data.daily_awarded > 0) {
        showXpToast(tr("st_xp_daily", null, "⚡ +٥ نقاط دخول يومي"));
      }
      return data;
    } catch (_) {
      return null;
    }
  }

  const PENDING_XP_PREFIX = "miras_pending_xp_";

  function getPendingXpKey() {
    return (currentUser && currentUser.id) ? (PENDING_XP_PREFIX + currentUser.id) : null;
  }

  function queuePendingXp(entry) {
    const k = getPendingXpKey();
    if (!k) return;
    try {
      const list = JSON.parse(localStorage.getItem(k) || "[]");
      const arr = Array.isArray(list) ? list : [];
      const idx = arr.findIndex(x => x.chapter === entry.chapter && x.group === entry.group);
      if (idx > -1) {
        arr[idx] = {
          chapter: entry.chapter,
          group: entry.group,
          ok: Math.max(Number(arr[idx].ok || 0), Number(entry.ok || 0)),
          total: Math.max(Number(arr[idx].total || 0), Number(entry.total || 0)),
          perfect: !!(arr[idx].perfect || entry.perfect)
        };
      } else {
        arr.push(entry);
      }
      localStorage.setItem(k, JSON.stringify(arr));
    } catch (_) {}
  }

  async function flushPendingXp() {
    if (isCertPreview || !window.sb || !currentUser || !currentProfile || !navigator.onLine) return;
    if (["owner", "super_admin", "moderator"].includes(currentProfile.role)) return;
    const k = getPendingXpKey();
    if (!k) return;
    let list = [];
    try { list = JSON.parse(localStorage.getItem(k) || "[]"); } catch (_) { list = []; }
    if (!Array.isArray(list) || !list.length) return;

    const remaining = [];
    let totalAwarded = 0;
    for (const item of list) {
      try {
        const { data, error } = await withTimeout(
          window.sb.rpc("award_training_xp", {
            p_chapter: Number(item.chapter),
            p_group: String(item.group || "g1"),
            p_ok: Number(item.ok || 0),
            p_total: Number(item.total || 0),
            p_perfect: !!item.perfect
          }),
          6000
        );
        if (error) {
          remaining.push(item);
        } else if (data?.ok && data.awarded > 0) {
          totalAwarded += Number(data.awarded);
        }
      } catch (_) {
        remaining.push(item);
      }
    }
    try {
      if (remaining.length) localStorage.setItem(k, JSON.stringify(remaining));
      else localStorage.removeItem(k);
    } catch (_) {}

    if (totalAwarded > 0) {
      const pts = nFmt(totalAwarded);
      const note = tr("st_xp_note_done", null, "إتمام التدريب");
      showXpToast(tr("st_xp_gain", { n: pts, note }, `⚡ +${pts} نقطة — ${note}`));
    }
  }

  async function awardTrainingXp(chapter, group, ok = 0, total = 0, perfect = false) {
    if (isCertPreview || !currentUser || !currentProfile) return null;
    if (["owner", "super_admin", "moderator"].includes(currentProfile.role)) return null;
    const entry = {
      chapter: Number(chapter),
      group: String(group || "g1"),
      ok: Number(ok || 0),
      total: Number(total || 0),
      perfect: !!perfect
    };
    if (!window.sb || !navigator.onLine) {
      queuePendingXp(entry);
      return null;
    }
    try {
      const { data, error } = await withTimeout(
        window.sb.rpc("award_training_xp", {
          p_chapter: entry.chapter,
          p_group: entry.group,
          p_ok: entry.ok,
          p_total: entry.total,
          p_perfect: entry.perfect
        }),
        6000
      );
      if (error) {
        queuePendingXp(entry);
        return null;
      }
      if (!data?.ok) return null;
      if (data.awarded > 0) {
        const pts = nFmt(data.awarded);
        const note = data.upgraded
          ? tr("st_xp_note_up", null, "ترقية إتقان التدريب")
          : (data.completed
              ? (data.perfect
                  ? tr("st_xp_note_perf", null, "إتقان كامل بلا أخطاء")
                  : tr("st_xp_note_done", null, "إتمام التدريب"))
              : tr("st_xp_note_ok", null, "إجابات صحيحة"));
        showXpToast(tr("st_xp_gain", { n: pts, note }, `⚡ +${pts} نقطة — ${note}`));
      }
      return data;
    } catch (_) {
      queuePendingXp(entry);
      return null;
    }
  }

  async function awardExamXp(score) {
    if (isCertPreview || !window.sb || !currentUser || !currentProfile || !navigator.onLine) return null;
    if (["owner", "super_admin", "moderator"].includes(currentProfile.role)) return null;
    try {
      const { data, error } = await window.sb.rpc("award_exam_xp", { p_score: Number(score) });
      if (error || !data?.ok) return null;
      if (data.awarded > 0) {
        const pts = nFmt(data.awarded);
        showXpToast(tr("st_xp_exam", { n: pts }, `🏆 +${pts} نقطة لاجتياز الاختبار النهائي!`));
      }
      return data;
    } catch (_) {
      return null;
    }
  }

  async function getLeaderboard(period = "weekly") {
    if (!window.sb || !currentUser || !navigator.onLine) return { ok: false };
    try {
      const { data, error } = await window.sb.rpc("get_leaderboard", {
        p_period: period === "monthly" ? "monthly" : "weekly",
        p_limit: 50
      });
      return error ? { ok: false, error: error.message } : data;
    } catch (_) {
      return { ok: false };
    }
  }

  async function updateLeaderboardSettings(name, show) {
    if (!window.sb || !currentUser || !navigator.onLine) return { ok: false };
    try {
      const { data, error } = await window.sb.rpc("update_leaderboard_settings", {
        p_name: String(name || "").trim(),
        p_show: !!show
      });
      return error ? { ok: false, error: error.message } : data;
    } catch (_) {
      return { ok: false };
    }
  }

  /* ==================== واجهة الإعلان الذكي وشريط الزائر ==================== */
  function isHomePage() {
    return !!document.getElementById("mainView") || /(?:^|\/)(?:index\.html)?$/i.test(location.pathname);
  }

  function renderAnnouncement() {
    let box = document.getElementById("st-announce");
    const accountView = document.getElementById("accountView");
    const info = getAnnouncementInfo();
    if (!accountView || !info) {
      if (box) box.remove();
      return;
    }

    const isAndroidDevice = /Android/i.test(navigator.userAgent) || window.Capacitor?.getPlatform?.() === "android";
    if (info.isPlay && !isAndroidDevice) {
      if (box) box.remove();
      return;
    }

    // إخفاء إعلان التحديث تلقائياً عن كل طالب ثبّت الإصدار المعلن عنه أو أحدث منه
    if (info.isPlay && info.version && installedAppVersion && compareSemver(installedAppVersion, info.version) >= 0) {
      if (box) box.remove();
      return;
    }

    const desiredTag = info.linkUrl ? "A" : "DIV";
    if (box && box.tagName !== desiredTag) {
      box.remove();
      box = null;
    }

    if (!box) {
      box = document.createElement(desiredTag.toLowerCase());
      box.id = "st-announce";
      accountView.prepend(box);
    } else if (box.parentElement !== accountView) {
      accountView.prepend(box);
    }

    box.dir = getDir();
    box.textContent = "";
    const textSpan = document.createElement("span");
    textSpan.textContent = "📢 " + (info.textOnly || tr("st_ann_default", null, "يتوفر تحديث جديد للتطبيق على متجر Google Play"));
    box.appendChild(textSpan);

    if (info.linkUrl) {
      box.href = info.linkUrl;
      box.target = "_blank";
      box.rel = "noopener noreferrer";
      const cta = document.createElement("span");
      cta.className = "st-ann-cta";
      cta.textContent = /play\.google\.com/i.test(info.linkUrl)
        ? tr("st_ann_update", null, "تحديث الآن ⬅")
        : tr("st_ann_open", null, "فتح الرابط ⬅");
      box.appendChild(cta);
    }
  }

  /* إظهار نافذة التحديث في الرئيسية فقط لمستخدمي أندرويد الذين لديهم إصدار أقدم من المذكور في شريط الإعلان */
  function checkAnnouncementUpdateModal() {
    if (!isHomePage() || !navigator.onLine) return;
    const isNativeAndroid =
      !!window.Capacitor?.isNativePlatform?.() &&
      (window.Capacitor?.getPlatform?.() === "android" || /Android/i.test(navigator.userAgent));
    if (!isNativeAndroid || !installedAppVersion) return;

    const info = getAnnouncementInfo();
    if (!info || !info.isPlay || !info.version) return;
    if (compareSemver(installedAppVersion, info.version) >= 0) return;

    const dismissKey = "miras_upd_dismissed_v_" + info.version;
    const lastDismiss = Number(localStorage.getItem(dismissKey) || 0);
    if (lastDismiss && (Date.now() - lastDismiss) < 86400000) return;
    if (document.getElementById("st-upd-overlay")) return;

    const dir = getDir();
    const targetUrl = info.linkUrl || PLAY_STORE_URL;
    const descText = info.textOnly || tr("st_upd_desc", null, "يتوفر إصدار جديد من التطبيق يتضمن تحسينات وإصلاحات جديدة.");

    const overlay = document.createElement("div");
    overlay.id = "st-upd-overlay";
    overlay.innerHTML = `
      <div class="st-upd-card" dir="${dir}" role="dialog" aria-modal="true">
        <div class="st-upd-icon">🚀</div>
        <h3 class="st-upd-title">${esc(tr("st_upd_title", null, "يتوفر تحديث جديد"))}</h3>
        <p class="st-upd-desc">${esc(descText)}</p>
        <a href="${esc(targetUrl)}" target="_blank" rel="noopener noreferrer" class="st-upd-go">${esc(tr("st_upd_go", null, "تحديث الآن من Google Play"))}</a>
        <button type="button" class="st-upd-later" id="st-upd-later">${esc(tr("st_upd_later", null, "لاحقاً"))}</button>
      </div>
    `;
    document.body.appendChild(overlay);

    const dismiss = () => {
      try { localStorage.setItem(dismissKey, String(Date.now())); } catch (_) {}
      overlay.remove();
    };
    overlay.querySelector("#st-upd-later").onclick = dismiss;
    overlay.onclick = e => { if (e.target === overlay) dismiss(); };
  }

  function renderStudentBar() {
    renderAnnouncement();
    const home = isHomePage();
    let bar = document.getElementById("st-bar");

    // تحديث اسم الترحيب في الرئيسية
    const wName = document.getElementById("welcome-name");
    const stNameWrap = document.getElementById("studentName");
    const defStudent = tr("default_student", null, "طالبنا");

    if (currentProfile) {
      const firstName = (currentProfile.full_name || defStudent).split(/\s+/)[0];
      if (wName) wName.textContent = firstName;
      else if (stNameWrap) stNameWrap.textContent = firstName + "!";
      localStorage.setItem("faraid_user", currentProfile.full_name || "");
      // المستخدم المسجّل يدير بياناته والمزامنة والخروج من تبويب «حسابي»
      if (bar) bar.remove();
      return;
    } else {
      if (wName) wName.textContent = defStudent;
    }

    if (!home) {
      if (bar) bar.remove();
      return;
    }

    // شريط دخول خفيف يظهر للزائر فقط في الرئيسية
    if (!bar) {
      bar = document.createElement("div");
      bar.id = "st-bar";
      document.body.prepend(bar);
    }

    bar.innerHTML = `
      <div class="st-info">
        <span class="st-name">${esc(tr("st_guest_bar", null, "👋 تتصفح كزائر"))}</span>
      </div>
      <div class="st-actions">
        <button type="button" id="st-login-btn">${esc(tr("acc_login_btn", null, "تسجيل الدخول / حساب جديد"))}</button>
      </div>
    `;
    bar.querySelector("#st-login-btn").onclick = () => openAuthModal("login");
  }

  /* ==================== نافذة تسجيل الدخول / إنشاء الحساب / استعادة كلمة المرور ==================== */
  function openAuthModal(defaultMode = "login") {
    let overlay = document.getElementById("st-overlay");
    if (overlay) overlay.remove();

    const dir = getDir();
    const canRegister = appSettings.registration_open;
    let mode = (defaultMode === "signup" && canRegister) ? "signup" : "login";
    let resendTimer = null;
    let resetTargetEmail = "";
    let otpVerifiedEmail = "";

    overlay = document.createElement("div");
    overlay.id = "st-overlay";
    overlay.innerHTML = `
      <div class="st-modal" dir="${dir}" role="dialog" aria-modal="true">
        <div class="st-head">
          <h3 id="st-auth-title">${esc(tr("st_login_title", null, "تسجيل الدخول"))}</h3>
          <button type="button" class="st-close" aria-label="Close">${esc(tr("close", null, "✕"))}</button>
        </div>

        <!-- اللوحة ١: الدخول وإنشاء الحساب -->
        <div id="st-auth-panel">
          <p class="st-sub">${esc(tr("st_auth_sub", null, "سجّل دخولك لحفظ تقدمك في التدريبات ومزامنته بين أجهزتك وفتح الاختبار النهائي."))}</p>

          <button type="button" class="st-google-btn" id="st-google-btn">
            <svg width="18" height="18" viewBox="0 0 48 48"><path fill="#FFC107" d="M43.6 20.1H42V20H24v8h11.3C33.7 32.7 29.3 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 8 3l5.7-5.7C34 6.1 29.3 4 24 4 13 4 4 13 4 24s9 20 20 20 20-9 20-20c0-1.3-.1-2.6-.4-3.9z"/><path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 8 3l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/><path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-7.9l-6.5 5C9.5 39.6 16.2 44 24 44z"/><path fill="#1976D2" d="M43.6 20.1H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.6-.4-3.9z"/></svg>
            <span>${esc(tr("st_google_btn", null, "المتابعة بحساب جوجل"))}</span>
            <span class="st-google-tag">${esc(tr("st_google_tag", null, "الأسرع — بدون كلمة مرور"))}</span>
          </button>

          <div class="st-divider">${esc(tr("st_divider", null, "أو عبر البريد الإلكتروني"))}</div>

          ${canRegister ? `
            <div class="st-tabs">
              <button type="button" class="st-tab ${mode === "login" ? "active" : ""}" data-mode="login">${esc(tr("st_tab_login", null, "تسجيل الدخول"))}</button>
              <button type="button" class="st-tab ${mode === "signup" ? "active" : ""}" data-mode="signup">${esc(tr("st_tab_signup", null, "حساب جديد"))}</button>
            </div>
          ` : `<p style="font-size:12px;color:#b45309;margin:0 0 10px;text-align:center">${esc(tr("st_reg_closed", null, "التسجيل الذاتي مغلق مؤقتاً من الإدارة — الدخول متاح للحسابات المسجلة."))}</p>`}

          <form id="st-auth-form" class="st-form">
            <div id="st-signup-fields" style="display:${mode === "signup" ? "flex" : "none"};flex-direction:column;gap:11px">
              <label>${esc(tr("st_signup_name_lbl", null, "الاسم الكامل (كما سيظهر في الشهادة) *"))}
                <input type="text" name="full_name" placeholder="${esc(tr("acc_full_name_ph", null, "مثال: عبد الله بن محمد السالم"))}">
              </label>
              <label>${esc(tr("acc_nationality", null, "الجنسية *"))}
                <input type="text" name="nationality" placeholder="${esc(tr("acc_nationality_ph", null, "مثال: سعودي"))}">
              </label>
              <label>${esc(tr("acc_phone", null, "رقم الجوال *"))}
                <input type="tel" name="phone" dir="ltr" style="text-align:right" placeholder="05xxxxxxxx">
              </label>
            </div>
            <label>${esc(tr("st_email_lbl", null, "البريد الإلكتروني *"))}
              <input type="email" name="email" id="st-auth-email" required dir="ltr" style="text-align:right" placeholder="name@email.com">
            </label>
            <label>${esc(tr("st_pw_lbl", null, "كلمة المرور *"))}
              <div class="st-pw-wrap">
                <input type="password" name="password" id="st-auth-password" required minlength="6" dir="ltr" style="text-align:right" placeholder="••••••">
                <button type="button" class="st-pw-toggle" data-target="st-auth-password" aria-label="Toggle password">👁️</button>
              </div>
            </label>
            <div id="st-forgot-row" class="st-forgot-row">
              <button type="button" class="st-link-btn" id="st-forgot-btn">${esc(tr("st_forgot_btn", null, "نسيت كلمة المرور؟"))}</button>
            </div>
            <button type="submit" class="st-submit" id="st-auth-submit">${esc(mode === "signup" ? tr("st_submit_signup", null, "إنشاء الحساب") : tr("st_submit_login", null, "دخول"))}</button>
            <div id="st-auth-msg" class="st-msg"></div>
          </form>
        </div>

        <!-- اللوحة ٢: استعادة كلمة المرور برمز التحقق (OTP) -->
        <div id="st-reset-panel" style="display:none">
          <!-- الخطوة ١: إدخال البريد -->
          <form id="st-reset-step1" class="st-form">
            <p class="st-sub">${esc(tr("st_reset_step1_sub", null, "أدخل بريدك الإلكتروني المسجّل، وسنرسل لك رمز تحقق لإعادة تعيين كلمة المرور مباشرةً داخل التطبيق."))}</p>
            <label>${esc(tr("st_email_lbl", null, "البريد الإلكتروني *"))}
              <input type="email" id="st-reset-email" required dir="ltr" style="text-align:right" placeholder="name@email.com">
            </label>
            <button type="submit" class="st-submit" id="st-send-otp-btn">${esc(tr("st_send_otp", null, "إرسال رمز التحقق"))}</button>
          </form>

          <!-- الخطوة ٢: إدخال الرمز وكلمة المرور الجديدة -->
          <form id="st-reset-step2" class="st-form" style="display:none">
            <div class="st-reset-note" id="st-reset-sent-note"></div>
            <label id="st-otp-label">${esc(tr("st_otp_lbl", null, "رمز التحقق (من البريد الإلكتروني) *"))}
              <input type="text" id="st-reset-otp" class="st-otp-input" required inputmode="numeric" autocomplete="one-time-code" maxlength="10" dir="ltr" placeholder="••••••">
            </label>
            <label>${esc(tr("st_new_pw_lbl", null, "كلمة المرور الجديدة (٦ أحرف على الأقل) *"))}
              <div class="st-pw-wrap">
                <input type="password" id="st-reset-new-pw" required minlength="6" autocomplete="new-password" dir="ltr" style="text-align:right" placeholder="••••••">
                <button type="button" class="st-pw-toggle" data-target="st-reset-new-pw" aria-label="Toggle password">👁️</button>
              </div>
            </label>
            <label>${esc(tr("st_confirm_pw_lbl", null, "تأكيد كلمة المرور الجديدة *"))}
              <div class="st-pw-wrap">
                <input type="password" id="st-reset-confirm-pw" required minlength="6" autocomplete="new-password" dir="ltr" style="text-align:right" placeholder="••••••">
                <button type="button" class="st-pw-toggle" data-target="st-reset-confirm-pw" aria-label="Toggle password">👁️</button>
              </div>
            </label>
            <button type="submit" class="st-submit" id="st-save-new-pw-btn">${esc(tr("st_save_new_pw", null, "حفظ كلمة المرور الجديدة"))}</button>
          </form>

          <div id="st-reset-msg" class="st-msg"></div>

          <div class="st-reset-actions">
            <button type="button" class="st-link-btn" id="st-back-login">${esc(tr("st_back_login", null, "← العودة لتسجيل الدخول"))}</button>
            <button type="button" class="st-link-btn" id="st-resend-otp" style="display:none">${esc(tr("st_resend_otp", null, "إعادة إرسال الرمز"))}</button>
          </div>
        </div>
      </div>
    `;
    document.body.appendChild(overlay);

    const closeOverlay = () => {
      clearInterval(resendTimer);
      overlay.remove();
    };

    overlay.querySelector(".st-close").onclick = closeOverlay;
    overlay.addEventListener("click", e => { if (e.target === overlay) closeOverlay(); });

    // أزرار إظهار / إخفاء كلمة المرور
    overlay.querySelectorAll(".st-pw-toggle").forEach(btn => {
      btn.onclick = () => {
        const inp = overlay.querySelector("#" + btn.dataset.target);
        if (!inp) return;
        const show = inp.type === "password";
        inp.type = show ? "text" : "password";
        btn.textContent = show ? "🙈" : "👁️";
      };
    });

    const authPanel = overlay.querySelector("#st-auth-panel");
    const resetPanel = overlay.querySelector("#st-reset-panel");
    const signupFields = overlay.querySelector("#st-signup-fields");
    const forgotRow = overlay.querySelector("#st-forgot-row");
    const submitBtn = overlay.querySelector("#st-auth-submit");
    const titleEl = overlay.querySelector("#st-auth-title");
    const msgEl = overlay.querySelector("#st-auth-msg");

    const resetStep1 = overlay.querySelector("#st-reset-step1");
    const resetStep2 = overlay.querySelector("#st-reset-step2");
    const resetEmailInp = overlay.querySelector("#st-reset-email");
    const resetOtpInp = overlay.querySelector("#st-reset-otp");
    const resetOtpLabel = overlay.querySelector("#st-otp-label");
    const resetNewPwInp = overlay.querySelector("#st-reset-new-pw");
    const resetConfirmPwInp = overlay.querySelector("#st-reset-confirm-pw");
    const resetSentNote = overlay.querySelector("#st-reset-sent-note");
    const resetMsgEl = overlay.querySelector("#st-reset-msg");
    const sendOtpBtn = overlay.querySelector("#st-send-otp-btn");
    const saveNewPwBtn = overlay.querySelector("#st-save-new-pw-btn");
    const resendOtpBtn = overlay.querySelector("#st-resend-otp");

    function startResendCooldown(seconds = 60) {
      clearInterval(resendTimer);
      let left = seconds;
      resendOtpBtn.style.display = "inline-block";
      resendOtpBtn.disabled = true;
      resendOtpBtn.textContent = tr("st_resend_wait", { s: nFmt(left) }, `إعادة الإرسال بعد ${left} ث`);
      resendTimer = setInterval(() => {
        left--;
        if (left <= 0) {
          clearInterval(resendTimer);
          resendOtpBtn.disabled = false;
          resendOtpBtn.textContent = tr("st_resend_otp", null, "إعادة إرسال الرمز");
        } else {
          resendOtpBtn.textContent = tr("st_resend_wait", { s: nFmt(left) }, `إعادة الإرسال بعد ${left} ث`);
        }
      }, 1000);
    }

    function setMode(m) {
      mode = m;
      authPanel.style.display = "block";
      resetPanel.style.display = "none";
      signupFields.style.display = m === "signup" ? "flex" : "none";
      signupFields.querySelectorAll("input").forEach(i => { i.required = (m === "signup"); });
      if (forgotRow) forgotRow.style.display = m === "login" ? "flex" : "none";
      submitBtn.textContent = m === "signup"
        ? tr("st_submit_signup", null, "إنشاء الحساب")
        : tr("st_submit_login", null, "دخول");
      titleEl.textContent = m === "signup"
        ? tr("st_signup_title", null, "إنشاء حساب طالب جديد")
        : tr("st_login_title", null, "تسجيل الدخول");
      msgEl.textContent = "";
      overlay.querySelectorAll(".st-tab").forEach(b => b.classList.toggle("active", b.dataset.mode === m));
    }
    setMode(mode);

    function openResetPanel() {
      authPanel.style.display = "none";
      resetPanel.style.display = "block";
      titleEl.textContent = tr("st_reset_title", null, "استعادة كلمة المرور");
      resetMsgEl.textContent = "";
      resetStep1.style.display = "flex";
      resetStep2.style.display = "none";
      resendOtpBtn.style.display = "none";
      resetOtpLabel.style.display = "flex";
      resetOtpInp.required = true;
      resetOtpInp.value = "";
      resetNewPwInp.value = "";
      resetConfirmPwInp.value = "";
      otpVerifiedEmail = "";
      const typedEmail = overlay.querySelector("#st-auth-email")?.value?.trim() || "";
      if (typedEmail) resetEmailInp.value = typedEmail;
      resetEmailInp.focus();
    }

    overlay.querySelectorAll(".st-tab").forEach(btn => {
      btn.onclick = () => setMode(btn.dataset.mode);
    });

    overlay.querySelector("#st-forgot-btn").onclick = openResetPanel;
    overlay.querySelector("#st-back-login").onclick = () => {
      clearInterval(resendTimer);
      setMode("login");
    };

    async function sendRecoveryOtp(email) {
      if (!navigator.onLine) {
        return { ok: false, error: tr("st_offline_err", null, "يرجى التحقق من اتصالك بالإنترنت أولاً.") };
      }
      const { error } = await window.sb.auth.resetPasswordForEmail(email);
      if (error) {
        const raw = String(error.message || "").toLowerCase();
        if (raw.includes("rate limit") || raw.includes("security purposes") || raw.includes("too many")) {
          return { ok: false, error: "تم إرسال عدة محاولات مؤخراً، يرجى الانتظار قليلاً ثم المحاولة مجدداً." };
        }
        return { ok: false, error: "تعذّر إرسال الرمز: " + error.message };
      }
      return { ok: true };
    }

    // الخطوة ١ من استعادة كلمة المرور: إرسال رمز التحقق
    resetStep1.onsubmit = async e => {
      e.preventDefault();
      if (!window.sb) return;
      const email = resetEmailInp.value.trim();
      if (!email) return;

      sendOtpBtn.disabled = true;
      sendOtpBtn.textContent = tr("st_sending", null, "جارٍ الإرسال...");
      resetMsgEl.className = "st-msg";
      resetMsgEl.textContent = "";

      const res = await sendRecoveryOtp(email);
      sendOtpBtn.disabled = false;
      sendOtpBtn.textContent = tr("st_send_otp", null, "إرسال رمز التحقق");

      if (!res.ok) {
        resetMsgEl.className = "st-msg err";
        resetMsgEl.textContent = res.error;
        return;
      }

      resetTargetEmail = email;
      otpVerifiedEmail = "";
      resetSentNote.innerHTML = tr(
        "st_otp_sent",
        { email: esc(email) },
        `✓ تم إرسال رمز التحقق إلى <strong dir="ltr">${esc(email)}</strong>.<br>افتح بريدك (وتحقّق أيضاً من الرسائل غير المرغوب فيها Spam) ثم أدخل الرمز أدناه.`
      );
      resetStep1.style.display = "none";
      resetStep2.style.display = "flex";
      resetOtpLabel.style.display = "flex";
      resetOtpInp.required = true;
      startResendCooldown(60);
      resetOtpInp.focus();
    };

    // إعادة إرسال الرمز
    resendOtpBtn.onclick = async () => {
      if (!resetTargetEmail || resendOtpBtn.disabled) return;
      resendOtpBtn.disabled = true;
      resetMsgEl.className = "st-msg";
      resetMsgEl.textContent = tr("st_resending", null, "جارٍ إعادة إرسال الرمز...");
      const res = await sendRecoveryOtp(resetTargetEmail);
      if (!res.ok) {
        resendOtpBtn.disabled = false;
        resetMsgEl.className = "st-msg err";
        resetMsgEl.textContent = res.error;
        return;
      }
      otpVerifiedEmail = "";
      resetOtpLabel.style.display = "flex";
      resetOtpInp.required = true;
      resetOtpInp.value = "";
      resetMsgEl.className = "st-msg ok";
      resetMsgEl.textContent = tr("st_otp_resent", null, "✓ تم إرسال رمز تحقق جديد إلى بريدك.");
      startResendCooldown(60);
    };

    // الخطوة ٢ من استعادة كلمة المرور: التحقق من الرمز وحفظ كلمة المرور الجديدة
    resetStep2.onsubmit = async e => {
      e.preventDefault();
      if (!window.sb) return;
      if (!navigator.onLine) {
        resetMsgEl.className = "st-msg err";
        resetMsgEl.textContent = tr("st_offline_err", null, "يرجى التحقق من اتصالك بالإنترنت أولاً.");
        return;
      }

      const token = toEnDigits(resetOtpInp.value).replace(/\s+/g, "").trim();
      const newPassword = resetNewPwInp.value;
      const confirmPassword = resetConfirmPwInp.value;

      if (otpVerifiedEmail !== resetTargetEmail && token.length < 6) {
        resetMsgEl.className = "st-msg err";
        resetMsgEl.textContent = "يرجى إدخال رمز التحقق المكوّن من الأرقام المرسلة لبريدك.";
        return;
      }
      if (newPassword.length < 6) {
        resetMsgEl.className = "st-msg err";
        resetMsgEl.textContent = "كلمة المرور الجديدة يجب أن تكون ٦ أحرف على الأقل.";
        return;
      }
      if (newPassword !== confirmPassword) {
        resetMsgEl.className = "st-msg err";
        resetMsgEl.textContent = "كلمتا المرور غير متطابقتين، يرجى التأكد.";
        return;
      }

      saveNewPwBtn.disabled = true;
      saveNewPwBtn.textContent = tr("st_verifying_saving", null, "جارٍ التحقق والحفظ...");
      resetMsgEl.className = "st-msg";
      resetMsgEl.textContent = "";

      // التحقق من الرمز (يُنفّذ مرة واحدة فقط ولا يُعاد لو احتاج الطالب تغيير كلمة المرور)
      if (otpVerifiedEmail !== resetTargetEmail) {
        const { error: verifyErr } = await window.sb.auth.verifyOtp({
          email: resetTargetEmail,
          token,
          type: "recovery"
        });
        if (verifyErr) {
          saveNewPwBtn.disabled = false;
          saveNewPwBtn.textContent = tr("st_save_new_pw", null, "حفظ كلمة المرور الجديدة");
          resetMsgEl.className = "st-msg err";
          resetMsgEl.textContent = "رمز التحقق غير صحيح أو انتهت صلاحيته، تأكد من الرمز أو اطلب رمزاً جديداً.";
          return;
        }
        otpVerifiedEmail = resetTargetEmail;
        resetOtpLabel.style.display = "none";
        resetOtpInp.required = false;
      }

      // تحديث كلمة المرور
      const { error: updateErr } = await window.sb.auth.updateUser({ password: newPassword });
      if (updateErr) {
        saveNewPwBtn.disabled = false;
        saveNewPwBtn.textContent = tr("st_save_new_pw", null, "حفظ كلمة المرور الجديدة");
        const raw = String(updateErr.message || "").toLowerCase();
        resetMsgEl.className = "st-msg err";
        if (raw.includes("different from the old") || raw.includes("same_password")) {
          resetMsgEl.textContent = "كلمة المرور الجديدة مطابقة للقديمة، اختر كلمة مرور مختلفة.";
        } else {
          resetMsgEl.textContent = "تعذّر حفظ كلمة المرور الجديدة: " + updateErr.message;
        }
        return;
      }

      resetMsgEl.className = "st-msg ok";
      resetMsgEl.textContent = tr("st_pw_updated", null, "✓ تم تحديث كلمة المرور بنجاح، جارٍ تسجيل دخولك...");
      await loadUserAndProfile();
      if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
      setTimeout(() => {
        closeOverlay();
        onAuthUpdated();
        if (currentProfile && !isCertPreview) syncProgress();
      }, 700);
    };

    // الدخول بحساب جوجل (يدعم الويب وتطبيق Capacitor)
    overlay.querySelector("#st-google-btn").onclick = async () => {
      if (!window.sb) return;
      msgEl.className = "st-msg";
      msgEl.textContent = tr("st_google_redirect", null, "جارٍ التحويل إلى جوجل...");

      const isNative = !!(window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform());

      if (isNative) {
        const { data, error } = await window.sb.auth.signInWithOAuth({
          provider: "google",
          options: {
            redirectTo: "com.faraid.app://auth-callback",
            skipBrowserRedirect: true,
            queryParams: { prompt: "select_account" }
          }
        });
        if (error || !data?.url) {
          msgEl.className = "st-msg err";
          msgEl.textContent = tr("st_google_err", null, "تعذّر الدخول بحساب جوجل: ") + (error?.message || "");
          return;
        }
        await window.Capacitor.Plugins.Browser.open({ url: data.url });
      } else {
        const { error } = await window.sb.auth.signInWithOAuth({
          provider: "google",
          options: {
            redirectTo: window.location.href.split("#")[0],
            queryParams: { prompt: "select_account" }
          }
        });
        if (error) {
          msgEl.className = "st-msg err";
          msgEl.textContent = tr("st_google_err", null, "تعذّر الدخول بحساب جوجل: ") + error.message;
        }
      }
    };

    // الدخول أو التسجيل بالبريد وكلمة المرور
    overlay.querySelector("#st-auth-form").onsubmit = async e => {
      e.preventDefault();
      if (!window.sb) return;
      const fd = new FormData(e.target);
      const email = String(fd.get("email") || "").trim();
      const password = String(fd.get("password") || "");
      submitBtn.disabled = true;
      msgEl.className = "st-msg";
      msgEl.textContent = tr("st_checking", null, "جارٍ التحقق...");

      if (mode === "login") {
        const { error } = await window.sb.auth.signInWithPassword({ email, password });
        if (error) {
          submitBtn.disabled = false;
          msgEl.className = "st-msg err";
          msgEl.textContent = tr("st_login_err", null, "البريد الإلكتروني أو كلمة المرور غير صحيحة (أو لم يتم تأكيد البريد بعد).");
          return;
        }
        await loadUserAndProfile();
        if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
        closeOverlay();
        onAuthUpdated();
        if (currentProfile && !isCertPreview) syncProgress();
      } else {
        const full_name = String(fd.get("full_name") || "").trim();
        const nationality = String(fd.get("nationality") || "").trim();
        const phone = String(fd.get("phone") || "").trim();

        // ١. التحقق من تكرار رقم الجوال قبل إنشاء الحساب
        const phoneCheck = await checkPhoneTaken(phone, null);
        if (!phoneCheck.ok) {
          submitBtn.disabled = false;
          msgEl.className = "st-msg err";
          msgEl.textContent = "تعذّر التحقق من رقم الجوال حالياً، حاول مرة أخرى.";
          return;
        }
        if (phoneCheck.taken) {
          submitBtn.disabled = false;
          msgEl.className = "st-msg err";
          msgEl.textContent = "رقم الجوال مسجّل مسبقاً بحساب آخر، يُرجى تسجيل الدخول بحسابك أو استخدام رقم آخر.";
          return;
        }

        // ٢. إنشاء الحساب في Supabase Auth
        const { data, error } = await window.sb.auth.signUp({
          email,
          password,
          options: {
            emailRedirectTo: window.location.href.split("#")[0],
            data: { full_name, nationality, phone }
          }
        });

        submitBtn.disabled = false;
        if (error) {
          const raw = String(error.message || "").toLowerCase();
          msgEl.className = "st-msg err";
          if (raw.includes("already registered") || raw.includes("already exists") || raw.includes("user_already_exists")) {
            msgEl.textContent = "هذا البريد الإلكتروني مسجّل مسبقاً، يُرجى تسجيل الدخول بدلاً من إنشاء حساب جديد.";
          } else if (raw.includes("profiles_unique_active_phone_idx") || raw.includes("duplicate key")) {
            msgEl.textContent = "رقم الجوال مسجّل مسبقاً بحساب آخر.";
          } else {
            msgEl.textContent = "تعذّر إنشاء الحساب: " + error.message;
          }
          return;
        }

        // كشف البريد المكرر عندما يكون تأكيد البريد مفعّلاً في Supabase
        if (data?.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
          msgEl.className = "st-msg err";
          msgEl.textContent = "هذا البريد الإلكتروني مسجّل مسبقاً، يُرجى تسجيل الدخول بحسابك.";
          return;
        }

        if (data.session) {
          await loadUserAndProfile();
          closeOverlay();
          onAuthUpdated();
          if (currentProfile && !isCertPreview) syncProgress();
        } else {
          msgEl.className = "st-msg ok";
          msgEl.textContent = tr("st_signup_ok_verify", null, "✓ تم إنشاء الحساب! يرجى فتح بريدك الإلكتروني والضغط على رابط التفعيل ثم تسجيل الدخول.");
        }
      }
    };
  }

  /* ==================== نافذة إكمال البيانات (لدخول جوجل لأول مرة) ==================== */
  function openProfileModal(force = false) {
    if (!currentProfile) {
      openAuthModal("login");
      return;
    }
    let overlay = document.getElementById("st-overlay");
    if (overlay) overlay.remove();

    const dir = getDir();
    overlay = document.createElement("div");
    overlay.id = "st-overlay";
    overlay.innerHTML = `
      <div class="st-modal" dir="${dir}" role="dialog" aria-modal="true">
        <div class="st-head">
          <h3>${esc(force ? tr("st_complete_prof_title", null, "إكمال بيانات الطالب") : tr("st_edit_prof_title", null, "تعديل بياناتي"))}</h3>
          ${!force ? `<button type="button" class="st-close" aria-label="Close">${esc(tr("close", null, "✕"))}</button>` : ""}
        </div>
        <p class="st-sub">${esc(tr("acc_profile_note", null, "يُكتب الاسم الكامل كما ترغب أن يظهر في شهادة إتمام الدورة لاحقاً."))}</p>
        <form id="st-profile-form" class="st-form">
          <label>${esc(tr("acc_full_name", null, "الاسم الكامل *"))}
            <input type="text" name="full_name" required value="${esc(currentProfile.full_name || "")}" placeholder="${esc(tr("acc_full_name_ph", null, "مثال: عبد الله بن محمد السالم"))}">
          </label>
          <label>${esc(tr("acc_nationality", null, "الجنسية *"))}
            <input type="text" name="nationality" required value="${esc(currentProfile.nationality || "")}" placeholder="${esc(tr("acc_nationality_ph", null, "مثال: سعودي"))}">
          </label>
          <label>${esc(tr("acc_phone", null, "رقم الجوال *"))}
            <input type="tel" name="phone" required dir="ltr" style="text-align:right" value="${esc(currentProfile.phone || "")}" placeholder="05xxxxxxxx">
          </label>
          <button type="submit" class="st-submit" id="st-prof-submit">${esc(tr("acc_save_btn", null, "حفظ البيانات"))}</button>
          <div id="st-prof-msg" class="st-msg"></div>
        </form>
      </div>
    `;
    document.body.appendChild(overlay);

    const closeBtn = overlay.querySelector(".st-close");
    if (closeBtn) closeBtn.onclick = () => overlay.remove();

    overlay.querySelector("#st-profile-form").onsubmit = async e => {
      e.preventDefault();
      const fd = new FormData(e.target);
      const btn = overlay.querySelector("#st-prof-submit");
      const msg = overlay.querySelector("#st-prof-msg");
      btn.disabled = true;
      btn.textContent = tr("acc_saving_btn", null, "جارٍ الحفظ...");
      msg.textContent = "";

      const res = await updateProfile({
        full_name: fd.get("full_name"),
        nationality: fd.get("nationality"),
        phone: fd.get("phone")
      });

      btn.disabled = false;
      btn.textContent = tr("acc_save_btn", null, "حفظ البيانات");

      if (!res.ok) {
        msg.className = "st-msg err";
        msg.textContent = res.error;
        return;
      }

      if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
      overlay.remove();
    };
  }

  async function logout() {
    if (window.sb) {
      try {
        await window.sb.auth.signOut();
      } catch (_) {
        try { await window.sb.auth.signOut({ scope: "local" }); } catch (_) {}
      }
    }
    clearLocalProgress();
    saveCachedProfile(null);
    localStorage.removeItem("miras_last_uid");
    currentUser = null;
    currentProfile = null;
    bestExamScore = null;
    bestTrainingPercent = 0;
    location.reload();
  }

  function onAuthUpdated() {
    if (isRedirectingToAdmin || isCertPreview) return;
    renderStudentBar();
    // إذا دخل بجوجل لأول مرة وبياناته ناقصة (الجنسية أو الجوال)، نفتح نافذة الإكمال فقط عند توفر الإنترنت
    if (currentProfile && (!currentProfile.nationality || !currentProfile.phone) && navigator.onLine && !document.getElementById("st-overlay")) {
      openProfileModal(true);
    }
    if (currentProfile && !isCertPreview && navigator.onLine) {
      claimDailyXp();
    }
    window.dispatchEvent(new CustomEvent("miras:auth-changed", {
      detail: { user: currentUser, profile: currentProfile, settings: appSettings }
    }));
  }

  /* ==================== الواجهة العامة لبقية ملفات التطبيق ==================== */
  let resolveReady;
  const readyPromise = new Promise(res => { resolveReady = res; });

  window.MirasStudent = {
    ready: readyPromise,
    get: () => currentProfile ? {
      id: currentProfile.id,
      name: currentProfile.full_name,
      full_name: currentProfile.full_name,
      nationality: currentProfile.nationality || "",
      phone: currentProfile.phone || "",
      email: currentUser?.email || "",
      role: currentProfile.role
    } : null,
    isLoggedIn: () => !!currentProfile,
    isStaff: () => !!(currentProfile && ["owner", "super_admin", "moderator"].includes(currentProfile.role)),
    getSettings: () => ({ ...appSettings }),
    openAuthModal,
    openModal: () => currentProfile ? openProfileModal(false) : openAuthModal("login"),
    openProfileModal,
    updateProfile,
    logout,
    deleteAccount,
    sync: syncProgress,
    getCertificate,
    requestCertificate,
    claimDailyXp,
    awardTrainingXp,
    awardExamXp,
    getLeaderboard,
    updateLeaderboardSettings
  };

  /* ==================== التشغيل التلقائي ==================== */
  async function initStudent() {
    // عرض الواجهة فوراً بالبيانات المحفوظة محلياً دون انتظار استجابة الشبكة
    onAuthUpdated();
    if (window.Capacitor?.isNativePlatform?.() && window.Capacitor?.Plugins?.App) {
      window.Capacitor.Plugins.App.addListener("appUrlOpen", async ({ url }) => {
        if (!url || !url.startsWith("com.faraid.app://auth-callback")) return;
        try { await window.Capacitor.Plugins.Browser.close(); } catch (_) {}

        const parsed = new URL(url);
        const code = parsed.searchParams.get("code");
        const hashParams = new URLSearchParams(parsed.hash.replace(/^#/, ""));
        const access_token = hashParams.get("access_token");
        const refresh_token = hashParams.get("refresh_token");

        if (code) {
          await window.sb.auth.exchangeCodeForSession(code);
        } else if (access_token && refresh_token) {
          await window.sb.auth.setSession({ access_token, refresh_token });
        }

        const ov = document.getElementById("st-overlay");
        if (ov) ov.remove();
        await loadUserAndProfile();
        onAuthUpdated();
        if (currentProfile && !isCertPreview) syncProgress();
      });
      window.Capacitor.Plugins.App.addListener("appStateChange", ({ isActive }) => {
        if (isActive && currentProfile && !isCertPreview) {
          claimDailyXp();
        }
      });
    }
    await Promise.allSettled([loadAppSettings(), loadUserAndProfile(), loadInstalledVersion()]);
    onAuthUpdated();
    checkAnnouncementUpdateModal();
    if (currentProfile && !isCertPreview) {
      await flushPendingXp();
      syncProgress();
    }
    resolveReady(window.MirasStudent.get());
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initStudent);
  } else {
    initStudent();
  }

  window.addEventListener("miras:lang-changed", renderStudentBar);

  window.addEventListener("online", async () => {
    if (isCertPreview) return;
    await loadUserAndProfile();
    onAuthUpdated();
    if (currentProfile) {
      await flushPendingXp();
      syncProgress();
      claimDailyXp();
    }
  });

  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible" && currentProfile && !isCertPreview) {
      claimDailyXp();
    }
  });

  window.addEventListener("pageshow", () => {
    if (isHomePage()) {
      renderStudentBar();
      if (currentProfile) {
        syncProgress();
        claimDailyXp();
      }
    }
  });
})();
