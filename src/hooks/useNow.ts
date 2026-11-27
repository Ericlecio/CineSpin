import { useEffect, useState } from "react";

/** Relógio que atualiza periodicamente (temas sazonais, expiração de convites). */
export function useNow(intervalMs = 60000) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), intervalMs);
    return () => clearInterval(id);
  }, [intervalMs]);
  return now;
}
