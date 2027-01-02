/* ==========================================================================
   ١. الأدوات المساعدة لتحويل الأرقام والكسور
   ========================================================================== */
function getDigitMode() {
  try {
    const lang = (window.MirasI18n && window.MirasI18n.getLang)
      ? window.MirasI18n.getLang()
      : (localStorage.getItem("miras_lang") || "ar");
    if (lang === "ar") return "ar";
    if (lang === "fa" || lang === "ps") return "fa";
    return "en";
  } catch (_) {
    return "ar";
  }
}
const toEnDigits = s => String(s ?? "")
  .replace(/[٠-٩]/g, d => "٠١٢٣٤٥٦٧٨٩".indexOf(d))
  .replace(/[۰-۹]/g, d => "۰۱۲۳۴۵۶۷۸۹".indexOf(d));
const ar = s => {
  const en = toEnDigits(s);
  const mode = getDigitMode();
  if (mode === "ar") return en.replace(/\d/g, d => "٠١٢٣٤٥٦٧٨٩"[d]);
  if (mode === "fa") return en.replace(/\d/g, d => "۰۱۲۳۴۵۶۷۸۹"[d]);
  return en;
};
const nv = s => parseInt(toEnDigits(s), 10);
const fr = s => {
  const [n, d] = s.split("/");
  return `<span class="f"><i>${ar(n)}</i><b>${ar(d)}</b></span>`;
};
const cmb = (a, b) => `<span class="cmb" dir="rtl">${a}<span class="bq">${b}</span></span>`;

const MKV = {};
function refreshMKV() {
  MKV["1/2"] = fr("1/2");
  MKV["1/3"] = fr("1/3");
  MKV["1/4"] = fr("1/4");
  MKV["1/6"] = fr("1/6");
  MKV["1/8"] = fr("1/8");
  MKV["2/3"] = fr("2/3");
  MKV["1/3ب"] = cmb(fr("1/3"), "ب");
  MKV["1/6+ب"] = cmb(fr("1/6"), "+ ب");
  MKV["مقاسمة"] = "مقاسمة";
}
refreshMKV();

/* ==========================================================================
   ٢. تنسيق أبيات الشعر (.pm) في جميع الأبواب: مدّ الكشيدة الأصلية كالكتاب
   ========================================================================== */
const pmLayout = (function () {
  const TAT = "\u0640";
  const NONJOIN = "ادذرزوؤأإآةءىئ";
  const MARK = /[\u064B-\u065F\u0670\u06D6-\u06ED]/;
  const LETTER = /[\u0621-\u064A\u066E-\u06D3]/;

  function getStretchPoints(rawText) {
    const cleanChars = [];
    const tatPositions = [];
    for (let i = 0; i < rawText.length; i++) {
      if (rawText[i] === TAT) {
        if (cleanChars.length > 0 && tatPositions[tatPositions.length - 1] !== cleanChars.length) {
          tatPositions.push(cleanChars.length);
        }
      } else {
        cleanChars.push(rawText[i]);
      }
    }
    const base = cleanChars.join("");
    if (tatPositions.length > 0) {
      return { base, cands: tatPositions.map(at => ({ at })) };
    }

    const pos = [], n = base.length;
    for (let i = 0; i < n; i++) {
      const c = base[i];
      if (!LETTER.test(c) || NONJOIN.indexOf(c) > -1) continue;
      let j = i + 1;
      while (j < n && MARK.test(base[j])) j++;
      if (j >= n || !LETTER.test(base[j])) continue;
      if (c === "ل" && "اأإآ".indexOf(base[j]) > -1) continue;
      pos.push({ at: j });
    }
    return { base, cands: pos };
  }

  function build(base, cands, n) {
    if (!n || !cands.length) return base;
    const step = cands.length;
    const cnt = new Array(step).fill(0);
    const q = Math.floor(n / step), r = n % step;
    for (let k = 0; k < step; k++) cnt[k] = q;
    for (let k = 0; k < r; k++) cnt[Math.floor((k + 0.5) * step / r)] += 1;

    let out = "", last = 0;
    for (let k = 0; k < step; k++) {
      out += base.slice(last, cands[k].at) + new Array(cnt[k] + 1).join(TAT);
      last = cands[k].at;
    }
    return out + base.slice(last);
  }

  function inner(td) {
    const cs = getComputedStyle(td);
    return td.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
  }

  function natural(td, text) {
    const sp = document.createElement("span");
    sp.style.cssText = "position:absolute;visibility:hidden;white-space:nowrap;text-align:start;text-align-last:auto;word-spacing:normal";
    sp.textContent = text;
    td.appendChild(sp);
    const w = sp.offsetWidth;
    td.removeChild(sp);
    return w;
  }

  return function layout() {
    document.querySelectorAll("table.pm").forEach(t => {
      const tds = t.querySelectorAll("td");
      tds.forEach(td => {
        if (td.dataset.raw === undefined) td.dataset.raw = td.textContent.trim();
        const info = getStretchPoints(td.dataset.raw);
        td.dataset.base = info.base;
        td._cands = info.cands;
        td.textContent = info.base;
      });

      t.style.fontSize = "";
      let fs = parseFloat(getComputedStyle(t).fontSize);
      const over = () => Array.prototype.some.call(tds, d => natural(d, d.dataset.base) > inner(d) + 0.5);
      while (fs > 8 && over()) {
        fs -= 0.5;
        t.style.fontSize = fs + "px";
      }

      tds.forEach(td => {
        const base = td.dataset.base, avail = inner(td), w0 = natural(td, base);
        const cands = td._cands || [];
        const tw = natural(td, "ب" + TAT.repeat(10) + "ب") - natural(td, "بب");
        const oneTat = tw > 0 ? tw / 10 : 3;
        let n = Math.floor((avail - w0) / oneTat);
        if (n <= 0 || !cands.length) return;
        let txt = build(base, cands, n);
        while (n > 0 && natural(td, txt) > avail - 1) {
          n--;
          txt = build(base, cands, n);
        }
        td.textContent = txt;
      });
    });
  };
})();

/* ==========================================================================
   ٣. رسم أسهم الكتاب في جداول العول والانكسار والمناسخات (.bxw)
   ========================================================================== */
const drawArrows = () => {
  document.querySelectorAll(".bxw").forEach(w => {
    const oldSvg = w.querySelector("svg.arw");
    if (oldSvg) oldSvg.remove();

    const R = w.getBoundingClientRect();
    const N = "http://www.w3.org/2000/svg";
    let d = "", dots = "";

    const P = (e, side, out) => {
      const r = e.getBoundingClientRect();
      const x0 = r.left - R.left, x1 = r.right - R.left;
      const y0 = r.top - R.top, y1 = r.bottom - R.top, cy = (y0 + y1) / 2;
      return side === "l" ? [x0 - (out ? 9 : -1), cy]
           : side === "r" ? [x1 + (out ? 9 : 1), cy]
           : side === "bl" ? [x0, y1 + 1]
           : [x0 - (out ? 9 : 0), y0];
    };

    const f = w.querySelector('[data-arw="from"]');
    const t = w.querySelector('[data-arw="to"]');
    if (f && t) {
      const a = f.getBoundingClientRect(), b = t.getBoundingClientRect();
      const fx = a.left - R.left - 9, fy = a.top - R.top + a.height / 2;
      const tx = b.right - R.left + 1, ty = b.top - R.top + b.height / 2;
      const vx = Math.max(tx + 10, Math.min(fx - 18, (tx + fx) / 2));
      d += `<path d="M${fx} ${fy}H${vx}V${ty}H${tx}" fill="none" stroke="#c0504d" stroke-width="1.3" marker-end="url(#ah)"/>`;
      dots += `<circle cx="${fx}" cy="${fy}" r="3.6" fill="#c0504d"/>`;
    }

    if (w.dataset.arws) {
      try {
        JSON.parse(w.dataset.arws).forEach(a => {
          const fe = w.querySelector("#" + a.f), te = w.querySelector("#" + a.t);
          if (!fe || !te) return;
          const p = P(fe, a.fa || "l", true), q = P(te, a.ta || "r", false);
          d += `<path d="M${p[0]} ${p[1]}L${q[0]} ${q[1]}" fill="none" stroke="#c0504d" stroke-width="1.2" marker-end="url(#ah)"/>`;
          dots += `<circle cx="${p[0]}" cy="${p[1]}" r="3.2" fill="#c0504d"/>`;
        });
      } catch (_) {}
    }

    if (!d) return;
    const s = document.createElementNS(N, "svg");
    s.setAttribute("class", "arw");
    s.innerHTML = `<defs><marker id="ah" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0L10 5L0 10z" fill="#c0504d"/></marker></defs>${d}${dots}`;
    w.appendChild(s);
  });
};

/* ==========================================================================
   ٤. ضبط أحجام الأسماء والتخطيط العام والاحتواء التلقائي لصفحات الشرح
   ========================================================================== */
const fitNm = () => {
  document.querySelectorAll(".ec .nm").forEach(e => {
    let z = 14;
    e.style.fontSize = z + "px";
    while (e.scrollWidth > e.clientWidth && z > 8) {
      z -= 0.5;
      e.style.fontSize = z + "px";
    }
  });
};

const dedupeNavBoxes = () => {
  document.querySelectorAll(".pg").forEach(pg => {
    const navBoxes = Array.from(pg.querySelectorAll("div")).filter(d =>
      d.children.length === 1 &&
      d.firstElementChild.tagName === "BUTTON" &&
      d.textContent.includes("الانتقال إلى التدريب")
    );
    navBoxes.slice(1).forEach(d => d.remove());
  });
};

const bookPageFit = (function () {
  let zoomMode = "fit";
  let zoomFactor = 1;
  let initialized = false;

  function initPages() {
    if (initialized) return;
    initialized = true;

    const vp = document.querySelector('meta[name="viewport"]');
    if (vp) {
      vp.setAttribute("content", "width=device-width, initial-scale=1, maximum-scale=5, user-scalable=yes, viewport-fit=cover");
    }

    document.querySelectorAll("section.pg").forEach(pg => {
      const isWideMunasakhat = !!pg.querySelector(".sw15");
      if (!isWideMunasakhat && pg.querySelector(".eg, .qz-wrap, [data-chk], .ec")) return;

      pg.classList.add("book-pg");
      if (isWideMunasakhat && pg.querySelector(".ec")) {
        pg.classList.add("fit-w");
      }

      if (!pg.parentElement.classList.contains("pg-stage")) {
        const stage = document.createElement("div");
        stage.className = "pg-stage";
        pg.parentNode.insertBefore(stage, pg);
        stage.appendChild(pg);
      }


    });
  }

  function updateCtrlUI() {
    const fitBtn = document.querySelector('#zoom-ctrl button[data-z="fit"]');
    if (!fitBtn) return;
    const isDefaultFit = zoomMode === "fit" && zoomFactor === 1;
    fitBtn.classList.toggle("active", isDefaultFit);
    fitBtn.textContent = isDefaultFit ? "صفحة كاملة" : `احتواء (${ar(Math.round(zoomFactor * 100))}٪)`;
  }

  function resetScale() {
    initPages();
    document.querySelectorAll(".pg.book-pg").forEach(pg => {
      if (!pg.querySelector(".bxw")) return;
      pg.style.transform = "none";
      if (pg.parentElement && pg.parentElement.classList.contains("pg-stage")) {
        pg.parentElement.style.height = "auto";
      }
    });
  }

  function applyScale() {
    initPages();
    const isMobile = document.documentElement.clientWidth <= 820;
    const availW = document.documentElement.clientWidth - (isMobile ? 8 : 20);
    const availH = window.innerHeight - 24;

    document.querySelectorAll(".pg.book-pg").forEach(pg => {
      const stage = pg.parentElement;
      const naturalW = pg.offsetWidth || 680;
      const naturalH = pg.offsetHeight || 930;

      // على الجوال: ملء عرض الشاشة بالكامل لجميع صفحات الكتاب لتوحيد الشكل
      const baseScale = isMobile
        ? Math.min(availW / naturalW, 1.15)
        : Math.min(availW / naturalW, 1);

      const finalScale = Math.max(0.35, Math.min(2.2, baseScale * zoomFactor));
      const scaleVal = `scale(${finalScale})`;
      if (pg.style.transform !== scaleVal) pg.style.transform = scaleVal;
      pg.classList.toggle("is-zoomed", finalScale > baseScale + 0.05 || zoomMode === "width");

      if (stage && stage.classList.contains("pg-stage")) {
        const newH = Math.ceil(naturalH * finalScale) + "px";
        if (stage.style.height !== newH) stage.style.height = newH;
        stage.style.overflowX = (naturalW * finalScale > availW + 4) ? "auto" : "hidden";
      }
    });

    document.documentElement.classList.add("book-ready");
  }

  return { resetScale, applyScale };
})();

