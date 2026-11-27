import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { onAuthStateChanged, signInWithEmailAndPassword, signInWithPopup, signOut, type User } from "firebase/auth";
import { auth, db, DEV_PASSWORD, googleProvider, USE_EMULATORS } from "./lib/firebase";
import { collection, onSnapshot, query, where } from "firebase/firestore";
import { checkAccess, clearSequel, ensureProfile, FriendlyError, queueSequelFor } from "./lib/db";
import { seasonFor, SEASONS, type SeasonId } from "./lib/seasons";
import { unlockAudio } from "./lib/feedback";
import { pushConfigured } from "./lib/push";
import { AppContext, type AppContextValue, type ToastInput } from "./context";
import { useCineData, type Activity } from "./hooks/useCineData";
import { useLocalState, useTheme, type ThemeMode } from "./hooks/usePrefs";
import { useSwipeNav } from "./hooks/useSwipe";
import { Ambience, BottomNav, Header, SplashSkeleton, Toasts, TrailerModal, type ToastItem } from "./components/chrome";
import { TABS } from "./components/tabsConfig";
import { useNow } from "./hooks/useNow";
import { MovieDetailsSheet } from "./components/MovieDetails";
import { SettingsSheet } from "./components/SettingsSheet";
import { Wrapped } from "./components/Wrapped";
import { SequelSheet } from "./components/Saga";
import { findNextInSaga, type SequelSuggestion, type WatchedRef } from "./lib/saga";
import { GoogleIcon } from "./components/ui";
import { SpinTab } from "./tabs/SpinTab";
import { ListTab } from "./tabs/ListTab";
import { MatchTab } from "./tabs/MatchTab";
import { HistoryTab } from "./tabs/HistoryTab";
import { StatsTab } from "./tabs/StatsTab";
import type { SavedMovie, TabId, TmdbItem } from "./types";

type AuthState = { status: "loading" } | { status: "out"; denied?: string } | { status: "in"; user: User };

export default function App() {
  const [auth_, setAuth] = useState<AuthState>({ status: "loading" });
  const [themeMode, setThemeMode] = useLocalState<ThemeMode>("theme", "system");
  const dark = useTheme(themeMode);

  useEffect(
    () =>
      onAuthStateChanged(auth, async (u) => {
        if (!u) {
          setAuth((prev) => (prev.status === "out" ? prev : { status: "out" }));
          return;
        }
        setAuth({ status: "loading" });
        if (await checkAccess(u)) {
          await ensureProfile(u).catch(() => {});
          setAuth({ status: "in", user: u });
        } else {
          await signOut(auth);
          setAuth({ status: "out", denied: u.email ?? "este e-mail" });
        }
      }),
    [],
  );

  if (auth_.status === "loading") return <SplashSkeleton />;
  if (auth_.status === "out") return <Login denied={auth_.denied} />;
  return <Shell user={auth_.user} dark={dark} themeMode={themeMode} setThemeMode={setThemeMode} />;
}

/* --------------------------------- Login --------------------------------- */

function Login({ denied }: { denied?: string }) {
  const [busy, setBusy] = useState(false);
  return (
    <div className="film-grain relative flex min-h-dvh flex-col items-center justify-center overflow-hidden bg-black px-6 text-center text-white">
      <div className="absolute -left-20 top-10 h-72 w-72 rounded-full bg-blue-600/30 blur-3xl" />
      <div className="absolute -right-20 bottom-10 h-72 w-72 rounded-full bg-pink-600/30 blur-3xl" />
      <div className="animate-fade-up relative flex w-full max-w-sm flex-col items-center">
        <span className="mb-4 text-7xl drop-shadow-[0_0_30px_rgba(59,130,246,.6)]">🎬</span>
        <h1 className="font-display text-7xl leading-none tracking-wider">
          <span className="bg-gradient-to-r from-blue-400 to-pink-400 bg-clip-text text-transparent">CineSpin</span>
        </h1>
        <p className="mb-10 mt-2 text-white/60">A roleta de filmes do casal</p>
        {denied && (
          <p className="mb-4 w-full rounded-2xl border border-red-500/40 bg-red-500/10 p-3 text-sm text-red-200">
            🚫 Acesso negado para {denied}.
          </p>
        )}
        {USE_EMULATORS ? (
          <DevLogin />
        ) : (
          <button
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              try {
                await signInWithPopup(auth, googleProvider);
              } catch {
                /* popup fechado */
              } finally {
                setBusy(false);
              }
            }}
            className="flex w-full items-center justify-center gap-3 rounded-2xl bg-white py-4 font-bold text-zinc-900 shadow-xl transition-transform active:scale-95 disabled:opacity-60"
          >
            <GoogleIcon /> {busy ? "Entrando…" : "Entrar com Google"}
          </button>
        )}
      </div>
    </div>
  );
}

