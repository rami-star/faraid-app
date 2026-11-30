// إعدادات الاتصال بـ Supabase
const SUPABASE_URL = "https://jbsizdswtefnqcvzezgg.supabase.co";
const SUPABASE_PUBLISHABLE_KEY = "sb_publishable_bL79BWmLR4E2uIELvDxHMA_OoyiWFd9";

// إنشاء العميل العام ليُستخدم في التطبيق ولوحة التحكم
const isAdminPage = /admin(?:\.html)?$/i.test(location.pathname);

window.sb = window.supabase.createClient(
  SUPABASE_URL,
  SUPABASE_PUBLISHABLE_KEY,
  isAdminPage
    ? { auth: { storageKey: "faraid_admin_auth" } }
    : {}
);