const refreshLayout = () => {
  bookPageFit.resetScale();
  fitNm();
  pmLayout();
  drawArrows();
  dedupeNavBoxes();
  bookPageFit.applyScale();
};

let _resizeTimer;
let _lastWinW = window.innerWidth;
refreshLayout();
window.addEventListener("load", () => requestAnimationFrame(refreshLayout));
window.addEventListener("resize", () => {
  if (window.innerWidth === _lastWinW) return;
  _lastWinW = window.innerWidth;
  invalidateKpOrderCache();
  _kpHByMode.frac = 0;
  _kpHByMode.num = 0;
  clearTimeout(_resizeTimer);
  _resizeTimer = setTimeout(() => requestAnimationFrame(refreshLayout), 120);
});
if (document.fonts && document.fonts.ready) {
  document.fonts.ready.then(() => requestAnimationFrame(refreshLayout));
}

/* ==========================================================================
   ٥. نظام الدمج العمودي ولوحة المفاتيح الموحّدة (#kp: كسور + أرقام) والتنقل
   ========================================================================== */
let ki = null;
let kpMode = null;
let replaceOnNextDigit = false;
let kp = document.getElementById("kp");
if (!kp && document.querySelector(".mi, .ec table input, table input[data-k]")) {
  kp = document.createElement("div");
  kp.id = "kp";
  kp.hidden = true;
  document.body.appendChild(kp);
}
const mergeErrCount = {};

const IS_TOUCH = !!(
  (window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform()) ||
  /Android|iPhone|iPad|iPod/i.test(navigator.userAgent) ||
  (/Macintosh/i.test(navigator.userAgent) && navigator.maxTouchPoints > 1)
);
const isTouchDevice = () => IS_TOUCH;

const isVisCell = el => {
  if (!el || el.offsetParent === null) return false;
  const td = el.closest("td");
  return !td || td.style.display !== "none";
};

const _tanzeelCache = new WeakMap();
const isTanzeelTbl = tbl => {
  if (!tbl) return false;
  if (_tanzeelCache.has(tbl)) return _tanzeelCache.get(tbl);
  let hit = false;
  const cells = tbl.querySelectorAll("th, td");
  for (let i = 0; i < cells.length; i++) {
    if (cells[i].textContent.trim() === "التنزيل") { hit = true; break; }
  }
  _tanzeelCache.set(tbl, hit);
  return hit;
};

let _orderCache = new WeakMap();
let _tanzeelOrderCache = null;
function invalidateKpOrderCache() {
  _orderCache = new WeakMap();
  _tanzeelOrderCache = null;
  if (typeof window.invalidateExamOrderCache === "function") {
    window.invalidateExamOrderCache();
  }
}

const isMergeableInput = el =>
  !!el && el.tagName === "INPUT" && (/^[sh]\d+$/.test(el.dataset.k || "") || !!el.dataset.mergeCol);

const _numInputCache = new WeakMap();
function isNumericTableInput(el) {
  if (!el || el.tagName !== "INPUT" || el.disabled) return false;
  if (_numInputCache.has(el)) return _numInputCache.get(el);
  let res = true;
  if (el.readOnly && el.dataset.kpReadonly !== "1") res = false;
  else if (el.closest("#st-form, #st-overlay") || !el.closest("table")) res = false;
  else {
    const type = (el.getAttribute("type") || "text").toLowerCase();
    if (type !== "text" && type !== "number" && type !== "tel") res = false;
    else if (el.dataset.kb === "native") res = false;
    else if (el.classList.contains("tz-inp") || el.classList.contains("mun-rel-inp")) res = false;
    else if (typeof EXD !== "undefined" && el.dataset.g && el.dataset.i !== undefined && el.dataset.k) {
      /* إذا كانت الإجابة المتوقعة في EXD تحتوي حروفاً عربية (كلمات)، نترك كيبورد الجهاز العادي */
      const item = EXD[el.dataset.g] && EXD[el.dataset.g][Number(el.dataset.i)];
      if (item) {
        const sols = Array.isArray(item.alts) ? [item, ...item.alts] : [item];
        for (const sol of sols) {
          const val = sol && sol.c && sol.c[el.dataset.k];
          if (typeof val === "string" && /[\u0621-\u063A\u0641-\u064A]/.test(val)) {
            res = false;
            break;
          }
        }
      }
    }
  }
  _numInputCache.set(el, res);
  return res;
}

function lockNativeKeyboard(inp) {
  if (!inp || inp.dataset.kpLocked === "1" || !isNumericTableInput(inp)) return;
  inp.setAttribute("inputmode", "none");
  inp.setAttribute("autocomplete", "off");
  inp.dataset.kpLocked = "1";
  if (IS_TOUCH) {
    inp.readOnly = true;
    inp.dataset.kpReadonly = "1";
  }
}

function applyNumericInputModes() {
  document.querySelectorAll("table input").forEach(inp => {
    if (isNumericTableInput(inp)) {
      lockNativeKeyboard(inp);
    } else if (inp.dataset.kpReadonly === "1") {
      inp.readOnly = false;
      delete inp.dataset.kpReadonly;
      if (inp.getAttribute("inputmode") === "none") inp.removeAttribute("inputmode");
    }
  });
}

function focusInputClean(el) {
  if (!el) return;
  lockNativeKeyboard(el);
  try { el.focus({ preventScroll: true }); } catch (_) { el.focus(); }
  if (!isTouchDevice()) {
    try { el.select(); } catch (_) {}
  } else if (el.dataset.kpReadonly !== "1") {
    try {
      const len = el.value.length;
      el.setSelectionRange(len, len);
    } catch (_) {}
  }
}

/* ----- دمج وفك دمج خانات الفروض (.mi) ----- */
function getMiRows(table) {
  return Array.from(table.querySelectorAll("tr"))
    .map(tr => ({ tr, td: tr.querySelector("td:has(.mi)") }))
    .filter(x => x.td);
}

function mergeDown(cell) {
  if (!cell) return;
  const td = cell.closest("td");
  const table = td && td.closest("table");
  if (!table) return;
  const rows = getMiRows(table);
  const idx = rows.findIndex(r => r.td === td);
  if (idx === -1) return;

  const span = td.rowSpan || 1;
  const nextRow = rows[idx + span];
  if (!nextRow) return;

  const nextTd = nextRow.td;
  const nextSpan = nextTd.rowSpan || 1;
  const nextMi = nextTd.querySelector(".mi");
  if (nextMi) {
    nextMi.innerHTML = "";
    delete nextMi.dataset.v;
    nextMi.style.outline = "";
  }

  nextTd.style.display = "none";
  nextTd.dataset.mergedInto = idx;
  td.rowSpan = span + nextSpan;

  const prevList = td.dataset.mergedRows ? td.dataset.mergedRows.split(",").map(Number) : [idx];
  const nextList = nextTd.dataset.mergedRows ? nextTd.dataset.mergedRows.split(",").map(Number) : [idx + span];
  td.dataset.mergedRows = [...prevList, ...nextList].join(",");
  invalidateKpOrderCache();
}

function unmergeCell(cell) {
  if (!cell) return;
  const td = cell.closest("td");
  const table = td && td.closest("table");
  const span = td ? (td.rowSpan || 1) : 1;
  if (!table || span <= 1) return;

  const rows = getMiRows(table);
  const idx = rows.findIndex(r => r.td === td);

  for (let i = idx + 1; i < idx + span; i++) {
    if (rows[i]) {
      rows[i].td.style.display = "";
      delete rows[i].td.dataset.mergedInto;
      rows[i].td.rowSpan = 1;
      delete rows[i].td.dataset.mergedRows;
    }
  }
  td.rowSpan = 1;
  delete td.dataset.mergedRows;
  invalidateKpOrderCache();
}

const gcdNum = (a, b) => {
  a = Math.abs(a);
  b = Math.abs(b);
  while (b) { const t = a % b; a = b; b = t; }
  return a || 1;
};

const parsePureFrac = str => {
  const m = String(str || "").replace(/\s/g, "").match(/^(\d+)\/(\d+)$/);
  if (!m) return null;
  const n = parseInt(m[1], 10), d = parseInt(m[2], 10);
  return d > 0 ? [n, d] : null;
};

function getSplitFractionGroups(sol, q) {
  const splitMap = new Map();
  const splitValidKeys = new Set();
  const splitAttemptKeys = new Set();

  if (!sol || !Array.isArray(sol.merge) || !sol.merge.length || !Array.isArray(sol.hs)) {
    return { splitMap, splitValidKeys, splitAttemptKeys };
  }

  const mergedSRows = new Set((sol.mergeS || []).flat());

  sol.merge.forEach(grp => {
    if (!Array.isArray(grp) || grp.length < 2) return;
    if (grp.some(r => mergedSRows.has(r))) return;

    const optLists = grp.map(r => {
      const mVal = sol.hs[r] && sol.hs[r][2];
      if (!mVal) return [];
      return String(mVal).split("|").map(s => s.replace(/\s/g, "")).filter(s => parsePureFrac(s));
    });
    if (optLists.some(list => !list.length)) return;
    const sharedFracStr = optLists[0].find(f => optLists.every(list => list.includes(f)));
    const sharedFrac = parsePureFrac(sharedFracStr);
    if (!sharedFrac) return;

    const shares = grp.map(r => {
      const hsVal = sol.hs[r] && sol.hs[r][1];
      if (typeof hsVal === "number" && hsVal > 0) return hsVal;
      if (sol.c) {
        const fVal = sol.c["f" + r];
        if (typeof fVal === "number" && fVal > 0) return fVal;
        const sVal = sol.c["s" + r];
        if (typeof sVal === "number" && sVal > 0) return sVal;
      }
      return 0;
    });
    if (shares.some(s => s <= 0)) return;
    const totalShare = shares.reduce((acc, v) => acc + v, 0);
    if (totalShare <= 0) return;

    const rowFracs = [];
    for (let idx = 0; idx < grp.length; idx++) {
      const num = sharedFrac[0] * shares[idx];
      const den = sharedFrac[1] * totalShare;
      const g = gcdNum(num, den);
      const fracStr = (num / g) + "/" + (den / g);
      if (!MKV[fracStr]) return;
      rowFracs.push(fracStr);
    }

    const grpKey = grp.join(",");
    const cells = grp.map(r => q("m" + r));
    const allUnmerged = cells.every(el => {
      if (!el) return false;
      const td = el.closest("td");
      return td && td.style.display !== "none" && (td.rowSpan || 1) === 1;
    });
    if (!allUnmerged) return;

    const matches = cells.map((el, idx) => String(el.dataset.v || "").replace(/\s/g, "") === rowFracs[idx]);
    if (matches.every(Boolean)) splitValidKeys.add(grpKey);
    if (matches.some(Boolean)) {
      splitAttemptKeys.add(grpKey);
      grp.forEach((r, idx) => {
        splitMap.set(r, { expFrac: rowFracs[idx], grpKey, grp });
      });
    }
  });

  return { splitMap, splitValidKeys, splitAttemptKeys };
}

