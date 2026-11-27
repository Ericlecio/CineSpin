import { useEffect, useState } from "react";

/** Preferências por aparelho (tema, modo da roleta...), salvas no localStorage. */
export function useLocalState<T>(key: string, initial: T) {
  const [value, setValue] = useState<T>(() => {
    try {
      const raw = localStorage.getItem(`cinespin:${key}`);
      return raw ? (JSON.parse(raw) as T) : initial;
    } catch {
      return initial;
    }
  });
  useEffect(() => {
    try {
      localStorage.setItem(`cinespin:${key}`, JSON.stringify(value));
    } catch {
      /* modo privado */
    }
  }, [key, value]);
  return [value, setValue] as const;
}

export type ThemeMode = "system" | "light" | "dark";

/** Aplica o tema (segue o sistema por padrão) na tag <html>. */
export function useTheme(mode: ThemeMode) {
  const [systemDark, setSystemDark] = useState(
    () => window.matchMedia("(prefers-color-scheme: dark)").matches,
  );
  useEffect(() => {
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const on = (e: MediaQueryListEvent) => setSystemDark(e.matches);
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, []);
  const dark = mode === "dark" || (mode === "system" && systemDark);
  useEffect(() => {
    document.documentElement.classList.toggle("dark", dark);
    document
      .querySelector('meta[name="theme-color"]')
      ?.setAttribute("content", dark ? "#09090b" : "#f4f4f5");
  }, [dark]);
  return dark;
}