/** Login do ambiente de testes: entra como qualquer um dos dois, sem Google. */
function DevLogin() {
  const [error, setError] = useState<string | null>(null);
  const emails = String(import.meta.env.VITE_ALLOWED_EMAILS ?? "")
    .split(",")
    .map((e) => e.trim())
    .filter(Boolean);
  return (
    <div className="w-full space-y-2">
      <p className="mb-3 rounded-2xl border border-amber-400/40 bg-amber-400/10 p-3 text-sm text-amber-200">
        🧪 <b>Ambiente de testes.</b> Banco local, nada aqui afeta o app de verdade.
      </p>
      {emails.map((email) => (
        <button
          key={email}
          onClick={async () => {
            setError(null);
            try {
              await signInWithEmailAndPassword(auth, email, DEV_PASSWORD);
            } catch {
              setError("Conta de teste não encontrada. Rode: npm run seed");
            }
          }}
          className="w-full rounded-2xl bg-white py-3.5 text-sm font-bold text-zinc-900 active:scale-95"
        >
          Entrar como {email}
        </button>
      ))}
      {error && <p className="pt-2 text-sm text-red-300">{error}</p>}
      <p className="pt-2 text-xs text-white/50">Dica: abra uma janela anônima para entrar como o outro e testar o casal.</p>
    </div>
  );
}

/* --------------------------------- Shell --------------------------------- */

function notifySystem(a: Activity) {
  // Com o push configurado, o próprio worker manda a notificação (evita duplicar)
  if (pushConfigured()) return;
  if (!document.hidden || !("Notification" in window) || Notification.permission !== "granted") return;
  const options = { body: a.text, icon: `${import.meta.env.BASE_URL}icon-192.png`, badge: `${import.meta.env.BASE_URL}icon-192.png`, tag: "cinespin" };
  navigator.serviceWorker?.ready
    .then((reg) => reg.showNotification(`CineSpin ${a.emoji}`, options))
    .catch(() => new Notification(`CineSpin ${a.emoji}`, options));
}