function checkMandatoryMerge(g, i, item, table, started, paint = true, splitValidKeys = null, splitAttemptKeys = null) {
  const rows = getMiRows(table).filter(r => !r.td.classList.contains("f-aux") && !!r.td.querySelector(".mi[data-k]"));
  const required = item.merge || [];
  const actual = [];
  rows.forEach((r, idx) => {
    if (r.td.style.display !== "none" && (r.td.rowSpan || 1) > 1) {
      const grp = [];
      for (let k = 0; k < r.td.rowSpan; k++) grp.push(idx + k);
      actual.push(grp.join(","));
    }
  });
  const expected = required.map(grp => grp.join(","));
  const isZeroGrp = key => key.split(",").every(r => item.hs && item.hs[+r] && item.hs[+r][1] === 0);
  const isSplitOk = key => !!(splitValidKeys && splitValidKeys.has(key));
  const isSplitTry = key => !!(splitAttemptKeys && splitAttemptKeys.has(key));
  const ok = expected.every(e => actual.includes(e) || isSplitOk(e)) && actual.every(a => expected.includes(a) || isZeroGrp(a));

  if (!ok && started && paint) {
    required.forEach(grp => {
      const key = grp.join(",");
      if (actual.includes(key) || isSplitOk(key) || isSplitTry(key)) return;
      grp.forEach(rIdx => {
        const mi = rows[rIdx] && rows[rIdx].td.querySelector(".mi");
        if (mi) {
          mi.style.outlineOffset = "-2px";
          mi.style.outline = "2px solid #c0392b";
        }
      });
    });
    actual.forEach(key => {
      if (expected.includes(key) || isZeroGrp(key)) return;
      const firstIdx = parseInt(key.split(",")[0], 10);
      const mi = rows[firstIdx] && rows[firstIdx].td.querySelector(".mi");
      if (mi) {
        mi.style.outlineOffset = "-2px";
        mi.style.outline = "2px solid #c0392b";
      }
    });
  }
  return ok;
}

/* ----- دمج وفك دمج خانات السهام والمحفوظات (input) ----- */
function getShareRows(table, target = "s") {
  if (typeof target === "string") {
    const re = new RegExp("^" + target + "\\d+$");
    return Array.from(table.querySelectorAll("tr"))
      .map(tr => {
        const inp = Array.from(tr.querySelectorAll("input[data-k]")).find(el => re.test(el.dataset.k));
        return inp ? { tr, td: inp.closest("td"), inp } : null;
      })
      .filter(Boolean);
  }
  const colKey = target && target.dataset && target.dataset.mergeCol;
  if (colKey) {
    return Array.from(table.querySelectorAll("tr"))
      .map(tr => {
        const inp = tr.querySelector(`input[data-merge-col="${colKey}"]`);
        return inp ? { tr, td: inp.closest("td"), inp } : null;
      })
      .filter(Boolean);
  }
  const prefix = ((target && target.dataset && target.dataset.k) || "s")[0];
  return getShareRows(table, prefix);
}

function mergeDownS(inp) {
  if (!inp) return;
  const td = inp.closest("td");
  const table = td && td.closest("table");
  if (!table) return;
  const rows = getShareRows(table, inp);
  const idx = rows.findIndex(r => r.td === td);
  if (idx === -1) return;

  const span = td.rowSpan || 1;
  const nextRow = rows[idx + span];
  if (!nextRow) return;

  const nextTd = nextRow.td;
  const nextSpan = nextTd.rowSpan || 1;
  if (nextRow.inp) {
    nextRow.inp.value = "";
    nextRow.inp.style.outline = "";
  }

  nextTd.style.display = "none";
  nextTd.dataset.mergedInto = idx;
  td.rowSpan = span + nextSpan;
  invalidateKpOrderCache();
}

function unmergeCellS(inp) {
  if (!inp) return;
  const td = inp.closest("td");
  const table = td && td.closest("table");
  const span = td ? (td.rowSpan || 1) : 1;
  if (!table || span <= 1) return;

  const rows = getShareRows(table, inp);
  const idx = rows.findIndex(r => r.td === td);

  for (let i = idx + 1; i < idx + span; i++) {
    if (rows[i]) {
      rows[i].td.style.display = "";
      delete rows[i].td.dataset.mergedInto;
      rows[i].td.rowSpan = 1;
    }
  }
  td.rowSpan = 1;
  invalidateKpOrderCache();
}

function checkMandatoryMergeS(g, i, item, table, started, paint = true) {
  const rows = getShareRows(table);
  const required = item.mergeS || [];
  const actual = [];
  rows.forEach((r, idx) => {
    if (r.td.style.display !== "none" && (r.td.rowSpan || 1) > 1) {
      const grp = [];
      for (let k = 0; k < r.td.rowSpan; k++) grp.push(idx + k);
      actual.push(grp.join(","));
    }
  });
  const expected = required.map(grp => grp.join(","));
  const isZeroGrp = key => key.split(",").every(r => item.hs && item.hs[+r] && item.hs[+r][1] === 0);
  const ok = expected.every(e => actual.includes(e)) && actual.every(a => expected.includes(a) || isZeroGrp(a));

  if (!ok && started && paint) {
    required.flat().forEach(rIdx => {
      if (rows[rIdx] && rows[rIdx].inp) {
        rows[rIdx].inp.style.outlineOffset = "-2px";
        rows[rIdx].inp.style.outline = "2px solid #c0392b";
      }
    });
  }
  return ok;
}

/* ----- فتح وإغلاق وتبديل وضع اللوحة الموحّدة ----- */
let kpOpenedAt = 0;
let _lastKpH = 0;
const _kpHByMode = { frac: 0, num: 0 };
let _kpMergeBtn = null;
let _kpUnmergeBtn = null;
let _mergeAllowed = null;
let _showCardRaf = 0;

function updateMergeButtons(el) {
  if (!kp) return;
  if (!_kpMergeBtn) {
    _kpMergeBtn = kp.querySelector('button[data-a="merge"]');
    _kpUnmergeBtn = kp.querySelector('button[data-a="unmerge"]');
  }
  if (!_kpMergeBtn || !_kpUnmergeBtn) return;

  const allow = !!(el && (el.classList.contains("mi") || isMergeableInput(el)));
  if (_mergeAllowed === allow) return;
  _mergeAllowed = allow;
  _kpMergeBtn.disabled = !allow;
  _kpUnmergeBtn.disabled = !allow;
}

function clearKpViewportStyle(el) {
  if (!el) return;
  ["top", "bottom", "left", "right", "width", "max-width", "transform", "transform-origin"].forEach(p => {
    el.style.removeProperty(p);
  });
}

function anchorBarToVisualViewport(el, maxW = 560) {
  if (!el || el.hidden) return;
  const vv = window.visualViewport;
  if (!vv) {
    clearKpViewportStyle(el);
    return;
  }
  const scale = vv.scale || 1;
  const zoomed = scale > 1.02 || Math.abs(vv.offsetLeft) > 1 || Math.abs(vv.offsetTop) > 1;
  if (!zoomed) {
    clearKpViewportStyle(el);
    return;
  }
  const inv = 1 / scale;
  const screenW = Math.round(vv.width * scale);
  const barW = Math.min(screenW, maxW);
  el.style.setProperty("top", "0px", "important");
  el.style.setProperty("bottom", "auto", "important");
  el.style.setProperty("left", "0px", "important");
  el.style.setProperty("right", "auto", "important");
  el.style.setProperty("width", barW + "px", "important");
  el.style.setProperty("max-width", "none", "important");
  el.style.setProperty("transform-origin", "0 0", "important");
  const barH = el.offsetHeight || 220;
  const x = vv.offsetLeft + Math.max(0, (vv.width - barW * inv) / 2);
  const y = vv.offsetTop + vv.height - barH * inv;
  el.style.setProperty("transform", `translate3d(${x.toFixed(2)}px, ${y.toFixed(2)}px, 0) scale(${inv.toFixed(5)})`, "important");
}

window.anchorBarToVisualViewport = anchorBarToVisualViewport;
window.clearKpViewportStyle = clearKpViewportStyle;

let _kpSyncRaf = 0;
function syncKpViewport() {
  if (!kp || kp.hidden) return;
  cancelAnimationFrame(_kpSyncRaf);
  _kpSyncRaf = requestAnimationFrame(() => anchorBarToVisualViewport(kp, 560));
}

if (window.visualViewport) {
  window.visualViewport.addEventListener("resize", syncKpViewport);
  window.visualViewport.addEventListener("scroll", syncKpViewport);
}
window.addEventListener("scroll", syncKpViewport, { passive: true });

const closeKp = () => {
  if (!kp || kp.hidden) return;
  cancelAnimationFrame(_showCardRaf);
  cancelAnimationFrame(_kpSyncRaf);
  kp.hidden = true;
  clearKpViewportStyle(kp);
  if (ki && document.activeElement === ki) ki.blur();
  ki = null;
  kpMode = null;
  replaceOnNextDigit = false;
  document.body.style.paddingBottom = "";
};

const showCard = el => {
  cancelAnimationFrame(_showCardRaf);
  _showCardRaf = requestAnimationFrame(() => {
    if (!kp || kp.hidden || !el) return;
    anchorBarToVisualViewport(kp, 560);
    if (!_kpHByMode[kpMode]) {
      _kpHByMode[kpMode] = kp.offsetHeight || 220;
    }
    const kpH = kp.offsetHeight || _kpHByMode[kpMode];
    _lastKpH = kpH;
    const vv = window.visualViewport;
    const scale = (vv && vv.scale) ? vv.scale : 1;
    const visTop = vv ? vv.offsetTop : 0;
    const visH = (vv ? vv.height : innerHeight) - (kpH / scale);
    const visBottom = visTop + visH;
    const r = el.getBoundingClientRect();
    const padTop = 24 / scale;
    const padBottom = 56 / scale;
    if (r.top < visTop + padTop || r.bottom > visBottom - padBottom) {
      const targetY = visTop + Math.max(padTop, (visH - r.height) * 0.4);
      scrollBy({ top: r.top - targetY, behavior: "auto" });
    }
  });
};

const openKpFor = (el, forcedMode = null) => {
  if (!kp || !el) return;
  const mode = forcedMode || (el.classList.contains("mi") ? "frac" : "num");
  if (ki === el && kpMode === mode && !kp.hidden) {
    anchorBarToVisualViewport(kp, 560);
    return;
  }

  const wasHidden = kp.hidden;
  const modeChanged = kpMode !== mode;
  ki = el;
  kpMode = mode;
  replaceOnNextDigit = (mode === "num");
  kpOpenedAt = Date.now();
  if (modeChanged) kp.dataset.mode = mode;
  if (wasHidden) {
    kp.hidden = false;
    document.body.style.paddingBottom = "340px";
  }
  updateMergeButtons(el);
  anchorBarToVisualViewport(kp, 560);
  showCard(el);
};

/* ----- ترتيب التنقل بين الخانات (مع تخزين مؤقت لتسريع زر التالي) ----- */
const hasCustomOrder = tbl =>
  !!tbl && (
    tbl.classList.contains("x12c") ||
    tbl.classList.contains("x13") ||
    ((tbl.classList.contains("x11") || tbl.classList.contains("x12")) && !!tbl.querySelector('input[data-k="a"]'))
  );

