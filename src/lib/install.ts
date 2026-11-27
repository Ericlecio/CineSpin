// Instalação do app (PWA) na tela inicial.
// Android/PC: o navegador oferece um "prompt" que dá para disparar por botão.
// iPhone: a Apple não permite; mostramos o passo a passo do Safari.

import { useSyncExternalStore } from "react";

interface InstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

let deferred: InstallPromptEvent | null = null;
let installed = false;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

window.addEventListener("beforeinstallprompt", (e) => {
  e.preventDefault();
  deferred = e as InstallPromptEvent;
  emit();
});
window.addEventListener("appinstalled", () => {
  installed = true;
  deferred = null;
  emit();
});

const ua = navigator.userAgent;
export const platform = {
  ios: /iphone|ipad|ipod/i.test(ua) || (/macintosh/i.test(ua) && navigator.maxTouchPoints > 1),
  android: /android/i.test(ua),
  iosNonSafari: /iphone|ipad|ipod/i.test(ua) && /crios|fxios|edgios/i.test(ua),
};

export const isStandalone = () =>
  window.matchMedia("(display-mode: standalone)").matches ||
  (navigator as unknown as { standalone?: boolean }).standalone === true;

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

/** Estado da instalação para os componentes. */
export function useInstall() {
  const canPrompt = useSyncExternalStore(subscribe, () => !!deferred);
  const done = useSyncExternalStore(subscribe, () => installed);
  return {
    installed: done || isStandalone(),
    canPrompt,
    /** Dispara o instalador nativo (Android/PC). Retorna true se instalou. */
    prompt: async () => {
      if (!deferred) return false;
      await deferred.prompt();
      const { outcome } = await deferred.userChoice;
      deferred = null;
      emit();
      return outcome === "accepted";
    },
  };
}
