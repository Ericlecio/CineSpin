import { useEffect, useMemo, useRef, useState } from "react";
import confetti from "canvas-confetti";
import {
  CalendarHeart,
  CheckCircle,
  Crown,
  Hand,
  Lock,
  PlayCircle,
  Share2,
  SlidersHorizontal,
} from "lucide-react";
import { savedToItem, useApp } from "../context";
import { Wheel, type WheelHandle } from "../components/Wheel";
import { InviteCard, InviteSheet } from "../components/Invite";
import { InstallCard } from "../components/Install";
import { Chip, EmptyState, Portal, Poster } from "../components/ui";
import { FriendlyError, markWatched, selectWinner, vetoSelection } from "../lib/db";
import { isoWeek } from "../lib/dates";
import { haptic, playWin, unlockAudio } from "../lib/feedback";
import { flyToTab } from "../lib/fly";
import { pickWeighted, shuffle, SPIN_MODES, weigh, type SpinMode, type Weighted } from "../lib/random";
import { details, formatRuntime, img, yearOf } from "../lib/tmdb";
import { genresOf } from "../lib/stats";
import { useLocalState } from "../hooks/usePrefs";
import type { Provider, SavedMovie } from "../types";

type RuntimeFilter = "any" | "120" | "100";

export function SpinTab() {
  const app = useApp();
  const { pool, watched, user, partner, roulette, lockedMovie, selectedMovie, season, settings, run, setTab } = app;

  const [mode, setMode] = useLocalState<SpinMode>("spinMode", "justo");
  const [boost, setBoost] = useLocalState("boostForgotten", false);
  const [runtimeF, setRuntimeF] = useState<RuntimeFilter>("any");
  const [genreF, setGenreF] = useState<string | null>(null);
  const [oursOnly, setOursOnly] = useState(false);
  const [showFilters, setShowFilters] = useState(false);
  const [providerMap, setProviderMap] = useState<Record<string, number[]>>({});

  const [spinning, setSpinning] = useState(false);
  const [frozen, setFrozen] = useState<Weighted[] | null>(null);
  const [reveal, setReveal] = useState<SavedMovie | null>(null);
  const wheel = useRef<WheelHandle>(null);

  // Busca os streamings dos filmes só quando o filtro "nossos streamings" é ligado
  useEffect(() => {
    if (!oursOnly) return;
    const missing = pool.filter((m) => !(m.id in providerMap));
    if (!missing.length) return;
    let alive = true;
    Promise.all(
      missing.map((m) =>
        details(m.tmdbId, m.mediaType ?? "movie")
          .then((d) => [m.id, d.providers.map((p: Provider) => p.provider_id)] as const)
          .catch(() => [m.id, [] as number[]] as const),
      ),
    ).then((entries) => alive && setProviderMap((prev) => ({ ...prev, ...Object.fromEntries(entries) })));
    return () => {
      alive = false;
    };
  }, [oursOnly, pool, providerMap]);

  const genres = useMemo(
    () => [...new Set(pool.flatMap(genresOf))].sort(),
    [pool],
  );

  const candidates = useMemo(() => {
    const ours = new Set(settings.streamings);
    return pool.filter((m) => {
      if (runtimeF !== "any" && m.runtime && m.runtime > Number(runtimeF)) return false;
      if (genreF && !genresOf(m).includes(genreF)) return false;
      if (oursOnly && ours.size && !(providerMap[m.id] ?? []).some((p) => ours.has(p))) return false;
      return true;
    });
  }, [pool, runtimeF, genreF, oursOnly, providerMap, settings.streamings]);

  // Ordem visual embaralhada (muda quando a lista muda)
  const idsKey = candidates.map((m) => m.id).sort().join(",");
  const order = useMemo(() => shuffle(idsKey.split(",").filter(Boolean)), [idsKey]);

  const weighted = useMemo(() => {
    const byId = new Map(candidates.map((m) => [m.id, m]));
    const ordered = order.map((id) => byId.get(id)).filter((m): m is SavedMovie => !!m);
    return weigh(ordered, mode, boost, roulette?.lastWinnerOwnerUid);
  }, [candidates, order, mode, boost, roulette?.lastWinnerOwnerUid]);

  const display = frozen ?? weighted;
  const wheelItems = useMemo(
    () => display.map((w) => ({ id: w.movie.id, label: w.movie.title, weight: w.weight })),
    [display],
  );

  const spin = async () => {
    if (spinning || !weighted.length || lockedMovie || selectedMovie) return;
    unlockAudio();
    haptic.medium();
    const snapshot = weighted;
    const idx = pickWeighted(snapshot);
    setFrozen(snapshot);
    setSpinning(true);
    await wheel.current?.spin(idx);
    setSpinning(false);
    setFrozen(null);
    const winner = snapshot[idx].movie;
    const ok = await run(() => selectWinner(winner, user).then(() => true));
    if (!ok) return;
    playWin();
    haptic.success();
    confetti({ particleCount: 160, spread: 90, origin: { y: 0.6 }, colors: season.wheel, zIndex: 90 });
    setReveal(winner);
  };

  const active = lockedMovie ?? (spinning ? null : selectedMovie);
  const lastWatched = watched[0];
  const myCount = pool.filter((m) => m.addedByUid === user.uid).length;
  const chance = (uid: string) => {
    const total = display.reduce((s, w) => s + w.weight, 0);
    const part = display.filter((w) => w.movie.addedByUid === uid).reduce((s, w) => s + w.weight, 0);
    return total ? Math.round((part / total) * 100) : 0;
  };

  return (
    <div>
      <InstallCard />
      <InviteCard />

      {active ? (
        <ResultCard movie={active} locked={!!lockedMovie} />
      ) : pool.length === 0 ? (
        <EmptyState
          emoji="🎰"
          title="A roleta está vazia"
          text="Adicionem filmes e séries nas suas listas para começar a sortear."
          action={
            <button onClick={() => setTab("lista")} className="rounded-2xl bg-accent px-6 py-3 font-bold text-white">
              + Adicionar filmes
            </button>
          }
        />
      ) : (
        <div className="animate-fade-up">
          {/* Modos de sorteio */}
          <div className="no-scrollbar -mx-4 mb-3 flex items-center gap-2 overflow-x-auto px-4" data-noswipe>
            {(Object.keys(SPIN_MODES) as SpinMode[]).map((m) => (
              <Chip key={m} active={mode === m} onClick={() => setMode(m)}>
                {SPIN_MODES[m].label}
              </Chip>
            ))}
            <Chip active={boost} onClick={() => setBoost(!boost)}>
              ⏳ Esquecidos
            </Chip>
            <Chip active={showFilters || runtimeF !== "any" || !!genreF || oursOnly} onClick={() => setShowFilters(!showFilters)}>
              <SlidersHorizontal className="inline h-3 w-3" /> Filtros
            </Chip>
          </div>
          <p className="mb-3 text-xs text-muted">
            {SPIN_MODES[mode].desc}
            {boost && " · filmes há mais tempo na lista têm mais chance"}
          </p>

          {showFilters && (
            <div className="animate-fade-up mb-4 space-y-3 rounded-2xl border border-line bg-surface p-4">
              <div>
                <p className="mb-1.5 text-xs font-bold uppercase text-muted">Duração</p>
                <div className="flex gap-2">
                  <Chip active={runtimeF === "any"} onClick={() => setRuntimeF("any")}>Qualquer</Chip>
                  <Chip active={runtimeF === "120"} onClick={() => setRuntimeF("120")}>Até 2h</Chip>
                  <Chip active={runtimeF === "100"} onClick={() => setRuntimeF("100")}>Dia de semana (≤1h40)</Chip>
                </div>
              </div>
              {genres.length > 0 && (
                <div>
                  <p className="mb-1.5 text-xs font-bold uppercase text-muted">Gênero</p>
                  <div className="no-scrollbar flex gap-2 overflow-x-auto" data-noswipe>
                    <Chip active={!genreF} onClick={() => setGenreF(null)}>Todos</Chip>
                    {genres.map((g) => (
                      <Chip key={g} active={genreF === g} onClick={() => setGenreF(g)}>{g}</Chip>
                    ))}
                  </div>
                </div>
              )}
              <label className="flex items-center justify-between gap-3 text-sm">
                <span>
                  Só nos nossos streamings
                  {!settings.streamings.length && (
                    <span className="block text-xs text-muted">Escolha os streamings nas configurações (sua foto)</span>
                  )}
                </span>
                <input
                  type="checkbox"
                  checked={oursOnly}
                  disabled={!settings.streamings.length}
                  onChange={(e) => setOursOnly(e.target.checked)}
                  className="h-5 w-5 accent-[var(--accent)]"
                />
              </label>
            </div>
          )}

          {candidates.length === 0 ? (
            <EmptyState emoji="🔍" title="Nenhum filme com esses filtros" text="Afrouxe os filtros para girar." />
          ) : (
            <div className="mx-auto max-w-sm">
              <Wheel ref={wheel} items={wheelItems} colors={season.wheel} spinning={spinning} onHubClick={spin} />
              <button
                onClick={spin}
                disabled={spinning}
                className={`mt-6 w-full rounded-2xl bg-gradient-to-r from-accent to-accent-2 py-4 font-display text-2xl tracking-widest text-white shadow-xl shadow-accent/30 transition-transform active:scale-95 disabled:opacity-80 ${spinning ? "" : "animate-pulse-ring"}`}
              >
                {spinning ? "Girando…" : "Girar roleta!"}
              </button>
              <div className="mt-3 flex justify-between text-xs text-muted">
                <span>
                  Você: {myCount} · {chance(user.uid)}% de chance
                </span>
                {partner && (
                  <span>
                    {partner.name}: {pool.length - myCount} · {chance(partner.uid)}%
                  </span>
                )}
              </div>
            </div>
          )}

          {lastWatched && (
            <button
              onClick={() => app.openDetails(savedToItem(lastWatched), lastWatched)}
              className="mt-8 flex w-full items-center gap-3 rounded-2xl border border-line bg-surface/80 p-3 text-left"
            >
              <Poster path={lastWatched.poster_path} title={lastWatched.title} size="w92" className="h-14 w-10 shrink-0 rounded-lg" />
              <div className="min-w-0 flex-1">
                <p className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-emerald-500">
                  <CheckCircle className="h-3 w-3" /> Último assistido
                </p>
                <p className="line-clamp-1 text-sm font-bold">{lastWatched.title}</p>
              </div>
            </button>
          )}
        </div>
      )}

      {reveal && <RevealOverlay movie={reveal} onClose={() => setReveal(null)} />}
    </div>
  );
}