const getOrderedInputs = card => {
  if (!card) return [];

  const shabak = card.matches && card.matches("table.shabak")
    ? card
    : card.querySelector && card.querySelector("table.shabak");
  if (shabak && typeof window.getExamTableInputs === "function") {
    return window.getExamTableInputs(shabak);
  }

  const cached = _orderCache.get(card);
  if (cached) return cached;

  const tbl = card.matches && card.matches("table")
    ? card
    : card.querySelector("table.x12c, table.x13, table.x12, table.x11");

  let result;
  if (!hasCustomOrder(tbl)) {
    const items = Array.from(card.querySelectorAll("input:not(:disabled)"))
      .filter(isVisCell)
      .map(el => {
        const r = (el.closest("td") || el).getBoundingClientRect();
        return { el, cx: (r.left + r.right) / 2, top: r.top };
      });
    items.sort((a, b) => {
      const dx = b.cx - a.cx;
      return Math.abs(dx) > 10 ? dx : a.top - b.top;
    });
    result = items.map(it => it.el);
  } else {
    const byK = {};
    tbl.querySelectorAll("input[data-k]:not(:disabled)").forEach(el => {
      if (isVisCell(el)) byK[el.dataset.k] = el;
    });
    const sortedKeys = prefix =>
      Object.keys(byK)
        .filter(k => new RegExp("^" + prefix + "\\d+$").test(k))
        .sort((a, b) => parseInt(a.slice(prefix.length), 10) - parseInt(b.slice(prefix.length), 10));

    let keys = [];
    if (tbl.classList.contains("x12c")) {
      keys = ["az", "zs", "rem", "ar", ...sortedKeys("o"), "rt", "mr", "mz", "t", ...sortedKeys("s")];
    } else if (tbl.classList.contains("x13")) {
      keys = ["a", ...sortedKeys("s"), ...sortedKeys("h"), "x", "t", ...sortedKeys("f")];
    } else {
      keys = ["a", ...sortedKeys("s"), "t"];
    }
    result = keys.map(k => byK[k]).filter(Boolean);
  }
  _orderCache.set(card, result);
  return result;
};

function focusTargetField(target) {
  if (!target) {
    closeKp();
    return;
  }
  if (target.classList && target.classList.contains("mi")) {
    if (!target.hasAttribute("tabindex")) target.tabIndex = 0;
    kpOpenedAt = Date.now();
    try { target.focus({ preventScroll: true }); } catch (_) { target.focus(); }
    openKpFor(target, "frac");
  } else if (target.tagName === "INPUT") {
    if (isNumericTableInput(target)) {
      kpOpenedAt = Date.now();
      focusInputClean(target);
      openKpFor(target, "num");
    } else {
      closeKp();
      target.focus();
    }
  }
}

const moveToNextMi = currentEl => {
  const card = currentEl.closest(".ec") || currentEl.closest("table");
  if (card) {
    const cardMis = Array.from(card.querySelectorAll(".mi")).filter(isVisCell);
    const idxInCard = cardMis.indexOf(currentEl);
    if (idxInCard > -1 && idxInCard < cardMis.length - 1) {
      return focusTargetField(cardMis[idxInCard + 1]);
    }
    const orderedInps = getOrderedInputs(card);
    if (orderedInps.length) {
      return focusTargetField(orderedInps[0]);
    }
  }

  const scope = currentEl.closest(".eg") || currentEl.closest("section.pg") || document;
  const list = Array.from(scope.querySelectorAll(".mi")).filter(isVisCell);
  if (!list.length) return closeKp();
  const idx = list.indexOf(currentEl);
  focusTargetField(list[idx + 1] || null);
};

const moveToNextInput = currentInp => {
  const table = currentInp.closest("table");
  if (!table) return closeKp();

  /* شبابيك الاختبار الختامي (table.shabak) */
  if (table.classList.contains("shabak") && typeof window.getExamTableInputs === "function") {
    const ordered = window.getExamTableInputs(table);
    const idx = ordered.indexOf(currentInp);
    if (idx !== -1 && idx < ordered.length - 1) {
      return focusTargetField(ordered[idx + 1]);
    }
    const curCard = currentInp.closest(".q-card");
    const sec = curCard && curCard.closest(".sec");
    if (curCard && sec) {
      const cards = Array.from(sec.querySelectorAll(".q-card"));
      const nextCard = cards[cards.indexOf(curCard) + 1];
      if (!nextCard) return closeKp();
      const firstMi = Array.from(nextCard.querySelectorAll(".mi")).find(isVisCell);
      if (firstMi) return focusTargetField(firstMi);
      const nextTbl = nextCard.querySelector("table.shabak");
      return focusTargetField(window.getExamTableInputs(nextTbl)[0] || null);
    }
    return closeKp();
  }

  /* جداول التنزيل (ص ١١٣) */
  if (isTanzeelTbl(table)) {
    if (!_tanzeelOrderCache) {
      const list = [];
      Array.from(document.querySelectorAll("table")).filter(isTanzeelTbl).forEach(tbl => {
        const items = Array.from(tbl.querySelectorAll("input:not(:disabled)"))
          .filter(isVisCell)
          .map(el => {
            const r = (el.closest("td") || el).getBoundingClientRect();
            return { el, right: r.right, top: r.top };
          });
        items.sort((a, b) => {
          const dx = b.right - a.right;
          return Math.abs(dx) > 4 ? dx : a.top - b.top;
        });
        items.forEach(it => list.push(it.el));
      });
      _tanzeelOrderCache = list;
    }
    const idx = _tanzeelOrderCache.indexOf(currentInp);
    return focusTargetField(_tanzeelOrderCache[idx + 1] || null);
  }

  const hasEc = !!currentInp.closest(".ec");
  const card = hasEc ? currentInp.closest(".ec") : table;
  const ordered = getOrderedInputs(card);
  const idx = ordered.indexOf(currentInp);

  if (idx !== -1 && idx < ordered.length - 1) {
    return focusTargetField(ordered[idx + 1]);
  }

  /* الانتقال إلى الشباك / البطاقة التالية (مع مواصلة المسائل عند انقسام نفس المجموعة على صفحتين) */
  const scope = card.closest(".eg") || card.closest("section.pg") || document;
  const cards = Array.from(scope.querySelectorAll(hasEc ? ".ec" : "table"));
  let nextCard = cards[cards.indexOf(card) + 1];
  if (!nextCard && hasEc) {
    const g = currentInp.dataset.g;
    if (g) {
      const sameGroupCards = Array.from(document.querySelectorAll(".ec")).filter(ec =>
        ec.querySelector(`[data-g="${g}"]`)
      );
      nextCard = sameGroupCards[sameGroupCards.indexOf(card) + 1];
    }
  }
  if (!nextCard) return closeKp();

  const firstMi = Array.from(nextCard.querySelectorAll(".mi")).find(isVisCell);
  if (firstMi) return focusTargetField(firstMi);

  const nextInps = getOrderedInputs(nextCard);
  focusTargetField(nextInps[0] || null);
};

/* ----- إدخال وحذف الأرقام من اللوحة ----- */
function insertCharToInput(inp, ch) {
  if (!inp) return;
  if (replaceOnNextDigit) {
    inp.value = "";
    replaceOnNextDigit = false;
  }
  const val = inp.value || "";
  if (ch === "." && val.includes(".")) return;

  if (inp.dataset.kpReadonly === "1") {
    inp.value = ar(val + ch);
    inp.style.outline = "";
    inp.dispatchEvent(new Event("input", { bubbles: true }));
    return;
  }

  let start = val.length, end = val.length;
  try {
    if (inp.selectionStart != null) start = inp.selectionStart;
    if (inp.selectionEnd != null) end = inp.selectionEnd;
  } catch (_) {}

  const nextVal = val.slice(0, start) + ch + val.slice(end);
  inp.value = ar(nextVal);
  inp.style.outline = "";
  try { inp.setSelectionRange(start + ch.length, start + ch.length); } catch (_) {}
  inp.dispatchEvent(new Event("input", { bubbles: true }));
}

function backspaceInput(inp) {
  if (!inp) return;
  replaceOnNextDigit = false;
  const val = inp.value || "";
  if (!val.length) return;

  if (inp.dataset.kpReadonly === "1") {
    inp.value = val.slice(0, -1);
    inp.style.outline = "";
    inp.dispatchEvent(new Event("input", { bubbles: true }));
    return;
  }

  let start = val.length, end = val.length;
  try {
    if (inp.selectionStart != null) start = inp.selectionStart;
    if (inp.selectionEnd != null) end = inp.selectionEnd;
  } catch (_) {}

  let nextVal, pos;
  if (start !== end) {
    nextVal = val.slice(0, start) + val.slice(end);
    pos = start;
  } else if (start > 0) {
    nextVal = val.slice(0, start - 1) + val.slice(end);
    pos = start - 1;
  } else {
    return;
  }
  inp.value = nextVal;
  inp.style.outline = "";
  try { inp.setSelectionRange(pos, pos); } catch (_) {}
  inp.dispatchEvent(new Event("input", { bubbles: true }));
}

/* ----- بناء أزرار اللوحة الموحّدة ----- */
if (kp) {
  kp.hidden = true;
  kp.dataset.mode = "frac";
  kp.style.touchAction = "manipulation";
  kp.style.contain = "layout style";

  const kpTr = (k, fb) => (window.MirasI18n && window.MirasI18n.t) ? window.MirasI18n.t(k) : fb;

  function renderKpButtons() {
    refreshMKV();
    const isLtr = !!(window.MirasI18n && window.MirasI18n.getDir && window.MirasI18n.getDir() === "ltr");
    kp.dir = isLtr ? "ltr" : "rtl";

    const fracButtons =
      ["1/2", "1/3", "1/4", "1/6", "1/8", "2/3", "1/3ب", "1/6+ب", "مقاسمة"]
        .map(v => `<button type="button" class="kp-frac w" data-v="${v}">${MKV[v]}</button>`).join("") +
      ["ع", "ب", "م", "غ", "ر"]
        .map(v => `<button type="button" class="kp-frac kp-sym" data-v="${v}">${v}</button>`).join("");

    const d0 = ar("0");
    const numButtons =
      ["1", "2", "3", "4", "5", "6", "7", "8", "9"]
        .map(d => { const dl = ar(d); return `<button type="button" class="kp-num kp-digit" data-n="${dl}">${dl}</button>`; }).join("") +
      `<button type="button" class="kp-num kp-aux" data-n="." title="${kpTr("kp_dec_title", "فاصلة عشرية")}">.</button>` +
      `<button type="button" class="kp-num kp-digit" data-n="${d0}">${d0}</button>` +
      `<button type="button" class="kp-num kp-aux" data-n="ـ" title="${kpTr("kp_zero_title", "محجوب / لا شيء")}">ـ</button>`;

    const actionButtons =
      `<button type="button" data-a="next" title="${kpTr("kp_next_title", "الانتقال للخانة التالية")}">${kpTr("kp_next", "التالي ◄")}</button>` +
      `<button type="button" class="kp-merge" data-a="merge">${kpTr("kp_merge", "دمج ↕")}</button>` +
      `<button type="button" class="kp-unmerge" data-a="unmerge">${kpTr("kp_unmerge", "فك ⤢")}</button>` +
      `<button type="button" data-a="d" title="${kpTr("kp_del_title", "مسح")}">⌫</button>` +
      `<button type="button" data-a="x">${kpTr("kp_check", "تصحيح")}</button>`;

    kp.innerHTML = fracButtons + numButtons + actionButtons;
    _kpMergeBtn = null;
    _kpUnmergeBtn = null;
    if (ki) updateMergeButtons(ki);
  }

  function syncVisibleDigitsAndFractions() {
    refreshMKV();
    document.querySelectorAll(".mi[data-v]").forEach(el => {
      const v = el.dataset.v;
      if (v && MKV[v]) el.innerHTML = MKV[v];
    });
    document.querySelectorAll("table input").forEach(inp => {
      if (inp.value && /[\d٠-٩۰-۹]/.test(inp.value)) {
        const conv = ar(inp.value);
        if (conv !== inp.value) inp.value = conv;
      }
    });
  }

  renderKpButtons();
  window.addEventListener("miras:lang-changed", () => {
    renderKpButtons();
    syncVisibleDigitsAndFractions();
  });

  let _kpPointerHandled = false;
  let _kpResetTimer = null;

  const resetKpGuard = () => {
    clearTimeout(_kpResetTimer);
    _kpResetTimer = setTimeout(() => { _kpPointerHandled = false; }, 120);
  };

  function handleKpButton(b) {
    if (!b || b.disabled) return;

    if (b.dataset.a === "x") {
      const g = ki && ki.dataset.g;
      const fallbackBtn = !g && ki && ki.closest("section.pg")?.querySelector("[data-chk]");
      closeKp();
      const chkBtn = g ? document.querySelector(`[data-chk="${g}"]`) : fallbackBtn;
      if (chkBtn) chkBtn.click();
      return;
    }

    if (!ki) return;

    if (b.dataset.a === "next") {
      return kpMode === "frac" ? moveToNextMi(ki) : moveToNextInput(ki);
    }

    if (b.dataset.a === "merge") {
      if (kpMode === "frac") mergeDown(ki);
      else if (isMergeableInput(ki)) mergeDownS(ki);
      return;
    }

    if (b.dataset.a === "unmerge") {
      if (kpMode === "frac") unmergeCell(ki);
      else if (isMergeableInput(ki)) unmergeCellS(ki);
      return;
    }

    if (b.dataset.a === "d") {
      if (kpMode === "frac") {
        ki.innerHTML = "";
        delete ki.dataset.v;
        ki.style.outline = "";
      } else {
        backspaceInput(ki);
      }
      return;
    }

    if (b.dataset.v !== undefined && kpMode === "frac") {
      ki.innerHTML = MKV[b.dataset.v] || b.dataset.v;
      ki.dataset.v = b.dataset.v;
      ki.style.outline = "";
      return;
    }

    if (b.dataset.n !== undefined && kpMode === "num") {
      insertCharToInput(ki, b.dataset.n);
    }
  }

  kp.addEventListener("pointerdown", e => {
    e.preventDefault();
    const b = e.target.closest("button");
    if (!b || b.disabled) return;
    clearTimeout(_kpResetTimer);
    _kpPointerHandled = true;
    handleKpButton(b);
  });

  kp.addEventListener("pointerup", resetKpGuard);
  kp.addEventListener("pointercancel", resetKpGuard);

  kp.onclick = e => {
    if (_kpPointerHandled || (e.isTrusted && (e.detail !== 0 || e.pointerType))) {
      _kpPointerHandled = false;
      return;
    }
    const b = e.target.closest("button");
    handleKpButton(b);
  };
}

