// CineSpin push worker (Cloudflare Workers, plano gratuito).
//
// Recebe: POST /notify  (Authorization: Bearer <Firebase ID token>)
//   { subscriptions: PushSubscriptionJSON[], title, body, tag?, url? }
// Faz: valida o token do Firebase + e-mail autorizado, criptografa a mensagem
// (RFC 8291, aes128gcm) e envia via Web Push com VAPID (RFC 8292).
// Responde: { sent, gone: [endpoint...] }  (gone = inscrições expiradas)
//
// Segredos (wrangler secret bulk secrets.json):
//   VAPID_PRIVATE_JWK, VAPID_PUBLIC_KEY, FIREBASE_PROJECT_ID, ALLOWED_EMAILS
// Variáveis (wrangler.toml): ALLOWED_ORIGINS, VAPID_SUBJECT

const enc = new TextEncoder();

const b64url = {
  encode(buf) {
    const bytes = new Uint8Array(buf);
    let s = "";
    for (const b of bytes) s += String.fromCharCode(b);
    return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  },
  decode(str) {
    const s = str.replace(/-/g, "+").replace(/_/g, "/");
    const bin = atob(s + "===".slice((s.length + 3) % 4));
    return Uint8Array.from(bin, (c) => c.charCodeAt(0));
  },
};

const concat = (...arrays) => {
  const out = new Uint8Array(arrays.reduce((n, a) => n + a.length, 0));
  let o = 0;
  for (const a of arrays) {
    out.set(a, o);
    o += a.length;
  }
  return out;
};

/* ------------------------- Firebase ID token -------------------------- */

let jwksCache = { keys: null, exp: 0 };

async function googleKeys() {
  if (jwksCache.keys && Date.now() < jwksCache.exp) return jwksCache.keys;
  const res = await fetch(
    "https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com",
  );
  const { keys } = await res.json();
  jwksCache = { keys, exp: Date.now() + 3600_000 };
  return keys;
}