/* --------------------------- Revelação do filme -------------------------- */

function RevealOverlay({ movie, onClose }: { movie: SavedMovie; onClose: () => void }) {
  const backdrop = img(movie.backdrop_path, "w1280");
  return (
    <Portal>
    <div className="animate-fade-in fixed inset-0 z-[85] flex flex-col items-center justify-center overflow-hidden bg-black px-6 text-center text-white" onClick={onClose} data-noswipe>
      {backdrop && <img src={backdrop} alt="" className="absolute inset-0 h-full w-full scale-110 object-cover opacity-40 blur-md" />}
      <div className="absolute inset-0 bg-gradient-to-b from-black/70 via-black/30 to-black/90" />
      <div className="relative flex flex-col items-center">
        <p className="animate-fade-up mb-5 text-sm uppercase tracking-[0.3em] text-white/70">E o filme de hoje é…</p>
        <Poster
          path={movie.poster_path}
          title={movie.title}
          size="w500"
          className="animate-reveal-poster aspect-[2/3] w-52 rounded-2xl shadow-[0_0_60px_rgba(255,255,255,.25)] [animation-delay:.3s]"
        />
        <h2 className="animate-fade-up mt-6 font-display text-5xl leading-none tracking-wide [animation-delay:.9s]">{movie.title}</h2>
        <p className="animate-fade-up mt-2 text-sm text-white/70 [animation-delay:1.1s]">
          {yearOf(movie.release_date)} · da lista de {movie.addedBy}
        </p>
        <button className="animate-fade-up mt-8 rounded-full bg-white px-8 py-3 font-bold text-black [animation-delay:1.3s]">
          Bora! 🍿
        </button>
      </div>
    </div>
    </Portal>
  );
}