/* ----- قفل كيبورد الجوال قبل لحظة التركيز ثم تفعيل اللوحة الموحّدة ----- */
const preLockNativeKb = e => {
  const t = e.target;
  if (t && t.tagName === "INPUT" && t.dataset.kpLocked !== "1" && isNumericTableInput(t)) {
    lockNativeKeyboard(t);
  }
};
document.addEventListener("pointerdown", preLockNativeKb, { capture: true });

document.addEventListener("focusin", e => {
  const t = e.target;
  if (!kp) return;
  if (t && t.classList && t.classList.contains("mi")) {
    openKpFor(t, "frac");
  } else if (isNumericTableInput(t)) {
    lockNativeKeyboard(t);
    openKpFor(t, "num");
  } else if (!kp.contains(t)) {
    closeKp();
  }
});

document.addEventListener("click", e => {
  if (!kp) return;
  const miEl = e.target.closest && e.target.closest(".mi");
  if (miEl) {
    if (!miEl.hasAttribute("tabindex")) miEl.tabIndex = 0;
    try { miEl.focus({ preventScroll: true }); } catch (_) { miEl.focus(); }
    openKpFor(miEl, "frac");
    return;
  }
  const inpEl = e.target.closest && e.target.closest("input");
  if (inpEl && isNumericTableInput(inpEl)) {
    lockNativeKeyboard(inpEl);
    openKpFor(inpEl, "num");
    return;
  }
  if (!kp.hidden && !kp.contains(e.target)) {
    closeKp();
  }
});

/* إخفاء اللوحة تلقائياً عند التمرير بعيداً عن التدريب (مع مراعاة التكبير بالإصبعين) */
window.addEventListener("scroll", () => {
  if (!kp || kp.hidden || !ki) return;
  if (Date.now() - kpOpenedAt < 650) return;
  const vv = window.visualViewport;
  const scale = (vv && vv.scale) ? vv.scale : 1;
  if (scale > 1.05) return;
  const box = ki.closest(".ec") || ki;
  const r = box.getBoundingClientRect();
  const visibleTop = vv ? vv.offsetTop : 0;
  const visibleBottom = (vv ? (vv.offsetTop + vv.height) : window.innerHeight) - ((_lastKpH || kp.offsetHeight) / scale);
  if (r.bottom < visibleTop || r.top > visibleBottom) {
    closeKp();
  }
}, { passive: true });

/* توحيد الأرقام تلقائياً بحسب لغة التطبيق المختارة عند الكتابة من لوحة المفاتيح */
document.addEventListener("input", e => {
  const t = e.target;
  if (t && t === ki) replaceOnNextDigit = false;
  if (!t || t.tagName !== "INPUT" || !/[\d٠-٩۰-۹]/.test(t.value)) return;
  const type = (t.getAttribute("type") || "text").toLowerCase();
  if (type === "text" && !!t.closest("table")) {
    const p = t.selectionStart;
    const converted = ar(t.value);
    if (converted !== t.value) {
      t.value = converted;
      try { t.setSelectionRange(p, p); } catch (_) {}
    }
  }
});

/* اختصارات اللابتوب في وضع الكسور (.mi) */
document.addEventListener("keydown", e => {
  if (!ki || !ki.classList || !ki.classList.contains("mi") || (kp && kp.hidden)) return;

  if (["ع", "ب", "م", "غ", "ر"].includes(e.key)) {
    e.preventDefault();
    const btn = kp.querySelector(`button[data-v="${e.key}"]`);
    if (btn) btn.click();
    return;
  }
  if (e.key === "Enter" || (e.key === "Tab" && !e.shiftKey)) {
    e.preventDefault();
    e.stopImmediatePropagation();
    moveToNextMi(ki);
  } else if (e.key === "Backspace" || e.key === "Delete") {
    e.preventDefault();
    const delBtn = kp.querySelector('button[data-a="d"]');
    if (delBtn) delBtn.click();
  } else if (e.key === "Escape") {
    e.preventDefault();
    closeKp();
  }
});

/* اختصارات اللابتوب في خانات الأرقام (الأسهم + Enter + Tab + Esc) */
document.addEventListener("keydown", e => {
  const t = e.target;
  if (!t || t.tagName !== "INPUT") return;

  if (e.key === "Escape") {
    e.preventDefault();
    closeKp();
    return;
  }

  if (t.dataset.kpReadonly === "1") {
    if (e.key === "Backspace") {
      e.preventDefault();
      backspaceInput(t);
      return;
    }
    if (e.key === "Delete") {
      e.preventDefault();
      replaceOnNextDigit = false;
      t.value = "";
      t.style.outline = "";
      t.dispatchEvent(new Event("input", { bubbles: true }));
      return;
    }
    if (/^[0-9٠-٩.٫\-ـ]$/.test(e.key) && !e.ctrlKey && !e.metaKey && !e.altKey) {
      e.preventDefault();
      const ch = e.key === "-" ? "ـ" : (e.key === "٫" ? "." : e.key);
      insertCharToInput(t, ch);
      return;
    }
  }

  const keys = ["Enter", "Tab", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"];
  if (!keys.includes(e.key) || (e.key === "Tab" && e.shiftKey)) return;

  const table = t.closest("table");
  if (!table) return;
  e.preventDefault();

  if (e.key === "Enter" || e.key === "Tab") {
    return moveToNextInput(t);
  }

  const allInputs = Array.from(table.querySelectorAll("input:not(:disabled)")).filter(isVisCell);
  const boxOf = el => (el.closest("td") || el).getBoundingClientRect();
  const curRect = boxOf(t);
  const cx = (curRect.left + curRect.right) / 2;
  const cy = (curRect.top + curRect.bottom) / 2;
  const tolX = curRect.width * 0.6;
  const tolY = curRect.height * 0.6;
  let target = null;

  if (e.key === "ArrowDown") {
    const below = allInputs
      .filter(el => {
        if (el === t) return false;
        const r = boxOf(el);
        return ((r.top + r.bottom) / 2) > cy + 4 && Math.abs(((r.left + r.right) / 2) - cx) < tolX;
      })
      .sort((a, b) => boxOf(a).top - boxOf(b).top);
    target = below[0];
  } else if (e.key === "ArrowUp") {
    const above = allInputs
      .filter(el => {
        if (el === t) return false;
        const r = boxOf(el);
        return ((r.top + r.bottom) / 2) < cy - 4 && Math.abs(((r.left + r.right) / 2) - cx) < tolX;
      })
      .sort((a, b) => boxOf(b).top - boxOf(a).top);
    target = above[0];
  } else if (e.key === "ArrowLeft") {
    const lefts = allInputs
      .filter(el => el !== t && ((boxOf(el).left + boxOf(el).right) / 2) < cx - 4)
      .sort((a, b) => {
        const ra = boxOf(a), rb = boxOf(b);
        const sameRowA = Math.abs(((ra.top + ra.bottom) / 2) - cy) < tolY ? 0 : 1;
        const sameRowB = Math.abs(((rb.top + rb.bottom) / 2) - cy) < tolY ? 0 : 1;
        if (sameRowA !== sameRowB) return sameRowA - sameRowB;
        const dx = rb.right - ra.right;
        return Math.abs(dx) > 8 ? dx : Math.abs(((ra.top + ra.bottom) / 2) - cy) - Math.abs(((rb.top + rb.bottom) / 2) - cy);
      });
    target = lefts[0];
  } else if (e.key === "ArrowRight") {
    const rights = allInputs
      .filter(el => el !== t && ((boxOf(el).left + boxOf(el).right) / 2) > cx + 4)
      .sort((a, b) => {
        const ra = boxOf(a), rb = boxOf(b);
        const sameRowA = Math.abs(((ra.top + ra.bottom) / 2) - cy) < tolY ? 0 : 1;
        const sameRowB = Math.abs(((rb.top + rb.bottom) / 2) - cy) < tolY ? 0 : 1;
        if (sameRowA !== sameRowB) return sameRowA - sameRowB;
        const dx = ra.left - rb.left;
        return Math.abs(dx) > 8 ? dx : Math.abs(((ra.top + ra.bottom) / 2) - cy) - Math.abs(((rb.top + rb.bottom) / 2) - cy);
      });
    target = rights[0];
  }

  if (target) focusTargetField(target);
});

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", applyNumericInputModes);
} else {
  applyNumericInputModes();
}
window.addEventListener("load", applyNumericInputModes);

/* ==========================================================================
   ٦. محرك تصحيح مسائل التمارين ([data-chk]) — مع الدمج الإلزامي وحماية الفارغ
   ========================================================================== */
