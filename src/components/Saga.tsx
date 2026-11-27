import { useState } from "react";
import { Check, Clapperboard, Plus } from "lucide-react";
import { useApp } from "../context";
import { addMovie, removeMovie } from "../lib/db";
import { formatDate } from "../lib/dates";
import { haptic, playPop } from "../lib/feedback";
import { img, yearOf } from "../lib/tmdb";
import type { SequelSuggestion } from "../lib/saga";
import type { TmdbItem } from "../types";
import { Poster, Sheet } from "./ui";

/** Linha do tempo da saga: ✓ assistido, • na lista, destaque no atual/sugerido. */
export function SagaTimeline({
  parts,
  highlightId,
  currentId,
  onPick,
}: {
  parts: TmdbItem[];
  highlightId?: number;
  currentId?: number;
  onPick?: (item: TmdbItem) => void;
}) {
  const { movies } = useApp();
  const statusOf = (id: number) => {
    const same = movies.filter((m) => m.tmdbId === id && (m.mediaType ?? "movie") === "movie");
    if (same.some((m) => m.status === "watched")) return "watched";
    if (same.some((m) => m.status === "pool")) return "pool";
    return null;
  };
  return (
    <div className="no-scrollbar -mx-5 flex gap-2.5 overflow-x-auto px-5 pb-1" data-noswipe>
      {parts.map((p, i) => {
        const status = statusOf(p.id);
        const hl = p.id === highlightId;
        const cur = p.id === currentId;
        return (
          <button
            key={p.id}
            onClick={() => onPick?.(p)}
            className={`w-[72px] shrink-0 text-left transition-transform ${hl ? "scale-105" : ""}`}
          >
            <div className="relative">
              <Poster
                path={p.poster_path}
                title={p.title}
                size="w154"
                className={`aspect-[2/3] w-full rounded-lg ${hl ? "ring-2 ring-accent ring-offset-2 ring-offset-surface" : cur ? "ring-2 ring-white/60" : ""} ${status === "watched" && !hl ? "opacity-60" : ""}`}
              />
              <span className="absolute left-1 top-1 rounded bg-black/70 px-1 text-[9px] font-bold text-white">{i + 1}</span>
              {status === "watched" && (
                <span className="absolute bottom-1 right-1 flex h-5 w-5 items-center justify-center rounded-full bg-emerald-500 text-white">
                  <Check className="h-3 w-3" />
                </span>
              )}
              {status === "pool" && (
                <span className="absolute bottom-1 right-1 rounded bg-accent px-1 text-[8px] font-bold text-white">LISTA</span>
              )}
            </div>
            <p className="mt-1 line-clamp-2 text-[10px] leading-tight text-muted">{yearOf(p.release_date) || "Em breve"}</p>
          </button>
        );
      })}
    </div>
  );
}

/** Painel da sequência. Só aparece para o DONO do filme e só adiciona na lista dele. */
export function SequelSheet({ suggestion, onClose }: { suggestion: SequelSuggestion; onClose: () => void }) {
  const { user, run, toast, openDetails } = useApp();
  const { next, after, name, parts, nextIndex, released } = suggestion;
  const [adding, setAdding] = useState(false);
  const backdrop = img(next.backdrop_path, "w780");

  const add = async () => {
    setAdding(true);
    haptic.medium();
    const id = await run(() => addMovie(user, next, "pool"));
    setAdding(false);
    if (!id) return;
    playPop();
    toast({
      emoji: "🎬",
      text: `"${next.title}" entrou na sua lista`,
      action: { label: "Desfazer", run: () => void removeMovie(id) },
    });
    onClose();
  };

  return (
    <Sheet onClose={onClose}>
      <div className="relative -mt-6">
        <div className="relative h-44 overflow-hidden">
          {backdrop ? (
            <img src={backdrop} alt="" className="h-full w-full object-cover" />
          ) : (
            <div className="h-full w-full bg-gradient-to-br from-accent/40 to-accent-2/40" />
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-surface via-surface/50 to-transparent" />
          <span className="absolute left-5 top-8 flex items-center gap-1.5 rounded-full bg-black/60 px-3 py-1 text-xs font-bold text-white backdrop-blur">
            <Clapperboard className="h-3.5 w-3.5" /> Saga {name}
          </span>
        </div>
      </div>

      <div className="space-y-4 px-5 pb-8">
        <p className="text-sm text-muted">
          Vocês terminaram <b className="text-fg">{after.title}</b>, que era da sua lista 🎉 Quer colocar a sequência na sua lista?
        </p>

        <div className="flex gap-4">
          <Poster path={next.poster_path} title={next.title} size="w342" className="aspect-[2/3] w-28 shrink-0 rounded-xl shadow-xl" />
          <div className="min-w-0">
            <p className="text-xs font-bold uppercase tracking-wider text-accent">
              Filme {nextIndex + 1} de {parts.length}
            </p>
            <h3 className="font-display text-3xl leading-none tracking-wide">{next.title}</h3>
            <p className="mt-1 text-xs text-muted">{yearOf(next.release_date)}</p>
            {!released && (
              <span className="mt-2 inline-block rounded-full bg-amber-400/15 px-2.5 py-1 text-xs font-bold text-amber-500">
                {next.release_date ? `Estreia em ${formatDate(next.release_date)}` : "Ainda sem data de estreia"}
              </span>
            )}
            {next.overview && <p className="mt-2 line-clamp-4 text-xs leading-relaxed">{next.overview}</p>}
          </div>
        </div>

        <SagaTimeline parts={parts} highlightId={next.id} />

        <div className="space-y-2">
          <button
            onClick={add}
            disabled={adding}
            className="flex w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-accent to-accent-2 py-4 font-bold text-white shadow-lg shadow-accent/30 active:scale-95 disabled:opacity-60"
          >
            <Plus className="h-5 w-5" /> {adding ? "Adicionando…" : "Adicionar na minha lista"}
          </button>
          <div className="grid grid-cols-2 gap-2">
            <button
              onClick={() => {
                onClose();
                openDetails(next);
              }}
              className="rounded-2xl bg-surface-2 py-3 text-sm font-bold"
            >
              Ver detalhes
            </button>
            <button onClick={onClose} className="rounded-2xl py-3 text-sm font-semibold text-muted">
              Agora não
            </button>
          </div>
        </div>
      </div>
    </Sheet>
  );
}