/* ---------------------------- Card do resultado -------------------------- */

function ResultCard({ movie, locked }: { movie: SavedMovie; locked: boolean }) {
  const { user, me, roulette, settings, run, toast, openTrailer, openDetails, setTab, afterWatched } = useApp();
  const [info, setInfo] = useState<Awaited<ReturnType<typeof details>> | null>(null);
  const [confirmVeto, setConfirmVeto] = useState(false);
  const [inviteOpen, setInviteOpen] = useState(false);

  useEffect(() => {
    let alive = true;
    details(movie.tmdbId, movie.mediaType ?? "movie")
      .then((d) => alive && setInfo(d))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [movie.tmdbId, movie.mediaType]);

  useEffect(() => {
    if (!confirmVeto) return;
    const t = setTimeout(() => setConfirmVeto(false), 3000);
    return () => clearTimeout(t);
  }, [confirmVeto]);

  const vetoUsed = me?.vetoWeek === isoWeek();
  const canConfirm = !locked || roulette?.lockedByUid === user.uid;
  const ours = new Set(settings.streamings);
  const backdrop = img(movie.backdrop_path ?? info?.backdrop_path, "w780");

  const share = async () => {
    const text = `🎬 Hoje no CineSpin: ${movie.title} (${yearOf(movie.release_date)})`;
    try {
      if (navigator.share) await navigator.share({ title: "CineSpin", text });
      else {
        await navigator.clipboard.writeText(text);
        toast({ emoji: "📋", text: "Copiado! É só colar no WhatsApp" });
      }
    } catch {
      /* cancelado */
    }
  };

  const veto = async () => {
    if (!confirmVeto) {
      haptic.warn();
      setConfirmVeto(true);
      return;
    }
    setConfirmVeto(false);
    try {
      await vetoSelection(user);
      toast({ emoji: "🙅", text: `Vetado! Girem de novo.` });
    } catch (e) {
      toast({ tone: "error", text: e instanceof FriendlyError ? e.message : "Não deu para vetar agora." });
    }
  };

  return (
    <div data-result-card className={`animate-pop-in relative overflow-hidden rounded-3xl border-2 ${locked ? "border-yellow-400" : "border-accent/50"} bg-surface shadow-2xl`}>
      {backdrop && (
        <div className="absolute inset-x-0 top-0 h-64">
          <img src={backdrop} alt="" className="h-full w-full object-cover opacity-60" />
          <div className="absolute inset-0 bg-gradient-to-b from-transparent via-surface/60 to-surface" />
        </div>
      )}
      <div className="relative flex flex-col items-center px-5 pb-6 pt-6 text-center">
        {locked ? (
          <div className="mb-4 flex items-center gap-2 rounded-full bg-gradient-to-r from-yellow-300 to-yellow-500 px-4 py-1.5 text-sm font-extrabold text-black shadow-lg shadow-yellow-500/30">
            <Crown className="h-4 w-4" /> Ingresso Dourado de {roulette?.lockedByName}!
          </div>
        ) : (
          <p className="mb-3 rounded-full bg-black/40 px-3 py-1 text-xs font-bold uppercase tracking-widest text-white backdrop-blur">
            🎰 Sorteado {roulette?.selectedByName ? `por ${roulette.selectedByName}` : ""}
          </p>
        )}

        <button onClick={() => openDetails(savedToItem(movie), movie)} data-poster>
          <Poster path={movie.poster_path} title={movie.title} size="w500" mediaType={movie.mediaType} className="aspect-[2/3] w-44 rounded-2xl shadow-2xl ring-1 ring-white/10" />
        </button>
        <h2 className={`mt-4 font-display text-4xl leading-none tracking-wide ${locked ? "text-yellow-500" : ""}`}>{movie.title}</h2>
        <p className="mt-1.5 text-sm text-muted">
          {yearOf(movie.release_date)}
          {info?.runtime ? ` · ${formatRuntime(info.runtime)}` : ""} · da lista de <b className="text-fg">{movie.addedBy}</b>
        </p>

        {info && (
          <div className="mt-4 flex flex-wrap justify-center gap-2">
            {info.providers.length ? (
              info.providers.map((p) => (
                <img
                  key={p.provider_id}
                  src={img(p.logo_path, "w92")!}
                  title={p.provider_name}
                  alt={p.provider_name}
                  className={`h-9 w-9 rounded-xl ${ours.has(p.provider_id) ? "ring-2 ring-emerald-500 ring-offset-2 ring-offset-surface" : "opacity-80"}`}
                />
              ))
            ) : (
              <span className="text-xs text-muted">
                {info.rentProviders.length ? "💰 Só para alugar/comprar" : "Não encontramos em streamings no Brasil"}
              </span>
            )}
          </div>
        )}

        <div className="mt-5 flex w-full max-w-md flex-col gap-2.5">
          {canConfirm ? (
            <button
              onClick={async (e) => {
                haptic.success();
                const card = (e.currentTarget as HTMLElement).closest("[data-result-card]");
                const flying = flyToTab(card?.querySelector("[data-poster]"), "historico");
                const ok = await run(() => markWatched(movie).then(() => true));
                await flying;
                if (ok) afterWatched(movie);
                toast({ emoji: "✅", text: "Boa sessão! Agora deem as notas ⭐" });
                setTab("historico");
              }}
              className="flex items-center justify-center gap-2 rounded-2xl bg-emerald-600 py-4 font-bold text-white shadow-lg shadow-emerald-900/30 active:scale-95"
            >
              <CheckCircle className="h-5 w-5" /> {locked ? "Confirmar sessão (desbloquear)" : "Já assistimos!"}
            </button>
          ) : (
            <div className="flex items-center justify-center gap-2 rounded-2xl border border-line bg-surface-2 py-4 text-sm font-bold text-muted">
              <Lock className="h-4 w-4" /> Esperando {roulette?.lockedByName} confirmar…
            </div>
          )}

          <div className="grid grid-cols-3 gap-2">
            {info?.trailerKey ? (
              <SmallAction icon={<PlayCircle className="h-5 w-5 text-red-500" />} label="Trailer" onClick={() => openTrailer(info.trailerKey!)} />
            ) : (
              <SmallAction icon={<PlayCircle className="h-5 w-5 opacity-40" />} label="Sem trailer" disabled />
            )}
            <SmallAction icon={<CalendarHeart className="h-5 w-5 text-accent-2" />} label="Marcar" onClick={() => setInviteOpen(true)} />
            <SmallAction icon={<Share2 className="h-5 w-5 text-accent" />} label="Enviar" onClick={share} />
          </div>

          {!locked && (
            <button
              onClick={veto}
              disabled={vetoUsed}
              className={`flex items-center justify-center gap-2 rounded-2xl border py-3 text-sm font-bold transition-colors disabled:opacity-40 ${confirmVeto ? "border-red-500 bg-red-500 text-white" : "border-line text-muted"}`}
            >
              <Hand className="h-4 w-4" />
              {vetoUsed
                ? "Você já usou seu veto desta semana"
                : confirmVeto
                  ? "Toque de novo para vetar"
                  : "Vetar (1 por semana)"}
            </button>
          )}
        </div>
      </div>
      {inviteOpen && <InviteSheet movieTitle={movie.title} runtime={info?.runtime} onClose={() => setInviteOpen(false)} />}
    </div>
  );
}

function SmallAction({ icon, label, onClick, disabled }: { icon: React.ReactNode; label: string; onClick?: () => void; disabled?: boolean }) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      className="flex flex-col items-center gap-1 rounded-2xl bg-surface-2 py-3 text-xs font-semibold active:scale-95 disabled:text-muted"
    >
      {icon}
      {label}
    </button>
  );
}