document.addEventListener("click", e => {
  const b = e.target.closest("[data-chk]");
  if (!b || typeof EXD === "undefined") return;
  const g = b.dataset.chk, L = EXD[g];
  if (!L) return;

  let ok = 0;
  L.forEach((x, i) => {
    let bad = false;
    const allInputs = Array.from(document.querySelectorAll(`[data-g="${g}"][data-i="${i}"]`));
    const started = allInputs.some(el =>
      el.matches && el.matches(".mi") ? !!(el.dataset.v || "") : String(el.value || "").trim() !== ""
    );

    const q = k => document.querySelector(`[data-g="${g}"][data-i="${i}"][data-k="${k}"]`);
    const qm = k => {
      for (let j = k; j >= 0; j--) {
        const el = q("m" + j);
        if (el && el.closest("td")?.style.display !== "none") return el;
      }
      return null;
    };

    const qsFn = k => {
      for (let j = k; j >= 0; j--) {
        const el = q("s" + j);
        if (el && el.closest("td")?.style.display !== "none") return el;
      }
      return null;
    };

    const mark = (el, v) => {
      if (el && !v) {
        const empty = el.matches && el.matches(".mi") ? !(el.dataset.v || "") : !String(el.value || "").trim();
        if (!empty || started) bad = true;
        el.style.outlineOffset = "-2px";
        el.style.transition = "";
        el.style.outline = "2px solid #c0392b";
        if (empty && !started) {
          setTimeout(() => {
            el.style.transition = "outline-color .6s";
            el.style.outlineColor = "transparent";
            setTimeout(() => { el.style.outline = ""; el.style.transition = ""; }, 650);
          }, 900);
        }
      }
      return v;
    };

    allInputs.forEach(el => { el.style.outline = ""; });
    const ns = v => String(v || "").replace(/\s/g, "");
    const norm = s => toEnDigits(s || "").trim().replace(/ـ/g, "").replace(/[أإآ]/g, "ا").replace(/ة/g, "ه").replace(/(^|\s)ال/g, "$1").replace(/شقيقه|شقيق/g, "ش").replace(/\s+/g, "");
    /* ١. فحص أصل/جامعة المسألة النهائية (t) */
    const tEl = q("t");
    const table = tEl && tEl.closest("table");
    const qhFn = k => {
      for (let j = k; j >= 0; j--) {
        const el = q("h" + j);
        if (el && el.closest("td")?.style.display !== "none") return el;
      }
      return null;
    };
    const qfFn = k => {
      for (let j = k; j >= 0; j--) {
        const el = q("f" + j);
        if (el && el.closest("td")?.style.display !== "none") return el;
      }
      return null;
    };

    const isZeroMark = v => v === "" || v === "." || v === "-" || v === "ـ" || v === "—";

    const evaluate = (sol, paint) => {
      let errs = 0;
      let matched = 0;
      const { splitMap, splitValidKeys, splitAttemptKeys } = getSplitFractionGroups(sol, q);
      const checkEl = (el, v, isFilled = false) => {
        if (paint) mark(el, v);
        if (!v) errs++;
        else if (isFilled) matched++;
        return v;
      };

      /* ١. فحص أصل/جامعة المسألة النهائية (t) */
      const tRaw = tEl ? String(tEl.value || "").trim() : "";
      let isOk = checkEl(tEl, !!tEl && tRaw !== "" && nv(tRaw) === sol.t, tRaw !== "");

      /* ٢. فحص سهام وفروض الورثة النهائية (s0, s1... / m0, m1...) مع دعم تعدد الرموز بـ | وقبول ع مكان ب */
      (sol.hs || []).forEach(([n, s, m], k) => {
        if (s !== null && s !== undefined) {
          const qs = qsFn(k);
          const rawS = qs ? String(qs.value || "").trim() : "";
          const okS = !!qs && ((s === 0 && isZeroMark(rawS)) || (rawS !== "" && nv(rawS) === s));
          isOk = checkEl(qs, okS, rawS !== "") && isOk;
        }
        if (m) {
          const mc = qm(k);
          const uM = mc ? ns(mc.dataset.v) : "";
          const splitInfo = splitMap.get(k);
          const okM = splitInfo
            ? (!!mc && uM === splitInfo.expFrac)
            : (!!mc && uM !== "" && String(m).split("|").some(opt => {
                const o = ns(opt);
                return uM === o || (o === "ب" && uM === "ع");
              }));
          isOk = checkEl(mc, okM, uM !== "") && isOk;
        }
      });

      /* ٣. فحص الخانات الفرعية الإضافية (sol.c) */
      Object.entries(sol.c || {}).forEach(([key, val]) => {
        const el = /^h(\d+)$/.test(key) ? qhFn(parseInt(RegExp.$1, 10))
                 : /^f(\d+)$/.test(key) ? qfFn(parseInt(RegExp.$1, 10))
                 : q(key);
        const raw = el ? String((el.matches && el.matches(".mi") ? el.dataset.v : el.value) || "").trim() : "";
        if (typeof val === "string") {
          const uVal = norm(raw);
          const okStr = val.split("|").some(opt =>
            opt === "" ? raw === "" : (uVal !== "" && (uVal === norm(opt) || (opt === "0" && nv(raw) === 0)))
          );
          isOk = checkEl(el, okStr, raw !== "") && isOk;
        } else if (val === 0) {
          isOk = checkEl(el, isZeroMark(raw) || nv(raw) === 0, raw !== "") && isOk;
        } else {
          isOk = checkEl(el, raw !== "" && nv(raw) === val, raw !== "") && isOk;
        }
      });

      /* ٤. فحص الدمج الإلزامي للفروض والسهام */
      if (table && (started || (sol.merge && sol.merge.length) || (sol.mergeS && sol.mergeS.length))) {
        const mergeOk = checkMandatoryMerge(g, i, sol, table, started, paint, splitValidKeys, splitAttemptKeys);
        const mergeSOk = checkMandatoryMergeS(g, i, sol, table, started, paint);
        if (!mergeOk) {
          isOk = false;
          errs++;
          if (started && paint) bad = true;
        }
        if (!mergeSOk) {
          isOk = false;
          errs++;
          if (started && paint) bad = true;
        }
      }

      /* ٥. حماية شاملة: أي خانة غير مسجلة في الحل لو كُتب فيها شيء تُعد خطأ */
      allInputs.forEach(el => {
        const k = el.dataset.k;
        if (!k || k === "t" || (sol.c && k in sol.c)) return;
        if (/^s(\d+)$/.test(k)) {
          const idx = parseInt(RegExp.$1, 10);
          if (sol.hs && sol.hs[idx] && sol.hs[idx][1] !== null && sol.hs[idx][1] !== undefined) return;
        }
        if (/^m(\d+)$/.test(k)) {
          const idx = parseInt(RegExp.$1, 10);
          if (sol.hs && sol.hs[idx] && sol.hs[idx][2]) return;
        }
        const hasVal = el.matches && el.matches(".mi") ? !!(el.dataset.v || "") : String(el.value || "").trim() !== "";
        if (hasVal) isOk = checkEl(el, false, false) && isOk;
      });

      return { ok: isOk, errs, matched };
    };

    const solutions = Array.isArray(x.alts) && x.alts.length ? [x, ...x.alts] : [x];
    let good = false;
    let bestSol = x;
    if (solutions.length === 1) {
      good = evaluate(x, true).ok;
    } else {
      let bestRes = null;
      for (const sol of solutions) {
        const res = evaluate(sol, false);
        if (res.ok) {
          good = true;
          bestSol = sol;
          break;
        }
        if (!bestRes || res.errs < bestRes.errs || (res.errs === bestRes.errs && res.matched > bestRes.matched)) {
          bestRes = res;
          bestSol = sol;
        }
      }
      if (!good) {
        if (!started) bestSol = x;
        evaluate(bestSol, true);
      }
    }
    if (good) ok++;

    /* شطب أصل المسألة القديم في العول والرد بعد الضغط على زر التصحيح فقط */
    if (table) {
      const strikeEl = table.classList.contains("x12c") ? q("ar")
        : ((table.classList.contains("x11") || table.classList.contains("x12")) ? q("a")
        : (table.matches('table:has(tr:first-child th[rowspan="2"])')
            ? table.querySelector('tr:nth-child(2) td:only-child input[data-k]')
            : null));
      if (strikeEl) {
        const k = strikeEl.dataset.k;
        const rawS = String(strikeEl.value || "").trim();
        const expS = bestSol.c && bestSol.c[k];
        const shouldStrike = rawS !== "" && expS !== undefined && nv(rawS) === expS;
        strikeEl.classList.toggle("is-struck", shouldStrike);
      }
    }

    /* عرض نصيب الفرد الواحد تلقائياً بجانب السهام النهائية بعد نجاح التصحيح */
    if (table) {
      table.querySelectorAll(".per-head").forEach(sp => sp.remove());
      table.querySelectorAll("td.has-ph").forEach(td => td.classList.remove("has-ph"));
      if (good) {
        table.querySelectorAll('input[data-k^="f"]').forEach(inp => {
          const tr = inp.closest("tr");
          const nm = tr && tr.querySelector(".nm");
          const m = nm && nm.textContent.trim().match(/^([٠-٩0-9]+)\s+/);
          if (!m) return;
          const heads = nv(m[1]);
          const val = nv(inp.value);
          if (heads > 1 && !isNaN(val) && val > 0 && val % heads === 0) {
            const td = inp.closest("td");
            if (td) {
              td.classList.add("has-ph");
              inp.style.width = (inp.value.trim().length + 0.5) + "ch";
              const sp = document.createElement("span");
              sp.className = "per-head";
              sp.textContent = "/ " + ar(val / heads);
              td.appendChild(sp);
            }
          }
        });
      }
    }

    const mm = document.getElementById(g + "-" + i);
    if (mm) {
      clearTimeout(mm._t);
      mm.style.transition = "";
      mm.style.opacity = "";
      mm.textContent = good ? "✓" : "✗";
      mm.className = "mm " + (good ? "ok" : "no");
      if (!good && !bad) {
        mm._t = setTimeout(() => {
          mm.style.transition = "opacity .6s";
          mm.style.opacity = "0";
          mm._t = setTimeout(() => {
            mm.textContent = "";
            mm.className = "mm";
            mm.style.opacity = "";
            mm.style.transition = "";
          }, 650);
        }, 900);
      }
    }
  });

  const r = document.getElementById(g + "-r");
  if (r) {
    r.hidden = false;
    r.className = "rs " + (ok === L.length ? "ok" : "no");
    r.textContent = ok === L.length
      ? "أحسنت! كل المسائل صحيحة."
      : `الصحيح: ${ar(ok)} من ${ar(L.length)} — صحّح الخانات الحمراء ثم أعد التصحيح.`;
  }
});

/* ==========================================================================
   ٧. تدريبات الباب الأول (اختيارات + صح وخطأ)
   ========================================================================== */
