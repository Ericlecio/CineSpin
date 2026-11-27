import { useEffect, useMemo, useRef, useState } from "react";
import type { User } from "firebase/auth";
import { onSnapshot } from "firebase/firestore";
import {
  backfillDetails,
  grantMonthlyTickets,
  migrateLegacyState,
  refs,
} from "../lib/db";
import type {
  CoupleSettings,
  Invite,
  MatchDoc,
  Profile,
  RouletteState,
  SavedMovie,
} from "../types";

export type Activity = { text: string; emoji: string };

const DEFAULT_SETTINGS: CoupleSettings = { streamings: [], anniversary: "09-12" };

/**
 * Todas as assinaturas em tempo real do Firestore. `onActivity` recebe eventos
 * feitos pelo(a) parceiro(a) (novo filme, ingresso dourado, sorteio, convite...).
 */
export function useCineData(user: User | null, onActivity: (a: Activity) => void) {
  const [movies, setMovies] = useState<SavedMovie[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [roulette, setRoulette] = useState<RouletteState | null>(null);
  const [invite, setInvite] = useState<Invite | null>(null);
  const [settings, setSettings] = useState<CoupleSettings>(DEFAULT_SETTINGS);
  const [tickets, setTickets] = useState(0);
  const [matches, setMatches] = useState<MatchDoc[]>([]);

  const activityRef = useRef(onActivity);
  useEffect(() => {
    activityRef.current = onActivity;
  });

  useEffect(() => {
    if (!user) return;
    const uid = user.uid;
    const emit = (a: Activity) => activityRef.current(a);
    void grantMonthlyTickets(uid).catch(() => {});

    let firstMovies = true;
    let prevRoulette: RouletteState | null = null;
    let prevInvite: Invite | null = null;
    let firstInvite = true;
    const unsubs = [
      onSnapshot(refs.movies(), (snap) => {
        const list = snap.docs.map((d) => ({ id: d.id, ...d.data() }) as SavedMovie);
        setMovies(list);
        setLoaded(true);
        if (firstMovies) {
          firstMovies = false;
          void migrateLegacyState(list).catch(() => {});
          return;
        }
        snap.docChanges().forEach((c) => {
          if (c.doc.metadata.hasPendingWrites) return;
          const m = { id: c.doc.id, ...c.doc.data() } as SavedMovie;
          if (c.type === "added" && m.addedByUid !== uid && m.status === "pool")
            emit({ emoji: "🎬", text: `${m.addedBy} adicionou "${m.title}" à lista` });
        });
      }),
      onSnapshot(refs.users(), (snap) =>
        setProfiles(snap.docs.map((d) => ({ uid: d.id, ...d.data() }) as Profile)),
      ),
      onSnapshot(refs.roulette(), (snap) => {
        const next = (snap.data() as RouletteState | undefined) ?? null;
        const prev = prevRoulette;
        prevRoulette = next;
        setRoulette(next);
        if (!prev || !next || snap.metadata.hasPendingWrites) return;
        if (next.lockedMovieId && !prev.lockedMovieId && next.lockedByUid !== uid)
          emit({ emoji: "👑", text: `${next.lockedByName} usou o Ingresso Dourado!` });
        else if (
          next.selectedMovieId &&
          !prev.selectedMovieId &&
          next.selectedByName &&
          next.selectedByName !== user.displayName?.split(" ")[0]
        )
          emit({ emoji: "🎰", text: `${next.selectedByName} girou a roleta!` });
      }),
      onSnapshot(refs.invite(), (snap) => {
        const next = snap.exists() ? (snap.data() as Invite) : null;
        const prev = prevInvite;
        const first = firstInvite;
        prevInvite = next;
        firstInvite = false;
        setInvite(next);
        if (!next || first || snap.metadata.hasPendingWrites) return;
        if (next.fromUid !== uid && prev?.createdAt !== next.createdAt)
          emit({ emoji: "🍿", text: `${next.fromName} chamou: bora assistir hoje?` });
        if (next.fromUid === uid && next.response && !prev?.response)
          emit({
            emoji: next.response === "yes" ? "🥳" : "😴",
            text: next.response === "yes" ? "Convite aceito! Bora!" : "Hoje não rola 😴",
          });
      }),
      onSnapshot(refs.settings(), (snap) =>
        setSettings({ ...DEFAULT_SETTINGS, ...(snap.data() as Partial<CoupleSettings>) }),
      ),
      onSnapshot(refs.tickets(uid), (snap) =>
        setTickets((snap.data()?.ticketBalance as number) ?? 0),
      ),
      onSnapshot(refs.matches(), (snap) =>
        setMatches(snap.docs.map((d) => ({ id: d.id, ...d.data() }) as MatchDoc)),
      ),
    ];
    return () => unsubs.forEach((u) => u());
  }, [user]);

  // Completa duração/gêneros dos filmes antigos, um de cada vez.
  const backfilling = useRef(new Set<string>());
  useEffect(() => {
    if (!loaded) return;
    const missing = movies.filter(
      (m) => m.runtime === undefined && !backfilling.current.has(m.id),
    );
    if (!missing.length) return;
    let cancelled = false;
    (async () => {
      for (const m of missing.slice(0, 15)) {
        if (cancelled) return;
        backfilling.current.add(m.id);
        await backfillDetails(m);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [movies, loaded]);

  const derived = useMemo(() => {
    const pool = movies.filter((m) => m.status === "pool");
    const watched = movies
      .filter((m) => m.status === "watched")
      .sort(
        (a, b) =>
          (b.watchedAt ? Date.parse(b.watchedAt) : 0) -
          (a.watchedAt ? Date.parse(a.watchedAt) : 0),
      );
    const me = profiles.find((p) => p.uid === user?.uid);
    const partner = profiles.find((p) => p.uid !== user?.uid);
    const lockedMovie = pool.find((m) => m.id === roulette?.lockedMovieId) ?? null;
    const selectedMovie = pool.find((m) => m.id === roulette?.selectedMovieId) ?? null;
    return { pool, watched, me, partner, lockedMovie, selectedMovie };
  }, [movies, profiles, roulette, user]);

  return {
    movies,
    loaded,
    profiles,
    roulette,
    invite,
    settings,
    tickets,
    matches,
    ...derived,
  };
}

export type CineData = ReturnType<typeof useCineData>;
