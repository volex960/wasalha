# وصلها — حالة البناء والخطوات الجاية

آخر تحديث: ١٢ ديسمبر ٢٠٢٦، ١١:٠٦ م (EET)

## شغال ومرفوع

- الموقع: https://volex960.github.io/wasalha/ (ريبو `volex960/wasalha`، GitHub Pages من فرع main).
- لوحة الطلبات والمحلات: https://volex960.github.io/wasalha/admin.html
- صفحة مقترحات اللوجو (مرجع بصري): https://volex960.github.io/wasalha/brand.html
- ٥ محلات حقيقية ببيانات من مصادر عامة (التفاصيل والمصادر في README.md).
- سلة + إتمام طلب + رقم طلب + إرسال للمحل على واتساب + تسجيل في السجل + صفحة «سجّل محلك».

## مطلوب من أحمد/الوكيل قبل الخطوة الجاية

1. **Firebase**: مفيش إعدادات مشروع في الذاكرة ولا في أي ريبو. القرار: إنشاء مشروع `wasalha` جديد على الخطة المجانية من المتصفح بحساب جوجل بتاعه (أو استخدام `mal3ab-alkora` لو الجلسة متاحة). المطلوب من المشروع: Auth (Email/Password + Google)، Firestore، Storage، FCM.
2. **بلوجر**: نقل الموقع العام لبلوجر لما جلسة جوجل تبقى متاحة. GitHub Pages بديل شغال حاليًا.
3. **Flow للوجو**: ٤–٦ أفكار توليد، سقف ١٠ كريدت، ثم إعادة بناء الفكرة المختارة كـ SVG.

## موديل البيانات المقترح على Firestore

```
stores/{storeId}      name, cat, emoji, address, phones[], whatsapp, hours{from,to}, hoursText,
                      rating, maps, menuNote, menu[{group, items[{n,d,p,v[]}]}],
                      ownerUid, status: pending|approved|rejected, vodafoneCash, createdAt
users/{uid}           role: customer|merchant|admin, storeId, name, phone
orders/{orderId}      no, storeId, uid, name, phone, address, notes, payMethod: cash|vodafone,
                      vcashRef, items[{name,variant,price,qty}], total, status:
                      new|confirmed|preparing|on_the_way|delivered|canceled, createdAt
signups/{id}          store registration requests (before approval)
```

قواعد الأمان المطلوبة: قراءة `stores` عامة للموافق عليها فقط؛ المحل يقرأ طلباته هو بس؛ الأدمن يقرأ الكل؛ الكتابة على `orders` من العميل المسجل فقط؛ منع تكرار الطلب بنفس `no` (فريد).

## إشعارات

- FCM: توكن الجهاز يتسجل بعد ما المستخدم يفعّل الإشعارات فقط.
- للمحل: طلب جديد (رقم الطلب + الإجمالي + العنوان).
- للعميل: تغيير الحالة (اتأكد / جاري التحضير / في الطريق / وصل) + إشعار محل جديد أو عرض.
- مُشغّل Apps Script مجاني يقرأ تغييرات Firestore ويبعت FCM (نفس مسار كورة).

## الدفع والنسبة

- كاش عند الاستلام (الأساسي).
- فودافون كاش: رقم المحل من لوحته + العميل يحط رقم العملية في الطلب.
- بوابة إلكترونية: stub في الكود لحد ما يبقى فيه حساب بنكي.
- نسبة المنصة: تتحسب من سجل الطلبات لكل محل وتظهر شهريًا في لوحة الأدمن.
- ممنوع أي رقم موبايل لأحمد في التطبيق أو الموقع. التواصل: https://t.me/VizoraMarketingBot

## الأندرويد

- أدوات البناء على جهاز العمل: `/tmp/sdk` (build-tools 33.0.2 + platform android-33 + JDK 17). لو الجهاز اتصفّر، أعِد تنزيل command line tools و sdkmanager.
- المطلوب: Java أصلي بدون AndroidX/Firebase InitProvider، شاشات: المحلات (بحث + تصنيفات) ← المحل والمنيو ← السلة ← إتمام ← تأكيد، والبيانات من JSON على لينك ثابت مع كاش، وبعدها Firestore.

## ملاحظات بيانات

- رقم الدمشقي منشور برقمين مختلفين (0402554054 / 0402540563) — الاتنين معروضين في صفحة المحل بدل التخمين.
- السجل الحالي على ntfy (احتفاظ ~١٢ ساعة)؛ لازم ينتقل لـFirestore/Sheets زي ما اتطلب.
