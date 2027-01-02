/* progress.js — مؤشر التقدم الذكي + شريط التنقل الموحد (أعلى وأسفل الباب) + قفل التدريبات + نقاط المتصدرين + المزامنة */
(function () {
  "use strict";

  // تفعيل القفل المتسلسل بين الأبواب والتدريبات
  var ENABLE_SEQUENTIAL_LOCK = true;

  var I = function () { return window.MirasI18n; };
  var tr = function (k, v, fb) { return I() ? I().t(k, v) : fb; };

  var ar = function (s) {
    if (I()) return I().num(s);
    if (typeof window.ar === "function") return window.ar(s);
    return String(s).replace(/\d/g, function (d) { return "٠١٢٣٤٥٦٧٨٩"[d]; });
  };
  var nv = (typeof window.nv === "function") ? window.nv : function (s) {
    return parseInt(String(s).replace(/[٠-٩]/g, function (d) { return "٠١٢٣٤٥٦٧٨٩".indexOf(d); }), 10);
  };
  var esc = function (s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (m) {
      return ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[m];
    });
  };

  var unitKey = (location.pathname.split("/").pop() || "bab").replace(/\.html?$/i, "");
  var storeKey = "miras_prog_" + unitKey;

  function unitNum(name) {
    try { name = decodeURIComponent(name); } catch (e) {}
    var m = /(?:الباب|الوحدة)[_\s-]*([٠-٩0-9]+)/.exec(name);
    return m ? nv(m[1]) : null;
  }

  var curN = unitNum(unitKey) || unitNum(document.title);
  var prevN = (curN && curN > 1) ? curN - 1 : null;
  var nextN = (curN && curN < 25) ? curN + 1 : null;

  var KNOWN = {
    1: "المدخل لعلم الفرائض", 2: "أصحاب النصف", 3: "أصحاب الربع", 4: "أصحاب الثمن",
    5: "أصحاب الثلثين", 6: "أصحاب الثلث", 7: "أصحاب السدس", 8: "أحوال الجدات",
    9: "التعصيب", 10: "الحجب", 11: "العول", 12: "الرد",
    13: "الانكسار على جنس واحد", 14: "الانكسار على أجناس", 15: "المناسخات",
    16: "قسمة التركات", 17: "الخنثى المشكل والمفقود", 18: "الحمل",
    19: "الهدمى والغرقى ونحوهم", 20: "ميراث ذوي الأرحام", 21: "المشتركة",
    22: "الجد مع الإخوة", 23: "المعادّة", 24: "الأكدرية", 25: "الوصية"
  };

  var CHAPTER_FILES = {
    1:  "الباب_١_المدخل.html",
    2:  "الباب_٢_أصحاب_النصف.html",
    3:  "الباب_٣_أصحاب_الربع.html",
    4:  "الباب_٤_أصحاب_الثمن.html",
    5:  "الباب_٥_أصحاب_الثلثين.html",
    6:  "الباب_٦_أصحاب_الثلث.html",
    7:  "الباب_٧_أصحاب_السدس.html",
    8:  "الباب_٨_أحوال_الجدات.html",
    9:  "الباب_٩_التعصيب.html",
    10: "الباب_١٠_الحجب.html",
    11: "الباب_١١_العول.html",
    12: "الباب_١٢_الرد.html",
    13: "الباب_١٣_الانكسار_على_جنس_واحد.html",
    14: "الباب_١٤_الانكسار_على_أجناس.html",
    15: "الباب_١٥_المناسخات.html",
    16: "الباب_١٦_قسمة_التركات.html",
    17: "الباب_١٧_الخنثى_والمفقود.html",
    18: "الباب_١٨_الحمل.html",
    19: "الباب_١٩_الهدمى_والغرقى.html",
    20: "الباب_٢٠_ذوو_الأرحام.html",
    21: "الباب_٢١_المشتركة.html",
    22: "الباب_٢٢_الجد_مع_الإخوة.html",
    23: "الباب_٢٣_المعادة.html",
    24: "الباب_٢٤_الأكدرية.html",
    25: "الباب_٢٥_الوصية.html"
  };

  function chapterFile(n) {
    if (!n) return "index.html";
    if (CHAPTER_FILES[n]) return CHAPTER_FILES[n];
    try {
      var saved = localStorage.getItem("miras_file_" + n);
      if (saved) return saved;
    } catch (e) {}
    return "index.html";
  }

  try {
    if (curN) localStorage.setItem("miras_file_" + curN, location.pathname.split("/").pop());
  } catch (e) {}

  function unitName(n) {
    var v = "";
    try { v = localStorage.getItem("miras_name_" + n) || ""; } catch (e) {}
    var base = v || KNOWN[n] || "";
    return (I() && n) ? I().chTitle(n, base) : base;
  }

  // استخراج اسم الباب المختصر (بدون بادئة "الباب ١٥: " أو "Ch. 15: ") لعرضه بأناقة داخل الزر
  function shortUnitName(n) {
    var full = unitName(n) || "";
    var stripped = full.replace(/^[^:：]+[:：]\s*/, "").trim();
    return stripped || KNOWN[n] || full;
  }

  function unitDone(n) {
    if (!n) return false;
    try {
      if (localStorage.getItem("miras_done_" + n) === "1") return true;
      if (localStorage.getItem("faraid_ch_done_" + n) === "1") return true;
      if (localStorage.getItem("ch_done_" + n) === "1") return true;
      for (var i = 0; i < localStorage.length; i++) {
        var k = localStorage.key(i);
        if (!k || k.indexOf("miras_prog_") !== 0 || unitNum(k.slice(11)) !== n) continue;
        var st = JSON.parse(localStorage.getItem(k) || "{}"), ks = Object.keys(st);
        if (ks.length && ks.every(function (g) { return st[g] && ((st[g].total && st[g].ok === st[g].total) || st[g].done); })) return true;
      }
    } catch (e) {}
    return false;
  }

  function allBookDone() {
    for (var i = 1; i <= 25; i++) {
      if (!unitDone(i)) return false;
    }
    return true;
  }

  function markDone() {
    try { if (curN) localStorage.setItem("miras_done_" + curN, "1"); } catch (e) {}
  }

  /* ========================================================================
     شريط التنقّل الموحّد (تطابق تام بين أعلى الباب وأسفله)
     يضم: السابق (رقم واسم الباب) | الرئيسية | التالي (رقم واسم الباب + ✓ عند الإتمام)
     ======================================================================== */
  var SVG_HOME =
    '<svg class="mcn-ico" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">' +
    '<path d="M10 20v-6h4v6h5v-8h3L12 3 2 12h3v8z"/></svg>';

  var SVG_CHEV_R =
    '<svg class="mcn-chev" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
    '<polyline points="9 18 15 12 9 6"/></svg>';

  var SVG_CHEV_L =
    '<svg class="mcn-chev" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
    '<polyline points="15 18 9 12 15 6"/></svg>';

  var SVG_CHECK =
    '<svg class="mcn-chk" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
    '<polyline points="20 6 9 17 4 12"/></svg>';

  var SVG_TROPHY =
    '<svg class="mcn-chk" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
    '<path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6"/><path d="M18 9h1.5a2.5 2.5 0 0 0 0-5H18"/><path d="M4 22h16"/><path d="M10 14.66V17c0 .55-.47.98-.97 1.21C7.85 18.75 7 20.24 7 22"/><path d="M14 14.66V17c0 .55.47.98.97 1.21C16.15 18.75 17 20.24 17 22"/><path d="M18 2H6v7a6 6 0 0 0 12 0V2Z"/></svg>';

  function getNavLabels() {
    var lang = I() ? I().getLang() : "ar";
    if (lang === "en") return { dir: "ltr", ch: "Ch.", home: "Home", examTag: "Final", examName: "Certificate Exam" };
    if (lang === "fr") return { dir: "ltr", ch: "Ch.", home: "Accueil", examTag: "Final", examName: "Examen final" };
    if (lang === "id") return { dir: "ltr", ch: "Bab", home: "Beranda", examTag: "Akhir", examName: "Ujian Sertifikat" };
    if (lang === "fa") return { dir: "rtl", ch: "باب", home: "خانه", examTag: "پایانی", examName: "آزمون گواهینامه" };
    if (lang === "ur") return { dir: "rtl", ch: "باب", home: "ہوم", examTag: "اختتام", examName: "حتمی امتحان" };
    if (lang === "ps") return { dir: "rtl", ch: "باب", home: "کور", examTag: "پای", examName: "وروستۍ ازموینه" };
    if (lang === "ha") return { dir: "ltr", ch: "Babi", home: "Gida", examTag: "Ƙarshe", examName: "Jarabawar Ƙarshe" };
    return { dir: "rtl", ch: "الباب", home: "الرئيسية", examTag: "الختام", examName: "الاختبار النهائي" };
  }

  function injectNavCss() {
    if (document.getElementById("miras-ch-nav-css")) return;
    var css = document.createElement("style");
    css.id = "miras-ch-nav-css";
    css.textContent =
      ".mcn-bar,#next-gate.mcn-bar{" +
        "width:min(calc(100% - 16px),680px) !important;max-width:680px !important;" +
        "margin:10px auto 12px !important;padding:6px !important;" +
        "display:grid !important;grid-template-columns:minmax(0,1fr) auto minmax(0,1fr) !important;" +
        "align-items:stretch !important;gap:6px !important;" +
        "background:#ffffff !important;border:1px solid #e2e8f0 !important;" +
        "border-radius:16px !important;box-shadow:0 3px 12px rgba(23,55,94,.06) !important;" +
        "font-family:'Tajawal','Segoe UI',sans-serif !important;box-sizing:border-box !important;" +
        "text-align:initial !important" +
      "}" +
      "#next-gate.mcn-bar{margin:16px auto 22px !important}" +
      ".mcn-btn{" +
        "display:flex !important;flex-direction:column !important;justify-content:center !important;" +
        "min-width:0 !important;padding:8px 10px !important;border-radius:12px !important;" +
        "text-decoration:none !important;transition:background .15s,border-color .15s,transform .12s !important;" +
        "box-sizing:border-box !important;border:1px solid transparent !important;line-height:1.25 !important" +
      "}" +
      ".mcn-btn:active{transform:scale(.98)}" +
      ".mcn-step{background:#f5f8fd !important;border-color:#e1eaf7 !important;color:#17375e !important}" +
      ".mcn-step:hover{background:#ebf2fc !important;border-color:#c6d8f5 !important}" +
      ".mcn-prev{align-items:flex-start !important;text-align:start !important}" +
      ".mcn-next{align-items:flex-end !important;text-align:end !important}" +
      ".mcn-next.is-done{background:#1e8449 !important;border-color:#196f3d !important;color:#ffffff !important;box-shadow:0 4px 12px rgba(30,132,73,.22) !important}" +
      ".mcn-next.is-done:hover{background:#196f3d !important}" +
      ".mcn-next.is-done .mcn-sub{color:rgba(255,255,255,.88) !important}" +
      ".mcn-next.is-done .mcn-main{color:#ffffff !important}" +
      ".mcn-next.is-exam{background:#17375e !important;border-color:#122c4d !important;color:#ffffff !important}" +
      ".mcn-next.is-exam .mcn-sub{color:#f5d061 !important}" +
      ".mcn-next.is-exam .mcn-main{color:#ffffff !important}" +
      ".mcn-sub{" +
        "display:inline-flex !important;align-items:center !important;gap:3px !important;" +
        "font-size:11px !important;font-weight:700 !important;color:#64748b !important;" +
        "margin-bottom:2px !important;white-space:nowrap !important" +
      "}" +
      ".mcn-main{" +
        "display:block !important;max-width:100% !important;font-size:13px !important;" +
        "font-weight:800 !important;color:#17375e !important;white-space:nowrap !important;" +
        "overflow:hidden !important;text-overflow:ellipsis !important" +
      "}" +
      ".mcn-home{" +
        "align-items:center !important;justify-content:center !important;gap:3px !important;" +
        "min-width:68px !important;padding:8px 12px !important;" +
        "background:#17375e !important;border-color:#17375e !important;color:#ffffff !important" +
      "}" +
      ".mcn-home:hover{background:#1d56d8 !important;border-color:#1d56d8 !important}" +
      ".mcn-home .mcn-hlbl{font-size:11.5px !important;font-weight:800 !important;white-space:nowrap !important}" +
      ".mcn-ico{width:18px !important;height:18px !important;flex-shrink:0 !important}" +
      ".mcn-chev{width:13px !important;height:13px !important;flex-shrink:0 !important}" +
      ".mcn-chk{width:13px !important;height:13px !important;flex-shrink:0 !important}" +
      ".mcn-spacer{min-width:0 !important}" +
      "@media (max-width:420px){" +
        ".mcn-bar,#next-gate.mcn-bar{padding:5px !important;gap:5px !important;border-radius:14px !important}" +
        ".mcn-btn{padding:7px 8px !important;border-radius:10px !important}" +
        ".mcn-home{min-width:58px !important;padding:7px 9px !important}" +
        ".mcn-main{font-size:12px !important}" +
        ".mcn-sub{font-size:10.5px !important}" +
      "}" +
      "@media print{.mcn-bar,#next-gate.mcn-bar{display:none !important}}";
    document.head.appendChild(css);
  }

  function buildNavMarkup(curDone) {
    var L = getNavLabels();
    var isRtl = L.dir === "rtl";
    var prevArrow = isRtl ? SVG_CHEV_R : SVG_CHEV_L;
    var nextArrow = isRtl ? SVG_CHEV_L : SVG_CHEV_R;

    var prevHtml = "";
    if (prevN) {
      var prevTitle = shortUnitName(prevN);
      prevHtml =
        '<a class="mcn-btn mcn-step mcn-prev" href="' + chapterFile(prevN) + '" title="' + esc(unitName(prevN)) + '">' +
          '<span class="mcn-sub">' + prevArrow + '<span>' + esc(L.ch + " " + ar(prevN)) + '</span></span>' +
          '<span class="mcn-main">' + esc(prevTitle) + '</span>' +
        '</a>';
    } else {
      prevHtml = '<span class="mcn-spacer" aria-hidden="true"></span>';
    }

    var homeHtml =
      '<a class="mcn-btn mcn-home" href="index.html" title="' + esc(L.home) + '">' +
        SVG_HOME +
        '<span class="mcn-hlbl">' + esc(L.home) + '</span>' +
      '</a>';

    var nextHtml = "";
    if (nextN) {
      var nextTitle = shortUnitName(nextN);
      var doneCls = curDone ? " is-done" : "";
      var doneIcon = curDone ? SVG_CHECK : "";
      nextHtml =
        '<a class="mcn-btn mcn-step mcn-next' + doneCls + '" href="' + chapterFile(nextN) + '" title="' + esc(unitName(nextN)) + '">' +
          '<span class="mcn-sub">' + doneIcon + '<span>' + esc(L.ch + " " + ar(nextN)) + '</span>' + nextArrow + '</span>' +
          '<span class="mcn-main">' + esc(nextTitle) + '</span>' +
        '</a>';
    } else if (curN === 25) {
      var bookReady = allBookDone();
      var examHref = bookReady ? "exam.html" : "index.html";
      var examCls = bookReady ? " is-done" : " is-exam";
      nextHtml =
        '<a class="mcn-btn mcn-step mcn-next' + examCls + '" href="' + examHref + '" title="' + esc(L.examName) + '">' +
          '<span class="mcn-sub">' + SVG_TROPHY + '<span>' + esc(L.examTag) + '</span>' + nextArrow + '</span>' +
          '<span class="mcn-main">' + esc(L.examName) + '</span>' +
        '</a>';
    } else {
      nextHtml = '<span class="mcn-spacer" aria-hidden="true"></span>';
    }

    return { dir: L.dir, html: prevHtml + homeHtml + nextHtml };
  }

  function renderChapterNavs(doneOverride) {
    if (!curN || curN < 1 || curN > 25) return;
    injectNavCss();

    var curDone = (typeof doneOverride === "boolean") ? doneOverride : unitDone(curN);
    var built = buildNavMarkup(curDone);

    // ١) الشريط العلوي
    var topNav = document.getElementById("miras-ch-nav");
    if (!topNav) {
      topNav = document.createElement("nav");
      topNav.id = "miras-ch-nav";
      topNav.setAttribute("aria-label", "التنقل بين الأبواب");
      document.body.prepend(topNav);
    }
    topNav.className = "mcn-bar";
    topNav.setAttribute("dir", built.dir);
    topNav.innerHTML = built.html;

    // ٢) الشريط السفلي (نفس الشريط تماماً داخل #next-gate أو بإنشاء شريط سفلي للأبواب القرائية)
    var bottomNav = document.getElementById("next-gate") || document.getElementById("miras-ch-nav-bottom");
    if (!bottomNav) {
      bottomNav = document.createElement("nav");
      bottomNav.id = "miras-ch-nav-bottom";
      bottomNav.setAttribute("aria-label", "التنقل بين الأبواب");
      var kpEl = document.getElementById("kp");
      if (kpEl && kpEl.parentNode === document.body) {
        document.body.insertBefore(bottomNav, kpEl);
      } else {
        document.body.appendChild(bottomNav);
      }
    }
    bottomNav.className = "mcn-bar";
    bottomNav.setAttribute("dir", built.dir);
    bottomNav.innerHTML = built.html;
  }

  renderChapterNavs();

  // إن كان الباب قرائياً بدون تدريبات، نكتفي بشريطَي التنقل الموحدين أعلاه
  if (typeof EXD === "undefined" && !document.getElementById("qz-chk-btn")) {
    window.addEventListener("miras:lang-changed", function () { renderChapterNavs(); });
    window.addEventListener("miras:auth-changed", function () { renderChapterNavs(); });
    window.addEventListener("pageshow", function () { renderChapterNavs(); });
    return;
  }

  var wasUnitDone = unitDone(curN);

  function showChapterCongrats(n) {
    if (!document.getElementById("miras-congrats-css")) {
      var st = document.createElement("style");
      st.id = "miras-congrats-css";
      st.textContent =
        "#miras-congrats{position:fixed;top:16px;left:50%;transform:translateX(-50%) translateY(-24px) scale(.96);" +
        "z-index:10050;width:min(92vw,420px);background:linear-gradient(135deg,#ffffff,#ecfdf5);" +
        "border:2px solid #1e8449;border-radius:16px;padding:14px 16px 18px;box-shadow:0 12px 30px rgba(23,55,94,.22);" +
        "text-align:center;direction:rtl;font-family:'Tajawal','Segoe UI',sans-serif;opacity:0;pointer-events:none;" +
        "transition:opacity .32s ease,transform .32s ease;overflow:hidden;cursor:pointer}" +
        "#miras-congrats.show{opacity:1;pointer-events:auto;transform:translateX(-50%) translateY(0) scale(1)}" +
        "#miras-congrats .mc-title{font-size:17px;font-weight:800;color:#1e8449;margin-bottom:4px}" +
        "#miras-congrats .mc-sub{font-size:13.5px;font-weight:700;color:#17375e;line-height:1.65}" +
        "#miras-congrats .mc-bar{position:absolute;bottom:0;right:0;height:4px;width:100%;background:#1e8449;" +
        "transform-origin:right;transition:transform 4s linear}" +
        "#miras-congrats.show .mc-bar{transform:scaleX(0)}";
      document.head.appendChild(st);
    }

    var cheers = [
      "ما شاء الله! خطوة رائعة نحو إتقان علم الفرائض",
      "أحسنت! همّة عالية وإنجاز متميز",
      "بارك الله فيك! أتقنت هذا الباب بجدارة",
      "ممتاز! واصل هذا التألق نحو الباب التالي",
      "أبدعت! كل باب تُتمّه يقرّبك من الإتقان الكامل"
    ];

    var name = unitName(n);
    var isAr = !I() || I().getLang() === "ar";
    var title = n === 25
      ? tr("pg_congrats_title_25", null, "🏆 مبارك إتمام الكتاب بالكامل!")
      : (isAr ? ("🎉 " + cheers[(n || 1) % cheers.length]) : tr("pg_congrats_cheer", null, "🎉 أحسنت! همّة عالية وإنجاز متميز"));
    var sub = n === 25
      ? tr("pg_congrats_sub_25", { name: name }, "أتممت آخر أبواب الكتاب «" + name + "» بنجاح — يمكنك الآن دخول اختبار الشهادة من الرئيسية 🎓")
      : tr("pg_congrats_sub", { name: name || "هذا الباب" }, "أتممت " + (name ? "باب «" + name + "»" : "هذا الباب") + " بنسبة ١٠٠٪، هيّا إلى الباب التالي!");

    var box = document.getElementById("miras-congrats");
    if (!box) {
      box = document.createElement("div");
      box.id = "miras-congrats";
      box.setAttribute("role", "status");
      document.body.appendChild(box);
    }

    box.classList.remove("show");
    box.style.direction = I() ? I().getDir() : "rtl";
    box.innerHTML =
      '<div class="mc-title">' + title + '</div>' +
      '<div class="mc-sub">' + sub + '</div>' +
      '<div class="mc-bar"></div>';

    var hide = function () {
      box.classList.remove("show");
      clearTimeout(box._timer);
    };
    box.onclick = hide;

    void box.offsetWidth;
    box.classList.add("show");
    clearTimeout(box._timer);
    box._timer = setTimeout(hide, 4000);
  }

  function isLocked() {
    return !!(curN && prevN >= 1 && !unitDone(prevN));
  }

  function loadState() {
    try { return JSON.parse(localStorage.getItem(storeKey)) || {}; } catch (e) { return {}; }
  }

  function saveState(s) {
    try { localStorage.setItem(storeKey, JSON.stringify(s)); } catch (e) {}
  }

  var allBtns = Array.prototype.slice.call(document.querySelectorAll("[data-chk]"));
  var groups = [];
  var firstBtnByGroup = {};
  var lastBtnByGroup = {};

  allBtns.forEach(function (b) {
    var g = b.dataset.chk;
    if (!g) return;
    if (groups.indexOf(g) === -1) {
      groups.push(g);
      firstBtnByGroup[g] = b;
    }
    lastBtnByGroup[g] = b;
  });

  function compute(g) {
    var L = EXD[g];
    if (!L) return null;

    var graded = false;
    L.forEach(function (x, i) {
      var mmEl = document.getElementById(g + "-" + i);
      if (mmEl && (mmEl.classList.contains("ok") || mmEl.classList.contains("no"))) {
        graded = true;
      }
    });

    if (graded) {
      var ok = 0;
      L.forEach(function (x, i) {
        var mmEl = document.getElementById(g + "-" + i);
        if (mmEl && mmEl.classList.contains("ok")) ok++;
      });
      return { ok: ok, total: L.length };
    }

    var st = loadState();
    if (st[g] && st[g].total === L.length && (st[g].ok > 0 || st[g].done)) {
      var savedOk = st[g].done ? st[g].total : st[g].ok;
      return { ok: savedOk, total: st[g].total, prev: savedOk === st[g].total };
    }

    return { ok: 0, total: L.length };
  }

  groups.forEach(function (g, idx) {
    if (idx === groups.length - 1) return;
    var nextGroup = groups[idx + 1];
    var firstInNext = document.querySelector('[data-g="' + nextGroup + '"]') || firstBtnByGroup[nextGroup];
    var nextSection = firstInNext ? firstInNext.closest("section.pg") : null;
    var target = nextSection ? nextSection.id : "";

    var anchor = document.querySelector('.prog[data-group="' + g + '"]') || document.getElementById(g + "-r");
    if (!anchor) return;
    if (document.querySelector('.tr-gate[data-group="' + g + '"]')) return;

    var gate = document.createElement("div");
    gate.className = "nxt-box tr-gate";
    gate.dataset.group = g;
    var a = document.createElement("a");
    a.className = "nxt-btn full";
    a.href = "#" + target;
    a.textContent = tr("pg_next_ex", null, "الانتقال إلى التدريب التالي ↓");
    gate.appendChild(a);
    anchor.insertAdjacentElement("afterend", gate);
  });

  var doneMap = {};

  function setLock(els, locked) {
    els.forEach(function (el) {
      el.style.opacity = locked ? "0.4" : "";
      el.style.pointerEvents = locked ? "none" : "";
      el.style.userSelect = locked ? "none" : "";
      if (el.tagName === "BUTTON") {
        el.disabled = locked;
      } else {
        el.querySelectorAll("input, button").forEach(function (inp) {
          inp.disabled = locked;
        });
        el.querySelectorAll(".mi").forEach(function (mi) {
          mi.tabIndex = locked ? -1 : 0;
        });
      }
    });
  }

  function applyLock() {
    var allTargets = document.querySelectorAll(".eg, [data-chk], .qz-wrap, #qz-chk-btn");
    document.querySelectorAll(".lock-banner-msg").forEach(function (m) { m.remove(); });

    /* ١) إلزام تسجيل الدخول لحل التدريبات وحفظ التقدم (مع بقاء الشروحات مفتوحة) */
    if (window.MirasStudent && !window.MirasStudent.isLoggedIn()) {
      setLock(allTargets, true);
      if (allTargets.length) {
        var authMsg = document.createElement("div");
        authMsg.className = "lock-banner-msg";
        authMsg.style.cssText =
          "background:#eef4ff;color:#17375e;border:1.5px solid #93b4f5;border-radius:10px;" +
          "padding:14px 16px;margin:12px 0;text-align:center;font-weight:700;font-size:15px;";
        authMsg.innerHTML =
          '<div style="margin-bottom:10px;">' + tr("pg_auth_banner", null, "🔒 تصفّح الدروس مفتوح للجميع، ولكن لحل التدريبات وحفظ تقدّمك يرجى تسجيل الدخول.") + '</div>' +
          '<button type="button" class="st-unlock-btn" style="padding:8px 18px;background:#1d56d8;color:#fff;border:none;border-radius:8px;font-size:14px;font-weight:700;cursor:pointer;font-family:inherit;">' + tr("acc_login_btn", null, "تسجيل الدخول / حساب جديد") + '</button>';
        authMsg.querySelector(".st-unlock-btn").onclick = function () {
          window.MirasStudent.openAuthModal("login");
        };
        allTargets[0].parentNode.insertBefore(authMsg, allTargets[0]);
      }
      return;
    }

    /* ٢) إذا كان قفل الأبواب المتسلسل غير مفعّل أو الحساب إداري: افتح جميع التدريبات */
    var isStaff = false;
    if (window.MirasStudent) {
      if (typeof window.MirasStudent.isStaff === "function") {
        isStaff = !!window.MirasStudent.isStaff();
      } else if (typeof window.MirasStudent.get === "function") {
        var prof = window.MirasStudent.get();
        isStaff = !!(prof && ["owner", "super_admin", "moderator"].indexOf(prof.role) !== -1);
      }
    }

    if (!ENABLE_SEQUENTIAL_LOCK || isStaff) {
      setLock(allTargets, false);
      return;
    }

    /* ٣) القفل المتسلسل بين الأبواب والتدريبات */
    var unitLocked = isLocked();
    var prevTitle = unitName(prevN) ? "«" + unitName(prevN) + "»" : "الباب السابق";

    if (unitLocked) {
      setLock(allTargets, true);
      if (allTargets.length) {
        var prevFile = chapterFile(prevN);
        var msg = document.createElement("div");
        msg.className = "lock-banner-msg";
        msg.style.cssText =
          "background:#fff3cd;color:#856404;border:1px solid #ffeeba;border-radius:8px;" +
          "padding:10px 14px;margin:10px 0;text-align:center;font-weight:700;font-size:15px;";
        var a = document.createElement("a");
        a.href = prevFile;
        a.textContent = prevTitle;
        a.style.cssText = "color:#0d47a1;text-decoration:underline;margin:0 3px;";
        msg.appendChild(document.createTextNode(tr("pg_prev_ch_locked_pre", null, "🔒 تمارين هذا الباب مقفلة — أكمل تمارين ")));
        msg.appendChild(a);
        msg.appendChild(document.createTextNode(tr("pg_prev_ch_locked_post", null, " بشكل صحيح لفتحها.")));
        allTargets[0].parentNode.insertBefore(msg, allTargets[0]);
      }
      return;
    }

    setLock(allTargets, false);

    groups.forEach(function (g, idx) {
      if (idx === 0) return;
      var prevDone = true;
      for (var p = 0; p < idx; p++) {
        if (!doneMap[groups[p]]) { prevDone = false; break; }
      }
      if (prevDone) return;

      var grpEls = [];
      document.querySelectorAll('[data-g="' + g + '"]').forEach(function (inp) {
        var box = inp.closest(".eg") || inp.closest(".ec");
        if (box && grpEls.indexOf(box) === -1) grpEls.push(box);
      });
      document.querySelectorAll('[data-chk="' + g + '"]').forEach(function (btn) {
        if (grpEls.indexOf(btn) === -1) grpEls.push(btn);
      });

      setLock(grpEls, true);

      if (grpEls.length) {
        var gMsg = document.createElement("div");
        gMsg.className = "lock-banner-msg";
        gMsg.style.cssText =
          "background:#fff3cd;color:#856404;border:1px solid #ffeeba;border-radius:8px;" +
          "padding:8px 12px;margin:10px 0;text-align:center;font-weight:700;font-size:14px;";
        gMsg.textContent = tr("pg_prev_ex_locked", null, "🔒 هذا التدريب مقفل — أكمل التدريب السابق بشكل صحيح لفتحه.");
        grpEls[0].parentNode.insertBefore(gMsg, grpEls[0]);
      }
    });
  }

  var sessionHadErr = {};
  var touchedGroups = {};

  document.addEventListener("input", function (e) {
    var el = e.target;
    if (el && el.dataset && el.dataset.g) touchedGroups[el.dataset.g] = true;
  });
  document.addEventListener("click", function (e) {
    if (e.target && e.target.closest && e.target.closest(".qz-opt")) touchedGroups["g1"] = true;
  });
  document.addEventListener("pointerdown", function (e) {
    if (e.target && e.target.closest && e.target.closest("#kp button")) {
      groups.forEach(function (g) { touchedGroups[g] = true; });
    }
  });

  function update(shouldSync, clickedGroup) {
    if (!groups.length) {
      var d1 = unitDone(curN);
      if (shouldSync && clickedGroup === "g1") {
        var st1 = loadState();
        var tot1 = document.querySelectorAll(".qz-card").length || 30;
        var curOk1 = document.querySelectorAll(".qz-card.ok").length;
        var isDoneNow1 = (tot1 > 0 && curOk1 === tot1);
        var wasBab1Done = !!(st1._bab1Done || (st1.g1 && st1.g1.done));
        var prevOk1 = (st1.g1 && st1.g1.total === tot1) ? (Number(st1.g1.ok) || 0) : 0;
        var bestOk1 = (wasBab1Done || isDoneNow1 || d1) ? tot1 : Math.max(curOk1, prevOk1);
        if (!isDoneNow1) {
          sessionHadErr["g1"] = true;
          if (!wasBab1Done) st1._bab1HadErr = true;
        }
        var perfect1 = isDoneNow1 && (wasBab1Done ? !sessionHadErr["g1"] : !(st1._bab1HadErr || sessionHadErr["g1"]));
        st1.g1 = { ok: bestOk1, total: tot1, done: !!(isDoneNow1 || wasBab1Done || d1) };
        if (st1.g1.done) st1._bab1Done = true;
        saveState(st1);
        if (bestOk1 > 0 && (!wasBab1Done || (perfect1 && touchedGroups["g1"])) && window.MirasStudent && window.MirasStudent.awardTrainingXp) {
          window.MirasStudent.awardTrainingXp(curN || 1, "g1", bestOk1, tot1, perfect1);
        }
      }
      if (shouldSync && d1 && !wasUnitDone) showChapterCongrats(curN);
      wasUnitDone = !!d1;
      renderChapterNavs(!!d1);
      if (shouldSync && window.MirasStudent && window.MirasStudent.isLoggedIn()) {
        window.MirasStudent.sync();
      }
      return;
    }

    var state = loadState();
    var allDone = groups.length > 0;

    groups.forEach(function (g) {
      var r = compute(g);
      if (!r) { allDone = false; return; }

      var prevOk = (state[g] && state[g].total === r.total) ? (Number(state[g].ok) || 0) : 0;
      var wasDone = !!(state[g] && (state[g].done || (state[g].total === r.total && prevOk === r.total)));
      var prevHadErr = !!(state[g] && state[g].hadErr);
      var isDoneNow = (r.total > 0 && r.ok === r.total);
      var bestOk = wasDone ? r.total : Math.max(r.ok, prevOk);

      if (r.ok === 0 && wasDone) {
        r = { ok: r.total, total: r.total, prev: true };
      }

      state[g] = { ok: bestOk, total: r.total, hadErr: prevHadErr };
      if (isDoneNow || wasDone) { state[g].done = true; }
      doneMap[g] = !!state[g].done;

      if (shouldSync && g === clickedGroup && !r.prev) {
        if (!isDoneNow) {
          sessionHadErr[g] = true;
          if (!wasDone) state[g].hadErr = true;
        }
        var isPerfect = isDoneNow && (wasDone ? !sessionHadErr[g] : (!prevHadErr && !sessionHadErr[g]));
        if (bestOk > 0 && (!wasDone || (isPerfect && touchedGroups[g])) && curN && window.MirasStudent && window.MirasStudent.awardTrainingXp) {
          window.MirasStudent.awardTrainingXp(curN, g, bestOk, r.total, isPerfect);
        }
      }

      var pct = r.total ? Math.round(bestOk * 100 / r.total) : 0;

      var el = document.querySelector('.prog[data-group="' + g + '"]');
      if (el) {
        var txt = el.querySelector(".prog-txt");
        var fill = el.querySelector(".prog-fill");
        if (txt) {
          txt.textContent = (r.prev || (wasDone && !isDoneNow))
            ? tr("pg_done_prev", null, "أتممت هذا التدريب سابقاً بشكل كامل ✓")
            : tr("pg_score_txt", { ok: ar(bestOk), total: ar(r.total), pct: ar(pct) }, "أجبت بشكل صحيح: " + ar(bestOk) + " من " + ar(r.total) + " — " + ar(pct) + "٪");
        }
        if (fill) fill.style.width = pct + "%";
        el.classList.remove("low", "mid", "full");
        el.classList.add(pct === 100 ? "full" : (pct >= 50 ? "mid" : "low"));
      }

      var done = !!state[g].done;
      if (!done) allDone = false;

      document.querySelectorAll('.tr-gate[data-group="' + g + '"]').forEach(function (gate) {
        var ga = gate.querySelector("a");
        if (!ga) return;
        if (done) {
          gate.classList.remove("locked");
          ga.textContent = tr("pg_next_ex", null, "الانتقال إلى التدريب التالي ↓");
        } else {
          gate.classList.add("locked");
          ga.textContent = tr("pg_next_ex_locked", null, "🔒 أجب عن جميع أسئلة هذا التدريب بشكل صحيح للانتقال");
        }
      });
    });

    saveState(state);

    if (allDone) {
      markDone();
      if (shouldSync && !wasUnitDone) showChapterCongrats(curN);
    }
    wasUnitDone = !!allDone;
    applyLock();
    renderChapterNavs(!!allDone);

    if (shouldSync && window.MirasStudent && window.MirasStudent.isLoggedIn()) {
      window.MirasStudent.sync();
    }
  }

  document.addEventListener("click", function (e) {
    var chkBtn = e.target.closest && e.target.closest("[data-chk]");
    var qzBtn = e.target.closest && e.target.closest("#qz-chk-btn");
    if (chkBtn || qzBtn) {
      var cg = chkBtn ? chkBtn.dataset.chk : "g1";
      setTimeout(function () { update(true, cg); }, 0);
    }
  });

  update(false);
  applyLock();
  window.addEventListener("miras:auth-changed", function () { update(false); applyLock(); });
  window.addEventListener("miras:lang-changed", function () { renderChapterNavs(); update(false); applyLock(); });
  window.addEventListener("pageshow", function () { renderChapterNavs(); applyLock(); });
  window.addEventListener("storage", function () { renderChapterNavs(); applyLock(); });
  document.addEventListener("visibilitychange", function () { if (!document.hidden) { renderChapterNavs(); applyLock(); } });
})();