(function () {
  "use strict";
  const mcqBox = document.getElementById("qz-mcq");
  const tfBox  = document.getElementById("qz-tf");
  if (!mcqBox || !tfBox) return;

  const STORE_KEY = "miras_quiz_bab1_v1";
  const QUESTIONS = [
    { t: "mc", q: "العلم بالقواعد الفقهية والحسابية التي يُتوصل بها لمعرفة نصيب كل وارث من تركة مورثه هو تعريف:", o: ["علم الميراث", "علم الوصايا", "علم الحساب", "علم النسب"], a: 0 },
    { t: "mc", q: "الحقوق المتعلقة بالتركة عند الحنابلة مجموعة بالترتيب في كلمة:", o: ["تدوم", "تمدو", "مودت", "دومت"], a: 0 },
    { t: "mc", q: "أول الحقوق المتعلقة بالتركة عند الحنابلة هو:", o: ["سداد الديون المرسلة", "تنفيذ الوصية", "تجهيز الميت", "تقسيم الميراث"], a: 2 },
    { t: "mc", q: "تجوز الوصية من التركة لغير وارث في حدود:", o: ["النصف فأقل", "الثلث فأقل", "الربع فأقل", "الثلثين فأقل"], a: 1 },
    { t: "mc", q: "عدد أركان الميراث هو:", o: ["ركنان", "ثلاثة أركان (وارث ومورث وموروث)", "أربعة أركان", "خمسة أركان"], a: 1 },
    { t: "mc", q: "عدد شروط الإرث هو:", o: ["شرطان", "ثلاثة شروط", "أربعة شروط", "ستة شروط"], a: 1 },
    { t: "mc", q: "أسباب الميراث المتفق عليها والتي نظمها الرحبي هي:", o: ["النكاح والولاء والنسب", "النكاح والرضاع والنسب", "النسب والتبني والولاء", "النكاح والجوار والنسب"], a: 0 },
    { t: "mc", q: "موانع الإرث التي تمنع الشخص من الميراث هي:", o: ["الرق والقتل واختلاف الدين", "المرض والسفر والفقر", "الصغر والجنون والعته", "الرضاع والتبني والمصاهرة"], a: 0 },
    { t: "mc", q: "عدد الوارثين من الرجال بالاختصار (الإجمال) وبالبسط (التفصيل) هو:", o: ["سبعة بالإجمال وعشرة بالبسط", "عشرة بالإجمال وخمسة عشر بالبسط", "اثنا عشر بالإجمال وعشرون بالبسط", "ثمانية بالإجمال واثنا عشر بالبسط"], a: 1 },
    { t: "mc", q: "عدد الوارثات من النساء بالاختصار (الإجمال) وبالبسط (التفصيل) هو:", o: ["خمس بالإجمال وثمان بالبسط", "سبع بالإجمال وعشر بالبسط", "عشر بالإجمال وخمس عشرة بالبسط", "ست بالإجمال وتسع بالبسط"], a: 1 },
    { t: "mc", q: "الورثة الذين يرثون بالفرض والتعصيب معاً (اثنان) هما:", o: ["الابن وابن الابن وإن نزل", "الزوج والأخ لأم", "الأب وأبو الأب وإن علا", "الأخ الشقيق والأخ لأب"], a: 2 },
    { t: "mc", q: "عدد الفروض المقدرة في كتاب الله تعالى:", o: ["أربعة فروض", "خمسة فروض", "ستة فروض", "سبعة فروض"], a: 2 },
    { t: "mc", q: "أصول المسائل المتفق عليها سبعة، وهي:", o: ["(٢، ٣، ٤، ٦، ٨، ١٢، ٢٤)", "(١، ٢، ٣، ٤، ٥، ٦، ٧)", "(٢، ٤، ٦، ٨، ١٠، ١٢، ١٦)", "(٣، ٦، ٩، ١٢، ١٥، ١٨، ٢٤)"], a: 0 },
    { t: "mc", q: "إذا اجتمع في المسألة فرضان مقاماهما متداخلان مثل الربع (١/٤) والثمن (١/٨) أو الثلث (١/٣) والسدس (١/٦)، فإن أصل المسألة يكون من:", o: ["أصغر المقامات", "أكبر المقامات", "حاصل ضرب المقامين", "مجموع المقامين"], a: 1 },
    { t: "mc", q: "إذا اجتمع في المسألة الربع (١/٤) والسدس (١/٦) فالمقامان متوافقان في النصف، فيكون أصل المسألة من:", o: ["٦", "٨", "١٢", "٢٤"], a: 2 },
    { t: "tf", q: "الصحابي الجليل الذي قال عنه النبي ﷺ «أفرضكم زيد» هو زيد بن ثابت رضي الله عنه.", o: ["صح", "خطأ"], a: 0 },
    { t: "tf", q: "ترث الزوجة من زوجها ويرث الزوج من زوجته بمجرد عقد الزوجية الصحيح ولو لم يحصل دخول ولا خلوة.", o: ["صح", "خطأ"], a: 0 },
    { t: "tf", q: "القاتل يرث من مقتوله إذا كان قريباً له من الدرجة الأولى.", o: ["صح", "خطأ"], a: 1 },
    { t: "tf", q: "من اتصف بمانع من موانع الإرث (كالرق أو الكفر) فوجوده كعدمه، فلا يرث ولا يورث ولا يحجب غيره.", o: ["صح", "خطأ"], a: 0 },
    { t: "tf", q: "الكافر إذا أسلم قبل تقسيم التركة فإنه يرث عند الحنابلة ترغيباً له في الإسلام.", o: ["صح", "خطأ"], a: 0 },
    { t: "tf", q: "كل من يتصل بالميت بالرضاع أو بالتبني أو الربيبة فإنه لا يرث.", o: ["صح", "خطأ"], a: 0 },
    { t: "tf", q: "ولد الزنا وولد الملاعنة يرث من أمه وهي ترثه، ولا يُنسب لأب.", o: ["صح", "خطأ"], a: 0 },
    { t: "tf", q: "عم الميت وعم أبي الميت وعم جد الميت وأبناؤهم جميعهم عصبة بالنسب ومقدمون على المعتق أو المعتقة.", o: ["صح", "خطأ"], a: 0 },
    { t: "tf", q: "الذين يرثون بالفرض المحض فقط هم اثنا عشر وارثاً.", o: ["صح", "خطأ"], a: 1 },
    { t: "tf", q: "اللواتي يرثن تارة بالفرض وتارة بالتعصيب هن أربع: (البنت، وبنت الابن، والأخت الشقيقة، والأخت لأب).", o: ["صح", "خطأ"], a: 0 },
    { t: "tf", q: "إذا وُجد في المسألة فرض واحد فقط كالثمن (١/٨)، فإن أصل المسألة يكون من مقام ذلك الكسر وهو (٨).", o: ["صح", "خطأ"], a: 0 },
    { t: "tf", q: "إذا كانت مقامات الكسور متماثلة مثل نصفين (١/٢ و ١/٢)، نضرب المقامين في بعضهما فيكون الأصل من (٤).", o: ["صح", "خطأ"], a: 1 },
    { t: "tf", q: "إذا اجتمع في المسألة الثمن (١/٨) والسدس (١/٦) أو الثمن (١/٨) والثلثان (٢/٣)، فإن أصل المسألة يكون من (٢٤).", o: ["صح", "خطأ"], a: 0 },
    { t: "tf", q: "إذا اجتمع في المسألة النصف (١/٢) مع الثلث (١/٣) أو الثلثين (٢/٣) أو السدس (١/٦)، فإن أصل المسألة يكون من (٦).", o: ["صح", "خطأ"], a: 0 },
    { t: "tf", q: "عند الحنفية والحنابلة لا يرث بيت المال، وإنما يذهب المال عند عدم أصحاب الفروض والعصبات إلى ذوي الأرحام.", o: ["صح", "خطأ"], a: 0 }
  ];

  let userAns = {};
  try { userAns = JSON.parse(localStorage.getItem(STORE_KEY)) || {}; } catch (_) { userAns = {}; }

  QUESTIONS.forEach((item, idx) => {
    const card = document.createElement("div");
    card.className = "qz-card";
    card.id = "qcard-" + idx;

    const qTitle = document.createElement("div");
    qTitle.className = "qz-q";
    qTitle.innerHTML = `<span class="qnum">${ar(idx + 1)} -</span> ${item.q}`;
    card.appendChild(qTitle);

    const opts = document.createElement("div");
    opts.className = "qz-opts" + (item.t === "tf" ? " tf" : "");

    const st = document.createElement("div");
    st.className = "qz-st";
    st.id = "qst-" + idx;

    item.o.forEach((optText, oIdx) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "qz-opt" + (userAns[idx] === oIdx ? " sel" : "");
      btn.textContent = optText;
      btn.onclick = () => {
        userAns[idx] = oIdx;
        try { localStorage.setItem(STORE_KEY, JSON.stringify(userAns)); } catch (_) {}
        opts.querySelectorAll(".qz-opt").forEach((b, bi) => b.classList.toggle("sel", bi === oIdx));
        card.classList.remove("ok", "no");
        st.textContent = "";
        st.className = "qz-st";
      };
      opts.appendChild(btn);
    });

    card.appendChild(opts);
    card.appendChild(st);
    if (item.t === "mc") mcqBox.appendChild(card);
    else tfBox.appendChild(card);
  });

  const nextBtn = document.getElementById("next-ch-btn");
  const resBox  = document.getElementById("g1-r");
  const progEl  = document.getElementById("g1-prog");
  const chkBtn  = document.getElementById("qz-chk-btn");
  const hintEl  = document.getElementById("g1-hint");

  function isBab1DoneSaved() {
    if (localStorage.getItem("miras_done_1") === "1") return true;
    try {
      const st = JSON.parse(localStorage.getItem("miras_prog_الباب_١_المدخل") || "{}");
      return !!(st.g1 && (st.g1.done || (st.g1.total && st.g1.ok === st.g1.total)));
    } catch (_) {
      return false;
    }
  }

  function setGate(unlocked) {
    const done = !!unlocked || isBab1DoneSaved();
    if (hintEl) hintEl.hidden = done;
    try {
      if (done) {
        localStorage.setItem("miras_done_1", "1");
        localStorage.setItem("miras_prog_الباب_١_المدخل", JSON.stringify({ g1: { ok: 30, total: 30, done: true } }));
      }
    } catch (_) {}
  }

  function gradeQuiz(showFeedback) {
    let ok = 0;
    const total = QUESTIONS.length;
    QUESTIONS.forEach((item, idx) => {
      const card = document.getElementById("qcard-" + idx);
      const st   = document.getElementById("qst-" + idx);
      const ans  = userAns[idx];
      const isRight = ans === item.a;
      if (isRight) ok++;
      if (showFeedback) {
        card.classList.remove("ok", "no");
        card.classList.add(isRight ? "ok" : "no");
        st.className = "qz-st " + (isRight ? "ok" : "no");
        st.textContent = isRight
          ? "✓ إجابة صحيحة"
          : (ans === undefined ? "✗ لم تُجب عن السؤال" : "✗ إجابة خاطئة — حاول مرة أخرى");
      }
    });

    const pct = Math.round((ok * 100) / total);
    if (progEl && (showFeedback || Object.keys(userAns).length === total)) {
      progEl.querySelector(".prog-txt").textContent = `أجبت بشكل صحيح: ${ar(ok)} من ${ar(total)} — ${ar(pct)}٪`;
      progEl.querySelector(".prog-fill").style.width = pct + "%";
      progEl.classList.remove("low", "mid", "full");
      progEl.classList.add(pct === 100 ? "full" : (pct >= 50 ? "mid" : "low"));
    }

    if (showFeedback && resBox) {
      resBox.hidden = false;
      resBox.className = "rs " + (ok === total ? "ok" : "no");
      resBox.textContent = ok === total
        ? "أحسنت! أجبت عن جميع الأسئلة الثلاثين بنسبة ١٠٠٪ — فُتح لك الانتقال إلى باب أصحاب النصف."
        : `الصحيح: ${ar(ok)} من ${ar(total)} (${ar(pct)}٪) — صحّح البطاقات الحمراء للوصول إلى ١٠٠٪ وفتح الباب التالي.`;
    }
    setGate(ok === total);
  }

  if (chkBtn) chkBtn.addEventListener("click", () => gradeQuiz(true));
  if (nextBtn) nextBtn.addEventListener("click", e => { if (nextBtn.classList.contains("locked")) e.preventDefault(); });

  function syncBab1Banner() {
    if (Object.keys(userAns).length === QUESTIONS.length) {
      gradeQuiz(true);
    } else if (isBab1DoneSaved()) {
      if (progEl) {
        progEl.querySelector(".prog-txt").textContent = "أتممت هذا التدريب سابقاً بشكل كامل ✓";
        progEl.querySelector(".prog-fill").style.width = "100%";
        progEl.classList.remove("low", "mid", "full");
        progEl.classList.add("full");
      }
      setGate(true);
    } else {
      setGate(false);
    }
  }

  syncBab1Banner();
  window.addEventListener("miras:auth-changed", syncBab1Banner);
})();

