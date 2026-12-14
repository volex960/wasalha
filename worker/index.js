/* وصلها — Cloudflare Worker لإرسال إشعارات Web Push عبر Firebase Cloud Messaging (HTTP v1)
   الاستخدام: POST https://<worker>/notify  { audience, title, body, orderId }
   audience: "admin" أو "m_<uid>" أو "u_<uid>"  (نفس مفاتيح سجل الإشعارات)
   الأسرار المطلوبة (wrangler secret put):
     SA_EMAIL        ← client_email من ملف service account
     SA_PRIVATE_KEY  ← private_key من ملف service account (بالمفاتيح \n)
     PROJECT_ID      ← wasalha-app-eg
*/

const FIRESTORE = (project) => `https://firestore.googleapis.com/v1/projects/${project}/databases/(default)/documents`;
const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type'
};

function b64url(bytes) {
  let s = '';
  const b = new Uint8Array(bytes);
  for (let i = 0; i < b.length; i++) s += String.fromCharCode(b[i]);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
function b64urlStr(str) {
  return b64url(new TextEncoder().encode(str));
}

async function importKey(pem) {
  const clean = pem.replace(/\\n/g, '\n').replace(/-----[^-]+-----/g, '').replace(/\s+/g, '');
  const der = Uint8Array.from(atob(clean), c => c.charCodeAt(0));
  return crypto.subtle.importKey('pkcs8', der.buffer,
    { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['sign']);
}

async function accessToken(env) {
  const now = Math.floor(Date.now() / 1000);
  const header = b64urlStr(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const claim = b64urlStr(JSON.stringify({
    iss: env.SA_EMAIL,
    scope: 'https://www.googleapis.com/auth/firebase.messaging https://www.googleapis.com/auth/datastore',
    aud: 'https://oauth2.googleapis.com/token',
    iat: now, exp: now + 3600
  }));
  const key = await importKey(env.SA_PRIVATE_KEY);
  const sig = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', key, new TextEncoder().encode(header + '.' + claim));
  const jwt = header + '.' + claim + '.' + b64url(sig);
  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: 'grant_type=urn:ietf:params:oauth:grant-type:jwt-bearer&assertion=' + jwt
  });
  const data = await res.json();
  if (!data.access_token) throw new Error('token: ' + JSON.stringify(data));
  return data.access_token;
}

async function tokensFor(project, audience, token) {
  const url = `${FIRESTORE(project)}/wasalha/pushTokens/list?pageSize=300&key=`;
  const res = await fetch(url, { headers: { Authorization: 'Bearer ' + token } });
  const data = await res.json();
  const docs = data.documents || [];
  return docs.map(d => {
    const f = d.fields || {};
    return {
      token: f.token && f.token.stringValue,
      key: f.key && f.key.stringValue
    };
  }).filter(x => x.token && x.key === audience);
}

async function sendOne(project, token, msg) {
  const res = await fetch(`https://fcm.googleapis.com/v1/projects/${project}/messages:send`, {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + msg.access, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      message: {
        token: token,
        notification: { title: msg.title, body: msg.body },
        data: msg.data || {},
        webpush: {
          notification: { title: msg.title, body: msg.body, dir: 'rtl', lang: 'ar', icon: '/wasalha/assets/brand/app-icon-192.png' },
          fcm_options: { link: '/wasalha/' }
        }
      }
    })
  });
  return { ok: res.ok, status: res.status };
}

export default {
  async fetch(request, env) {
    if (request.method === 'OPTIONS') return new Response('', { headers: CORS });
    const url = new URL(request.url);
    if (url.pathname === '/health') return new Response('ok', { headers: CORS });
    if (request.method !== 'POST' || url.pathname !== '/notify') {
      return new Response(JSON.stringify({ error: 'not found' }), { status: 404, headers: { ...CORS, 'Content-Type': 'application/json' } });
    }
    try {
      const body = await request.json();
      const audience = String(body.audience || '').trim();
      const title = String(body.title || 'وصلها');
      const text = String(body.body || '');
      if (!audience) throw new Error('audience مطلوب');
      const access = await accessToken(env);
      const project = env.PROJECT_ID || 'wasalha-app-eg';
      const list = await tokensFor(project, audience, access);
      let sent = 0, failed = 0;
      for (const t of list) {
        const r = await sendOne(project, t.token, { access, title, body: text, data: { orderId: String(body.orderId || '') } });
        if (r.ok) sent++; else failed++;
      }
      return new Response(JSON.stringify({ ok: true, tokens: list.length, sent, failed }),
        { headers: { ...CORS, 'Content-Type': 'application/json' } });
    } catch (e) {
      return new Response(JSON.stringify({ ok: false, error: String(e.message || e) }),
        { status: 500, headers: { ...CORS, 'Content-Type': 'application/json' } });
    }
  }
};
