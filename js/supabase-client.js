// إعدادات الاتصال بـ Supabase
const SUPABASE_URL = "https://jbsizdswtefnqcvzezgg.supabase.co";
const SUPABASE_PUBLISHABLE_KEY = "sb_publishable_bL79BWmLR4E2uIELvDxHMA_OoyiWFd9";

// إنشاء العميل العام ليُستخدم في التطبيق ولوحة التحكم ومعاينة الشهادة ومراجعة أوراق الاختبار
const isAdminPage = /admin(?:\.html)?$/i.test(location.pathname);
const examParams = new URLSearchParams(location.search);
const isAdminExamView = /exam(?:\.html)?$/i.test(location.pathname) &&
  (examParams.has("cert_id") || examParams.has("review_user"));

window.sb = window.supabase.createClient(
  SUPABASE_URL,
  SUPABASE_PUBLISHABLE_KEY,
  (isAdminPage || isAdminExamView)
    ? { auth: { storageKey: "faraid_admin_auth" } }
    : {}
);
