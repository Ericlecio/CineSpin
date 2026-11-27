import { useEffect, useMemo, useRef, useState } from "react";
import confetti from "canvas-confetti";
import { Heart, Info, Star, Undo2, X } from "lucide-react";
import { useApp } from "../context";
import { addMovie, clearMatch, matchId, notifyMatch, selectWinner, voteMatch } from "../lib/db";
import { discoverPopular, recommendations, trending, yearOf } from "../lib/tmdb";
import { avgRating } from "../lib/stats";
import { haptic, playPop, playWin } from "../lib/feedback";
import { shuffle } from "../lib/random";
import { EmptyState, Portal, Poster, SectionTitle } from "../components/ui";
import type { MatchDoc, TmdbItem } from "../types";

/**
 * Modo Match: cada um desliza no próprio celular. Quando os dois
 * curtem o mesmo título, dá Match! Títulos que o par já curtiu aparecem primeiro.
 */
export function MatchTab() {
  const { user, partner, movies, matches, watched, run, toast, openDetails, setTab, selectedMovie, lockedMovie } = useApp();
  const [source, setSource] = useState<TmdbItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [celebrate, setCelebrate] = useState<TmdbItem | null>(null);
  const [lastVote, setLastVote] = useState<TmdbItem | null>(null);

  useEffect(() => {
    let alive = true;
    const fav = watched.find((m) => (avgRating(m) ?? 0) >= 4);
    Promise.all([
      trending().catch(() => []),
      discoverPopular(1).catch(() => []),
      discoverPopular(2).catch(() => []),
      fav ? recommendations(fav.tmdbId, fav.mediaType ?? "movie").catch(() => []) : Promise.resolve([]),
    ]).then((lists) => {
      if (!alive) return;
      const seen = new Set<string>();
      const all = shuffle(lists.flat()).filter((it) => {
        const k = matchId(it.mediaType, it.id);
        if (seen.has(k) || !it.poster_path) return false;
        seen.add(k);
        return true;
      });
      setSource(all);
      setLoading(false);
    });
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const savedKeys = useMemo(
    () => new Set(movies.map((m) => matchId(m.mediaType ?? "movie", m.tmdbId))),
    [movies],
  );
  const votesById = useMemo(() => new Map(matches.map((m) => [m.id, m])), [matches]);

  const isMatch = (m: MatchDoc) => !!partner && m.votes[user.uid] === true && m.votes[partner.uid] === true;
  const found = matches.filter(isMatch);

  const deck = useMemo(() => {
    // Primeiro: o que o par curtiu e eu ainda não votei
    const partnerLiked: TmdbItem[] = partner
      ? matches
          .filter((m) => m.votes[partner.uid] === true && m.votes[user.uid] === undefined)
          .map((m) => ({ ...m, id: m.tmdbId }))
      : [];
    const rest = source.filter((it) => {
      const doc = votesById.get(matchId(it.mediaType, it.id));
      return doc?.votes[user.uid] === undefined;
    });
    const seen = new Set<string>();
    return [...partnerLiked, ...rest].filter((it) => {
      const k = matchId(it.mediaType, it.id);
      if (seen.has(k) || savedKeys.has(k)) return false;
      seen.add(k);
      return true;
    });
  }, [source, matches, votesById, savedKeys, partner, user.uid]);

  const vote = async (item: TmdbItem, like: boolean) => {
    if (like) haptic.medium();
    else haptic.light();
    setLastVote(item);
    const doc = votesById.get(matchId(item.mediaType, item.id));
    await run(() => voteMatch(item, user.uid, like));
    if (like && partner && doc?.votes[partner.uid] === true) {
      playWin();
      haptic.success();
      confetti({ particleCount: 180, spread: 100, origin: { y: 0.5 }, colors: ["#ec4899", "#f43f5e", "#fff"], zIndex: 90 });
      setCelebrate(item);
      notifyMatch(user, item.title);
    }
  };

  const undo = async () => {
    if (!lastVote) return;
    const id = matchId(lastVote.mediaType, lastVote.id);
    const doc = votesById.get(id);
    if (doc && partner && doc.votes[partner.uid] !== undefined) {
      // mantém o voto do par, só remove o meu
      const votes = { ...doc.votes };
      delete votes[user.uid];
      await run(() => clearMatch(id));
      for (const [uid, v] of Object.entries(votes)) await run(() => voteMatch(lastVote, uid, v));
    } else await run(() => clearMatch(id));
    setLastVote(null);
  };

  const tonight = async (item: TmdbItem, matchDocId?: string) => {
    if (selectedMovie || lockedMovie) {
      toast({ tone: "error", text: "Já tem um filme escolhido para hoje!" });
      return;
    }
    const id = await run(() => addMovie(user, item, "pool"));
    if (!id) return;
    await run(() => selectWinner({ ...savedFromItem(item), id, addedByUid: user.uid }, user));
    if (matchDocId) void clearMatch(matchDocId);
    setCelebrate(null);
    setTab("roleta");
  };

  const toPool = async (item: TmdbItem, matchDocId: string) => {
    const id = await run(() => addMovie(user, item, "pool"));
    if (id) {
      playPop();
      toast({ emoji: "🎬", text: `"${item.title}" foi para a roleta` });
      void clearMatch(matchDocId);
    }
    setCelebrate(null);
  };

  const top = deck[0];
  const partnerLikedTop = top && partner && votesById.get(matchId(top.mediaType, top.id))?.votes[partner.uid] === true;

  return (
    <div>
      <div className="mb-4 text-center">
        <h2 className="font-display text-3xl tracking-wide">Modo Match 💘</h2>
        <p className="text-xs text-muted">Sem ideia? Deslize. Se os dois curtirem, é Match!</p>
      </div>

      {loading ? (
        <div className="skeleton mx-auto aspect-[2/3] w-full max-w-xs rounded-3xl" />
      ) : top ? (
        <div className="mx-auto max-w-xs">
          <div className="relative aspect-[2/3] w-full">
            {deck[1] && (
              <div className="absolute inset-0 scale-95 overflow-hidden rounded-3xl opacity-60">
                <Poster path={deck[1].poster_path} title={deck[1].title} size="w500" className="h-full w-full" />
              </div>
            )}
            <SwipeCard
              key={matchId(top.mediaType, top.id)}
              item={top}
              hint={partnerLikedTop ? `${partner?.name} curtiu 👀` : undefined}
              onVote={(like) => vote(top, like)}
              onInfo={() => openDetails(top)}
            />
          </div>
          <div className="mt-5 flex items-center justify-center gap-5">
            <button onClick={undo} disabled={!lastVote} aria-label="Desfazer" className="rounded-full border border-line bg-surface p-3 text-muted disabled:opacity-30">
              <Undo2 className="h-5 w-5" />
            </button>
            <button onClick={() => vote(top, false)} aria-label="Não curti" className="rounded-full border-2 border-red-500/50 bg-surface p-4 text-red-500 shadow-lg active:scale-90">
              <X className="h-8 w-8" />
            </button>
            <button onClick={() => vote(top, true)} aria-label="Curti" className="rounded-full border-2 border-emerald-500/50 bg-surface p-4 text-emerald-500 shadow-lg active:scale-90">
              <Heart className="h-8 w-8 fill-emerald-500" />
            </button>
            <button onClick={() => openDetails(top)} aria-label="Detalhes" className="rounded-full border border-line bg-surface p-3 text-muted">
              <Info className="h-5 w-5" />
            </button>
          </div>
        </div>
      ) : (
        <EmptyState emoji="🎴" title="Acabaram as cartas!" text="Volte mais tarde para novas sugestões." />
      )}

      {found.length > 0 && (
        <>
          <SectionTitle>Vocês dois curtiram 💞</SectionTitle>
          <div className="grid grid-cols-3 gap-3 sm:grid-cols-5">
            {found.map((m) => {
              const item: TmdbItem = { ...m, id: m.tmdbId };
              return (
                <div key={m.id} className="animate-fade-up">
                  <button onClick={() => openDetails(item)} className="block w-full">
                    <Poster path={m.poster_path} title={m.title} mediaType={m.mediaType} className="aspect-[2/3] w-full rounded-xl ring-2 ring-pink-500/60" />
                  </button>
                  <button onClick={() => toPool(item, m.id)} className="mt-1 w-full rounded-lg bg-surface-2 py-1.5 text-[11px] font-bold">
                    + Roleta
                  </button>
                </div>
              );
            })}
          </div>
        </>
      )}

      {celebrate && (
        <Portal>
        <div className="animate-fade-in fixed inset-0 z-[85] flex flex-col items-center justify-center bg-black/90 px-6 text-center text-white" data-noswipe>
          <p className="animate-pop-in font-display text-7xl tracking-wider text-pink-400 drop-shadow-[0_0_20px_rgba(236,72,153,.7)]">MATCH!</p>
          <p className="mt-2 text-white/70">Vocês dois querem ver</p>
          <Poster path={celebrate.poster_path} title={celebrate.title} size="w500" className="animate-reveal-poster mt-5 aspect-[2/3] w-44 rounded-2xl" />
          <p className="mt-4 font-display text-3xl">{celebrate.title}</p>
          <div className="mt-6 flex w-full max-w-xs flex-col gap-2">
            <button onClick={() => tonight(celebrate, matchId(celebrate.mediaType, celebrate.id))} className="rounded-2xl bg-pink-500 py-3.5 font-bold">
              🍿 É esse que vamos ver hoje!
            </button>
            <button onClick={() => toPool(celebrate, matchId(celebrate.mediaType, celebrate.id))} className="rounded-2xl bg-white/10 py-3.5 font-bold">
              Guardar na roleta
            </button>
            <button onClick={() => setCelebrate(null)} className="py-2 text-sm text-white/60">
              Continuar deslizando
            </button>
          </div>
        </div>
        </Portal>
      )}
    </div>
  );
}

const savedFromItem = (it: TmdbItem) => ({
  tmdbId: it.id,
  mediaType: it.mediaType,
  title: it.title,
  poster_path: it.poster_path,
  release_date: it.release_date,
  addedBy: "",
  status: "pool" as const,
});

function SwipeCard({
  item,
  hint,
  onVote,
  onInfo,
}: {
  item: TmdbItem;
  hint?: string;
  onVote: (like: boolean) => void;
  onInfo: () => void;
}) {
  const [pos, setPos] = useState({ x: 0, y: 0 });
  const [dragging, setDragging] = useState(false);
  const [leaving, setLeaving] = useState<0 | 1 | -1>(0);
  const start = useRef<{ x: number; y: number } | null>(null);
  const lastMove = useRef({ x: 0, y: 0 });

  const release = () => {
    setDragging(false);
    start.current = null;
    if (Math.abs(pos.x) > 100) {
      const dir = pos.x > 0 ? 1 : -1;
      setLeaving(dir);
      setTimeout(() => onVote(dir === 1), 220);
    } else {
      setPos({ x: 0, y: 0 });
    }
  };

  const x = leaving ? leaving * 600 : pos.x;
  const likeOpacity = Math.min(1, Math.max(0, x / 100));
  const nopeOpacity = Math.min(1, Math.max(0, -x / 100));

  return (
    <div
      data-noswipe
      className="absolute inset-0 touch-none select-none overflow-hidden rounded-3xl shadow-2xl ring-1 ring-white/10"
      style={{
        transform: `translate(${x}px, ${pos.y}px) rotate(${x / 18}deg)`,
        transition: dragging ? "none" : "transform .25s ease-out",
      }}
      onPointerDown={(e) => {
        start.current = { x: e.clientX, y: e.clientY };
        lastMove.current = { x: 0, y: 0 };
        setDragging(true);
        (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
      }}
      onPointerMove={(e) => {
        if (!start.current) return;
        const next = { x: e.clientX - start.current.x, y: (e.clientY - start.current.y) * 0.3 };
        lastMove.current = next;
        setPos(next);
      }}
      onPointerUp={release}
      onPointerCancel={release}
      onClick={() => {
        // abre detalhes só num toque "parado" (sem arrasto), via click para evitar clique fantasma
        if (Math.abs(lastMove.current.x) < 5 && Math.abs(lastMove.current.y) < 5) onInfo();
      }}
    >
      <Poster path={item.poster_path} title={item.title} size="w500" className="h-full w-full" />
      <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black via-black/70 to-transparent p-4 pt-16 text-white">
        {hint && <span className="mb-2 inline-block rounded-full bg-pink-500 px-2.5 py-0.5 text-xs font-bold">{hint}</span>}
        <p className="font-display text-3xl leading-none">{item.title}</p>
        <p className="mt-1 flex items-center gap-2 text-xs text-white/70">
          {yearOf(item.release_date)} · {item.mediaType === "tv" ? "Série" : "Filme"}
          {item.vote_average > 0 && (
            <span className="flex items-center gap-0.5 text-yellow-400">
              <Star className="h-3 w-3 fill-yellow-400" /> {item.vote_average.toFixed(1)}
            </span>
          )}
        </p>
        {item.overview && <p className="mt-1.5 line-clamp-3 text-xs text-white/80">{item.overview}</p>}
      </div>
      <span style={{ opacity: likeOpacity }} className="absolute left-5 top-6 -rotate-12 rounded-lg border-4 border-emerald-400 px-3 py-1 font-display text-4xl text-emerald-400">
        CURTI
      </span>
      <span style={{ opacity: nopeOpacity }} className="absolute right-5 top-6 rotate-12 rounded-lg border-4 border-red-500 px-3 py-1 font-display text-4xl text-red-500">
        NÃO
      </span>
    </div>
  );
}
