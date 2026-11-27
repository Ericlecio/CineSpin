import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, Check, Link2, Loader2, Plus, Search, X } from "lucide-react";
import { useApp } from "../context";
import { addMovie, removeMovie } from "../lib/db";
import { recommendations, resolveLink, searchMulti, trending, yearOf } from "../lib/tmdb";
import { avgRating } from "../lib/stats";
import { haptic } from "../lib/feedback";
import { cryptoRandom } from "../lib/random";
import type { TmdbItem } from "../types";
import { Portal, Poster } from "./ui";

const looksLikeLink = (t: string) => /https?:\/\/|themoviedb\.org|imdb\.com|letterboxd\.com|^tt\d{5,}/i.test(t);

/** Busca em tela cheia: grade de pôsteres, sugestões e "colar link". */
export function SearchOverlay({ onClose }: { onClose: () => void }) {
  const { movies, watched, user, partner, openDetails, run, toast } = useApp();
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<TmdbItem[]>([]);
  const [resultsFor, setResultsFor] = useState("");
  const [trend, setTrend] = useState<TmdbItem[]>([]);
  const [recs, setRecs] = useState<{ because: string; items: TmdbItem[] } | null>(null);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    input.current?.focus();
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, []);

  // Sugestões quando a busca está vazia
  const favorite = useMemo(() => {
    const scored = watched
      .map((m) => ({ m, avg: avgRating(m) ?? 0 }))
      .filter((x) => x.avg >= 4)
      .sort((a, b) => b.avg - a.avg);
    return scored.length ? scored[Math.floor(cryptoRandom() * Math.min(5, scored.length))].m : null;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    trending().then(setTrend).catch(() => {});
    if (favorite)
      recommendations(favorite.tmdbId, favorite.mediaType ?? "movie")
        .then((items) => setRecs({ because: favorite.title, items }))
        .catch(() => {});
  }, [favorite]);

  // Busca com debounce + cancelamento (resposta antiga nunca sobrescreve a nova)
  useEffect(() => {
    const q = query.trim();
    if (q.length < 2) return;
    const ctrl = new AbortController();
    const t = setTimeout(async () => {
      try {
        if (looksLikeLink(q)) {
          const r = await resolveLink(q);
          if (ctrl.signal.aborted) return;
          if (typeof r === "string") {
            setQuery(r);
            return;
          }
          setResults(r ? [r] : []);
          setResultsFor(q);
        } else {
          const r = await searchMulti(q, ctrl.signal);
          setResults(r);
          setResultsFor(q);
        }
      } catch {
        if (!ctrl.signal.aborted) setResultsFor(q);
      }
    }, 350);
    return () => {
      clearTimeout(t);
      ctrl.abort();
    };
  }, [query]);

  const statusOf = (it: TmdbItem) => {
    const same = movies.filter((m) => m.tmdbId === it.id && (m.mediaType ?? "movie") === it.mediaType);
    const inPool = same.find((m) => m.status === "pool");
    const seen = same.find((m) => m.status === "watched");
    return { inPool, seen };
  };

  const quickAdd = async (it: TmdbItem) => {
    haptic.medium();
    const id = await run(() => addMovie(user, it, "pool"));
    if (id)
      toast({
        emoji: "🎬",
        text: `"${it.title}" entrou na sua lista`,
        action: { label: "Desfazer", run: () => void removeMovie(id) },
      });
  };

  const renderGrid = (items: TmdbItem[]) => (
    <div className="grid grid-cols-3 gap-3 sm:grid-cols-5">
      {items.map((it) => {
        const { inPool, seen } = statusOf(it);
        const rating = seen ? avgRating(seen) : null;
        return (
          <div key={`${it.mediaType}-${it.id}`} className="animate-fade-up relative">
            <button onClick={() => openDetails(it)} className="block w-full text-left">
              <Poster path={it.poster_path} title={it.title} mediaType={it.mediaType} className="aspect-[2/3] w-full rounded-xl" />
              <p className="mt-1 line-clamp-2 text-xs font-semibold leading-tight">{it.title}</p>
              <p className="text-[10px] text-muted">{yearOf(it.release_date)}</p>
            </button>
            {inPool ? (
              <span className="absolute bottom-12 left-1 right-1 rounded-md bg-black/75 px-1 py-0.5 text-center text-[9px] font-bold text-white">
                {inPool.addedByUid === user.uid ? "Na sua lista" : `Na lista de ${inPool.addedBy}`}
              </span>
            ) : seen ? (
              <span className="absolute bottom-12 left-1 right-1 rounded-md bg-emerald-700/90 px-1 py-0.5 text-center text-[9px] font-bold text-white">
                Visto {rating ? `· ⭐${rating.toFixed(1)}` : ""}
              </span>
            ) : null}
            <button
              onClick={() => (inPool ? undefined : quickAdd(it))}
              aria-label="Adicionar à roleta"
              className={`absolute right-1 top-1 flex h-8 w-8 items-center justify-center rounded-full shadow-lg ${inPool ? "bg-emerald-600 text-white" : "bg-accent text-white active:scale-90"}`}
            >
              {inPool ? <Check className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
            </button>
          </div>
        );
      })}
    </div>
  );

  const showSuggestions = query.trim().length < 2;
  const loading = !showSuggestions && resultsFor !== query.trim();

  return (
    <Portal>
    <div className="animate-fade-in fixed inset-0 z-[45] flex flex-col bg-bg" data-noswipe>
      <div className="pt-safe border-b border-line bg-bg/90 backdrop-blur-xl">
        <div className="mx-auto flex max-w-5xl items-center gap-2 px-3 py-3">
          <button onClick={onClose} aria-label="Voltar" className="rounded-full p-2">
            <ArrowLeft className="h-5 w-5" />
          </button>
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
            <input
              ref={input}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Filme, série ou link (IMDb, TMDB, Letterboxd)"
              enterKeyHint="search"
              className="w-full rounded-2xl border border-line bg-surface py-3 pl-9 pr-9 text-base outline-none focus:border-accent"
            />
            {query && (
              <button onClick={() => setQuery("")} aria-label="Limpar" className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-muted">
                <X className="h-4 w-4" />
              </button>
            )}
          </div>
        </div>
      </div>

      <div className="pb-safe flex-1 overflow-y-auto">
        <div className="mx-auto max-w-5xl px-4 py-4">
          {showSuggestions ? (
            <>
              <p className="mb-4 flex items-center gap-1.5 text-xs text-muted">
                <Link2 className="h-3.5 w-3.5" /> Dica: cole um link do IMDb, TMDB ou Letterboxd
              </p>
              {recs && recs.items.length > 0 && (
                <>
                  <h3 className="mb-3 font-display text-xl tracking-wide">
                    Porque vocês amaram <span className="text-accent">{recs.because}</span>
                  </h3>
                  {renderGrid(recs.items.slice(0, 9))}
                </>
              )}
              <h3 className="mb-3 mt-6 font-display text-xl tracking-wide">🔥 Em alta na semana</h3>
              {trend.length ? (
                renderGrid(trend.slice(0, 15))
              ) : (
                <div className="grid grid-cols-3 gap-3">
                  {Array.from({ length: 6 }, (_, i) => (
                    <div key={i} className="skeleton aspect-[2/3] rounded-xl" />
                  ))}
                </div>
              )}
              {partner && <p className="mt-6 text-center text-xs text-muted">Os filmes que você adiciona vão para a sua lista 💙</p>}
            </>
          ) : loading ? (
            <div className="flex justify-center py-16">
              <Loader2 className="h-8 w-8 animate-spin text-accent" />
            </div>
          ) : results.length ? (
            renderGrid(results)
          ) : (
            <p className="py-16 text-center text-muted">Nada encontrado para “{query}” 🤔</p>
          )}
        </div>
      </div>
    </div>
    </Portal>
  );
}
