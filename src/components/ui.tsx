import { useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Film, Star, Tv, X } from "lucide-react";
import { img } from "../lib/tmdb";

/* --------------------------------- Portal -------------------------------- */

/**
 * Renderiza direto no <body>. Necessário para sobreposições "fixed": a animação
 * de troca de aba cria um contexto de empilhamento que as prenderia na aba.
 */
export function Portal({ children }: { children: ReactNode }) {
  return createPortal(children, document.body);
}

/* --------------------------------- Sheet --------------------------------- */

/** Painel que sobe de baixo (estilo Google Maps). Fecha arrastando para baixo. */
export function Sheet({
  onClose,
  children,
  title,
  full = false,
}: {
  onClose: () => void;
  children: ReactNode;
  title?: ReactNode;
  full?: boolean;
}) {
  const [dragY, setDragY] = useState(0);
  const [dragging, setDragging] = useState(false);
  const startY = useRef<number | null>(null);

  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener("keydown", onKey);
    };
  }, [onClose]);

  return (
    <Portal>
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center">
      <div
        className="animate-fade-in absolute inset-0 bg-black/60 backdrop-blur-sm"
        onClick={onClose}
      />
      <div
        data-noswipe
        className={`animate-sheet-up relative flex w-full max-w-2xl flex-col overflow-hidden rounded-t-3xl border border-line bg-surface shadow-2xl sm:rounded-3xl ${full ? "h-[92dvh]" : "max-h-[90dvh]"}`}
        style={{
          transform: dragY ? `translateY(${dragY}px)` : undefined,
          transition: dragging ? "none" : "transform .2s",
        }}
      >
        <div
          className="flex shrink-0 cursor-grab touch-none flex-col items-center pt-2"
          onPointerDown={(e) => {
            startY.current = e.clientY;
            setDragging(true);
            (e.target as HTMLElement).setPointerCapture(e.pointerId);
          }}
          onPointerMove={(e) => {
            if (startY.current !== null)
              setDragY(Math.max(0, e.clientY - startY.current));
          }}
          onPointerUp={() => {
            startY.current = null;
            setDragging(false);
            if (dragY > 110) onClose();
            setDragY(0);
          }}
        >
          <div className="h-1.5 w-10 rounded-full bg-surface-3" />
          {title && (
            <div className="flex w-full items-center justify-between px-5 pb-2 pt-3">
              <h2 className="font-display text-2xl tracking-wide">{title}</h2>
              <button
                onClick={onClose}
                aria-label="Fechar"
                className="rounded-full bg-surface-2 p-2 text-muted"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          )}
        </div>
        <div
          className="pb-safe min-h-0 flex-1 overflow-y-auto overscroll-contain"
        >
          {children}
        </div>
      </div>
    </div>
    </Portal>
  );
}

/* --------------------------------- Poster -------------------------------- */

export function Poster({
  path,
  title,
  className = "",
  size = "w342",
  mediaType,
}: {
  path: string | null | undefined;
  title: string;
  className?: string;
  size?: string;
  mediaType?: "movie" | "tv";
}) {
  const [loaded, setLoaded] = useState(false);
  const src = img(path, size);
  return (
    <div
      className={`relative overflow-hidden bg-surface-2 ${!loaded && src ? "skeleton" : ""} ${className}`}
    >
      {src ? (
        <img
          src={src}
          alt={title}
          loading="lazy"
          onLoad={() => setLoaded(true)}
          className={`h-full w-full object-cover transition-opacity duration-300 ${loaded ? "opacity-100" : "opacity-0"}`}
        />
      ) : (
        <div className="flex h-full w-full flex-col items-center justify-center gap-1 p-2 text-center text-[10px] text-muted">
          <Film className="h-5 w-5 opacity-50" />
          <span className="line-clamp-3">{title}</span>
        </div>
      )}
      {mediaType === "tv" && (
        <span className="absolute left-1 top-1 flex items-center gap-0.5 rounded-md bg-black/70 px-1.5 py-0.5 text-[9px] font-bold uppercase text-white">
          <Tv className="h-2.5 w-2.5" /> Série
        </span>
      )}
    </div>
  );
}

/* --------------------------------- Stars --------------------------------- */

export function Stars({
  value,
  onChange,
  size = "h-7 w-7",
}: {
  value: number;
  onChange?: (v: number) => void;
  size?: string;
}) {
  return (
    <div className="flex gap-1">
      {[1, 2, 3, 4, 5].map((s) => (
        <button
          key={s}
          type="button"
          disabled={!onChange}
          onClick={() => onChange?.(s === value ? 0 : s)}
          aria-label={`${s} estrela${s > 1 ? "s" : ""}`}
          className="transition-transform enabled:hover:scale-125 enabled:active:scale-90 disabled:cursor-default"
        >
          <Star
            className={`${size} ${s <= value ? "fill-yellow-400 text-yellow-400 drop-shadow-[0_0_6px_rgba(250,204,21,.55)]" : "text-muted opacity-30"}`}
          />
        </button>
      ))}
    </div>
  );
}

/* ------------------------------ Empty state ------------------------------ */

export function EmptyState({
  emoji,
  title,
  text,
  action,
}: {
  emoji: string;
  title: string;
  text?: string;
  action?: ReactNode;
}) {
  return (
    <div className="animate-fade-up flex flex-col items-center rounded-3xl border border-dashed border-line bg-surface/60 px-6 py-14 text-center">
      <div className="relative mb-4">
        <div className="absolute inset-0 rounded-full bg-accent/20 blur-2xl" />
        <span className="relative text-6xl">{emoji}</span>
      </div>
      <p className="font-display text-2xl tracking-wide">{title}</p>
      {text && <p className="mt-1 max-w-xs text-sm text-muted">{text}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export function Chip({
  active,
  children,
  onClick,
}: {
  active?: boolean;
  children: ReactNode;
  onClick?: () => void;
}) {
  return (
    <button
      onClick={onClick}
      className={`shrink-0 whitespace-nowrap rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors ${active ? "border-accent bg-accent text-white" : "border-line bg-surface-2 text-muted"}`}
    >
      {children}
    </button>
  );
}

export function SectionTitle({ children, right }: { children: ReactNode; right?: ReactNode }) {
  return (
    <div className="mb-3 mt-6 flex items-end justify-between">
      <h2 className="font-display text-2xl tracking-wide">{children}</h2>
      {right}
    </div>
  );
}

export const GoogleIcon = () => (
  <svg viewBox="0 0 48 48" className="h-5 w-5" aria-hidden>
    <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
    <path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
    <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z" />
    <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
  </svg>
);
