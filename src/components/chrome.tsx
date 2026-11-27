import { useEffect, useMemo } from "react";
import { Ticket, X } from "lucide-react";
import { TABS } from "./tabsConfig";
import { InstallHeaderButton } from "./Install";
import { useApp, type ToastInput } from "../context";
import { img } from "../lib/tmdb";
import { monthiversary } from "../lib/seasons";
import type { TabId } from "../types";
import { haptic } from "../lib/feedback";

/* --------------------------------- Header -------------------------------- */

export function Header() {
  const { user, season, tickets, openSettings, settings } = useApp();
  const today = new Date();
  const monthly = monthiversary(today, settings.anniversary);
  const banner = monthly ?? season.banner;

  return (
    <header className="pt-safe sticky top-0 z-30 border-b border-line/60 bg-bg/80 backdrop-blur-xl">
      <div className="mx-auto flex max-w-5xl items-center justify-between gap-2 px-3 py-2.5 min-[360px]:px-4">
        <h1 className="flex min-w-0 items-center gap-1.5 font-display text-[26px] leading-none tracking-wider min-[360px]:gap-2 min-[360px]:text-3xl">
          <span className="text-xl min-[360px]:text-2xl">{season.emoji}</span>
          <span className="bg-gradient-to-r from-accent to-accent-2 bg-clip-text text-transparent">
            CineSpin
          </span>
        </h1>
        <div className="flex shrink-0 items-center gap-1.5 min-[360px]:gap-2">
          <InstallHeaderButton />
          <span
            title="Ingressos dourados"
            className={`flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-bold ${tickets > 0 ? "bg-yellow-400/15 text-yellow-500" : "bg-surface-2 text-muted"}`}
          >
            <Ticket className="h-3.5 w-3.5" /> {tickets}
          </span>
          <button
            onClick={openSettings}
            aria-label="Configurações"
            className="rounded-full ring-2 ring-accent ring-offset-2 ring-offset-bg transition-transform active:scale-90"
          >
            {user.photoURL ? (
              <img
                src={user.photoURL}
                alt="Perfil"
                referrerPolicy="no-referrer"
                className="h-8 w-8 rounded-full object-cover"
              />
            ) : (
              <span className="flex h-8 w-8 items-center justify-center rounded-full bg-accent font-bold text-white">
                {user.displayName?.[0] ?? "?"}
              </span>
            )}
          </button>
        </div>
      </div>
      {banner && (
        <div className="animate-fade-in bg-gradient-to-r from-accent/20 via-accent-2/20 to-accent/20 px-4 py-1.5 text-center text-xs font-semibold">
          {banner}
        </div>
      )}
    </header>
  );
}

/* ------------------------------- Bottom nav ------------------------------ */


export function BottomNav({ badges }: { badges: Partial<Record<TabId, number>> }) {
  const { tab, setTab } = useApp();
  return (
    <nav className="pb-safe fixed inset-x-0 bottom-0 z-40 border-t border-line/60 bg-bg/85 backdrop-blur-xl">
      <div className="mx-auto flex max-w-xl">
        {TABS.map(({ id, label, icon: Icon }) => {
          const active = tab === id;
          return (
            <button
              key={id}
              data-tab={id}
              onClick={() => {
                if (!active) haptic.light();
                setTab(id);
              }}
              className={`relative flex flex-1 flex-col items-center gap-0.5 pb-2 pt-2.5 text-[10px] font-semibold transition-colors ${active ? "text-accent" : "text-muted"}`}
            >
              <span
                className={`flex h-7 w-12 items-center justify-center rounded-full transition-all ${active ? "bg-accent/15" : ""}`}
              >
                <Icon className={`h-5 w-5 transition-transform ${active ? "scale-110" : ""}`} />
              </span>
              {label}
              {!!badges[id] && (
                <span className="absolute right-[22%] top-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-accent-2 px-1 text-[9px] font-bold text-white">
                  {badges[id]}
                </span>
              )}
            </button>
          );
        })}
      </div>
    </nav>
  );
}

/* --------------------------------- Toasts -------------------------------- */

export interface ToastItem extends ToastInput {
  id: number;
}