async function verifyIdToken(token, projectId) {
  const [h, p, s] = token.split(".");
  if (!h || !p || !s) throw new Error("token malformado");
  const header = JSON.parse(new TextDecoder().decode(b64url.decode(h)));
  const payload = JSON.parse(new TextDecoder().decode(b64url.decode(p)));
  const jwk = (await googleKeys()).find((k) => k.kid === header.kid);
  if (!jwk || header.alg !== "RS256") throw new Error("chave desconhecida");
  const key = await crypto.subtle.importKey(
    "jwk",
    jwk,
    { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
    false,
    ["verify"],
  );
  const ok = await crypto.subtle.verify(
    "RSASSA-PKCS1-v1_5",
    key,
    b64url.decode(s),
    enc.encode(`${h}.${p}`),
  );
  const now = Date.now() / 1000;
  if (
    !ok ||
    payload.aud !== projectId ||
    payload.iss !== `https://securetoken.google.com/${projectId}` ||
    payload.exp < now ||
    payload.iat > now + 300
  )
    throw new Error("token inválido");
  return payload;
}

/* ------------------------------ VAPID --------------------------------- */

async function vapidHeader(endpoint, env) {
  const aud = new URL(endpoint).origin;
  const header = b64url.encode(enc.encode(JSON.stringify({ typ: "JWT", alg: "ES256" })));
  const claims = b64url.encode(
    enc.encode(
      JSON.stringify({
        aud,
        exp: Math.floor(Date.now() / 1000) + 12 * 3600,
        sub: env.VAPID_SUBJECT || "mailto:cinespin@example.com",
      }),
    ),
  );
  const key = await crypto.subtle.importKey(
    "jwk",
    JSON.parse(env.VAPID_PRIVATE_JWK),
    { name: "ECDSA", namedCurve: "P-256" },
    false,
    ["sign"],
  );
  const sig = await crypto.subtle.sign(
    { name: "ECDSA", hash: "SHA-256" },
    key,
    enc.encode(`${header}.${claims}`),
  );
  return `vapid t=${header}.${claims}.${b64url.encode(sig)}, k=${env.VAPID_PUBLIC_KEY}`;
}

/* ------------------------ Criptografia (RFC 8291) ---------------------- */

async function hkdf(salt, ikm, info, length) {
  const key = await crypto.subtle.importKey("raw", ikm, "HKDF", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits(
    { name: "HKDF", hash: "SHA-256", salt, info },
    key,
    length * 8,
  );
  return new Uint8Array(bits);
}

async function encryptPayload(subscription, plaintext) {
  const uaPublic = b64url.decode(subscription.keys.p256dh);
  const authSecret = b64url.decode(subscription.keys.auth);

  const local = await crypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, [
    "deriveBits",
  ]);
  const asPublic = new Uint8Array(await crypto.subtle.exportKey("raw", local.publicKey));
  const uaKey = await crypto.subtle.importKey(
    "raw",
    uaPublic,
    { name: "ECDH", namedCurve: "P-256" },
    false,
    [],
  );
  const ecdhSecret = new Uint8Array(
    await crypto.subtle.deriveBits({ name: "ECDH", public: uaKey }, local.privateKey, 256),
  );

  const keyInfo = concat(enc.encode("WebPush: info\0"), uaPublic, asPublic);
  const ikm = await hkdf(authSecret, ecdhSecret, keyInfo, 32);
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const cek = await hkdf(salt, ikm, enc.encode("Content-Encoding: aes128gcm\0"), 16);
  const nonce = await hkdf(salt, ikm, enc.encode("Content-Encoding: nonce\0"), 12);

  const aesKey = await crypto.subtle.importKey("raw", cek, "AES-GCM", false, ["encrypt"]);
  const padded = concat(plaintext, new Uint8Array([2])); // delimitador do último registro
  const cipher = new Uint8Array(
    await crypto.subtle.encrypt({ name: "AES-GCM", iv: nonce }, aesKey, padded),
  );

  const rs = new Uint8Array([0, 0, 16, 0]); // 4096
  return concat(salt, rs, new Uint8Array([asPublic.length]), asPublic, cipher);
}

async function sendPush(subscription, data, env) {
  const body = await encryptPayload(subscription, enc.encode(JSON.stringify(data)));
  return fetch(subscription.endpoint, {
    method: "POST",
    headers: {
      Authorization: await vapidHeader(subscription.endpoint, env),
      "Content-Encoding": "aes128gcm",
      "Content-Type": "application/octet-stream",
      TTL: "86400",
      Urgency: "high",
    },
    body,
  });
}

/* ------------------------------- HTTP --------------------------------- */

function cors(request, env) {
  const origin = request.headers.get("Origin") || "";
  const allowed = (env.ALLOWED_ORIGINS || "").split(",").map((s) => s.trim());
  return {
    "Access-Control-Allow-Origin": allowed.includes(origin) ? origin : allowed[0] || "",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "Authorization, Content-Type",
    "Access-Control-Max-Age": "86400",
    Vary: "Origin",
  };
}

const json = (data, status, headers) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { ...headers, "Content-Type": "application/json" },
  });

export default {
  async fetch(request, env) {
    const headers = cors(request, env);
    if (request.method === "OPTIONS") return new Response(null, { headers });
    const url = new URL(request.url);
    if (request.method !== "POST" || url.pathname !== "/notify")
      return json({ error: "not found" }, 404, headers);

    try {
      const token = (request.headers.get("Authorization") || "").replace(/^Bearer /, "");
      const user = await verifyIdToken(token, env.FIREBASE_PROJECT_ID);
      const allowed = (env.ALLOWED_EMAILS || "")
        .split(",")
        .map((e) => e.trim().toLowerCase());
      if (!user.email_verified || !allowed.includes(String(user.email).toLowerCase()))
        return json({ error: "forbidden" }, 403, headers);

      const { subscriptions = [], title, body, tag, url: link } = await request.json();
      if (!Array.isArray(subscriptions) || subscriptions.length > 10 || !title)
        return json({ error: "bad request" }, 400, headers);

      const data = {
        title: String(title).slice(0, 80),
        body: String(body || "").slice(0, 240),
        tag: String(tag || "cinespin").slice(0, 40),
        url: String(link || "./").slice(0, 200),
      };

      const gone = [];
      let sent = 0;
      await Promise.all(
        subscriptions.map(async (sub) => {
          try {
            if (!sub?.endpoint?.startsWith("https://") || !sub.keys?.p256dh || !sub.keys?.auth)
              return;
            const res = await sendPush(sub, data, env);
            if (res.status === 404 || res.status === 410) gone.push(sub.endpoint);
            else if (res.ok) sent++;
          } catch {
            /* inscrição inválida: ignora */
          }
        }),
      );
      return json({ sent, gone }, 200, headers);
    } catch {
      return json({ error: "unauthorized" }, 401, headers);
    }
  },
};
