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

  const ISO_VALID = new Set([
    "sa","eg","ye","sy","jo","ps","lb","iq","kw","ae","qa","bh","om","sd","ly","tn","dz","ma","mr","so","dj","km",
    "er","et","td","ng","ne","ml","sn","gn","gh","ke","ug","tz","cm","za","bj","tg","ci","bf","gm","sl","lr","ss",
    "pk","in","bd","id","my","bn","sg","th","ph","lk","mv","mm","np","af","tr","ir","uz","kz","kg","tj","tm","az",
    "ru","ba","al","xk","us","gb","fr","de","ca","au","nz","es","it","nl","be","se","no","ch","at","dk","fi","ie",
    "pt","pl","gr","ua","cn","jp","kr","br","ar","mx","rw","bi","mw","zm","zw","mz","mg","mu","ga","cg","cd","cf",
    "ao","bw","na","ls","sz","gw","gq","cv","st","sc","ge","am","cy","mt","ro","bg","hu","cz","sk","hr","rs","si",
    "mk","me","md","by","lt","lv","ee","is","lu","co","cl","pe","ve","ec","bo","py","uy","cu","do","jm","tt","kh",
    "la","vn","mn","tw","hk","mo","kp","tl","pg","fj","bt","eh","re","yt","ad","li","mc","sm","va","gy","sr","pa",
    "cr","ni","hn","sv","gt","bz","ht","bs","bb","lc","vc","gd","ag","dm","kn","pr","gl","gp","mq","gf","cw","aw",
    "sb","vu","ws","to","ki","fm","mh","pw","nr","tv","nc"
  ]);

  const COUNTRY_MAP = {
    "السعوديه":"sa","سعوديه":"sa","سعودي":"sa","سعوديون":"sa","سعوديين":"sa","سعوديات":"sa","سوعودي":"sa","المملكه العربيه السعوديه":"sa","المملكه العربيه":"sa","المملكه":"sa",
    "حجازي":"sa","نجدي":"sa","الرياض":"sa","جده":"sa","مكه":"sa","المدينه المنوره":"sa","saudi":"sa","saudi arabia":"sa","saudi arabian":"sa","ksa":"sa",
    "sau":"sa","arabie saoudite":"sa","saoudien":"sa","saoudienne":"sa","arab saudi":"sa","سعودي عرب":"sa","عربستان":"sa","مصر":"eg","مصري":"eg","مصريه":"eg",
    "مصريون":"eg","مصريين":"eg","مصريات":"eg","جمهوريه مصر":"eg","القاهره":"eg","egypt":"eg","egyptian":"eg","egy":"eg","egypte":"eg","egyptien":"eg",
    "egyptienne":"eg","mesir":"eg","misir":"eg","misr":"eg","اليمن":"ye","يمن":"ye","يمني":"ye","يمنيه":"ye","يمنيون":"ye","يمنيين":"ye",
    "يمنيات":"ye","يماني":"ye","يمانيه":"ye","حضرمي":"ye","صنعاء":"ye","عدن":"ye","yemen":"ye","yemeni":"ye","yemenite":"ye","yem":"ye",
    "yaman":"ye","yamani":"ye","سوريا":"sy","سوريه":"sy","سوري":"sy","سوريون":"sy","سوريين":"sy","سوريات":"sy","الشام":"sy","شامي":"sy",
    "شاميه":"sy","دمشقي":"sy","حلبي":"sy","syria":"sy","syrian":"sy","syr":"sy","syrie":"sy","syrien":"sy","syrienne":"sy","suriah":"sy",
    "suriye":"sy","الاردن":"jo","اردن":"jo","اردني":"jo","اردنيه":"jo","اردنيون":"jo","اردنيين":"jo","اردنيات":"jo","jordan":"jo","jordanian":"jo",
    "jor":"jo","jordanie":"jo","jordanien":"jo","jordanienne":"jo","yordania":"jo","urdun":"jo","فلسطين":"ps","فلسطيني":"ps","فلسطينيه":"ps","فلسطينيون":"ps",
    "فلسطينيين":"ps","فلسطينيات":"ps","غزه":"ps","غزاوي":"ps","مقدسي":"ps","مقدسيه":"ps","القدس":"ps","palestine":"ps","palestinian":"ps","pse":"ps",
    "palestinien":"ps","palestinienne":"ps","palestina":"ps","filistin":"ps","لبنان":"lb","لبناني":"lb","لبنانيه":"lb","لبنانيون":"lb","لبنانيين":"lb","لبنانيات":"lb",
    "بيروت":"lb","lebanon":"lb","lebanese":"lb","lbn":"lb","liban":"lb","libanais":"lb","libanaise":"lb","lubnan":"lb","العراق":"iq","عراق":"iq",
    "عراقي":"iq","عراقيه":"iq","عراقيون":"iq","عراقيين":"iq","عراقيات":"iq","بغدادي":"iq","iraq":"iq","iraqi":"iq","irq":"iq","irak":"iq",
    "irakien":"iq","irakienne":"iq","الكويت":"kw","كويت":"kw","كويتي":"kw","كويتيه":"kw","كويتيون":"kw","كويتيين":"kw","كويتيات":"kw","kuwait":"kw",
    "kuwaiti":"kw","kwt":"kw","koweit":"kw","koweitien":"kw","الامارات":"ae","امارات":"ae","اماراتي":"ae","اماراتيه":"ae","اماراتيون":"ae","اماراتيين":"ae",
    "اماراتيات":"ae","امراتي":"ae","امرات":"ae","دبي":"ae","ابوظبي":"ae","الشارقه":"ae","uae":"ae","are":"ae","emirates":"ae","emirati":"ae",
    "united arab emirates":"ae","emirats":"ae","emirien":"ae","uni emirat arab":"ae","قطر":"qa","قطري":"qa","قطريه":"qa","قطريون":"qa","قطريين":"qa","قطريات":"qa",
    "الدوحه":"qa","qatar":"qa","qatari":"qa","qat":"qa","qatarien":"qa","qatarienne":"qa","البحرين":"bh","بحرين":"bh","بحريني":"bh","بحرينيه":"bh",
    "بحرينيون":"bh","بحرينيين":"bh","بحرينيات":"bh","bahrain":"bh","bahraini":"bh","bhr":"bh","bahrein":"bh","bahreinien":"bh","عمان":"om","عماني":"om",
    "عمانيه":"om","عمانيون":"om","عمانيين":"om","عمانيات":"om","سلطنه عمان":"om","مسقط":"om","oman":"om","omani":"om","omn":"om","omanais":"om",
    "omanaise":"om","جنوب السودان":"ss","جنوب سوداني":"ss","جنوب سودانيه":"ss","south sudan":"ss","south sudanese":"ss","ssd":"ss","soudan du sud":"ss","السودان":"sd","سودان":"sd",
    "سوداني":"sd","سودانيه":"sd","سودانيون":"sd","سودانيين":"sd","سودانيات":"sd","الخرطوم":"sd","sudan":"sd","sudanese":"sd","sdn":"sd","soudan":"sd",
    "soudanais":"sd","soudanaise":"sd","ليبيا":"ly","ليبي":"ly","ليبيه":"ly","ليبيون":"ly","ليبيين":"ly","ليبيات":"ly","طرابلس":"ly","بنغازي":"ly",
    "libya":"ly","libyan":"ly","lby":"ly","libye":"ly","libyen":"ly","libyenne":"ly","تونس":"tn","تونسي":"tn","تونسيه":"tn","تونسيون":"tn",
    "تونسيين":"tn","تونسيات":"tn","توانسه":"tn","tunisia":"tn","tunisian":"tn","tun":"tn","tunisie":"tn","tunisien":"tn","tunisienne":"tn","الجزاير":"dz",
    "جزاير":"dz","جزايري":"dz","جزايريه":"dz","جزايريون":"dz","جزايريين":"dz","جزايريات":"dz","دزاير":"dz","دزيري":"dz","دزيريه":"dz","algeria":"dz",
    "algerian":"dz","dza":"dz","alg":"dz","algerie":"dz","algerien":"dz","algerienne":"dz","aljazair":"dz","cezayir":"dz","المغرب":"ma","مغرب":"ma",
    "مغربي":"ma","مغربيه":"ma","مغربيون":"ma","مغربيين":"ma","مغربيات":"ma","مغاربه":"ma","مراكشي":"ma","morocco":"ma","moroccan":"ma","mar":"ma",
    "maroc":"ma","marocain":"ma","marocaine":"ma","maroko":"ma","fas":"ma","موريتانيا":"mr","موريتاني":"mr","موريتانيه":"mr","موريتانيون":"mr","موريتانيين":"mr",
    "مورتانيا":"mr","مورتاني":"mr","شنقيطي":"mr","شنقيطيه":"mr","شناقطه":"mr","mauritania":"mr","mauritanian":"mr","mrt":"mr","mauritanie":"mr","mauritanien":"mr",
    "mauritanienne":"mr","الصومال":"so","صومال":"so","صومالي":"so","صوماليه":"so","صوماليون":"so","صوماليين":"so","صوماليات":"so","somalia":"so","somali":"so",
    "somalian":"so","som":"so","somalie":"so","somalien":"so","somalienne":"so","جيبوتي":"dj","جيبوتيه":"dj","جيبوتيون":"dj","جيبوتيين":"dj","djibouti":"dj",
    "djiboutian":"dj","dji":"dj","djiboutien":"dj","djiboutienne":"dj","جزر القمر":"km","قمري":"km","قمريه":"km","القمر":"km","comoros":"km","comorian":"km",
    "com":"km","comores":"km","comorien":"km","اريتريا":"er","اريتري":"er","اريتريه":"er","اريتريون":"er","اريتريين":"er","ارتريا":"er","ارتري":"er",
    "ارتريه":"er","ارتريون":"er","ارتريين":"er","ارتر":"er","اريتر":"er","ارتيريا":"er","ارتيري":"er","اريتيريا":"er","اريتيري":"er","eritrea":"er",
    "eritrean":"er","eri":"er","erythree":"er","erythreen":"er","erythreenne":"er","اثيوبيا":"et","اثيوبي":"et","اثيوبيه":"et","اثيوبيون":"et","اثيوبيين":"et",
    "اثوبيا":"et","اثوبي":"et","حبشي":"et","حبشيه":"et","احباش":"et","الحبشه":"et","حبشه":"et","ethiopia":"et","ethiopian":"et","eth":"et",
    "ethiopie":"et","ethiopien":"et","ethiopienne":"et","تشاد":"td","تشادي":"td","تشاديه":"td","تشاديون":"td","تشاديين":"td","chad":"td","chadian":"td",
    "tcd":"td","tchad":"td","tchadien":"td","tchadienne":"td","نيجيريا":"ng","نيجريا":"ng","نيجيري":"ng","نيجيريه":"ng","نيجيريون":"ng","نيجيريين":"ng",
    "نيجير":"ng","nigeria":"ng","nigerian":"ng","nga":"ng","nigerianne":"ng","النيجر":"ne","نيجر":"ne","نيجري":"ne","نيجريه":"ne","نيجريون":"ne",
    "نيجريين":"ne","niger":"ne","ner":"ne","nigerien":"ne","nigerienne":"ne","مالي":"ml","ماليه":"ml","ماليون":"ml","ماليين":"ml","mali":"ml",
    "malian":"ml","mli":"ml","malien":"ml","malienne":"ml","السنغال":"sn","سنغال":"sn","سنغالي":"sn","سنغاليه":"sn","سنغاليون":"sn","سنغاليين":"sn",
    "سنقال":"sn","سنقالي":"sn","senegal":"sn","senegalese":"sn","sen":"sn","senegalais":"sn","senegalaise":"sn","غينيا بيساو":"gw","guinea bissau":"gw","gnb":"gw",
    "غينيا الاستواييه":"gq","equatorial guinea":"gq","gnq":"gq","غينيا":"gn","غيني":"gn","غينيه":"gn","غينيون":"gn","غينيين":"gn","guinea":"gn","guinean":"gn",
    "gin":"gn","guinee":"gn","guineen":"gn","guineenne":"gn","غانا":"gh","غاني":"gh","غانيه":"gh","غانيون":"gh","غانيين":"gh","ghana":"gh",
    "ghanaian":"gh","gha":"gh","ghaneen":"gh","ghaneenne":"gh","كينيا":"ke","كيني":"ke","كينيه":"ke","كينيون":"ke","كينيين":"ke","kenya":"ke",
    "kenyan":"ke","ken":"ke","kenyanne":"ke","اوغندا":"ug","اوغندي":"ug","اوغنديه":"ug","اوغنديون":"ug","اوغنديين":"ug","يوغندا":"ug","يوغندي":"ug",
    "uganda":"ug","ugandan":"ug","uga":"ug","ouganda":"ug","ougandais":"ug","تنزانيا":"tz","تنزاني":"tz","تنزانيه":"tz","تنزانيون":"tz","تنزانيين":"tz",
    "زنجباري":"tz","زنجبار":"tz","tanzania":"tz","tanzanian":"tz","tza":"tz","tanzanie":"tz","tanzanien":"tz","الكاميرون":"cm","كاميرون":"cm","كاميروني":"cm",
    "كاميرونيه":"cm","كاميرونيون":"cm","كاميرونيين":"cm","كمرون":"cm","كمروني":"cm","cameroon":"cm","cameroonian":"cm","cmr":"cm","cameroun":"cm","camerounais":"cm",
    "camerounaise":"cm","جنوب افريقيا":"za","جنوب افريقي":"za","جنوب افريقيه":"za","south africa":"za","south african":"za","zaf":"za","afrique du sud":"za","بنين":"bj","بنيني":"bj",
    "بنينيه":"bj","benin":"bj","beninese":"bj","ben":"bj","beninois":"bj","توغو":"tg","توغولي":"tg","توغوليه":"tg","توجو":"tg","توجولي":"tg",
    "togo":"tg","togolese":"tg","tgo":"tg","togolais":"tg","ساحل العاج":"ci","كوت ديفوار":"ci","ايفواري":"ci","ايفواريه":"ci","عاجي":"ci","ivory coast":"ci",
    "cote d ivoire":"ci","civ":"ci","ivoirien":"ci","ivoirienne":"ci","بوركينا فاسو":"bf","بوركينابي":"bf","بوركيني":"bf","بوركينا":"bf","burkina faso":"bf","burkinabe":"bf",
    "bfa":"bf","غامبيا":"gm","غامبي":"gm","غامبيه":"gm","جامبيا":"gm","جامبي":"gm","gambia":"gm","gambian":"gm","gmb":"gm","gambie":"gm",
    "سيراليون":"sl","سيراليوني":"sl","سيراليونيه":"sl","sierra leone":"sl","sierra leonean":"sl","sle":"sl","ليبيريا":"lr","ليبيري":"lr","ليبيريه":"lr","liberia":"lr",
    "liberian":"lr","lbr":"lr","رواندا":"rw","رواندي":"rw","روانديه":"rw","rwanda":"rw","rwandan":"rw","rwa":"rw","rwandais":"rw","بوروندي":"bi",
    "بورونديه":"bi","burundi":"bi","burundian":"bi","bdi":"bi","ملاوي":"mw","مالاوي":"mw","مالاويي":"mw","malawi":"mw","malawian":"mw","mwi":"mw",
    "زامبيا":"zm","زامبي":"zm","zambia":"zm","zambian":"zm","zmb":"zm","زيمبابوي":"zw","زيمبابويي":"zw","زمبابوي":"zw","zimbabwe":"zw","zimbabwean":"zw",
    "zwe":"zw","موزمبيق":"mz","موزمبيقي":"mz","موزامبيق":"mz","mozambique":"mz","mozambican":"mz","moz":"mz","مدغشقر":"mg","مدغشقري":"mg","ملغاشي":"mg",
    "madagascar":"mg","malagasy":"mg","mdg":"mg","موريشيوس":"mu","موريشي":"mu","موريشيوسي":"mu","mauritius":"mu","mauritian":"mu","mus":"mu","maurice":"mu",
    "الغابون":"ga","غابون":"ga","غابوني":"ga","جابون":"ga","gabon":"ga","gabonese":"ga","gab":"ga","gabonais":"ga","الكونغو الديمقراطيه":"cd",
    "dr congo":"cd","drc":"cd","cod":"cd","الكونغو":"cg","كونغو":"cg","كونغولي":"cg","كنغولي":"cg","congo":"cg","congolese":"cg","cog":"cg",
    "congolais":"cg","افريقيا الوسطي":"cf","وسط افريقيا":"cf","central african":"cf","caf":"cf","centrafrique":"cf","انغولا":"ao","انغولي":"ao","انجولا":"ao","angola":"ao",
    "angolan":"ao","ago":"ao","بوتسوانا":"bw","botswana":"bw","bwa":"bw","ناميبيا":"na","namibia":"na","nam":"na","الراس الاخضر":"cv","cape verde":"cv",
    "cabo verde":"cv","سيشل":"sc","seychelles":"sc","افغانستان":"af","افغانستاني":"af","افغان":"af","افغاني":"af","افغانيه":"af","افغانيون":"af","افغانيين":"af",
    "افغانيات":"af","افقان":"af","افقاني":"af","افقانستان":"af","بشتون":"af","افغنستان":"af","افغني":"af","afghanistan":"af","afghan":"af","afghani":"af",
    "afghanistani":"af","afg":"af","afgane":"af","afganistan":"af","afgan":"af","باكستان":"pk","باكستاني":"pk","باكستانيه":"pk","باكستانيون":"pk","باكستانيين":"pk",
    "باكستانيات":"pk","بكستان":"pk","بكستاني":"pk","باكيستان":"pk","باكيستاني":"pk","pakistan":"pk","pakistani":"pk","pak":"pk","pakistanais":"pk","pakistanaise":"pk",
    "الهند":"in","هند":"in","هندي":"in","هنديه":"in","هنود":"in","هنديون":"in","هنديين":"in","هنديات":"in","بهارت":"in","بهارتي":"in",
    "هندوستان":"in","هندوستاني":"in","india":"in","indian":"in","ind":"in","inde":"in","indien":"in","indienne":"in","bharat":"in","hindustan":"in",
    "بنغلاديش":"bd","بنغلاديشي":"bd","بنغلاديشيه":"bd","بنغلادش":"bd","بنغلادشي":"bd","بنجلاديش":"bd","بنجلاديشي":"bd","بنجلادش":"bd","بنجلادشي":"bd","بنغال":"bd",
    "بنغالي":"bd","بنغاليه":"bd","بنغاليون":"bd","بنغاليين":"bd","بنجالي":"bd","بنجاليه":"bd","بنقالي":"bd","بنقلاديش":"bd","بنقلادش":"bd","بنكله ديش":"bd",
    "بنكلاديش":"bd","بنكلادش":"bd","بنكالي":"bd","bangladesh":"bd","bangladeshi":"bd","bgd":"bd","bengali":"bd","bangla":"bd","bangladais":"bd","اندونيسيا":"id",
    "اندونيسي":"id","اندونيسيه":"id","اندونيسيون":"id","اندونيسيين":"id","اندونيسيات":"id","اندونسيا":"id","اندونسي":"id","اندونسيه":"id","اندنيسيا":"id","اندنيسي":"id",
    "اندونيس":"id","جاوي":"id","indonesia":"id","indonesian":"id","idn":"id","indonesie":"id","indonesien":"id","indonesienne":"id","wni":"id","indo":"id",
    "ماليزيا":"my","ماليزي":"my","ماليزيه":"my","ماليزيون":"my","ماليزيين":"my","مليزيا":"my","مليزي":"my","ملايوي":"my","malaysia":"my","malaysian":"my",
    "mys":"my","malay":"my","malaisie":"my","malaisien":"my","malaisienne":"my","بروناي":"bn","بروناوي":"bn","بروناويه":"bn","بروني":"bn","brunei":"bn",
    "bruneian":"bn","brn":"bn","سنغافوره":"sg","سنغافوري":"sg","سنغافوريه":"sg","سنغافورا":"sg","singapore":"sg","singaporean":"sg","sgp":"sg","singapura":"sg",
    "singapour":"sg","تايلاند":"th","تايلاندي":"th","تايلانديه":"th","تايلند":"th","تايلندي":"th","تايلنديه":"th","تيلاند":"th","تيلاندي":"th","تيلانديه":"th","تيلند":"th","تيلندي":"th","تيلنديه":"th","تيلنديون":"th","تيلنديين":"th","طايلاند":"th","طايلاندي":"th","طايلند":"th","طايلندي":"th","ثايلند":"th","ثايلندي":"th","فطاني":"th","فطانيه":"th","باتاني":"th","سومال":"so","سومالي":"so","سوماليه":"so","سرلنكا":"lk","سرلنكي":"lk","سريلنكا":"lk","سريلنكي":"lk","فلستين":"ps","فلستيني":"ps","اغندا":"ug","اغندي":"ug","نجيريا":"ng","نجيري":"ng","بورماوي":"mm","كمبديا":"kh","كمبدي":"kh",
    "thailand":"th","thai":"th","tha":"th","thailande":"th","الفلبين":"ph","فلبين":"ph","فلبيني":"ph","فلبينيه":"ph","فلبينيون":"ph","فلبينيين":"ph",
    "فلبييني":"ph","فيلبيني":"ph","فلبني":"ph","philippines":"ph","filipino":"ph","philippine":"ph","phl":"ph","philippin":"ph","سريلانكا":"lk","سيريلانكا":"lk",
    "سيرلانكا":"lk","سريلانكي":"lk","سيريلانكي":"lk","سيرلانكي":"lk","سريلانكيه":"lk","سيلاني":"lk","سيلان":"lk","sri lanka":"lk","sri lankan":"lk","lka":"lk",
    "ceylon":"lk","المالديف":"mv","مالديف":"mv","مالديفي":"mv","مالديفيه":"mv","maldives":"mv","maldivian":"mv","mdv":"mv","ميانمار":"mm","ميانماري":"mm",
    "بورما":"mm","بورمي":"mm","بورميه":"mm","برماوي":"mm","برماويه":"mm","برما":"mm","روهينغا":"mm","روهينغي":"mm","روهنجي":"mm","روهنجيا":"mm",
    "اراكاني":"mm","myanmar":"mm","burma":"mm","burmese":"mm","mmr":"mm","rohingya":"mm","birmanie":"mm","نيبال":"np","نيبالي":"np","نيباليه":"np",
    "nepal":"np","nepali":"np","nepalese":"np","npl":"np","تركيا":"tr","تركي":"tr","تركيه":"tr","اتراك":"tr","ترك":"tr","تركيون":"tr",
    "تركيين":"tr","تركيات":"tr","turkey":"tr","turkiye":"tr","turkish":"tr","tur":"tr","turquie":"tr","turc":"tr","turque":"tr","turki":"tr",
    "turk":"tr","ايران":"ir","ايراني":"ir","ايرانيه":"ir","ايرانيون":"ir","ايرانيين":"ir","فارسي":"ir","فارسيه":"ir","فرس":"ir","iran":"ir",
    "iranian":"ir","irn":"ir","iranien":"ir","iranienne":"ir","persian":"ir","اوزبكستان":"uz","اوزبك":"uz","اوزبكي":"uz","اوزبكيه":"uz","ازبكستان":"uz",
    "ازبك":"uz","ازبكي":"uz","ازبكيه":"uz","بخاري":"uz","سمرقندي":"uz","uzbekistan":"uz","uzbek":"uz","uzb":"uz","ouzbekistan":"uz","ouzbek":"uz",
    "كازاخستان":"kz","كازاخستاني":"kz","كازاخ":"kz","كازاخي":"kz","كازاخيه":"kz","قازاخستان":"kz","قازاخ":"kz","قازاخي":"kz","kazakhstan":"kz","kazakh":"kz",
    "kaz":"kz","kazakhstani":"kz","قيرغيزستان":"kg","قيرغيز":"kg","قيرغيزي":"kg","قيرغيزيه":"kg","قرغيزستان":"kg","قرغيز":"kg","قرغيزي":"kg","كرغيزستان":"kg",
    "كرغيز":"kg","كرغيزي":"kg","kyrgyzstan":"kg","kyrgyz":"kg","kgz":"kg","kirghizistan":"kg","طاجيكستان":"tj","طاجيك":"tj","طاجيكي":"tj","طاجيكيه":"tj",
    "طاجكستان":"tj","طاجكي":"tj","تاجيكستان":"tj","تاجيك":"tj","تاجيكي":"tj","تاجكستان":"tj","tajikistan":"tj","tajik":"tj","tjk":"tj","tadjikistan":"tj",
    "تركمانستان":"tm","تركمان":"tm","تركماني":"tm","تركمانيه":"tm","turkmenistan":"tm","turkmen":"tm","tkm":"tm","اذربيجان":"az","اذربيجاني":"az","اذربيجانيه":"az",
    "اذري":"az","اذريه":"az","azerbaijan":"az","azerbaijani":"az","azeri":"az","aze":"az","azerbaidjan":"az","الصين":"cn","صين":"cn","صيني":"cn",
    "صينيه":"cn","صينيون":"cn","صينيين":"cn","china":"cn","chinese":"cn","chn":"cn","chine":"cn","chinois":"cn","chinoise":"cn","اليابان":"jp",
    "يابان":"jp","ياباني":"jp","يابانيه":"jp","japan":"jp","japanese":"jp","jpn":"jp","japon":"jp","japonais":"jp","كوريا الجنوبيه":"kr","كوريا":"kr",
    "كوري":"kr","كوريه":"kr","korea":"kr","korean":"kr","kor":"kr","coree":"kr","coreen":"kr","فيتنام":"vn","فيتنامي":"vn","vietnam":"vn",
    "vietnamese":"vn","vnm":"vn","كمبوديا":"kh","كمبودي":"kh","cambodia":"kh","cambodian":"kh","khm":"kh","منغوليا":"mn","منغولي":"mn","mongolia":"mn",
    "mongolian":"mn","mng":"mn","تايوان":"tw","تايواني":"tw","taiwan":"tw","taiwanese":"tw","twn":"tw","جورجيا":"ge","جورجي":"ge","georgia":"ge",
    "georgian":"ge","geo":"ge","ارمينيا":"am","ارمني":"am","armenia":"am","armenian":"am","arm":"am","روسيا":"ru","روسي":"ru","روسيه":"ru",
    "روس":"ru","شيشاني":"ru","شيشان":"ru","الشيشان":"ru","داغستان":"ru","داغستاني":"ru","تتاري":"ru","تتارستان":"ru","انغوشي":"ru","russia":"ru",
    "russian":"ru","rus":"ru","russie":"ru","russe":"ru","chechen":"ru","dagestan":"ru","البوسنه":"ba","بوسنه":"ba","بوسني":"ba","بوسنيه":"ba",
    "البوسنه والهرسك":"ba","بشناقي":"ba","بوشناقي":"ba","bosnia":"ba","bosnian":"ba","bih":"ba","bosnie":"ba","bosniaque":"ba","bosna":"ba","البانيا":"al",
    "الباني":"al","البانيه":"al","البان":"al","albania":"al","albanian":"al","alb":"al","albanie":"al","albanais":"al","shqiperia":"al","كوسوفو":"xk",
    "كوسوفي":"xk","كوسوفيه":"xk","كوسوفا":"xk","kosovo":"xk","kosovar":"xk","kosovan":"xk","امريكا":"us","امريكي":"us","امريكيه":"us","امريكيون":"us",
    "امريكيين":"us","اميركا":"us","اميركي":"us","اميركيه":"us","الولايات المتحده":"us","usa":"us","america":"us","american":"us","united states":"us","united states of america":"us",
    "etats unis":"us","americain":"us","americaine":"us","amerika":"us","بريطانيا":"gb","بريطاني":"gb","بريطانيه":"gb","بريطانيون":"gb","برطاني":"gb","برطانيا":"gb",
    "انجليزي":"gb","انجليزيه":"gb","انكليزي":"gb","انكلترا":"gb","انجلترا":"gb","المملكه المتحده":"gb","اسكتلندي":"gb","اسكتلندا":"gb","uk":"gb","gbr":"gb",
    "britain":"gb","british":"gb","united kingdom":"gb","england":"gb","english":"gb","scotland":"gb","scottish":"gb","royaume uni":"gb","britannique":"gb","anglais":"gb",
    "inggris":"gb","فرنسا":"fr","فرنسي":"fr","فرنسيه":"fr","فرنسيون":"fr","فرنسيين":"fr","france":"fr","french":"fr","fra":"fr","francais":"fr",
    "francaise":"fr","prancis":"fr","المانيا":"de","الماني":"de","المانيه":"de","المان":"de","germany":"de","german":"de","deu":"de","ger":"de",
    "allemagne":"de","allemand":"de","allemande":"de","deutschland":"de","deutsch":"de","jerman":"de","كندا":"ca","كندي":"ca","كنديه":"ca","كنديون":"ca",
    "كنديين":"ca","canada":"ca","canadian":"ca","can":"ca","canadien":"ca","canadienne":"ca","استراليا":"au","استرالي":"au","استراليه":"au","استراليون":"au",
    "australia":"au","australian":"au","aus":"au","australie":"au","australien":"au","نيوزيلندا":"nz","نيوزيلندي":"nz","نيوزلندا":"nz","نيوزلندي":"nz","new zealand":"nz",
    "new zealander":"nz","nzl":"nz","nouvelle zelande":"nz","اسبانيا":"es","اسباني":"es","اسبانيه":"es","اسبان":"es","اندلسي":"es","spain":"es","spanish":"es",
    "esp":"es","espagne":"es","espagnol":"es","espagnole":"es","ايطاليا":"it","ايطالي":"it","ايطاليه":"it","ايطاليون":"it","italy":"it","italian":"it",
    "ita":"it","italie":"it","italien":"it","italienne":"it","هولندا":"nl","هولندي":"nl","هولنديه":"nl","netherlands":"nl","dutch":"nl","holland":"nl",
    "nld":"nl","pays bas":"nl","neerlandais":"nl","belanda":"nl","بلجيكا":"be","بلجيكي":"be","بلجيكيه":"be","belgium":"be","belgian":"be","bel":"be",
    "belgique":"be","belge":"be","السويد":"se","سويد":"se","سويدي":"se","سويديه":"se","sweden":"se","swedish":"se","swe":"se","suede":"se",
    "suedois":"se","النرويج":"no","نرويج":"no","نرويجي":"no","نرويجيه":"no","norway":"no","norwegian":"no","nor":"no","norvege":"no","norvegien":"no",
    "سويسرا":"ch","سويسري":"ch","سويسريه":"ch","switzerland":"ch","swiss":"ch","che":"ch","suisse":"ch","النمسا":"at","نمسا":"at","نمساوي":"at",
    "نمساويه":"at","austria":"at","austrian":"at","aut":"at","autriche":"at","autrichien":"at","الدنمارك":"dk","دنمارك":"dk","دنماركي":"dk","دنماركيه":"dk",
    "الدانمارك":"dk","دانماركي":"dk","denmark":"dk","danish":"dk","dnk":"dk","danemark":"dk","danois":"dk","فنلندا":"fi","فنلندي":"fi","فنلنديه":"fi",
    "finland":"fi","finnish":"fi","fin":"fi","finlande":"fi","finlandais":"fi","ايرلندا":"ie","ايرلندي":"ie","ايرلنديه":"ie","ireland":"ie","irish":"ie",
    "irl":"ie","irlande":"ie","irlandais":"ie","البرتغال":"pt","برتغال":"pt","برتغالي":"pt","برتغاليه":"pt","portugal":"pt","portuguese":"pt","prt":"pt",
    "portugais":"pt","بولندا":"pl","بولندي":"pl","بولنديه":"pl","poland":"pl","polish":"pl","pol":"pl","pologne":"pl","polonais":"pl","اليونان":"gr",
    "يونان":"gr","يوناني":"gr","يونانيه":"gr","greece":"gr","greek":"gr","grc":"gr","grece":"gr","grec":"gr","اوكرانيا":"ua","اوكراني":"ua",
    "اوكرانيه":"ua","ukraine":"ua","ukrainian":"ua","ukr":"ua","ukrainien":"ua","رومانيا":"ro","روماني":"ro","romania":"ro","romanian":"ro","rou":"ro",
    "بلغاريا":"bg","بلغاري":"bg","bulgaria":"bg","bulgarian":"bg","bgr":"bg","المجر":"hu","مجري":"hu","هنغاريا":"hu","هنغاري":"hu","hungary":"hu",
    "hungarian":"hu","hun":"hu","التشيك":"cz","تشيكي":"cz","czech":"cz","czechia":"cz","cze":"cz","كرواتيا":"hr","كرواتي":"hr","croatia":"hr",
    "croatian":"hr","hrv":"hr","صربيا":"rs","صربي":"rs","سنجقي":"rs","serbia":"rs","serbian":"rs","srb":"rs","مقدونيا":"mk","مقدوني":"mk",
    "macedonia":"mk","macedonian":"mk","mkd":"mk","الجبل الاسود":"me","مونتينيغرو":"me","montenegro":"me","mne":"me","سلوفينيا":"si","سلوفيني":"si","slovenia":"si",
    "svn":"si","سلوفاكيا":"sk","سلوفاكي":"sk","slovakia":"sk","svk":"sk","قبرص":"cy","قبرصي":"cy","cyprus":"cy","cypriot":"cy","cyp":"cy",
    "مالطا":"mt","مالطي":"mt","malta":"mt","maltese":"mt","mlt":"mt","بيلاروسيا":"by","بيلاروسي":"by","belarus":"by","blr":"by","البرازيل":"br",
    "برازيل":"br","برازيلي":"br","برازيليه":"br","brazil":"br","brazilian":"br","bra":"br","bresil":"br","bresilien":"br","الارجنتين":"ar","ارجنتين":"ar",
    "ارجنتيني":"ar","ارجنتينيه":"ar","argentina":"ar","argentine":"ar","argentinian":"ar","arg":"ar","المكسيك":"mx","مكسيك":"mx","مكسيكي":"mx","مكسيكيه":"mx",
    "mexico":"mx","mexican":"mx","mex":"mx","mexique":"mx","mexicain":"mx","كولومبيا":"co","كولومبي":"co","colombia":"co","colombian":"co","col":"co",
    "تشيلي":"cl","تشيليي":"cl","chile":"cl","chilean":"cl","chl":"cl","بيرو":"pe","بيروفي":"pe","peru":"pe","peruvian":"pe","per":"pe",
    "فنزويلا":"ve","فنزويلي":"ve","venezuela":"ve","venezuelan":"ve","ven":"ve","الاكوادور":"ec","اكوادوري":"ec","ecuador":"ec","ecu":"ec","ترينيداد":"tt",
    "trinidad":"tt","tto":"tt","جامايكا":"jm","جامايكي":"jm","jamaica":"jm","jam":"jm","فيجي":"fj","fiji":"fj","fijian":"fj","fji":"fj",
    "ኤርትራ":"er","ኤርትራዊ":"er","ኤርትራዊት":"er","ኤርትራውያን":"er","ኤርትሪያ":"er","ኢትዮጵያ":"et","ኢትዮጵያዊ":"et","ኢትዮጵያዊት":"et","ሱዳን":"sd","ሱዳናዊ":"sd","ሱዳናዊት":"sd",
    "ደቡብ ሱዳን":"ss","ስዑዲ ዓረብ":"sa","ስዑድያ":"sa","ሳውዲ ዓረብ":"sa","ሳዑዲ አረቢያ":"sa","የመን":"ye","የመናዊ":"ye","ግብጺ":"eg","ግብጽ":"eg","ግብጻዊ":"eg",
    "ሶማልያ":"so","ሶማል":"so","ሶማላዊ":"so","ጅቡቲ":"dj","ኬንያ":"ke","ኡጋንዳ":"ug","ታንዛንያ":"tz","ናይጀርያ":"ng","ጋና":"gh","ሴኔጋል":"sn","ማሊ":"ml","ቻድ":"td",
    "ፍልስጤም":"ps","ሶርያ":"sy","ዮርዳኖስ":"jo","ሊባኖስ":"lb","ዒራቕ":"iq","ኢራቅ":"iq","ኩዌት":"kw","ቐጠር":"qa","ቃጣር":"qa","ባሕሬን":"bh","ዑማን":"om","ኢማራት":"ae",
    "ሊብያ":"ly","ቱኒዝያ":"tn","ኣልጀርያ":"dz","ሞሮኮ":"ma","ሞሪታንያ":"mr","ኣሜሪካ":"us","አሜሪካ":"us","ብሪጣንያ":"gb","ጀርመን":"de","ፈረንሳ":"fr","ካናዳ":"ca",
    "ኣውስትራልያ":"au","ቱርኪ":"tr","ቱርክ":"tr","ህንዲ":"in","ህንድ":"in","ፓኪስታን":"pk","ባንግላደሽ":"bd","ኢንዶነዥያ":"id","ማሌዥያ":"my","ኣፍጋኒስታን":"af","ኢራን":"ir",
    "ሩስያ":"ru","ቻይና":"cn","ጃፓን":"jp","ብራዚል":"br","ስጳኛ":"es","ኢጣልያ":"it","ሆላንድ":"nl","ስዊድን":"se","ኖርወይ":"no","ስዊዘርላንድ":"ch"
  };

  const PREFIX_MAP = {
    "سعود":"sa","مصري":"eg","يمني":"ye","يمان":"ye","سوري":"sy","اردن":"jo","فلسطين":"ps","لبنان":"lb","عراق":"iq","كويت":"kw","امارات":"ae","امرات":"ae",
    "قطري":"qa","بحرين":"bh","عمان":"om","سودان":"sd","ليبي":"ly","تونس":"tn","جزاير":"dz","دزاير":"dz","دزير":"dz","مغرب":"ma","مغارب":"ma","موريتان":"mr",
    "مورتان":"mr","شنقيط":"mr","صومال":"so","جيبوت":"dj","اريتر":"er","ارتر":"er","ارتير":"er","اريتير":"er","اثيوب":"et","اثوب":"et","تشاد":"td","نيجير":"ng",
    "نيجر":"ne","سنغال":"sn","سنقال":"sn","غيني":"gn","كيني":"ke","اوغند":"ug","يوغند":"ug","تنزان":"tz","كاميرون":"cm","كمرون":"cm","بنين":"bj","توغول":"tg",
    "ايفوار":"ci","بوركين":"bf","غامبي":"gm","جامبي":"gm","سيراليون":"sl","ليبير":"lr","رواند":"rw","بوروند":"bi","ملاو":"mw","مالاو":"mw","زامب":"zm","زيمباب":"zw",
    "زمباب":"zw","موزمبيق":"mz","موزامبيق":"mz","مدغشقر":"mg","موريشي":"mu","غابون":"ga","كونغول":"cg","انغول":"ao","افغان":"af","افقان":"af","افغن":"af","باكستان":"pk",
    "باكيستان":"pk","بكستان":"pk","بنغلاد":"bd","بنجلاد":"bd","بنقلاد":"bd","بنكلاد":"bd","بنغال":"bd","بنجال":"bd","بنقال":"bd","بنكال":"bd","اندونيس":"id","اندونس":"id",
    "اندنيس":"id","ماليز":"my","مليز":"my","برونا":"bn","سنغافور":"sg","تايلاند":"th","تايلند":"th","تيلاند":"th","تيلند":"th","طايلاند":"th","طايلند":"th","ثايلند":"th","فطان":"th","سومال":"so","سرلنك":"lk","سريلنك":"lk","فلستين":"ps","فلبين":"ph","فلبيين":"ph","فيلبين":"ph","فلبن":"ph",
    "سريلانك":"lk","سيريلانك":"lk","سيرلانك":"lk","مالديف":"mv","ميانمار":"mm","بورم":"mm","برماو":"mm","روهينغ":"mm","روهنج":"mm","نيبال":"np","تركمان":"tm","تركي":"tr",
    "ايران":"ir","اوزبك":"uz","ازبك":"uz","كازاخ":"kz","قازاخ":"kz","قيرغيز":"kg","قرغيز":"kg","كرغيز":"kg","طاجيك":"tj","طاجك":"tj","تاجيك":"tj","تاجك":"tj",
    "اذربيج":"az","اذري":"az","صيني":"cn","يابان":"jp","كوري":"kr","فيتنام":"vn","كمبود":"kh","منغول":"mn","روسي":"ru","شيشان":"ru","داغستان":"ru","بوسن":"ba",
    "بشناق":"ba","البان":"al","كوسوف":"xk","امريك":"us","اميرك":"us","بريطان":"gb","برطان":"gb","انجليز":"gb","انكليز":"gb","اسكتلند":"gb","فرنس":"fr","المان":"de",
    "كندي":"ca","استرال":"au","نيوزيلند":"nz","نيوزلند":"nz","اسبان":"es","ايطال":"it","هولند":"nl","بلجيك":"be","سويد":"se","نرويج":"no","سويسر":"ch","نمسا":"at",
    "دنمارك":"dk","دانمارك":"dk","فنلند":"fi","ايرلند":"ie","برتغال":"pt","بولند":"pl","يونان":"gr","اوكران":"ua","رومان":"ro","بلغار":"bg","هنغار":"hu","تشيك":"cz",
    "كروات":"hr","صربي":"rs","مقدون":"mk","قبرص":"cy","برازيل":"br","ارجنتين":"ar","مكسيك":"mx","كولومب":"co","فنزويل":"ve","saudi":"sa","saoudi":"sa","egypt":"eg",
    "yemen":"ye","yaman":"ye","syri":"sy","suriye":"sy","jordan":"jo","yordan":"jo","palestin":"ps","filistin":"ps","leban":"lb","liban":"lb","iraq":"iq","irak":"iq",
    "kuwait":"kw","koweit":"kw","emirat":"ae","qatar":"qa","bahrain":"bh","bahrein":"bh","oman":"om","sudan":"sd","soudan":"sd","liby":"ly","tunis":"tn","alger":"dz",
    "aljazair":"dz","morocc":"ma","maroc":"ma","mauritan":"mr","somal":"so","djibout":"dj","comor":"km","eritr":"er","erythr":"er","ethiop":"et","chadi":"td","tchad":"td",
    "nigeri":"ng","senegal":"sn","guine":"gn","ghan":"gh","keny":"ke","ugand":"ug","ougand":"ug","tanzan":"tz","cameroon":"cm","cameroun":"cm","benin":"bj","togol":"tg",
    "ivoir":"ci","burkin":"bf","gambi":"gm","sierra":"sl","liberi":"lr","rwand":"rw","burund":"bi","malaw":"mw","zambi":"zm","zimbab":"zw","mozamb":"mz","madagasc":"mg",
    "mauriti":"mu","gabon":"ga","congol":"cg","angol":"ao","afghan":"af","afgan":"af","pakist":"pk","indones":"id","india":"in","banglad":"bd","bengal":"bd","malays":"my",
    "malais":"my","brunei":"bn","singap":"sg","thail":"th","philipp":"ph","filipin":"ph","srilank":"lk","maldiv":"mv","myanm":"mm","burm":"mm","rohing":"mm","nepal":"np",
    "turkmen":"tm","turk":"tr","turqu":"tr","irani":"ir","uzbek":"uz","ouzbek":"uz","kazak":"kz","kyrgyz":"kg","kirghiz":"kg","tajik":"tj","tadjik":"tj","azerb":"az",
    "azeri":"az","chin":"cn","japan":"jp","japon":"jp","kore":"kr","coree":"kr","vietnam":"vn","cambod":"kh","mongol":"mn","taiwan":"tw","russi":"ru","chech":"ru",
    "dagest":"ru","bosni":"ba","alban":"al","kosov":"xk","americ":"us","brit":"gb","engl":"gb","fren":"fr","franc":"fr","germ":"de","allem":"de","deutsch":"de",
    "canad":"ca","austral":"au","zealand":"nz","spani":"es","espag":"es","ital":"it","dutch":"nl","netherl":"nl","hollan":"nl","belg":"be","swed":"se","sued":"se",
    "norw":"no","norveg":"no","swiss":"ch","suiss":"ch","switzer":"ch","austri":"at","autrich":"at","danish":"dk","denmark":"dk","danemark":"dk","finl":"fi","irel":"ie",
    "irish":"ie","irland":"ie","portug":"pt","pola":"pl","poli":"pl","pologn":"pl","greec":"gr","greek":"gr","ukrain":"ua","roman":"ro","bulgar":"bg","hungar":"hu",
    "czech":"cz","croat":"hr","serb":"rs","macedon":"mk","cypri":"cy","brazil":"br","bresil":"br","argentin":"ar","mexic":"mx","colomb":"co","venezuel":"ve",
    "ኤርትራ":"er","ኤርትር":"er","ኢትዮጵ":"et","ሱዳን":"sd","ስዑዲ":"sa","ሳዑዲ":"sa","ሶማል":"so","ጅቡቲ":"dj","ግብጽ":"eg","ግብጻ":"eg","የመን":"ye"
  };

  function normalizeNat(raw) {
    return String(raw || "")
      .trim()
      .toLowerCase()
      .normalize("NFKD")
      .replace(/[\u0300-\u036f\u064B-\u065F\u0670\u0640]/g, "")
      .replace(/[أإآٱ]/g, "ا")
      .replace(/[ىیئۓے]/g, "ي")
      .replace(/[کگ]/g, "ك")
      .replace(/[ةۀہھ]/g, "ه")
      .replace(/ؤ/g, "و")
      .replace(/پ/g, "ب")
      .replace(/چ/g, "ج")
      .replace(/ژ/g, "ز")
      .replace(/ڤ/g, "ف")
      .replace(/[\u0021-\u0040\u005B-\u0060\u007B-\u007E\u00A0-\u00BF\u2000-\u206F\u3000-\u303F\uFF00-\uFFEF،؛؟«»""''()\[\]{}\-_/\\.,!?;:+*=|@#%^&~`0-9٠-٩۰-۹]+/g, " ")
      .replace(/\s+/g, " ")
      .trim();
  }

  let INTL_COUNTRY_MAP = null;
  function getIntlCountryMap() {
    if (INTL_COUNTRY_MAP) return INTL_COUNTRY_MAP;
    INTL_COUNTRY_MAP = {};
    if (typeof Intl === "undefined" || typeof Intl.DisplayNames !== "function") return INTL_COUNTRY_MAP;
    const locales = [
      "ar","en","fr","ur","fa","id","ms","tr","ti","am","so","sw","ha","bn","hi","ru","de","es","pt","it",
      "zh","ja","ko","th","vi","bs","sq","uz","kk","ky","tg","az","nl","pl","uk","sv","no","da","fi","el",
      "ro","bg","hu","cs","sk","hr","sr"
    ];
    const codes = Array.from(ISO_VALID);
    for (let i = 0; i < locales.length; i++) {
      let dn;
      try { dn = new Intl.DisplayNames([locales[i]], { type: "region" }); } catch (_) { continue; }
      for (let j = 0; j < codes.length; j++) {
        const c = codes[j];
        try {
          const label = dn.of(c.toUpperCase());
          if (!label || label.toLowerCase() === c) continue;
          const nk = normalizeNat(label);
          if (nk && !INTL_COUNTRY_MAP[nk]) INTL_COUNTRY_MAP[nk] = c;
          const noAl = nk.replace(/(^|\s)ال/g, "$1").trim();
          if (noAl && !INTL_COUNTRY_MAP[noAl]) INTL_COUNTRY_MAP[noAl] = c;
        } catch (_) {}
      }
    }
    return INTL_COUNTRY_MAP;
  }

  const NORM_COUNTRY_MAP = {};
  Object.keys(COUNTRY_MAP).forEach(k => {
    const nk = normalizeNat(k);
    if (nk && !NORM_COUNTRY_MAP[nk]) NORM_COUNTRY_MAP[nk] = COUNTRY_MAP[k];
  });
  const COUNTRY_KEYS_SORTED = Object.keys(NORM_COUNTRY_MAP).sort((a, b) => b.length - a.length);

  const NORM_PREFIX_MAP = {};
  Object.keys(PREFIX_MAP).forEach(k => {
    const nk = normalizeNat(k);
    if (nk && !NORM_PREFIX_MAP[nk]) NORM_PREFIX_MAP[nk] = PREFIX_MAP[k];
  });
  const PREFIX_KEYS_SORTED = Object.keys(NORM_PREFIX_MAP).sort((a, b) => b.length - a.length);
  const FUZZY_KEYS = COUNTRY_KEYS_SORTED.filter(k => k.indexOf(" ") === -1 && k.length >= 5);

  function isEditDistanceOne(a, b) {
    const la = a.length, lb = b.length;
    if (Math.abs(la - lb) > 1) return false;
    if (la === lb) {
      let diffs = 0;
      for (let i = 0; i < la; i++) {
        if (a.charCodeAt(i) !== b.charCodeAt(i) && ++diffs > 1) return false;
      }
      return diffs === 1;
    }
    const sh = la < lb ? a : b;
    const lg = la < lb ? b : a;
    let i = 0, j = 0, skipped = false;
    while (i < sh.length && j < lg.length) {
      if (sh.charCodeAt(i) === lg.charCodeAt(j)) {
        i++; j++;
      } else if (!skipped) {
        skipped = true; j++;
      } else {
        return false;
      }
    }
    return true;
  }

  function resolveCountryCode(raw) {
    if (!raw) return null;
    const str = String(raw).trim();
    const flagMatch = str.match(/[\uD83C][\uDDE6-\uDDFF][\uD83C][\uDDE6-\uDDFF]/);
    if (flagMatch) {
      const pts = Array.from(flagMatch[0]).map(ch => String.fromCharCode(ch.codePointAt(0) - 0x1F1E6 + 97));
      const code = pts.join("");
      if (ISO_VALID.has(code)) return code;
    }

    const norm = normalizeNat(str);
    if (!norm) return null;
    if (NORM_COUNTRY_MAP[norm]) return NORM_COUNTRY_MAP[norm];
    if (norm.length === 2 && ISO_VALID.has(norm)) return norm;

    const noAl = norm.replace(/(^|\s)ال/g, "$1").trim();
    if (NORM_COUNTRY_MAP[noAl]) return NORM_COUNTRY_MAP[noAl];

    const joined = noAl.replace(/\s+/g, "");
    if (NORM_COUNTRY_MAP[joined]) return NORM_COUNTRY_MAP[joined];

    // ٠) مطابقة متعددة اللغات عبر Intl.DisplayNames لجميع دول العالم (تشمل التجرينية والأمهرية وغيرها)
    const intlMap = getIntlCountryMap();
    if (intlMap[norm]) return intlMap[norm];
    if (intlMap[noAl]) return intlMap[noAl];
    if (intlMap[joined]) return intlMap[joined];

    // ١) مطابقة عبارة أو كلمة كاملة (الأطول أولاً لمنع التداخل مثل جنوب السودان/السودان وصومالي/مالي)
    const padded = " " + norm + " ";
    const paddedNoAl = " " + noAl + " ";
    for (let i = 0; i < COUNTRY_KEYS_SORTED.length; i++) {
      const k = COUNTRY_KEYS_SORTED[i];
      if (padded.indexOf(" " + k + " ") !== -1 || paddedNoAl.indexOf(" " + k + " ") !== -1) {
        return NORM_COUNTRY_MAP[k];
      }
    }

    // ٢) مطابقة ذكية لبداية الكلمات (تغطي الجمع والتأنيث واختصارات الأسماء مثل أفغان وتيلندي وسعوديون)
    const tokens = [];
    const addTok = t => { if (t && t.length >= 4 && tokens.indexOf(t) === -1) tokens.push(t); };
    norm.split(" ").forEach(addTok);
    noAl.split(" ").forEach(addTok);
    addTok(joined);

    for (let i = 0; i < PREFIX_KEYS_SORTED.length; i++) {
      const p = PREFIX_KEYS_SORTED[i];
      for (let j = 0; j < tokens.length; j++) {
        if (tokens[j].startsWith(p)) return NORM_PREFIX_MAP[p];
      }
    }

    // ٣) تسامح تلقائي مع خطأ إملائي واحد (حذف حرف أو زيادته أو تبديله) للكلمات من ٥ أحرف فأكثر بشرط عدم التباسه بين دولتين
    for (let j = 0; j < tokens.length; j++) {
      const t = tokens[j];
      if (t.length < 5) continue;
      let foundCode = null;
      let ambiguous = false;
      for (let i = 0; i < FUZZY_KEYS.length; i++) {
        const k = FUZZY_KEYS[i];
        if (Math.abs(k.length - t.length) <= 1 && isEditDistanceOne(t, k)) {
          const code = NORM_COUNTRY_MAP[k];
          if (!foundCode) foundCode = code;
          else if (foundCode !== code) { ambiguous = true; break; }
        }
      }
      if (foundCode && !ambiguous) return foundCode;
    }

    // ٤) مطابقة جزئية داخل قاموس اللغات العالمي في حال وجود بادئة أو لاحقة (مثل ኤርትራዊ)
    const intlKeys = Object.keys(intlMap);
    for (let i = 0; i < intlKeys.length; i++) {
      const k = intlKeys[i];
      if (k.length >= 3 && (norm === k || norm.startsWith(k) || padded.indexOf(" " + k + " ") !== -1)) {
        return intlMap[k];
      }
    }

    if (window.MirasCountries && typeof window.MirasCountries.resolveCountryCode === "function") {
      return window.MirasCountries.resolveCountryCode(raw);
    }

    return null;
  }

  function codeToFlagEmoji(code) {
    if (!code || code.length !== 2) return "";
    return String.fromCodePoint(
      0x1F1E6 + (code.toUpperCase().charCodeAt(0) - 65),
      0x1F1E6 + (code.toUpperCase().charCodeAt(1) - 65)
    );
  }

  function flagHtml(nationality) {
    const code = resolveCountryCode(nationality);
    if (!code) return "";
    const emoji = codeToFlagEmoji(code);
    return `<img class="lb-flag" src="https://flagcdn.com/w40/${code}.png" srcset="https://flagcdn.com/w80/${code}.png 2x" alt="" loading="lazy" decoding="async" data-fb="${emoji}" onerror="var s=document.createElement('span');s.className='lb-flag-fb';s.textContent=this.dataset.fb;this.replaceWith(s)">`;
  }

  function medalSvg(rank) {
    const c = {
      1: { outer: "#f5b301", inner: "#ffe066", stroke: "#d99200", ribbon: "#e5a000", txt: "#8f5b00" },
      2: { outer: "#a8b5c7", inner: "#e2e8f0", stroke: "#8190a5", ribbon: "#8f9eb3", txt: "#475569" },
      3: { outer: "#cd7f32", inner: "#f4c291", stroke: "#a05a1a", ribbon: "#b56b24", txt: "#733b0c" }
    }[rank];
    if (!c) return ar(rank);
    return `<svg class="lb-medal-svg" width="28" height="31" viewBox="0 0 28 31" aria-hidden="true">
      <path fill="${c.ribbon}" d="M8.5 19.5L6 29.8l5-2.3 2.5 2.7.5-9.5z"/>
      <path fill="${c.stroke}" d="M19.5 19.5L22 29.8l-5-2.3-2.5 2.7-.5-9.5z"/>
      <circle cx="14" cy="12.5" r="11" fill="${c.outer}" stroke="${c.stroke}" stroke-width="1.2"/>
      <circle cx="14" cy="12.5" r="8.2" fill="${c.inner}"/>
      <text x="14" y="13" dy="0.35em" text-anchor="middle" fill="${c.txt}" font-family="Tajawal,Segoe UI,sans-serif" font-size="12.5" font-weight="800">${ar(rank)}</text>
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
      .lb-rank{width:32px;text-align:center;font-weight:800;font-size:.98rem;color:#475569;display:flex;align-items:center;justify-content:center;flex-shrink:0}
      .lb-medal-svg{display:block;flex-shrink:0}
      .lb-avatar{width:38px;height:38px;border-radius:50%;color:#fff;font-weight:800;font-size:1rem;display:flex;align-items:center;justify-content:center;flex-shrink:0}
      .lb-user{flex:1;min-width:0}
      .lb-uname{font-weight:700;font-size:.95rem;color:#121826;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;display:flex;align-items:center;gap:6px}
      .lb-me-tag{font-size:.7rem;font-weight:800;background:#1d56d8;color:#fff;padding:1px 7px;border-radius:99px;flex-shrink:0}
      .lb-utier{display:flex;align-items:center;gap:6px;font-size:.76rem;color:#6c7589;font-weight:600;margin-top:3px}
      .lb-flag{width:20px;height:14px;border-radius:3px;object-fit:cover;box-shadow:0 0 0 1px rgba(0,0,0,.1);flex-shrink:0;display:inline-block}
      .lb-flag-fb{font-size:14px;line-height:1;flex-shrink:0}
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
              <div class="lb-rank">${row.rank <= 3 ? medalSvg(row.rank) : ar(row.rank)}</div>
              <div class="lb-avatar" style="background:${avatarColor(row.display_name)}">${esc(firstChar(row.display_name))}</div>
              <div class="lb-user">
                <div class="lb-uname">
                  <span>${esc(row.display_name)}</span>
                  ${row.is_me ? meTagHtml : ""}
                </div>
                <div class="lb-utier">${flagHtml(row.nationality)}<span>${esc(tierName(t))}</span></div>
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

  window.MirasLeaderboard = { load, resolveCountryCode };

  window.addEventListener("miras:auth-changed", () => {
    const box = document.getElementById("leaderboardView");
    if (box && box.style.display !== "none") load(true);
  });

  window.addEventListener("miras:lang-changed", () => {
    const box = document.getElementById("leaderboardView");
    if (box && box.style.display !== "none") render();
  });
})();
