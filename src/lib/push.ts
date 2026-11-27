// Notificações push gratuitas: Web Push padrão do navegador + Cloudflare Worker.
// Cada celular salva sua inscrição em `push_subs/{uid}`; quando alguém faz algo,
// o app pede ao worker para avisar os celulares do(a) parceiro(a).

import type { User } from "firebase/auth";
import { collection, deleteField, doc, getDocs, setDoc, updateDoc } from "firebase/firestore";
import { auth, db, USE_EMULATORS } from "./firebase";

const PUSH_URL = (import.meta.env.VITE_PUSH_URL as string | undefined)?.replace(/\/$/, "");
const VAPID = import.meta.env.VITE_VAPID_PUBLIC_KEY as string | undefined;

// Nos testes locais nunca envia notificação de verdade para o celular do par.
export const pushConfigured = () => !USE_EMULATORS && !!PUSH_URL && !!VAPID;

export const pushSupported = () =>
  "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;

const subsRef = (uid: string) => doc(db, "push_subs", uid);

async function endpointId(endpoint: string) {
  const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(endpoint));
  return [...new Uint8Array(hash)]
    .slice(0, 10)
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

function keyToBytes(b64: string) {
  const s = b64.replace(/-/g, "+").replace(/_/g, "/");
  const bin = atob(s + "===".slice((s.length + 3) % 4));
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
}

async function registration() {
  const existing = await navigator.serviceWorker.getRegistration();
  if (existing) return existing;
  await navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`);
  return navigator.serviceWorker.ready;
}

export async function currentSubscription() {
  if (!pushSupported()) return null;
  const reg = await navigator.serviceWorker.getRegistration();
  return (await reg?.pushManager.getSubscription()) ?? null;
}

/** Pede permissão e inscreve ESTE aparelho para receber avisos. */
export async function enablePush(uid: string) {
  if (!pushSupported() || !VAPID) throw new Error("unsupported");
  const permission = await Notification.requestPermission();
  if (permission !== "granted") return false;
  const reg = await registration();
  const sub =
    (await reg.pushManager.getSubscription()) ??
    (await reg.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: keyToBytes(VAPID),
    }));
  const json = sub.toJSON();
  await setDoc(
    subsRef(uid),
    {
      subs: {
        [await endpointId(sub.endpoint)]: {
          endpoint: json.endpoint,
          keys: json.keys,
          device: navigator.userAgent.slice(0, 120),
          at: new Date().toISOString(),
        },
      },
    },
    { merge: true },
  );
  return true;
}

export async function disablePush(uid: string) {
  const sub = await currentSubscription();
  if (!sub) return;
  await updateDoc(subsRef(uid), { [`subs.${await endpointId(sub.endpoint)}`]: deleteField() }).catch(() => {});
  await sub.unsubscribe();
}

interface PushMessage {
  title: string;
  body: string;
  tag?: string;
}

type StoredSub = { endpoint: string; keys: { p256dh: string; auth: string } };

async function send(user: User, uids: (uid: string) => boolean, msg: PushMessage) {
  if (!pushConfigured() || !auth.currentUser) return 0;
  const snap = await getDocs(collection(db, "push_subs"));
  const targets: { uid: string; id: string; sub: StoredSub }[] = [];
  snap.docs
    .filter((d) => uids(d.id))
    .forEach((d) =>
      Object.entries((d.data().subs ?? {}) as Record<string, StoredSub>).forEach(([id, sub]) =>
        targets.push({ uid: d.id, id, sub }),
      ),
    );
  if (!targets.length) return 0;

  const res = await fetch(`${PUSH_URL}/notify`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${await user.getIdToken()}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      subscriptions: targets.map((t) => ({ endpoint: t.sub.endpoint, keys: t.sub.keys })),
      ...msg,
      url: import.meta.env.BASE_URL,
    }),
  });
  if (!res.ok) throw new Error(`push ${res.status}`);
  const { sent, gone } = (await res.json()) as { sent: number; gone: string[] };
  // Limpa inscrições expiradas (celular trocado, app desinstalado...)
  await Promise.all(
    targets
      .filter((t) => gone.includes(t.sub.endpoint))
      .map((t) => updateDoc(subsRef(t.uid), { [`subs.${t.id}`]: deleteField() }).catch(() => {})),
  );
  return sent;
}

/** Avisa os celulares do(a) parceiro(a). Nunca quebra a ação principal. */
export function notifyPartner(user: User, msg: PushMessage) {
  void send(user, (uid) => uid !== user.uid, msg).catch((e) => console.warn("push", e));
}

/** Envia um aviso de teste para os SEUS aparelhos. */
export const sendTestPush = (user: User) =>
  send(user, (uid) => uid === user.uid, {
    title: "CineSpin 🎬",
    body: "Avisos funcionando! 🍿",
    tag: "teste",
  });
