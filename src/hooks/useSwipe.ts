import { useRef } from "react";

interface Options {
  onLeft?: () => void;
  onRight?: () => void;
  threshold?: number;
}

/**
 * Detecta deslize horizontal (para trocar de aba). Ignora gestos que começam
 * dentro de elementos marcados com data-noswipe (roleta, cards deslizáveis,
 * carrosséis) e gestos mais verticais que horizontais (rolagem).
 */
export function useSwipeNav({ onLeft, onRight, threshold = 70 }: Options) {
  const start = useRef<{ x: number; y: number; t: number } | null>(null);
  return {
    onTouchStart: (e: React.TouchEvent) => {
      const target = e.target as HTMLElement;
      if (target.closest("[data-noswipe], input, textarea, select")) {
        start.current = null;
        return;
      }
      const t = e.touches[0];
      start.current = { x: t.clientX, y: t.clientY, t: Date.now() };
    },
    onTouchEnd: (e: React.TouchEvent) => {
      const s = start.current;
      start.current = null;
      if (!s) return;
      const t = e.changedTouches[0];
      const dx = t.clientX - s.x;
      const dy = t.clientY - s.y;
      if (Math.abs(dx) < threshold || Math.abs(dy) > Math.abs(dx) * 0.6) return;
      if (Date.now() - s.t > 600) return;
      if (dx < 0) onLeft?.();
      else onRight?.();
    },
  };
}