export function Toasts({
  items,
  dismiss,
}: {
  items: ToastItem[];
  dismiss: (id: number) => void;
}) {
  return (
    // No topo: assim nunca cobre os botões dos painéis (que ficam embaixo)
    <div className="pointer-events-none fixed inset-x-0 top-[calc(12px+env(safe-area-inset-top,0px))] z-[70] flex flex-col items-center gap-2 px-4">
      {items.map((t) => (
        <div
          key={t.id}
          className={`animate-drop-in pointer-events-auto flex w-full max-w-md items-center gap-3 rounded-2xl border px-4 py-3 text-sm shadow-2xl backdrop-blur-xl ${t.tone === "error" ? "border-red-500/40 bg-red-950/90 text-red-50" : "border-line bg-surface/95 text-fg"}`}
        >
          {t.emoji && <span className="text-lg">{t.emoji}</span>}
          <span className="flex-1 leading-snug">{t.text}</span>
          {t.action && (
            <button
              onClick={() => {
                t.action!.run();
                dismiss(t.id);
              }}
              className="rounded-lg px-2 py-1 font-bold text-accent"
            >
              {t.action.label}
            </button>
          )}
          <button onClick={() => dismiss(t.id)} aria-label="Fechar" className="text-muted">
            <X className="h-4 w-4" />
          </button>
        </div>
      ))}
    </div>
  );
}

/* --------------------------- Fundo + partículas -------------------------- */

export function Ambience() {
  const { season, selectedMovie, lockedMovie, watched } = useApp();
  const backdropMovie = lockedMovie ?? selectedMovie ?? watched[0];
  const backdrop = img(backdropMovie?.backdrop_path, "w780");

  const particles = useMemo(
    () =>
      season.particles.length
        ? Array.from({ length: 14 }, (_, i) => ({
            emoji: season.particles[i % season.particles.length],
            left: (i * 73) % 100,
            delay: (i * 1.7) % 14,
            duration: 12 + ((i * 5) % 10),
            size: 14 + ((i * 7) % 14),
          }))
        : [],
    [season],
  );

  return (
    <div className="pointer-events-none fixed inset-0 -z-0 overflow-hidden" aria-hidden>
      {backdrop && (
        // opacidade no wrapper: a animação de fade-in termina em opacity 1
        <div className="absolute inset-0 opacity-[0.10] dark:opacity-[0.16]">
          <img
            key={backdrop}
            src={backdrop}
            alt=""
            className="animate-fade-in h-full w-full scale-110 object-cover blur-2xl"
          />
        </div>
      )}
      <div className="absolute -left-32 -top-32 h-96 w-96 rounded-full bg-accent/10 blur-3xl" />
      <div className="absolute -bottom-32 -right-32 h-96 w-96 rounded-full bg-accent-2/10 blur-3xl" />
      {particles.map((p, i) => (
        <span
          key={i}
          className="absolute top-0"
          style={{
            left: `${p.left}%`,
            fontSize: p.size,
            animation: `float-down ${p.duration}s linear ${p.delay}s infinite`,
            opacity: 0,
          }}
        >
          {p.emoji}
        </span>
      ))}
    </div>
  );
}

/* --------------------------------- Trailer ------------------------------- */

export function TrailerModal({ videoKey, onClose }: { videoKey: string; onClose: () => void }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  return (
    <div
      className="animate-fade-in fixed inset-0 z-[80] flex items-center justify-center bg-black/95 p-3"
      onClick={onClose}
      data-noswipe
    >
      <div className="relative w-full max-w-4xl" onClick={(e) => e.stopPropagation()}>
        <button
          onClick={onClose}
          aria-label="Fechar trailer"
          className="absolute -top-12 right-0 rounded-full bg-white/10 p-2 text-white"
        >
          <X className="h-6 w-6" />
        </button>
        <div className="aspect-video w-full overflow-hidden rounded-2xl bg-black">
          <iframe
            src={`https://www.youtube.com/embed/${videoKey}?autoplay=1&playsinline=1`}
            className="h-full w-full"
            allowFullScreen
            allow="autoplay; encrypted-media; picture-in-picture"
            title="Trailer"
          />
        </div>
      </div>
    </div>
  );
}

/** Skeleton exibido enquanto autentica/carrega. */
export function SplashSkeleton() {
  return (
    <div className="min-h-dvh bg-bg px-4 pt-6">
      <div className="mx-auto max-w-md space-y-4">
        <div className="skeleton h-10 w-40 rounded-xl" />
        <div className="skeleton mx-auto aspect-square w-full max-w-xs rounded-full" />
        <div className="skeleton h-14 w-full rounded-2xl" />
        <div className="grid grid-cols-3 gap-3">
          {[0, 1, 2].map((i) => (
            <div key={i} className="skeleton aspect-[2/3] rounded-xl" />
          ))}
        </div>
      </div>
    </div>
  );
}
