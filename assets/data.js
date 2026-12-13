/* رابط تحميل التطبيق — المكان الوحيد اللي يتغير (APK أو لينك متجر) */
const APK_URL = 'https://volex960.github.io/wasalha/assets/wasalha-1.0.1.apk';

/* وصلها — بيانات محلات كفر الزيات
   كل رقم وكل سعر هنا من مصدر عام مذكور مع المحل.
   ممنوع إضافة صنف أو سعر مش منشور: أي محل من غير قائمة منشورة بيظهر «المنيو بيتحدث». */

const SETTINGS = window.WASALHA_CONFIG || {};

const CONFIG = {
  brand: (SETTINGS.brand && SETTINGS.brand.name) || 'وصلها',
  tagline: (SETTINGS.brand && SETTINGS.brand.tagline) || 'طلبات كفر الزيات',
  commission_percent: SETTINGS.commission_percent || 5,
  delivery: SETTINGS.delivery || { default_fee: 10, far_fee: 20, free_over: 0, per_store: {} },
  city: (SETTINGS.city && SETTINGS.city.name) || 'كفر الزيات',
  admin_code: (SETTINGS.admin && SETTINGS.admin.code) || '',
  // السجل: خدمة ntfy المجانية (بدون حساب، من غير تسجيل). نفس الموضوعين بيتقروا في admin.html
  logs: {
    base: 'https://ntfy.sh',
    orders: 'wasalha-kz-orders-4b7d92',
    signups: 'wasalha-kz-signups-91a6c3'
  },
  // رقم الإدارة (واتساب) — يتحدد لما أحمد يبعته.
  ownerWhatsApp: '',
  // تحميل التطبيق: سيب url فاضي لحد ما الـAPK يترفع، أو حط لينك المتجر هنا
  // (APKPure / Aptoide / Google Play) — نفس المكان بيتغير من غير كود.
  app: {
    url: APK_URL,
    label: 'حمّل تطبيق وصلها ١.٠.١',
    store: false,
    note: 'التطبيق لأندرويد ٥ وأحدث. لو ظهر تحذير عند التثبيت، اسمح بالتثبيت من مصادر غير معروفة.',
    soon: 'التطبيق تحت التجهيز — قريبًا'
  }
};

const CATEGORIES = [
  { id: 'all', name: 'الكل', emoji: '🧺' },
  { id: 'restaurants', name: 'مطاعم', emoji: '🍗' },
  { id: 'cafes', name: 'كافيهات', emoji: '☕' },
  { id: 'pharmacies', name: 'صيدليات', emoji: '💊' },
  { id: 'markets', name: 'سوبر ماركت', emoji: '🛒' },
  { id: 'poultry', name: 'دواجن', emoji: '🐔' },
  { id: 'butcher', name: 'جزارة', emoji: '🥩' },
  { id: 'sweets', name: 'حلويات', emoji: '🍰' },
  { id: 'produce', name: 'خضار وفاكهة', emoji: '🥬' },
  { id: 'retail', name: 'محلات تجزئة', emoji: '🛍️' }
];

/* المحلات بتيجي من assets/catalog.js — عدّل هناك ومش هنا */
const STORES = (window.WASALHA_STORES || []);
