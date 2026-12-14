# وصلها — Cloudflare Worker لإشعارات Web Push

بيرسل إشعارات Firebase Cloud Messaging (HTTP v1) للأجهزة المسجلة، والموبايل مقفول.

## النشر (مرة واحدة)
1. من Firebase Console → Project settings → Service accounts → «Generate new private key» → نزّل ملف JSON.
2. من Cloudflare → Workers & Pages → Create Worker → اسمه `wasalha-push` → الصق كود `index.js`.
3. الأسرار (Settings → Variables → Secrets):
   - `SA_EMAIL` = `client_email` من ملف الخدمة
   - `SA_PRIVATE_KEY` = `private_key` (بالمفاتيح كاملة، سطر واحد فيه `\n`)
   - `PROJECT_ID` = `wasalha-app-eg`
4. بعد النشر، حط رابط الـWorker في `assets/config.js` → `push.worker`.

## الاستخدام
```
POST https://wasalha-push.<account>.workers.dev/notify
{ "audience": "m_<merchantUid>", "title": "طلب جديد WS-XXXX", "body": "مزيج كريب · 140 ج.م", "orderId": "WS-XXXX" }
```
`audience` = نفس مفتاح سجل الإشعارات: `admin` أو `m_<uid>` أو `u_<uid>`.
