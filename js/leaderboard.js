/* ==========================================================================
   js/leaderboard.js — لوحة المتصدرين (أسبوعي / شهري + شارات تراكمية دائمة)
   متوافق مع تعدد اللغات (js/i18n.js) واتجاهي RTL / LTR
   ========================================================================== */
(function () {
  "use strict";

  const TIERS = [
    { id: 0, name: "مبتدئ في الفرائض",  min: 0,    max: 249,      fill: "#b87333", stroke: "#8c531e", bg: "#fdf3e7", txt: "#7c4716" },
    { id: 1, name: "طالب في الفرائض",   min: 250,  max: 599,      fill: "#7b8fa6", stroke: "#55687d", bg: "#eef3f8", txt: "#3e5166" },
    { id: 2, name: "مجتهد في الفرائض",  min: 600,  max: 1099,     fill: "#d49b27", stroke: "#9c6d11", bg: "#fef7e3", txt: "#8a5f08" },
    { id: 3, name: "متقدّم في الفرائض", min: 1100, max: Infinity, fill: "#1e8449", stroke: "#145a32", bg: "#eafaf1", txt: "#166534" },
    { id: 4, name: "متمكّن في الفرائض", min: null, max: Infinity, requiresAllChapters: true, fill: "#1d56d8", stroke: "#133a96", bg: "#e3edff", txt: "#1540a8" }
  ];

  const AVATAR_COLORS = ["#1d56d8", "#1e8449", "#b45309", "#7c3aed", "#be123c", "#0e7490", "#4338ca", "#047857"];

  const I = () => window.MirasI18n;
  const tr = (k, v, fb) => (I() ? I().t(k, v) : fb);
  const getDir = () => (I() ? I().getDir() : "rtl");
  const ar = s => (I() ? I().num(s) : String(s ?? "").replace(/\d/g, d => "٠١٢٣٤٥٦٧٨٩"[d]));
  const fmtNum = n => (I() ? I().fmtNum(n) : ar(Number(n || 0).toLocaleString("en-US")));
  const tierName = t => tr("lb_tier_" + t.id, null, t.name);
  const esc = s => String(s ?? "").replace(/[&<>"']/g, m => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  }[m]));

  let currentPeriod = "weekly";
  let lastData = null;
  let selectedTier = null;
  let countdownTimer = null;

  function getTier(xp, completedAll) {
    if (completedAll) return TIERS[4];
    const val = Number(xp || 0);
    for (let i = TIERS.length - 1; i >= 0; i--) {
      if (TIERS[i].requiresAllChapters) continue;
      if (val >= TIERS[i].min) return TIERS[i];
    }
    return TIERS[0];
  }

  function isTierUnlocked(tier, totalXp, completedAll) {
    if (tier.requiresAllChapters) return !!completedAll;
    return totalXp >= tier.min;
  }

  function avatarColor(name) {
    let h = 0;
    const s = String(name || "ط");
    for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
    return AVATAR_COLORS[h % AVATAR_COLORS.length];
  }

  function firstChar(name) {
    const clean = String(name || "ط").trim();
    return clean ? clean.charAt(0) : "ط";
  }

  function formatCountdown(iso) {
    if (!iso) return "";
    const diff = new Date(iso).getTime() - Date.now();
    if (diff <= 0) return tr("lb_cd_now", null, "يتجدد الآن...");
    const mins = Math.floor(diff / 60000);
    const d = Math.floor(mins / 1440);
    const h = Math.floor((mins % 1440) / 60);
    const m = mins % 60;
    if (d > 0) return tr("lb_cd_dh", { d: ar(d), h: ar(h) }, `${ar(d)} ي ${ar(h)} س`);
    if (h > 0) return tr("lb_cd_hm", { h: ar(h), m: ar(m) }, `${ar(h)} س ${ar(m)} د`);
    return tr("lb_cd_m", { m: ar(m) }, `${ar(m)} دقيقة`);
  }

  function trophySvg(rank) {
    const colors = {
      1: { body: "#f5b301", dark: "#c68900" },
      2: { body: "#a8b5c7", dark: "#7a889b" },
      3: { body: "#cd7f32", dark: "#96561b" }
    }[rank];
    return `<svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true">
      <path fill="${colors.body}" d="M7 4h10v5a5 5 0 0 1-10 0V4z"/>
      <path fill="${colors.dark}" d="M5 5h2v3a3 3 0 0 1-3-3h1zm14 0h-2v3a3 3 0 0 0 3-3h-1zM11 14h2v3h3v2H8v-2h3v-3z"/>
    </svg>`;
  }

  function hexSvg(tier, unlocked, isCurrent) {
    const fill = unlocked ? tier.fill : "#e5eaf2";
    const stroke = unlocked ? tier.stroke : "#cbd5e1";
    const inner = unlocked
      ? `<path fill="#ffffff" d="M12 6.5l1.65 3.35 3.7.54-2.68 2.61.63 3.69L12 14.95l-3.3 1.74.63-3.69-2.68-2.61 3.7-.54z"/>`
      : `<path fill="#94a3b8" d="M9.5 11V9.5a2.5 2.5 0 0 1 5 0V11h.5a1 1 0 0 1 1 1v4a1 1 0 0 1-1 1h-6a1 1 0 0 1-1-1v-4a1 1 0 0 1 1-1h.5zm1.5 0h2V9.5a1 1 0 0 0-2 0V11z"/>`;
    return `<svg class="lb-hex-svg ${isCurrent ? "is-cur" : ""}" viewBox="0 0 24 24" aria-hidden="true">
      <polygon points="12,1.8 20.8,6.9 20.8,17.1 12,22.2 3.2,17.1 3.2,6.9" fill="${fill}" stroke="${stroke}" stroke-width="1.3" stroke-linejoin="round"/>
      ${inner}
    </svg>`;
  }

  function injectCss() {
    if (document.getElementById("lb-inline-css")) return;
    const style = document.createElement("style");
    style.id = "lb-inline-css";
    style.textContent = `
      .lb-head-bar{display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:14px}
      .lb-head-title{font-size:1.3rem;font-weight:800;color:#121826}
      .lb-head-acts{display:flex;gap:8px}
      .lb-icon-btn{width:38px;height:38px;border-radius:12px;border:1px solid #e2e8f0;background:#fff;color:#17375e;font-size:16px;cursor:pointer;display:flex;align-items:center;justify-content:center;box-shadow:0 2px 6px rgba(0,0,0,.03)}
      .lb-icon-btn:active{transform:scale(.95)}
      .lb-tier-card{background:#fff;border:1px solid #eef1f6;border-radius:20px;padding:16px 14px 14px;margin-bottom:14px;box-shadow:0 4px 12px rgba(0,0,0,.02)}
      .lb-hex-row{display:grid;grid-template-columns:repeat(5,1fr);gap:6px;align-items:center;margin-bottom:12px}
      .lb-hex-btn{border:none;background:transparent;padding:4px 2px;cursor:pointer;display:flex;flex-direction:column;align-items:center;gap:4px;border-radius:12px;transition:.15s}
      .lb-hex-btn.sel{background:#f1f5fe}
      .lb-hex-svg{width:46px;height:46px;transition:transform .15s}
      .lb-hex-svg.is-cur{width:54px;height:54px;filter:drop-shadow(0 4px 8px rgba(29,86,216,.22))}
      .lb-tier-info{display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:8px;font-size:.9rem}
      .lb-tier-name{font-weight:800;color:#121826}
      .lb-tier-xp{font-weight:800;color:#1d56d8;font-size:.86rem}
      .lb-tier-bar{height:8px;background:#e8eef8;border-radius:99px;overflow:hidden}
      .lb-tier-fill{height:100%;background:linear-gradient(90deg,#1d56d8,#3b82f6);border-radius:99px;transition:width .35s ease}
      .lb-tier-hint{margin-top:8px;font-size:.82rem;color:#6c7589;font-weight:600;line-height:1.5}
      .lb-controls{display:flex;align-items:center;justify-content:space-between;gap:10px;margin-bottom:14px}
      .lb-seg{display:flex;background:#e9eef7;padding:4px;border-radius:14px;gap:4px}
      .lb-seg button{border:none;background:transparent;padding:8px 18px;border-radius:11px;font-size:.9rem;font-weight:700;color:#52607a;cursor:pointer;font-family:inherit;transition:.15s}
      .lb-seg button.active{background:#fff;color:#1d56d8;box-shadow:0 2px 6px rgba(0,0,0,.07)}
      .lb-timer{font-size:.84rem;font-weight:700;color:#475569;background:#fff;border:1px solid #e2e8f0;padding:7px 11px;border-radius:12px;white-space:nowrap}
      .lb-list{display:flex;flex-direction:column;gap:8px}
      .lb-row{display:flex;align-items:center;gap:10px;background:#fff;border:1px solid #eef1f6;border-radius:16px;padding:11px 13px;box-shadow:0 2px 8px rgba(0,0,0,.02)}
      .lb-row.top-1{background:linear-gradient(135deg,#fffdf2,#fff7d6);border-color:#f3d27a}
      .lb-row.top-2{background:linear-gradient(135deg,#ffffff,#f4f7fb);border-color:#d4dce8}
      .lb-row.top-3{background:linear-gradient(135deg,#fffaf5,#fceee0);border-color:#e8c4a2}
      .lb-row.is-me{border:2px solid #1d56d8;background:#f4f8ff}
      .lb-rank{width:30px;text-align:center;font-weight:800;font-size:.98rem;color:#475569;display:flex;align-items:center;justify-content:center;flex-shrink:0}
      .lb-avatar{width:38px;height:38px;border-radius:50%;color:#fff;font-weight:800;font-size:1rem;display:flex;align-items:center;justify-content:center;flex-shrink:0}
      .lb-user{flex:1;min-width:0}
      .lb-uname{font-weight:700;font-size:.95rem;color:#121826;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;display:flex;align-items:center;gap:6px}
      .lb-me-tag{font-size:.7rem;font-weight:800;background:#1d56d8;color:#fff;padding:1px 7px;border-radius:99px;flex-shrink:0}
      .lb-utier{font-size:.76rem;color:#6c7589;font-weight:600;margin-top:2px}
      .lb-pts{font-weight:800;font-size:.95rem;color:#17375e;white-space:nowrap;display:flex;align-items:center;gap:3px}
      .lb-me-card{margin-top:14px;background:#17375e;color:#fff;border-radius:18px;padding:13px 16px;display:flex;align-items:center;justify-content:space-between;gap:10px}
      .lb-me-card .lb-mc-sub{font-size:.78rem;opacity:.85;margin-top:2px}
      .lb-empty{background:#fff;border:1px solid #eef1f6;border-radius:18px;padding:28px 18px;text-align:center;color:#6c7589;font-weight:700;line-height:1.7}
      .lb-modal-bg{position:fixed;inset:0;z-index:10020;background:rgba(15,28,46,.62);backdrop-filter:blur(2px);display:flex;align-items:center;justify-content:center;padding:16px}
      .lb-modal{width:min(94vw,410px);max-height:88vh;overflow-y:auto;background:#fff;border-radius:18px;padding:20px;text-align:start;box-shadow:0 16px 40px rgba(0,0,0,.25)}
      .lb-modal-hd{display:flex;align-items:center;justify-content:space-between;margin-bottom:12px;gap:8px}
      .lb-modal-hd h3{margin:0;font-size:1.08rem;font-weight:800;color:#17375e}
      .lb-modal-x{border:none;background:#f1f5f9;width:30px;height:30px;border-radius:50%;cursor:pointer;font-weight:700;flex-shrink:0}
      .lb-rule-tbl{width:100%;border-collapse:collapse;font-size:.86rem;margin-top:6px}
      .lb-rule-tbl th,.lb-rule-tbl td{padding:8px 6px;border-bottom:1px solid #eef1f6;text-align:start}
      .lb-rule-tbl th{color:#17375e;font-weight:800;background:#f8faff}
      .lb-toggle-row{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:12px;background:#f8faff;border:1px solid #e2e8f0;border-radius:12px;margin:12px 0;cursor:pointer}
      .lb-toggle-row input{width:20px;height:20px;accent-color:#1d56d8;cursor:pointer;flex-shrink:0}
    `;
    document.head.appendChild(style);
  }

  function openRulesModal() {
    const dir = getDir();
    const bg = document.createElement("div");
    bg.className = "lb-modal-bg";
    bg.innerHTML = `
      <div class="lb-modal" dir="${dir}" role="dialog" aria-modal="true">
        <div class="lb-modal-hd">
          <h3>${tr("lb_rules_title", null, "⚡ كيف تُحسب النقاط؟")}</h3>
          <button type="button" class="lb-modal-x">${esc(tr("close", null, "✕"))}</button>
        </div>
        <p style="font-size:.86rem;color:#52607a;line-height:1.6;margin-bottom:10px;">
          ${tr("lb_rules_desc", null, "تتجدّد المنافسة <strong>أسبوعياً</strong> (كل سبت) و<strong>شهرياً</strong>، بينما تبقى شاراتك ومراتبك <strong>دائمة</strong> حسب مجموع نقاطك الكلّي.")}
        </p>
        <table class="lb-rule-tbl">
          <thead>
            <tr>
              <th>${esc(tr("lb_rules_col_act", null, "النشاط"))}</th>
              <th>${esc(tr("lb_rules_col_q", null, "لكل مسألة"))}</th>
              <th>${esc(tr("lb_rules_col_bonus", null, "مكافأة الإتمام"))}</th>
            </tr>
          </thead>
          <tbody>
            <tr><td>${esc(tr("lb_rules_signup", null, "التسجيل لأول مرة"))}</td><td>—</td><td><strong>+${ar(20)}</strong></td></tr>
            <tr><td>${esc(tr("lb_rules_daily", null, "الدخول اليومي"))}</td><td>—</td><td><strong>+${ar(5)}</strong></td></tr>
            <tr><td>${esc(tr("lb_rules_basic", null, "أبواب تأسيسية (١–١٠، ٢١)"))}</td><td><strong>+${ar(2)}</strong></td><td><strong>+${ar(10)}</strong> / <strong>+${ar(20)}</strong></td></tr>
            <tr><td>${esc(tr("lb_rules_med", null, "أبواب متوسطة (العول، الرد، التصحيح...)"))}</td><td><strong>+${ar(4)}</strong></td><td><strong>+${ar(20)}</strong> / <strong>+${ar(35)}</strong></td></tr>
            <tr><td>${esc(tr("lb_rules_hard", null, "أبواب معقّدة (المناسخات، الجد، الحمل...)"))}</td><td><strong>+${ar(8)}</strong></td><td><strong>+${ar(30)}</strong> / <strong>+${ar(50)}</strong></td></tr>
            <tr><td>${esc(tr("lb_rules_exam", null, "الاختبار النهائي"))}</td><td>—</td><td><strong>+${ar(100)}</strong> / <strong>+${ar(150)}</strong></td></tr>
          </tbody>
        </table>
        <p style="font-size:.8rem;color:#6c7589;line-height:1.6;margin-top:10px;">
          ${esc(tr("lb_rules_foot", null, "• تُحتسب نقاط كل مسألة صحيحة فوراً مرة واحدة، وتُضاف مكافأة الإتمام الأعلى عند حلّ التدريب بلا أخطاء."))}
        </p>
      </div>
    `;
    document.body.appendChild(bg);
    const close = () => bg.remove();
    bg.querySelector(".lb-modal-x").onclick = close;
    bg.onclick = e => { if (e.target === bg) close(); };
  }

  function openPrivacyModal() {
    const me = lastData?.me;
    if (!me || me.is_staff) return;
    const dir = getDir();
    const bg = document.createElement("div");
    bg.className = "lb-modal-bg";
    bg.innerHTML = `
      <div class="lb-modal" dir="${dir}" role="dialog" aria-modal="true">
        <div class="lb-modal-hd">
          <h3>${tr("lb_priv_title", null, "⚙️ إعدادات الظهور")}</h3>
          <button type="button" class="lb-modal-x">${esc(tr("close", null, "✕"))}</button>
        </div>
        <form id="lb-priv-form">
          <div class="acc-field">
            <label for="lbCustomName">${esc(tr("lb_priv_name_lbl", null, "الاسم الظاهر في اللوحة (اختياري)"))}</label>
            <input type="text" id="lbCustomName" maxlength="40" value="${esc(me.leaderboard_name || "")}" placeholder="${esc(tr("lb_priv_name_ph", null, "اتركه فارغاً لاستخدام اسمك الكامل"))}">
          </div>
          <label class="lb-toggle-row">
            <div>
              <div style="font-weight:700;font-size:.9rem;color:#121826;">${esc(tr("lb_priv_show_lbl", null, "الظهور في لوحة المتصدرين"))}</div>
              <div style="font-size:.78rem;color:#6c7589;">${esc(tr("lb_priv_show_sub", null, "يمكنك إخفاء اسمك مع بقاء شاراتك ونقاطك محفوظة لك."))}</div>
            </div>
            <input type="checkbox" id="lbShowCheck" ${me.show_on_leaderboard ? "checked" : ""}>
          </label>
          <button type="submit" id="lbSavePrivBtn" class="btn-save-full">${esc(tr("lb_priv_save", null, "حفظ الإعدادات"))}</button>
        </form>
      </div>
    `;
    document.body.appendChild(bg);
    const close = () => bg.remove();
    bg.querySelector(".lb-modal-x").onclick = close;
    bg.onclick = e => { if (e.target === bg) close(); };

    bg.querySelector("#lb-priv-form").onsubmit = async e => {
      e.preventDefault();
      const btn = bg.querySelector("#lbSavePrivBtn");
      btn.disabled = true;
      btn.textContent = tr("acc_saving_btn", null, "جارٍ الحفظ...");
      const res = await window.MirasStudent.updateLeaderboardSettings(
        bg.querySelector("#lbCustomName").value.trim(),
        bg.querySelector("#lbShowCheck").checked
      );
      if (res && res.ok) {
        close();
        if (typeof showToast === "function") showToast(tr("lb_priv_saved", null, "✓ تم تحديث إعدادات لوحة المتصدرين"));
        load(true);
      } else {
        btn.disabled = false;
        btn.textContent = tr("lb_priv_save", null, "حفظ الإعدادات");
        if (typeof showToast === "function") showToast(tr("lb_priv_err", null, "❌ تعذّر حفظ الإعدادات"));
      }
    };
  }

  function render() {
    const box = document.getElementById("leaderboardView");
    if (!box) return;
    injectCss();

    if (!window.MirasStudent || !window.MirasStudent.isLoggedIn()) {
      clearInterval(countdownTimer);
      box.innerHTML = `
        <div class="acc-card" style="text-align:center;">
          <div class="acc-card-title">${esc(tr("lb_title", null, "🏆 المتصدرون"))}</div>
          <p class="acc-note">${esc(tr("lb_guest_note", null, "سجّل دخولك لمشاهدة ترتيب الطلاب، وكسب النقاط اليومية، وفتح مراتب علم الفرائض."))}</p>
          <button type="button" class="btn-save-full" onclick="window.MirasStudent && window.MirasStudent.openAuthModal('login')">
            ${esc(tr("acc_login_btn", null, "تسجيل الدخول / حساب جديد"))}
          </button>
        </div>
      `;
      return;
    }

    if (!lastData) {
      box.innerHTML = `<div class="lb-empty">${esc(tr("lb_loading", null, "جارٍ تحميل لوحة المتصدرين..."))}</div>`;
      return;
    }

    const me = lastData.me || {};
    const totalXp = Number(me.total_xp || 0);
    const myTrainingPct = Math.min(100, Math.max(0, Math.round(Number(me.training_percent || 0))));
    const myCompletedAll = Boolean(me.completed_all || myTrainingPct >= 100);
    const curTier = getTier(totalXp, myCompletedAll);
    const shownTier = selectedTier !== null ? TIERS[selectedTier] : curTier;
    const nextTier = TIERS[curTier.id + 1] || null;
    const pct = !nextTier
      ? 100
      : (nextTier.requiresAllChapters
          ? myTrainingPct
          : Math.min(100, Math.round(((totalXp - curTier.min) / (nextTier.min - curTier.min)) * 100)));

    let tierHint = "";
    if (selectedTier !== null && selectedTier !== curTier.id) {
      if (shownTier.requiresAllChapters) {
        if (myCompletedAll) {
          tierHint = tr(
            "lb_tier_all_opened",
            { name: tierName(shownTier) },
            `✓ فتحتَ مرتبة «${tierName(shownTier)}» بإتمام الأبواب الـ ٢٥ كاملةً.`
          );
        } else {
          tierHint = tr(
            "lb_tier_all_locked",
            { name: tierName(shownTier), pct: ar(myTrainingPct) },
            `🔒 مرتبة «${tierName(shownTier)}» تُفتح عند إتمام الأبواب الـ ٢٥ كاملةً — إنجازك الحالي: ${ar(myTrainingPct)}٪.`
          );
        }
      } else if (totalXp >= shownTier.min) {
        tierHint = tr(
          "lb_tier_opened",
          { name: tierName(shownTier), n: fmtNum(shownTier.min) },
          `✓ فتحتَ مرتبة «${tierName(shownTier)}» (${fmtNum(shownTier.min)} نقطة فأكثر).`
        );
      } else {
        tierHint = tr(
          "lb_tier_locked",
          { name: tierName(shownTier), n: fmtNum(shownTier.min), rem: fmtNum(shownTier.min - totalXp) },
          `🔒 مرتبة «${tierName(shownTier)}» تُفتح عند ${fmtNum(shownTier.min)} نقطة — متبقي لك ${fmtNum(shownTier.min - totalXp)} نقطة.`
        );
      }
    } else if (nextTier) {
      if (nextTier.requiresAllChapters) {
        tierHint = tr(
          "lb_tier_next_all",
          { name: tierName(nextTier), pct: ar(myTrainingPct) },
          `أكمل الأبواب الـ ٢٥ (١٠٠٪) للترقّي إلى مرتبة «${tierName(nextTier)}» — إنجازك الحالي: ${ar(myTrainingPct)}٪.`
        );
      } else {
        tierHint = tr(
          "lb_tier_next",
          { rem: fmtNum(nextTier.min - totalXp), name: tierName(nextTier) },
          `متبقي ${fmtNum(nextTier.min - totalXp)} نقطة للترقّي إلى مرتبة «${tierName(nextTier)}».`
        );
      }
    } else {
      tierHint = tr("lb_tier_max", null, "🏆 بلغتَ أعلى مرتبة علمية في التطبيق، بارك الله في علمك!");
    }

    const hexHtml = TIERS.map(t => {
      const unlocked = isTierUnlocked(t, totalXp, myCompletedAll);
      const isCur = t.id === curTier.id;
      const isSel = selectedTier === t.id;
      return `<button type="button" class="lb-hex-btn ${isSel ? "sel" : ""}" data-tier="${t.id}" title="${esc(tierName(t))}">
        ${hexSvg(t, unlocked, isCur)}
      </button>`;
    }).join("");

    const entries = Array.isArray(lastData.entries) ? lastData.entries : [];
    const meTagHtml = `<span class="lb-me-tag">${esc(tr("lb_me_tag", null, "أنت"))}</span>`;
    const listHtml = entries.length
      ? entries.map(row => {
          const t = getTier(row.total_xp, Boolean(row.completed_all));
          const topCls = row.rank <= 3 ? ` top-${row.rank}` : "";
          const meCls = row.is_me ? " is-me" : "";
          return `
            <div class="lb-row${topCls}${meCls}">
              <div class="lb-rank">${row.rank <= 3 ? trophySvg(row.rank) : ar(row.rank)}</div>
              <div class="lb-avatar" style="background:${avatarColor(row.display_name)}">${esc(firstChar(row.display_name))}</div>
              <div class="lb-user">
                <div class="lb-uname">
                  <span>${esc(row.display_name)}</span>
                  ${row.is_me ? meTagHtml : ""}
                </div>
                <div class="lb-utier">${esc(tierName(t))}</div>
              </div>
              <div class="lb-pts"><span>⚡</span><span>${fmtNum(row.period_xp)}</span></div>
            </div>
          `;
        }).join("")
      : `<div class="lb-empty">${esc(tr("lb_empty", null, "لا توجد نقاط مسجّلة في هذه الجولة بعد.\nأكمل تدريباً الآن لتكون أول المتصدرين!")).replace(/\n/g, "<br>")}</div>`;

      // إخفاء بطاقة «ترتيبك الحالي» تلقائياً ما دام اسم الطالب ظاهراً ضمن القائمة المعروضة (الأوائل ٥٠)
      const isInList = entries.some(row => row.is_me);
      const showMeCard = !me.is_staff && (
        !me.show_on_leaderboard ||
        !me.rank ||
        !isInList
      );
  

    const myRankTitle = me.show_on_leaderboard
      ? (me.rank
          ? tr("lb_my_rank", { n: ar(me.rank) }, `ترتيبك الحالي: المركز ${ar(me.rank)}`)
          : tr("lb_my_unranked", null, "لم تدخل الترتيب في هذه الجولة بعد"))
      : tr("lb_my_hidden", null, "حسابك مخفي من القائمة العامة");

    const mySummaryHtml = !showMeCard ? "" : `
      <div class="lb-me-card">
        <div>
          <div style="font-weight:800;font-size:.95rem;">${esc(myRankTitle)}</div>
          <div class="lb-mc-sub">${esc(tr("lb_my_total", { n: fmtNum(totalXp), tier: tierName(curTier) }, `رصيدك التراكمي الدائم: ${fmtNum(totalXp)} نقطة • ${tierName(curTier)}`))}</div>
        </div>
        <div style="font-weight:800;font-size:1.1rem;white-space:nowrap;">⚡ ${fmtNum(me.period_xp)}</div>
      </div>
    `;

    box.innerHTML = `
      <div class="lb-head-bar">
        <div class="lb-head-title">${esc(tr("lb_title", null, "🏆 المتصدرون"))}</div>
        <div class="lb-head-acts">
          <button type="button" class="lb-icon-btn" id="lbRulesBtn" title="${esc(tr("lb_rules_tip", null, "كيف تُحسب النقاط؟"))}">❓</button>
          ${me.is_staff ? "" : `<button type="button" class="lb-icon-btn" id="lbPrivBtn" title="${esc(tr("lb_priv_tip", null, "إعدادات الظهور"))}">⚙️</button>`}
          <button type="button" class="lb-icon-btn" id="lbRefreshBtn" title="${esc(tr("lb_refresh_tip", null, "تحديث"))}">↻</button>
        </div>
      </div>

      ${me.is_staff ? "" : `
        <div class="lb-tier-card">
          <div class="lb-hex-row">${hexHtml}</div>
          <div class="lb-tier-info">
            <span class="lb-tier-name">${esc(tierName(shownTier))}</span>
            <span class="lb-tier-xp">${esc(tr("lb_total_xp", { n: fmtNum(totalXp) }, `الإجمالي: ${fmtNum(totalXp)} نقطة`))}</span>
          </div>
          <div class="lb-tier-bar"><div class="lb-tier-fill" style="width:${pct}%"></div></div>
          <div class="lb-tier-hint">${esc(tierHint)}</div>
        </div>
      `}

      <div class="lb-controls">
        <div class="lb-seg">
          <button type="button" class="${currentPeriod === "weekly" ? "active" : ""}" data-period="weekly">${esc(tr("lb_weekly", null, "أسبوعي"))}</button>
          <button type="button" class="${currentPeriod === "monthly" ? "active" : ""}" data-period="monthly">${esc(tr("lb_monthly", null, "شهري"))}</button>
        </div>
        <div class="lb-timer" id="lbCountdown">⏳ ${esc(formatCountdown(lastData.resets_at))}</div>
      </div>

      <div class="lb-list">${listHtml}</div>
      ${mySummaryHtml}
    `;

    box.querySelector("#lbRulesBtn").onclick = openRulesModal;
    const privBtn = box.querySelector("#lbPrivBtn");
    if (privBtn) privBtn.onclick = openPrivacyModal;
    box.querySelector("#lbRefreshBtn").onclick = () => load(true);

    box.querySelectorAll(".lb-seg button").forEach(btn => {
      btn.onclick = () => {
        if (currentPeriod === btn.dataset.period) return;
        currentPeriod = btn.dataset.period;
        load(true);
      };
    });

    box.querySelectorAll(".lb-hex-btn").forEach(btn => {
      btn.onclick = () => {
        const idx = Number(btn.dataset.tier);
        selectedTier = (selectedTier === idx) ? null : idx;
        render();
      };
    });

    clearInterval(countdownTimer);
    countdownTimer = setInterval(() => {
      const el = document.getElementById("lbCountdown");
      if (el && lastData?.resets_at) {
        el.textContent = "⏳ " + formatCountdown(lastData.resets_at);
      }
    }, 30000);
  }

  async function load(force = false) {
    const box = document.getElementById("leaderboardView");
    if (!box) return;
    injectCss();

    if (!window.MirasStudent || !window.MirasStudent.isLoggedIn()) {
      render();
      return;
    }

    if (!navigator.onLine) {
      if (lastData) render();
      else box.innerHTML = `<div class="lb-empty">${esc(tr("lb_offline", null, "📡 يرجى الاتصال بالإنترنت لعرض لوحة المتصدرين."))}</div>`;
      return;
    }

    if (!lastData || force) {
      box.innerHTML = `<div class="lb-empty">${esc(tr("lb_loading", null, "جارٍ تحميل لوحة المتصدرين..."))}</div>`;
    }

    const res = await window.MirasStudent.getLeaderboard(currentPeriod);
    if (res && res.ok) {
      lastData = res;
      render();
    } else {
      box.innerHTML = `<div class="lb-empty">${esc(tr("lb_load_err", null, "تعذّر تحميل لوحة المتصدرين حالياً."))}<br><button type="button" class="btn-save-full" style="margin-top:12px;" onclick="window.MirasLeaderboard.load(true)">${esc(tr("lb_retry", null, "إعادة المحاولة"))}</button></div>`;
    }
  }

  window.MirasLeaderboard = { load };

  window.addEventListener("miras:auth-changed", () => {
    const box = document.getElementById("leaderboardView");
    if (box && box.style.display !== "none") load(true);
  });

  window.addEventListener("miras:lang-changed", () => {
    const box = document.getElementById("leaderboardView");
    if (box && box.style.display !== "none") render();
  });
})();
