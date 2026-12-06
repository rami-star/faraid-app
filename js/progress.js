/* progress.js — مؤشر التقدم الذكي + قفل التدريبات للزوار + المزامنة مع Supabase */
(function () {
  "use strict";
  if (typeof EXD === "undefined" && !document.getElementById("qz-chk-btn")) return;

  // መዕጸዊ 
  var ENABLE_SEQUENTIAL_LOCK = true;

  var ar = (typeof window.ar === "function") ? window.ar : function (s) {
    return String(s).replace(/\d/g, function (d) { return "٠١٢٣٤٥٦٧٨٩"[d]; });
  };
  var nv = (typeof window.nv === "function") ? window.nv : function (s) {
    return parseInt(String(s).replace(/[٠-٩]/g, function (d) { return "٠١٢٣٤٥٦٧٨٩".indexOf(d); }), 10);
  };

  var unitKey = (location.pathname.split("/").pop() || "bab").replace(/\.html?$/i, "");
  var storeKey = "miras_prog_" + unitKey;

  function unitNum(name) {
    try { name = decodeURIComponent(name); } catch (e) {}
    var m = /(?:الباب|الوحدة)[_\s-]*([٠-٩0-9]+)/.exec(name);
    return m ? nv(m[1]) : null;
  }

  var curN = unitNum(unitKey) || unitNum(document.title);
  var prevN = curN ? curN - 1 : null;

  var KNOWN = {
    1: "المدخل لعلم الفرائض", 2: "أصحاب النصف", 3: "أصحاب الربع", 4: "أصحاب الثمن",
    5: "أصحاب الثلثين", 6: "أصحاب الثلث", 7: "أصحاب السدس", 8: "أحوال الجدات",
    9: "التعصيب", 10: "الحجب", 11: "العول", 12: "الرد",
    13: "الانكسار على جنس واحد", 14: "الانكسار على أجناس", 15: "المناسخات",
    16: "قسمة التركات", 17: "الخنثى المشكل والمفقود", 18: "الحمل",
    19: "الهدمى والغرقى ونحوهم", 20: "ميراث ذوي الأرحام", 21: "المشتركة",
    22: "الجد مع الإخوة", 23: "المعادّة", 24: "الأكدرية", 25: "الوصية"
  };

  function nameFromFile(f) {
    try { f = decodeURIComponent(f); } catch (e) {}
    return f.replace(/\.html?$/, "").replace(/^الباب_[٠-٩0-9]+_/, "").replace(/_/g, " ");
  }

  try {
    if (curN) localStorage.setItem("miras_file_" + curN, location.pathname.split("/").pop());
  } catch (e) {}

  function unitName(n) {
    var v = "";
    try { v = localStorage.getItem("miras_name_" + n) || ""; } catch (e) {}
    return v || KNOWN[n] || "";
  }

  function unitDone(n) {
    try {
      if (localStorage.getItem("miras_done_" + n) === "1") return true;
      for (var i = 0; i < localStorage.length; i++) {
        var k = localStorage.key(i);
        if (!k || k.indexOf("miras_prog_") !== 0 || unitNum(k.slice(11)) !== n) continue;
        var st = JSON.parse(localStorage.getItem(k) || "{}"), ks = Object.keys(st);
        if (ks.length && ks.every(function (g) { return st[g] && st[g].total && st[g].ok === st[g].total; })) return true;
      }
    } catch (e) {}
    return false;
  }

  function markDone() {
    try { if (curN) localStorage.setItem("miras_done_" + curN, "1"); } catch (e) {}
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
    var title = n === 25
      ? "🏆 مبارك إتمام الكتاب بالكامل!"
      : "🎉 " + cheers[(n || 1) % cheers.length];
    var sub = n === 25
      ? "أتممت آخر أبواب الكتاب «" + name + "» بنجاح — يمكنك الآن دخول اختبار الشهادة من الرئيسية 🎓"
      : "أتممت " + (name ? "باب «" + name + "»" : "هذا الباب") + " بنسبة ١٠٠٪، هيّا إلى الباب التالي!";

    var box = document.getElementById("miras-congrats");
    if (!box) {
      box = document.createElement("div");
      box.id = "miras-congrats";
      box.setAttribute("role", "status");
      document.body.appendChild(box);
    }

    box.classList.remove("show");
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
    if (st[g] && st[g].total === L.length && st[g].ok > 0) {
      return { ok: st[g].ok, total: st[g].total, prev: st[g].ok === st[g].total };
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
    a.textContent = "الانتقال إلى التدريب التالي ↓";
    gate.appendChild(a);
    anchor.insertAdjacentElement("afterend", gate);
  });

  var ng = document.getElementById("next-gate");
  var ngLink = ng ? ng.querySelector("a.nxt-btn") : null;
  if (ngLink && !ng.dataset.label) ng.dataset.label = ngLink.textContent;

  var hint = ng ? ng.querySelector(".nxt-hint") : null;
  if (ng && !hint) {
    var rawHref = (ngLink && ngLink.getAttribute("href")) ? ngLink.getAttribute("href").trim() : "";
    var cleanHref = rawHref.split(/[?#]/)[0];
    var isHome = !cleanHref || /(^|\/)(index\.html?)?$/i.test(cleanHref);
    var isExam = /exam\.html?$/i.test(cleanHref);

    hint = document.createElement("div");
    hint.className = "nxt-hint";
    hint.hidden = true;

    if (isHome) {
      hint.textContent = "أكمل تمارين هذا الباب بشكل صحيح ليُفتح لك الاختبار النهائي (اختبار الشهادة) من الرئيسية 🎓";
    } else if (isExam) {
      hint.textContent = "أكمل تمارين هذا الباب بشكل صحيح لفتح الاختبار النهائي (اختبار الشهادة) 🎓";
    } else {
      var nxtName = nameFromFile(cleanHref);
      var nxtTitle = nxtName ? "باب «" + nxtName + "»" : "الباب التالي";
      hint.textContent = "يمكنك تصفّح " + nxtTitle + " الآن، لكن تمارينه تبقى مقفلة 🔒 حتى تُكمل تمارين هذا الباب بشكل صحيح.";
    }
    ng.appendChild(hint);
  }

  var doneMap = {};

  function setLock(els, locked) {
    els.forEach(function (el) {
      el.style.opacity = locked ? "0.4" : "";
      el.style.pointerEvents = locked ? "none" : "";
      el.style.userSelect = locked ? "none" : "";
      if (el.tagName === "BUTTON") {
        el.disabled = locked;
      } else {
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
        el.querySelectorAll("input, button").forEach(function (inp) {
          inp.disabled = locked;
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
          '<div style="margin-bottom:10px;">🔒 تصفّح الدروس مفتوح للجميع، ولكن لحل التدريبات وحفظ تقدّمك يرجى تسجيل الدخول.</div>' +
          '<button type="button" class="st-unlock-btn" style="padding:8px 18px;background:#1d56d8;color:#fff;border:none;border-radius:8px;font-size:14px;font-weight:700;cursor:pointer;font-family:inherit;">تسجيل الدخول / حساب جديد</button>';
        authMsg.querySelector(".st-unlock-btn").onclick = function () {
          window.MirasStudent.openAuthModal("login");
        };
        allTargets[0].parentNode.insertBefore(authMsg, allTargets[0]);
      }
      return;
    }

    /* ٢) إذا كان قفل الأبواب المتسلسل غير مفعّل: افتح جميع التدريبات */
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
    var prevTitle = unitName(prevN) ? "باب «" + unitName(prevN) + "»" : "الباب السابق";

    if (unitLocked) {
      setLock(allTargets, true);
      if (allTargets.length) {
        var prevFile = "";
        try { prevFile = localStorage.getItem("miras_file_" + prevN) || ""; } catch (e) {}
        var msg = document.createElement("div");
        msg.className = "lock-banner-msg";
        msg.style.cssText =
          "background:#fff3cd;color:#856404;border:1px solid #ffeeba;border-radius:8px;" +
          "padding:10px 14px;margin:10px 0;text-align:center;font-weight:700;font-size:15px;";
        var a = document.createElement("a");
        a.href = prevFile || "index.html";
        a.textContent = prevTitle;
        a.style.cssText = "color:#0d47a1;text-decoration:underline;margin:0 3px;";
        msg.appendChild(document.createTextNode("🔒 تمارين هذا الباب مقفلة — أكمل تمارين "));
        msg.appendChild(a);
        msg.appendChild(document.createTextNode(" بشكل صحيح لفتحها."));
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
        gMsg.textContent = "🔒 هذا التدريب مقفل — أكمل التدريب السابق بشكل صحيح لفتحه.";
        grpEls[0].parentNode.insertBefore(gMsg, grpEls[0]);
      }
    });
  }

  function update(shouldSync) {
    if (!groups.length) {
      var d1 = unitDone(curN);
      if (shouldSync && d1 && !wasUnitDone) showChapterCongrats(curN);
      wasUnitDone = !!d1;
      if (hint) hint.hidden = !!d1;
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
      if (r.ok === 0 && state[g] && state[g].ok === state[g].total && state[g].total === r.total) {
        r = { ok: state[g].ok, total: state[g].total, prev: true };
      }
      var wasDone = !!(state[g] && state[g].done);
      state[g] = { ok: r.ok, total: r.total };
      if (r.ok === r.total || wasDone) { state[g].done = true; }
      doneMap[g] = !!state[g].done;

      var pct = r.total ? Math.round(r.ok * 100 / r.total) : 0;

      var el = document.querySelector('.prog[data-group="' + g + '"]');
      if (el) {
        var txt = el.querySelector(".prog-txt");
        var fill = el.querySelector(".prog-fill");
        if (txt) {
          txt.textContent = r.prev
            ? "أتممت هذا التدريب سابقاً بشكل كامل ✓"
            : "أجبت بشكل صحيح: " + ar(r.ok) + " من " + ar(r.total) + " — " + ar(pct) + "٪";
        }
        if (fill) fill.style.width = pct + "%";
        el.classList.remove("low", "mid", "full");
        el.classList.add(pct === 100 ? "full" : (pct >= 50 ? "mid" : "low"));
      }

      var done = r.ok === r.total;
      if (!done) allDone = false;

      document.querySelectorAll('.tr-gate[data-group="' + g + '"]').forEach(function (gate) {
        var ga = gate.querySelector("a");
        if (!ga) return;
        if (done) {
          gate.classList.remove("locked");
          ga.textContent = "الانتقال إلى التدريب التالي ↓";
        } else {
          gate.classList.add("locked");
          ga.textContent = "🔒 أجب عن جميع أسئلة هذا التدريب بشكل صحيح للانتقال";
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
    if (ngLink) {
      ngLink.classList.remove("locked");
      ngLink.textContent = ng.dataset.label || ngLink.textContent;
      if (hint) hint.hidden = !!allDone;
    }

    if (shouldSync && window.MirasStudent && window.MirasStudent.isLoggedIn()) {
      window.MirasStudent.sync();
    }
  }

  document.addEventListener("click", function (e) {
    if (e.target.closest && (e.target.closest("[data-chk]") || e.target.closest("#qz-chk-btn"))) {
      setTimeout(function () { update(true); }, 0);
    }
  });

  update(false);
  applyLock();
  window.addEventListener("miras:auth-changed", function () { update(false); applyLock(); });
  window.addEventListener("pageshow", applyLock);
  window.addEventListener("storage", applyLock);
  document.addEventListener("visibilitychange", function () { if (!document.hidden) applyLock(); });
})();