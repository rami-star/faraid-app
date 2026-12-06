// إعدادات الاتصال بـ Supabase
const SUPABASE_URL = "https://jbsizdswtefnqcvzezgg.supabase.co";
const SUPABASE_PUBLISHABLE_KEY = "sb_publishable_bL79BWmLR4E2uIELvDxHMA_OoyiWFd9";

// إنشاء العميل العام ليُستخدم في التطبيق ولوحة التحكم ومعاينة الشهادة
const isAdminPage = /admin(?:\.html)?$/i.test(location.pathname);
const isCertPreview = /exam(?:\.html)?$/i.test(location.pathname) &&
  new URLSearchParams(location.search).get("testcert") === "1";

window.sb = window.supabase.createClient(
  SUPABASE_URL,
  SUPABASE_PUBLISHABLE_KEY,
  (isAdminPage || isCertPreview)
    ? { auth: { storageKey: "faraid_admin_auth" } }
    : {}
);