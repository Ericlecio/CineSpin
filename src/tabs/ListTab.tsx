import { useState } from "react";
import confetti from "canvas-confetti";
import { Crown, Search } from "lucide-react";
import { savedToItem, useApp } from "../context";
import { SearchOverlay } from "../components/SearchOverlay";
import { SwipeRow } from "../components/SwipeRow";
import { EmptyState, Poster } from "../components/ui";
import {
  FriendlyError,
  markUnwatched,
  markWatched,
  removeMovie,
  restoreMovie,
  spendGoldenTicket,
} from "../lib/db";
import { haptic, playWin } from "../lib/feedback";
import { flyToTab } from "../lib/fly";
import { formatRuntime, yearOf } from "../lib/tmdb";
import { genresOf } from "../lib/stats";
import type { SavedMovie } from "../types";

type Filter = "mine" | "partner" | "all";

export function ListTab() {
  const { pool, user, partner, tickets, lockedMovie, roulette, openDetails, toast, run, setTab, afterWatched } = useApp();
  const [searchOpen, setSearchOpen] = useState(false);
  const [filter, setFilter] = useState<Filter>("mine");

  const mine = pool.filter((m) => m.addedByUid === user.uid);
  const theirs = pool.filter((m) => m.addedByUid !== user.uid);
  const list = (filter === "mine" ? mine : filter === "partner" ? theirs : pool)
    .slice()
    .sort((a, b) => (b.addedAt ?? "").localeCompare(a.addedAt ?? ""));

  const golden = async (movie: SavedMovie) => {
    try {
      await spendGoldenTicket(movie, user);
      playWin();
      haptic.success();
      confetti({ particleCount: 220, spread: 120, origin: { y: 0.5 }, colors: ["#FFD700", "#FFA500", "#FFF8DC", "#F59E0B"], zIndex: 90 });
      setTab("roleta");
    } catch (e) {
      toast({ tone: "error", text: e instanceof FriendlyError ? e.message : "Não foi possível usar o ingresso." });
    }
  };

  const remove = async (m: SavedMovie) => {
    haptic.warn();
    await run(() => removeMovie(m.id));
    toast({ emoji: "🗑️", text: `"${m.title}" removido`, action: { label: "Desfazer", run: () => void restoreMovie(m) } });
  };

  const watched = async (m: SavedMovie) => {
    if (lockedMovie?.id === m.id && roulette?.lockedByUid !== user.uid) {
      toast({ tone: "error", text: `Só ${roulette?.lockedByName} pode confirmar o Ingresso Dourado 👑` });
      return;
    }
    haptic.success();
    void flyToTab(document.querySelector(`[data-movie-id="${m.id}"]`), "historico");
    const ok = await run(() => markWatched(m).then(() => true));
    if (ok) afterWatched(m);
    toast({ emoji: "✅", text: `"${m.title}" foi para o histórico`, action: { label: "Desfazer", run: () => void markUnwatched(m.id) } });
  };

  return (
    <div>
      <button
        onClick={() => setSearchOpen(true)}
        className="flex w-full items-center gap-3 rounded-2xl border border-line bg-surface px-4 py-3.5 text-left text-muted shadow-sm active:scale-[.99]"
      >
        <Search className="h-5 w-5 text-accent" />
        Buscar filme ou série…
      </button>

      {/* Ingressos dourados */}
      <div className={`mt-4 flex items-center gap-3 rounded-2xl border p-3 text-sm ${tickets > 0 ? "border-yellow-400/40 bg-yellow-400/10" : "border-line bg-surface"}`}>
        <span className="text-2xl">🎟️</span>
        <p className="flex-1 leading-snug">
          <b>{tickets} Ingresso{tickets === 1 ? "" : "s"} Dourado{tickets === 1 ? "" : "s"}</b>
          <span className="block text-xs text-muted">
            {lockedMovie
              ? `Roleta bloqueada com "${lockedMovie.title}"`
              : "Toque na 👑 de um filme seu para escolher sem sortear. Ganha 1 por mês."}
          </span>
        </p>
      </div>

      {/* Segmentos */}
      <div className="mt-5 grid grid-cols-3 gap-1 rounded-2xl bg-surface-2 p-1 text-xs font-bold">
        {([
          ["mine", `Minha (${mine.length})`],
          ["partner", `${partner?.name ?? "Par"} (${theirs.length})`],
          ["all", `Todos (${pool.length})`],
        ] as [Filter, string][]).map(([id, label]) => (
          <button
            key={id}
            onClick={() => setFilter(id)}
            className={`truncate rounded-xl px-2 py-2.5 transition-colors ${filter === id ? "bg-surface text-fg shadow" : "text-muted"}`}
          >
            {label}
          </button>
        ))}
      </div>

      {list.length > 0 && (
        <p className="mb-2 mt-3 text-center text-[11px] text-muted">
          Deslize → para marcar assistido · ← para remover {filter !== "mine" && "(só os seus)"}
        </p>
      )}

      <div className="grid gap-2 lg:grid-cols-2">
        {list.map((m) => {
          const isMine = m.addedByUid === user.uid;
          const genres = genresOf(m).slice(0, 2).join(" · ");
          return (
            <SwipeRow
              key={m.id}
              onTap={() => openDetails(savedToItem(m), m)}
              onSwipeRight={() => watched(m)}
              onSwipeLeft={isMine ? () => remove(m) : undefined}
            >
              <div data-movie-id={m.id} className={`flex items-center gap-3 border bg-surface p-2.5 ${lockedMovie?.id === m.id ? "border-yellow-400" : "border-line"} rounded-2xl`}>
                <Poster path={m.poster_path} title={m.title} size="w154" mediaType={m.mediaType} className="h-[72px] w-12 shrink-0 rounded-lg" />
                <div className="min-w-0 flex-1">
                  <p className="line-clamp-1 font-bold">{m.title}</p>
                  <p className="line-clamp-1 text-xs text-muted">
                    {[yearOf(m.release_date), formatRuntime(m.runtime), genres].filter(Boolean).join(" · ")}
                  </p>
                  <p className="mt-0.5 text-[11px]">
                    {m.progress && (
                      <span className="mr-2 rounded bg-accent/15 px-1.5 py-0.5 font-bold text-accent">
                        S{m.progress.season}E{m.progress.episode}
                      </span>
                    )}
                    {filter !== "mine" && (
                      <span className={isMine ? "text-accent" : "text-accent-2"}>{isMine ? "Você" : m.addedBy}</span>
                    )}
                  </p>
                </div>
                {isMine && (
                  <button
                    onClick={() => golden(m)}
                    disabled={tickets <= 0 || !!lockedMovie}
                    aria-label="Usar Ingresso Dourado"
                    title={lockedMovie ? "Já tem um ingresso em uso" : tickets > 0 ? "Usar Ingresso Dourado!" : "Sem ingressos"}
                    className={`rounded-xl p-2.5 transition-all ${tickets > 0 && !lockedMovie ? "bg-gradient-to-br from-yellow-300 to-yellow-500 text-black shadow-[0_0_14px_rgba(250,204,21,.45)] active:scale-90" : "bg-surface-2 text-muted opacity-50"}`}
                  >
                    <Crown className="h-4 w-4" />
                  </button>
                )}
              </div>
            </SwipeRow>
          );
        })}
      </div>

      {list.length === 0 && (
        <div className="mt-4">
          <EmptyState
            emoji={filter === "partner" ? "💭" : "🍿"}
            title={filter === "partner" ? "Lista vazia por lá" : "Sua lista está vazia"}
            text={filter === "partner" ? `Cobre ${partner?.name ?? "seu par"} para adicionar uns filmes!` : "Busque filmes e séries para colocar na roleta."}
            action={
              filter !== "partner" && (
                <button onClick={() => setSearchOpen(true)} className="rounded-2xl bg-accent px-6 py-3 font-bold text-white">
                  Buscar agora
                </button>
              )
            }
          />
        </div>
      )}

      {searchOpen && <SearchOverlay onClose={() => setSearchOpen(false)} />}
    </div>
  );
}