function Shell({
  user,
  dark,
  themeMode,
  setThemeMode,
}: {
  user: User;
  dark: boolean;
  themeMode: ThemeMode;
  setThemeMode: (m: ThemeMode) => void;
}) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const nextId = useRef(1);
  const dismiss = useCallback((id: number) => setToasts((t) => t.filter((x) => x.id !== id)), []);
  const toast = useCallback(
    (t: ToastInput) => {
      const id = nextId.current++;
      setToasts((list) => [...list.slice(-2), { ...t, id }]);
      setTimeout(() => dismiss(id), t.action ? 5500 : 3800);
    },
    [dismiss],
  );

  const onActivity = useCallback(
    (a: Activity) => {
      toast(a);
      notifySystem(a);
    },
    [toast],
  );
  const data = useCineData(user, onActivity);

  const [tab, setTabState] = useLocalState<TabId>("tab", "roleta");
  const [direction, setDirection] = useState<"left" | "right">("right");
  const setTab = useCallback(
    (t: TabId) => {
      const a = TABS.findIndex((x) => x.id === tab);
      const b = TABS.findIndex((x) => x.id === t);
      setDirection(b >= a ? "right" : "left");
      setTabState(t);
      window.scrollTo({ top: 0 });
    },
    [tab, setTabState],
  );

  const [details, setDetails] = useState<{ item: TmdbItem; savedId?: string; key: number } | null>(null);
  const [trailer, setTrailer] = useState<string | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [wrappedOpen, setWrappedOpen] = useState(false);
  // Sugestão de sequência: sempre para o DONO do filme (cada um mexe só na própria lista)
  const [sequel, setSequel] = useState<{ s: SequelSuggestion; docId: string | null } | null>(null);
  const moviesRef = useRef(data.movies);
  const partnerRef = useRef(data.partner);
  useEffect(() => {
    moviesRef.current = data.movies;
    partnerRef.current = data.partner;
  }, [data.movies, data.partner]);

  const afterWatched = useCallback(
    (movie: WatchedRef) => {
      findNextInSaga(movie, moviesRef.current)
        .then(async (s) => {
          if (!s) return;
          if (movie.addedByUid === user.uid) {
            // era da minha lista: pergunto para mim (depois do pôster "voar")
            setTimeout(() => setSequel({ s, docId: null }), 900);
            return;
          }
          // era da lista do par: a pergunta vai para o celular dele
          await queueSequelFor(user, movie.addedByUid, movie, s.next.title);
          const p = partnerRef.current;
          const to = p?.pronoun === "ela" ? "para a" : p?.pronoun === "ele" ? "para o" : "para";
          toast({ emoji: "🎞️", text: `Tem sequência! Vou perguntar ${to} ${p?.name ?? "seu par"} se quer na lista` });
        })
        .catch(() => {});
    },
    [user, toast],
  );

  // Sugestões deixadas para mim (filme da MINHA lista que o par marcou como assistido)
  const handledSequels = useRef(new Set<string>());
  useEffect(() => {
    if (!data.loaded) return;
    return onSnapshot(query(collection(db, "sequels"), where("ownerUid", "==", user.uid)), (snap) => {
      const pending = snap.docs.find((d) => !handledSequels.current.has(d.id));
      if (!pending) return;
      handledSequels.current.add(pending.id);
      const d = pending.data();
      findNextInSaga(
        { tmdbId: d.afterTmdbId, title: d.afterTitle, mediaType: "movie", addedByUid: user.uid },
        moviesRef.current,
      )
        .then((s) => (s ? setSequel({ s, docId: pending.id }) : clearSequel(pending.id)))
        .catch(() => {});
    });
  }, [data.loaded, user.uid]);

  const [seasonOverride, setSeasonOverride] = useLocalState<SeasonId | "auto" | "off">("season", "auto");
  const now = useNow();
  const season = useMemo(() => {
    if (seasonOverride === "off") return SEASONS.default;
    if (seasonOverride === "auto") return seasonFor(now, data.settings.anniversary);
    return { ...SEASONS[seasonOverride], banner: SEASONS[seasonOverride].banner ?? (seasonOverride === "aniversario" ? "Prévia do tema do nosso aniversário 💕" : undefined) };
  }, [seasonOverride, now, data.settings.anniversary]);

  useEffect(() => {
    const root = document.documentElement.style;
    root.setProperty("--accent", season.accent);
    root.setProperty("--accent-2", season.accent2);
  }, [season]);

  const run = useCallback(
    async <T,>(fn: () => Promise<T>) => {
      try {
        return await fn();
      } catch (e) {
        console.error(e);
        toast({
          tone: "error",
          emoji: "⚠️",
          text: e instanceof FriendlyError ? e.message : navigator.onLine ? "Algo deu errado. Tente de novo." : "Sem internet: tente quando a conexão voltar.",
        });
        return undefined;
      }
    },
    [toast],
  );

  const ctx: AppContextValue = {
    ...data,
    user,
    season,
    dark,
    tab,
    setTab,
    toast,
    openDetails: (item: TmdbItem, saved?: SavedMovie) => setDetails({ item, savedId: saved?.id, key: Date.now() }),
    openTrailer: setTrailer,
    openSettings: () => setSettingsOpen(true),
    openWrapped: () => setWrappedOpen(true),
    afterWatched,
    themeMode,
    setThemeMode,
    seasonOverride,
    setSeasonOverride,
    run,
  };

  const idx = TABS.findIndex((t) => t.id === tab);
  const swipe = useSwipeNav({
    onLeft: () => idx < TABS.length - 1 && setTab(TABS[idx + 1].id),
    onRight: () => idx > 0 && setTab(TABS[idx - 1].id),
  });

  const badges = useMemo(() => {
    const p = data.partner;
    return {
      historico: data.watched.filter((m) => !((m.ratings?.[user.uid] ?? 0) > 0)).length,
      match: p ? data.matches.filter((m) => m.votes[p.uid] === true && m.votes[user.uid] === undefined).length : 0,
      roleta: data.invite && data.invite.fromUid !== user.uid && !data.invite.response ? 1 : 0,
    };
  }, [data.watched, data.matches, data.invite, data.partner, user.uid]);

  return (
    <AppContext.Provider value={ctx}>
      <div className="film-grain relative min-h-dvh" onPointerDown={unlockAudio} {...swipe}>
        <Ambience />
        {USE_EMULATORS && (
          <div className="pt-safe relative z-40 bg-amber-400 px-3 py-1 text-center text-[11px] font-bold text-black">
            🧪 MODO TESTE: banco local, nada aqui muda o app de verdade
          </div>
        )}
        <Header />
        <main className="relative mx-auto max-w-5xl px-4 pb-[calc(96px+env(safe-area-inset-bottom,0px))] pt-4">
          {!data.loaded ? (
            <div className="space-y-4">
              <div className="skeleton mx-auto aspect-square w-full max-w-xs rounded-full" />
              <div className="skeleton h-14 rounded-2xl" />
            </div>
          ) : (
            <div key={tab} className={direction === "right" ? "animate-from-right" : "animate-from-left"}>
              {tab === "roleta" && <SpinTab />}
              {tab === "lista" && <ListTab />}
              {tab === "match" && <MatchTab />}
              {tab === "historico" && <HistoryTab />}
              {tab === "status" && <StatsTab />}
            </div>
          )}
        </main>
        <BottomNav badges={badges} />
        <Toasts items={toasts} dismiss={dismiss} />

        {details && (
          <MovieDetailsSheet key={details.key} item={details.item} savedId={details.savedId} onClose={() => setDetails(null)} />
        )}
        {trailer && <TrailerModal videoKey={trailer} onClose={() => setTrailer(null)} />}
        {settingsOpen && <SettingsSheet onClose={() => setSettingsOpen(false)} />}
        {wrappedOpen && <Wrapped onClose={() => setWrappedOpen(false)} />}
        {sequel && (
          <SequelSheet
            suggestion={sequel.s}
            onClose={() => {
              if (sequel.docId) void clearSequel(sequel.docId).catch(() => {});
              setSequel(null);
            }}
          />
        )}
      </div>
    </AppContext.Provider>
  );
}
