/* =====================================================================
   وصلها — ملف الإعداد الموحّد
   كل حاجة خاصة بالمدينة/العميل بتتغير من هنا وبس. مفيش أي حاجة منهم
   متكتوبة في كود الصفحات. عشان تعمل نسخة لمدينة جديدة:
   غيّر city + brand + delivery + commission + المحلات في catalog.js،
   وبعدين ابني APK جديد (شوف README-AR.md).
   ===================================================================== */
window.WASALHA_CONFIG = {

  // ---------- المدينة ----------
  city: {
    name: 'كفر الزيات',
    governorate: 'الغربية',
    country: 'EG',
    // المناطق البعيدة اللي ليها سعر مشوار مختلف (اختياري)
    far_zones: ['الدلجمون', 'شبرا النملة', 'السلخانه', 'كفر حجازي']
  },

  // ---------- الهوية ----------
  brand: {
    name: 'وصلها',
    tagline: 'توصيل طلبات كفر الزيات',
    logo: 'assets/brand/bike.png',
    icon: 'assets/brand/app-icon-96.png',
    color: '#FF6E01',        // البرتقالي الأساسي (لون اللوجو)
    color_dark: '#C2410C',   // الغامق للتباين والنصوص
    bg: '#FAF6EE'
  },

  // ---------- العملة ----------
  currency: { code: 'EGP', symbol: 'ج.م', decimals: 0 },

  // ---------- العمولة ----------
  commission_percent: 5,     // نسبة وصلها من كل طلب

  // ---------- التوصيل (سعر المشوار) ----------
  delivery: {
    default_fee: 10,         // سعر المشوار الافتراضي
    far_fee: 20,             // للمناطق البعيدة
    free_over: 0,            // 0 = مفيش توصيل مجاني
    // سعر خاص لمحل معين (اختياري): { storeId: fee }
    per_store: {}
  },

  // ---------- التواصل ----------
  contact: {
    telegram: 'https://t.me/VizoraMarketingBot',
    // ممنوع تحط رقم تليفون شخصي هنا
    support_text: 'كل استفسار من خلال تليجرام وصلها'
  },

  // ---------- لوحة الأدمن ----------
  admin: {
    // كود دخول لوحة الأدمن — غيّره قبل النشر
    code: 'wasalha-admin-2026',
    // الحساب الوحيد المسموح له يفتح لوحة الأدمن (Firebase Auth uid)
    uid: 'nwznqbn79RUPuhppvJEGKcZeWkC3'
  },

  // ---------- قنوات الطلبات (ntfy مجاني) ----------
  channels: {
    base: 'https://ntfy.sh',
    orders: 'wasalha-kz-orders-4b7d92',
    signups: 'wasalha-kz-signups-91a6c3',
    stock: 'wasalha-kz-stock-4b7d92'
  },

  // ---------- الإشعارات (FCM Web Push) ----------
  push: {
    // مفتاح الدفع (VAPID) من Firebase Console → Cloud Messaging → Web Push certificates
    vapidKey: 'BLyXHccBrCAiPqBKoSu3i8XlfUl9JlgWqrb_DFKCgN7raT8IWqY_IGg6Fil8nx-PwBUrHJpd5Aq7U4VzqSKw7y0',
    // رابط Cloudflare Worker اللي بيبعت الإشعار (فاضي = الإشعار جوه الموقع بس)
    worker: '' // رابط Cloudflare Worker (فاضي = إشعارات جوه الموقع بس)
  },

  // ---------- التطبيق ----------
  app: {
    version_url: 'version.json',
    apk_url: 'https://volex960.github.io/wasalha/assets/wasalha-1.0.1.apk',
    label: 'حمّل تطبيق وصلها ١.٠.١'
  }
};