/* ===== الحفظ والاستعادة التلقائية الدائمة لخانات الجداول (حفظ فوري على الجهاز بلا حذف) ===== */
(function () {
  const rawPageKey = (location.pathname.split("/").pop() || "bab").replace(/\.html?$/i, "");
  let pageKey = rawPageKey;
  try { pageKey = decodeURIComponent(rawPageKey); } catch (_) {}
  const draftKey = "miras_draft_" + pageKey;
  const legacyDraftKey = (rawPageKey !== pageKey) ? ("miras_draft_" + rawPageKey) : null;
  let draftData = null;

  function fieldKey(el) {
    return el.dataset.g + "|" + el.dataset.i + "|" + el.dataset.k;
  }

  function loadDraftFromStorage() {
    let merged = {};
    if (legacyDraftKey) {
      try {
        const leg = JSON.parse(localStorage.getItem(legacyDraftKey) || "{}");
        if (leg && typeof leg === "object") Object.assign(merged, leg);
      } catch (_) {}
    }
    try {
      const cur = JSON.parse(localStorage.getItem(draftKey) || "{}");
      if (cur && typeof cur === "object") Object.assign(merged, cur);
    } catch (_) {}
    if (legacyDraftKey && Object.keys(merged).length) {
      try {
        localStorage.setItem(draftKey, JSON.stringify(merged));
        localStorage.removeItem(legacyDraftKey);
      } catch (_) {}
    }
    return merged;
  }

  function ensureDraft() {
    if (!draftData) draftData = loadDraftFromStorage();
    return draftData;
  }

  function persistNow() {
    if (!draftData) return;
    try { localStorage.setItem(draftKey, JSON.stringify(draftData)); } catch (_) {}
  }

  function updateSingleField(el) {
    if (!el || !el.dataset || !el.dataset.g || el.dataset.i === undefined || !el.dataset.k) return;
    const data = ensureDraft();
    const k = fieldKey(el);
    const val = el.classList && el.classList.contains("mi")
      ? (el.dataset.v || "")
      : String(el.value || "").trim();
    if (val !== "") data[k] = val;
    else delete data[k];
    persistNow();
  }

  function fullSaveDraft() {
    const numEls = document.querySelectorAll("input[data-g][data-i][data-k]");
    const miEls = document.querySelectorAll(".mi[data-g][data-i][data-k]");
    if (!numEls.length && !miEls.length) return;

    const data = {};
    numEls.forEach(el => {
      const val = String(el.value || "").trim();
      if (val !== "") data[fieldKey(el)] = val;
      const td = el.closest("td");
      if (td && td.style.display !== "none" && (td.rowSpan || 1) > 1 && (/^[sh]\d+$/.test(el.dataset.k || "") || !!el.dataset.mergeCol)) {
        data["__s|" + fieldKey(el)] = td.rowSpan;
      }
    });
    miEls.forEach(el => {
      const val = el.dataset.v || "";
      if (val !== "") data[fieldKey(el)] = val;
      const td = el.closest("td");
      if (td && td.style.display !== "none" && (td.rowSpan || 1) > 1) {
        data["__m|" + fieldKey(el)] = td.rowSpan;
      }
    });
    draftData = data;
    persistNow();
  }

  function restoreDraft(fromStorage = false) {
    if (fromStorage) draftData = loadDraftFromStorage();
    const data = ensureDraft();
    if (!Object.keys(data).length) return;

    /* ١. استعادة دمج خانات الفروض والسهام أولاً (فقط للخانات غير المدمجة بعد) */
    document.querySelectorAll(".mi[data-g][data-i][data-k]").forEach(el => {
      const span = data["__m|" + fieldKey(el)];
      const td = el.closest("td");
      if (span > 1 && td && td.style.display !== "none" && (td.rowSpan || 1) === 1 && typeof mergeDown === "function") {
        for (let k = 1; k < span; k++) mergeDown(el);
      }
    });
    document.querySelectorAll("input[data-g][data-i][data-k]").forEach(el => {
      const span = data["__s|" + fieldKey(el)];
      const td = el.closest("td");
      if (span > 1 && td && td.style.display !== "none" && (td.rowSpan || 1) === 1 && typeof mergeDownS === "function") {
        for (let k = 1; k < span; k++) mergeDownS(el);
      }
    });

    /* ٢. استعادة الأرقام والفروض (دون استبدال ما كتبه الطالب حالياً) */
    document.querySelectorAll("input[data-g][data-i][data-k]").forEach(el => {
      const val = data[fieldKey(el)];
      if (val !== undefined && (!fromStorage || String(el.value || "").trim() === "")) {
        el.value = ar(val);
      }
    });
    document.querySelectorAll(".mi[data-g][data-i][data-k]").forEach(el => {
      const val = data[fieldKey(el)];
      if (val !== undefined && (!fromStorage || !(el.dataset.v || ""))) {
        el.dataset.v = val;
        el.innerHTML = (typeof MKV !== "undefined" && MKV[val]) ? MKV[val] : val;
      }
    });
  }

  window.MirasDraft = { save: fullSaveDraft, restore: () => restoreDraft(true) };

  /* حفظ فوري عند الكتابة أو التعديل */
  document.addEventListener("input", (e) => {
    const t = e.target;
    if (t && t.tagName === "INPUT" && t.dataset.g) updateSingleField(t);
  });

  /* حفظ فوري عند الضغط على أزرار اللوحة أو الدمج أو الفك أو التصحيح */
  document.addEventListener("pointerdown", (e) => {
    const btn = e.target && e.target.closest("#kp button, .kp button, #kp-s button");
    if (!btn || btn.dataset.a === "next") return;
    if (btn.dataset.a === "merge" || btn.dataset.a === "unmerge" || btn.dataset.a === "x") {
      setTimeout(fullSaveDraft, 20);
    } else if (ki && ki.classList && ki.classList.contains("mi")) {
      const targetMi = ki;
      setTimeout(() => updateSingleField(targetMi), 0);
    }
  });

  document.addEventListener("click", (e) => {
    if (e.target && e.target.closest && e.target.closest("[data-chk]")) {
      fullSaveDraft();
    }
  }, true);

  window.addEventListener("pagehide", fullSaveDraft);
  window.addEventListener("beforeunload", fullSaveDraft);
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") fullSaveDraft();
  });

  /* استعادة تلقائية عند فتح الباب وبعد مزامنة السحابة */
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", () => restoreDraft(false));
  } else {
    restoreDraft(false);
  }
  window.addEventListener("miras:auth-changed", () => restoreDraft(true));
})();

document.addEventListener("input", e => {
  const t = e.target;
  if (t && t.classList && t.classList.contains("is-struck")) {
    t.classList.remove("is-struck");
  }
  const td = t && t.closest && t.closest("td.has-ph");
  if (td) {
    td.querySelectorAll(".per-head").forEach(sp => sp.remove());
    td.classList.remove("has-ph");
    t.style.width = "";
  }
});

/* ===== ضبط ترتيب زر «التالي» للجوال واللابتوب في جداول التنزيل (ص ١١٣) ===== */
(function initTanzeelOrder() {
  const isVis = el => {
    const td = el.closest("td");
    return el.offsetParent !== null && (!td || getComputedStyle(td).display !== "none");
  };

  const getBox = el => (el.closest("td") || el).getBoundingClientRect();

  const isTanzeelTable = tbl =>
    Array.from(tbl.querySelectorAll("th, td")).some(c => c.textContent.trim() === "التنزيل");

  function getOrderedTanzeelInputs() {
    const tables = Array.from(document.querySelectorAll("table")).filter(isTanzeelTable);
    if (!tables.length) return [];

    const orderedAll = [];
    tables.forEach(tbl => {
      const items = Array.from(tbl.querySelectorAll("input:not(:disabled)"))
        .filter(isVis)
        .map(el => { const r = getBox(el); return { el, right: r.right, top: r.top }; });
      items.sort((a, b) => {
        const dx = b.right - a.right;
        return Math.abs(dx) > 4 ? dx : a.top - b.top;
      });
      items.forEach(it => orderedAll.push(it.el));
    });
    return orderedAll;
  }

  function applyTanzeelTabOrder() {
    const orderedAll = getOrderedTanzeelInputs();
    if (!orderedAll.length) return;

    orderedAll.forEach((inp, idx) => {
      inp.tabIndex = idx + 1;
      inp.setAttribute("enterkeyhint", idx === orderedAll.length - 1 ? "done" : "next");
    });
  }

  /* توحيد سلوك زر Enter / Tab مع نفس الترتيب على الجوال واللابتوب */
  document.addEventListener("keydown", e => {
    if ((e.key !== "Enter" && e.key !== "Tab") || (e.key === "Tab" && e.shiftKey)) return;
    const t = e.target;
    if (!t || t.tagName !== "INPUT") return;
    const tbl = t.closest("table");
    if (!tbl || !isTanzeelTable(tbl)) return;

    const orderedAll = getOrderedTanzeelInputs();
    const idx = orderedAll.indexOf(t);
    if (idx === -1) return;

    e.preventDefault();
    e.stopImmediatePropagation();

    const nextInp = orderedAll[idx + 1];
    if (nextInp) {
      nextInp.focus();
      try { nextInp.select(); } catch (_) {}
    } else {
      t.blur();
    }
  }, true);

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", () => requestAnimationFrame(applyTanzeelTabOrder));
  } else {
    requestAnimationFrame(applyTanzeelTabOrder);
  }
  window.addEventListener("load", applyTanzeelTabOrder);
})();

/* ===== توحيد ترتيب زر «التالي» (Tab/Enter وكيبورد الجوال) لجميع الجداول ===== */
(function initAllTableTabOrders() {
  const isVis = el => {
    const td = el.closest("td");
    return el.offsetParent !== null && (!td || getComputedStyle(td).display !== "none");
  };

  const getBox = el => (el.closest("td") || el).getBoundingClientRect();

  const isTanzeelTable = tbl =>
    Array.from(tbl.querySelectorAll("th, td")).some(c => c.textContent.trim() === "التنزيل");

  function applyAllTabOrders() {
    const tables = Array.from(document.querySelectorAll(".ec table"));
    if (!tables.length) return;

    const allOrdered = [];
    tables.forEach(tbl => {
      if (tbl.offsetParent === null || tbl.classList.contains("shabak") || isTanzeelTable(tbl)) return;

      const allInps = Array.from(tbl.querySelectorAll("input"));
      allInps.forEach(inp => {
        if (!isVis(inp) || inp.disabled) inp.tabIndex = -1;
      });

      const visible = hasCustomOrder(tbl)
        ? getOrderedInputs(tbl)
        : allInps
            .filter(inp => !inp.disabled && isVis(inp))
            .sort((a, b) => {
              const ra = getBox(a), rb = getBox(b);
              const dx = rb.right - ra.right;
              return Math.abs(dx) > 6 ? dx : ra.top - rb.top;
            });

      allOrdered.push(...visible);
    });

    allOrdered.forEach((inp, idx) => {
      inp.tabIndex = idx + 1;
      inp.setAttribute("enterkeyhint", idx === allOrdered.length - 1 ? "done" : "next");
    });
  }

  window.refreshVerticalTabOrder = applyAllTabOrders;

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", () => requestAnimationFrame(applyAllTabOrders));
  } else {
    requestAnimationFrame(applyAllTabOrders);
  }
  window.addEventListener("load", applyAllTabOrders);

  let _lastTabW = window.innerWidth;
  window.addEventListener("resize", () => {
    if (window.innerWidth === _lastTabW) return;
    _lastTabW = window.innerWidth;
    applyAllTabOrders();
  });

  /* إعادة الترتيب تلقائياً فقط بعد الدمج أو فك الدمج أو تبديل أقسام الاختبار */
  document.addEventListener("click", e => {
    if (e.target && e.target.closest('#kp-s, #kp button[data-a="merge"], #kp button[data-a="unmerge"], .tab-btn, #btn-next, #btn-prev')) {
      setTimeout(applyAllTabOrders, 30);
    }
  });
})();
