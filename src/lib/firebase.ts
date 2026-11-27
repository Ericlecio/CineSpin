import { initializeApp } from "firebase/app";
import { connectAuthEmulator, getAuth, GoogleAuthProvider } from "firebase/auth";
import {
  connectFirestoreEmulator,
  initializeFirestore,
  memoryLocalCache,
  persistentLocalCache,
  persistentMultipleTabManager,
} from "firebase/firestore";

/**
 * `npm run dev` => usa os EMULADORES locais (banco de testes no seu PC).
 * Só o site publicado (`npm run deploy`) usa o Firebase de verdade.
 * Para, excepcionalmente, rodar o dev contra o banco real: VITE_USE_PROD=true no .env.local
 */
export const USE_EMULATORS =
  import.meta.env.DEV && import.meta.env.VITE_USE_PROD !== "true";

// "demo-*" é um projeto especial que só existe nos emuladores:
// mesmo que algo falhe, ele não tem como escrever no Firebase real.
export const EMULATOR_PROJECT = "demo-cinespin";

const firebaseConfig = USE_EMULATORS
  ? { apiKey: "demo-key", authDomain: `${EMULATOR_PROJECT}.firebaseapp.com`, projectId: EMULATOR_PROJECT }
  : {
      apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
      authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
      projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
      storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
      messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
      appId: import.meta.env.VITE_FIREBASE_APP_ID,
    };

const app = initializeApp(firebaseConfig);

export const auth = getAuth(app);

// Cache local persistente: o app abre e funciona mesmo com internet fraca/offline,
// e sincroniza quando a conexão volta. Nos testes, cache só em memória (não mistura
// dados de teste com os de verdade no navegador).
export const db = initializeFirestore(app, {
  ignoreUndefinedProperties: true,
  localCache: USE_EMULATORS
    ? memoryLocalCache()
    : persistentLocalCache({ tabManager: persistentMultipleTabManager() }),
});

if (USE_EMULATORS) {
  connectAuthEmulator(auth, "http://127.0.0.1:9099", { disableWarnings: true });
  connectFirestoreEmulator(db, "127.0.0.1", 8080);
}

export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: "select_account" });

/** Senha das contas de teste criadas pelo `npm run seed` (só existem no emulador). */
export const DEV_PASSWORD = "cinespin-dev";
