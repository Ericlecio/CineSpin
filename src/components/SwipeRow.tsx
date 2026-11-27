import { useRef, useState, type ReactNode } from "react";
import { CheckCircle, Trash2 } from "lucide-react";
import { haptic } from "../lib/feedback";

const LIMIT = 90;

/**
 * Linha deslizável: → marca como assistido, ← remove.
 * Mantém a rolagem vertical normal (touch-action: pan-y).
 */
export function SwipeRow({
  children,
  onSwipeRight,
  onSwipeLeft,
  onTap,
}: {
  children: ReactNode;
  onSwipeRight?: () => void;
  onSwipeLeft?: () => void;
  onTap?: () => void;
}) {
  const [dx, setDx] = useState(0);
  const [dragging, setDragging] = useState(false);
  const start = useRef<{ x: number; y: number; locked: boolean | null } | null>(null);
  const crossed = useRef(false);
  // Se houve arrasto, ignora o "click" que o navegador dispara em seguida.
  // (Abrir no click, e não no pointerup, evita o "clique fantasma" do toque
  // fechar na hora o painel que acabou de abrir.)
  const dragged = useRef(false);

  const end = () => {
    const s = start.current;
    start.current = null;
    setDragging(false);
    if (!s) return;
    if (Math.abs(dx) >= 6 || s.locked === true) dragged.current = true;
    if (dx > LIMIT && onSwipeRight) onSwipeRight();
    else if (dx < -LIMIT && onSwipeLeft) onSwipeLeft();
    setDx(0);
    crossed.current = false;
  };

  return (
    <div className="relative overflow-hidden rounded-2xl" data-noswipe>
      <div className="absolute inset-0 flex items-center justify-between px-5">
        <span className={`flex items-center gap-1.5 text-sm font-bold text-emerald-500 transition-opacity ${dx > 20 ? "opacity-100" : "opacity-0"}`}>
          <CheckCircle className="h-5 w-5" /> Assistido
        </span>
        <span className={`flex items-center gap-1.5 text-sm font-bold text-red-500 transition-opacity ${dx < -20 ? "opacity-100" : "opacity-0"}`}>
          Remover <Trash2 className="h-5 w-5" />
        </span>
      </div>
      <div
        className="relative touch-pan-y select-none"
        style={{
          transform: `translateX(${dx}px)`,
          transition: dragging ? "none" : "transform .25s cubic-bezier(.2,.9,.3,1)",
        }}
        onPointerDown={(e) => {
          if ((e.target as HTMLElement).closest("button")) return;
          start.current = { x: e.clientX, y: e.clientY, locked: null };
          dragged.current = false;
          setDragging(true);
        }}
        onPointerMove={(e) => {
          const s = start.current;
          if (!s) return;
          const mx = e.clientX - s.x;
          const my = e.clientY - s.y;
          if (s.locked === null && (Math.abs(mx) > 8 || Math.abs(my) > 8)) {
            s.locked = Math.abs(mx) > Math.abs(my);
            if (s.locked) (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
          }
          if (!s.locked) return;
          let next = mx;
          if (next > 0 && !onSwipeRight) next = 0;
          if (next < 0 && !onSwipeLeft) next = 0;
          if (Math.abs(next) > LIMIT !== crossed.current) {
            crossed.current = Math.abs(next) > LIMIT;
            haptic.light();
          }
          setDx(next);
        }}
        onPointerUp={end}
        onClick={(e) => {
          if ((e.target as HTMLElement).closest("button")) return;
          if (!dragged.current) onTap?.();
          dragged.current = false;
        }}
        onPointerCancel={() => {
          start.current = null;
          setDragging(false);
          setDx(0);
        }}
      >
        {children}
      </div>
    </div>
  );
}
