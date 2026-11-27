import { useEffect, useState } from "react";
import {
  CheckCircle,
  Clock,
  Minus,
  PlayCircle,
  Plus,
  Star,
  Trash2,
} from "lucide-react";
import { useApp } from "../context";
import {
  addMovie,
  markWatched,
  removeMovie,
  restoreMovie,
  setProgress,
} from "../lib/db";
import { formatDate, formatMonthShort } from "../lib/dates";
import { details, formatRuntime, GENRE_NAMES, img, yearOf } from "../lib/tmdb";
import type { SavedMovie, TmdbDetails, TmdbItem } from "../types";
import { RatingPanel } from "./RatingPanel";
import { SagaTimeline } from "./Saga";
import { sagaOf, type SagaInfo } from "../lib/saga";
import { Poster, Sheet } from "./ui";
import { haptic } from "../lib/feedback";
import { flyToTab } from "../lib/fly";

export function MovieDetailsSheet({
  item: initial,
  savedId,
  onClose,
}: {
  item: TmdbItem;
  savedId?: string;
  onClose: () => void;
}) {
  const app = useApp();
  const { movies, settings, user, openTrailer, run, toast, setTab, afterWatched } = app;
  const [item, setItem] = useState(initial);
  const [currentSavedId, setCurrentSavedId] = useState(savedId);
  const [info, setInfo] = useState<TmdbDetails | null>(null);
  const [error, setError] = useState(false);
  const [saga, setSaga] = useState<SagaInfo | null>(null);

  useEffect(() => {
    if (item.mediaType !== "movie") return;
    let alive = true;
    sagaOf(item.id)
      .then((s) => alive && setSaga(s))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [item.id, item.mediaType]);

  useEffect(() => {
    let alive = true;
    details(item.id, item.mediaType)
      .then((d) => alive && setInfo(d))
      .catch(() => alive && setError(true));
    return () => {
      alive = false;
    };
  }, [item.id, item.mediaType]);

  const sameTitle = movies.filter(
    (m) => m.tmdbId === item.id && (m.mediaType ?? "movie") === item.mediaType,
  );
  const saved: SavedMovie | undefined =
    sameTitle.find((m) => m.id === currentSavedId) ??
    sameTitle.find((m) => m.status === "pool") ??
    sameTitle[0];
  const watchedBefore = sameTitle.find((m) => m.status === "watched");

  const d = info ?? null;
  const backdrop = img(d?.backdrop_path ?? item.backdrop_path, "w780");
  const genres = d?.genres ?? item.genre_ids.map((g) => GENRE_NAMES[g]).filter(Boolean);
  const ours = new Set(settings.streamings);

  const add = async (status: "pool" | "watched") => {
    haptic.medium();
    const id = await run(() => addMovie(user, d ?? item, status));
    if (!id) return;
    if (status === "watched")
      afterWatched({ tmdbId: item.id, title: item.title, mediaType: item.mediaType, addedByUid: user.uid });
    toast({
      emoji: status === "pool" ? "🎬" : "✅",
      text: status === "pool" ? `"${item.title}" entrou na roleta` : `"${item.title}" foi para o histórico`,
      action: { label: "Desfazer", run: () => void removeMovie(id) },
    });
    onClose();
  };

  const remove = async (m: SavedMovie) => {
    haptic.warn();
    await run(() => removeMovie(m.id));
    toast({
      emoji: "🗑️",
      text: `"${m.title}" removido`,
      action: { label: "Desfazer", run: () => void restoreMovie(m) },
    });
    onClose();
  };

  return (
    <Sheet onClose={onClose} full>
      {/* Capa */}
      <div className="relative -mt-6">
        <div className="relative h-56 w-full overflow-hidden sm:h-72">
          {backdrop ? (
            <img src={backdrop} alt="" className="animate-fade-in h-full w-full object-cover" />
          ) : (
            <div className="h-full w-full bg-gradient-to-br from-accent/40 to-accent-2/30" />
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-surface via-surface/40 to-transparent" />
        </div>
        <div className="relative -mt-24 flex gap-4 px-5" data-sheet-poster>
          <Poster
            path={item.poster_path}
            title={item.title}
            mediaType={item.mediaType}
            className="aspect-[2/3] w-28 shrink-0 rounded-xl shadow-2xl ring-1 ring-white/10"
          />
          <div className="flex min-w-0 flex-col justify-end pb-1">
            <h2 className="font-display text-3xl leading-none tracking-wide">{item.title}</h2>
            <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted">
              <span>{yearOf(item.release_date) || "—"}</span>
              {d?.runtime ? (
                <span className="flex items-center gap-0.5">
                  · <Clock className="h-3 w-3" /> {formatRuntime(d.runtime)}
                  {item.mediaType === "tv" && "/ep"}
                </span>
              ) : null}
              {d?.seasons ? <span>· {d.seasons} temporada(s)</span> : null}
              {d?.certification && (
                <span className="rounded border border-line px-1 font-bold">{d.certification}</span>
              )}
              {item.vote_average > 0 && (
                <span className="flex items-center gap-0.5 font-bold text-yellow-500">
                  <Star className="h-3 w-3 fill-yellow-500" /> {item.vote_average.toFixed(1)}
                </span>
              )}
            </div>
          </div>
        </div>
      </div>

      <div className="space-y-5 px-5 pb-8 pt-4">
        {genres.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {genres.map((g) => (
              <span key={g} className="rounded-full bg-surface-2 px-2.5 py-1 text-xs">
                {g}
              </span>
            ))}
          </div>
        )}

        {/* Avisos de duplicado */}
        {saved?.status === "pool" && (
          <p className="rounded-xl bg-accent/10 px-3 py-2 text-sm">
            🎬 Já está na roleta, na lista {saved.addedByUid === user.uid ? "sua" : `de ${saved.addedBy}`}.
          </p>
        )}
        {watchedBefore && (
          <p className="rounded-xl bg-emerald-500/10 px-3 py-2 text-sm">
            ✅ Vocês já assistiram em {formatMonthShort(watchedBefore.watchedAt)}.
          </p>
        )}

        {/* Ações */}
        <div className="grid grid-cols-2 gap-2">
          {!saved && (
            <>
              <button
                onClick={() => add("pool")}
                className="flex items-center justify-center gap-1.5 rounded-2xl bg-accent py-3.5 text-sm font-bold text-white shadow-lg shadow-accent/30 active:scale-95"
              >
                <Plus className="h-4 w-4" /> Adicionar à roleta
              </button>
              <button
                onClick={() => add("watched")}
                className="flex items-center justify-center gap-1.5 rounded-2xl bg-emerald-600 py-3.5 text-sm font-bold text-white active:scale-95"
              >
                <CheckCircle className="h-4 w-4" /> Já assistimos
              </button>
            </>
          )}
          {saved?.status === "pool" && (
            <>
              <button
                onClick={async () => {
                  haptic.success();
                  const flying = flyToTab(document.querySelector("[data-sheet-poster]"), "historico");
                  onClose();
                  const ok = await run(() => markWatched(saved).then(() => true));
                  await flying;
                  if (ok) afterWatched(saved);
                  toast({ emoji: "✅", text: "Movido para o histórico. Dê sua nota! ⭐" });
                  setTab("historico");
                }}
                className="flex items-center justify-center gap-1.5 rounded-2xl bg-emerald-600 py-3.5 text-sm font-bold text-white active:scale-95"
              >
                <CheckCircle className="h-4 w-4" /> Já assistimos
              </button>
              {saved.addedByUid === user.uid ? (
                <button
                  onClick={() => remove(saved)}
                  className="flex items-center justify-center gap-1.5 rounded-2xl bg-surface-2 py-3.5 text-sm font-bold text-red-500 active:scale-95"
                >
                  <Trash2 className="h-4 w-4" /> Tirar da lista
                </button>
              ) : (
                <div />
              )}
            </>
          )}
          {saved?.status === "watched" && !sameTitle.some((m) => m.status === "pool") && (
            <button
              onClick={() => add("pool")}
              className="col-span-2 flex items-center justify-center gap-1.5 rounded-2xl bg-surface-2 py-3 text-sm font-bold active:scale-95"
            >
              <Plus className="h-4 w-4" /> Rever? Adicionar à roleta de novo
            </button>
          )}
          {d?.trailerKey && (
            <button
              onClick={() => openTrailer(d.trailerKey!)}
              className="col-span-2 flex items-center justify-center gap-2 rounded-2xl border border-red-500/40 py-3 text-sm font-bold text-red-500 active:scale-95"
            >
              <PlayCircle className="h-5 w-5" /> Ver trailer
            </button>
          )}
        </div>

        {/* Progresso de série */}
        {saved && item.mediaType === "tv" && (
          <SeriesProgress movie={saved} />
        )}

        {/* Notas */}
        {saved?.status === "watched" && (
          <div>
            <p className="mb-2 text-xs text-muted">
              Assistido em {formatDate(saved.watchedAt)} · indicado por {saved.addedBy}
            </p>
            <RatingPanel movie={saved} />
          </div>
        )}

        {/* Onde assistir */}
        {d && (
          <div>
            <h3 className="mb-2 text-xs font-bold uppercase tracking-wider text-muted">Onde assistir</h3>
            {d.providers.length ? (
              <div className="flex flex-wrap gap-2">
                {d.providers.map((p) => (
                  <div
                    key={p.provider_id}
                    className={`flex items-center gap-2 rounded-xl border py-1 pl-1 pr-2.5 text-xs ${ours.has(p.provider_id) ? "border-emerald-500 bg-emerald-500/10 font-bold" : "border-line"}`}
                  >
                    <img src={img(p.logo_path, "w92")!} alt="" className="h-7 w-7 rounded-lg" />
                    {p.provider_name}
                    {ours.has(p.provider_id) && " ✅"}
                  </div>
                ))}
              </div>
            ) : d.rentProviders.length ? (
              <p className="text-sm text-muted">
                💰 Só para alugar/comprar: {d.rentProviders.slice(0, 4).map((p) => p.provider_name).join(", ")}
              </p>
            ) : (
              <p className="text-sm text-muted">Não encontramos em nenhum streaming no Brasil.</p>
            )}
          </div>
        )}

        {(d?.overview || item.overview) && (
          <div>
            <h3 className="mb-1 text-xs font-bold uppercase tracking-wider text-muted">Sinopse</h3>
            <p className="text-sm leading-relaxed">{d?.overview || item.overview}</p>
          </div>
        )}

        {!d && !error && (
          <div className="space-y-2">
            <div className="skeleton h-4 w-full rounded" />
            <div className="skeleton h-4 w-5/6 rounded" />
            <div className="skeleton h-4 w-2/3 rounded" />
          </div>
        )}

        {saga && (
          <div>
            <h3 className="mb-2 text-xs font-bold uppercase tracking-wider text-muted">
              🎞️ Saga {saga.name} · {saga.index + 1} de {saga.parts.length}
            </h3>
            <SagaTimeline
              parts={saga.parts}
              currentId={item.id}
              onPick={(p) => {
                if (p.id === item.id) return;
                setInfo(null);
                setSaga(null);
                setCurrentSavedId(undefined);
                setItem(p);
              }}
            />
          </div>
        )}

        {d && d.cast.length > 0 && (
          <div>
            <h3 className="mb-2 text-xs font-bold uppercase tracking-wider text-muted">Elenco</h3>
            <div className="no-scrollbar -mx-5 flex gap-3 overflow-x-auto px-5" data-noswipe>
              {d.cast.map((c) => (
                <div key={c.id} className="w-20 shrink-0 text-center">
                  <Poster path={c.profile_path} title={c.name} size="w185" className="mx-auto h-20 w-20 rounded-full" />
                  <p className="mt-1 line-clamp-1 text-xs font-semibold">{c.name}</p>
                  <p className="line-clamp-1 text-[10px] text-muted">{c.character}</p>
                </div>
              ))}
            </div>
          </div>
        )}

        {d && d.recommendations.length > 0 && (
          <div>
            <h3 className="mb-2 text-xs font-bold uppercase tracking-wider text-muted">Parecidos</h3>
            <div className="no-scrollbar -mx-5 flex gap-3 overflow-x-auto px-5" data-noswipe>
              {d.recommendations.map((r) => (
                <button
                  key={`${r.mediaType}-${r.id}`}
                  onClick={() => {
                    setInfo(null);
                    setSaga(null);
                    setCurrentSavedId(undefined);
                    setItem(r);
                  }}
                  className="w-24 shrink-0 text-left"
                >
                  <Poster path={r.poster_path} title={r.title} mediaType={r.mediaType} className="aspect-[2/3] w-24 rounded-xl" />
                  <p className="mt-1 line-clamp-2 text-xs">{r.title}</p>
                </button>
              ))}
            </div>
          </div>
        )}

        {saved?.status === "watched" && (
          <button
            onClick={() => remove(saved)}
            className="flex w-full items-center justify-center gap-1.5 rounded-2xl py-3 text-sm font-semibold text-red-500"
          >
            <Trash2 className="h-4 w-4" /> Apagar do histórico
          </button>
        )}
      </div>
    </Sheet>
  );
}

function Step({ label, value, onDec, onInc }: { label: string; value: number; onDec: () => void; onInc: () => void }) {
  return (
    <div className="flex items-center gap-2">
      <span className="w-20 text-xs text-muted">{label}</span>
      <button onClick={onDec} className="rounded-lg bg-surface p-1.5" aria-label={`Diminuir ${label}`}>
        <Minus className="h-4 w-4" />
      </button>
      <span className="w-8 text-center font-display text-2xl">{value}</span>
      <button onClick={onInc} className="rounded-lg bg-surface p-1.5" aria-label={`Aumentar ${label}`}>
        <Plus className="h-4 w-4" />
      </button>
    </div>
  );
}

function SeriesProgress({ movie }: { movie: SavedMovie }) {
  const { run } = useApp();
  const p = movie.progress ?? { season: 1, episode: 1 };
  const set = (s: number, e: number) => {
    haptic.light();
    void run(() => setProgress(movie.id, s, e));
  };
  return (
    <div className="rounded-2xl border border-line bg-surface-2 p-4">
      <p className="mb-3 text-xs font-bold uppercase tracking-wider text-muted">
        📺 Onde vocês pararam: S{String(p.season).padStart(2, "0")}E{String(p.episode).padStart(2, "0")}
      </p>
      <div className="space-y-2">
        <Step label="Temporada" value={p.season} onDec={() => set(p.season - 1, 1)} onInc={() => set(p.season + 1, 1)} />
        <Step label="Episódio" value={p.episode} onDec={() => set(p.season, p.episode - 1)} onInc={() => set(p.season, p.episode + 1)} />
      </div>
    </div>
  );
}

