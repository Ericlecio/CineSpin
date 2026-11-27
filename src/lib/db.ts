// Todas as operações no Firestore ficam aqui. Operações que dependem do estado
// compartilhado (sorteio, ingresso dourado, veto) usam transações para evitar
// que os dois celulares façam a mesma coisa ao mesmo tempo.

import type { User } from "firebase/auth";
import {
  addDoc,
  collection,
  deleteDoc,
  deleteField,
  doc,
  getDoc,
  runTransaction,
  setDoc,
  updateDoc,
  writeBatch,
} from "firebase/firestore";
import { db } from "./firebase";
import { details } from "./tmdb";
import { isoWeek, monthsBetween } from "./dates";
import { notifyPartner } from "./push";
import type {
  CoupleSettings,
  Invite,
  MediaType,
  Profile,
  RouletteState,
  SavedMovie,
  TmdbItem,
  Tickets,
} from "../types";

export const refs = {
  access: () => doc(db, "config", "access"),
  settings: () => doc(db, "config", "settings"),
  roulette: () => doc(db, "state", "roulette"),
  invite: () => doc(db, "state", "invite"),
  user: (uid: string) => doc(db, "users", uid),
  tickets: (uid: string) => doc(db, "golden_tickets", uid),
  movie: (id: string) => doc(db, "movies", id),
  movies: () => collection(db, "movies"),
  users: () => collection(db, "users"),
  matches: () => collection(db, "matches"),
  match: (id: string) => doc(db, "matches", id),
};

export const firstName = (user: Pick<User, "displayName">) =>
  user.displayName?.split(" ")[0] || "Alguém";

/* ---------------------------- Acesso & perfil ---------------------------- */

const envEmails = () =>
  String(import.meta.env.VITE_ALLOWED_EMAILS ?? "")
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);

/**
 * Verifica se o usuário pode usar o app. A lista de e-mails vive no documento
 * `config/access` (fora do código-fonte). No primeiro login de um e-mail
 * autorizado via .env, o documento é criado automaticamente. A proteção REAL
 * fica nas regras do Firestore (firestore.rules), que leem esse mesmo documento.
 */
export async function checkAccess(user: User): Promise<boolean> {
  const email = user.email?.toLowerCase();
  if (!email) return false;
  try {
    const snap = await getDoc(refs.access());
    if (snap.exists()) {
      const emails: string[] = (snap.data().emails ?? []).map((e: string) =>
        e.toLowerCase(),
      );
      return emails.includes(email);
    }
    const allowed = envEmails();
    if (!allowed.includes(email)) return false;
    await setDoc(refs.access(), { emails: allowed });
    return true;
  } catch {
    // permission-denied => as regras do Firestore bloquearam: não é membro.
    return false;
  }
}

export async function ensureProfile(user: User) {
  await setDoc(
    refs.user(user.uid),
    {
      uid: user.uid,
      name: firstName(user),
      email: user.email ?? "",
      photoURL: user.photoURL ?? null,
    },
    { merge: true },
  );
}

export const saveProfile = (uid: string, data: Partial<Profile>) =>
  setDoc(refs.user(uid), data, { merge: true });

export const saveSettings = (data: Partial<CoupleSettings>) =>
  setDoc(refs.settings(), data, { merge: true });

/* ------------------------------ Ingressos ------------------------------- */

/** Dá 1 ingresso dourado por mês (acumulativo). */
export async function grantMonthlyTickets(uid: string) {
  // UTC, igual às regras do Firestore (request.time)
  const current = new Date().toISOString().slice(0, 7);
  await runTransaction(db, async (tx) => {
    const snap = await tx.get(refs.tickets(uid));
    if (!snap.exists()) {
      tx.set(refs.tickets(uid), { ticketBalance: 1, lastClaimedMonth: current });
      return;
    }
    const data = snap.data() as Tickets;
    const last = data.lastClaimedMonth || current;
    const passed = monthsBetween(last, current);
    if (passed > 0) {
      tx.update(refs.tickets(uid), {
        ticketBalance: (data.ticketBalance || 0) + passed,
        lastClaimedMonth: current,
      });
    }
  });
}

/* ------------------------------- Filmes --------------------------------- */

/** Adiciona filme/série na lista de QUEM está usando (nunca na do par). */
export async function addMovie(
  user: User,
  item: TmdbItem,
  status: "pool" | "watched",
) {
  const now = new Date().toISOString();
  const data: Omit<SavedMovie, "id"> = {
    tmdbId: item.id,
    mediaType: item.mediaType,
    title: item.title,
    poster_path: item.poster_path,
    backdrop_path: item.backdrop_path,
    release_date: item.release_date,
    overview: item.overview,
    vote_average: item.vote_average,
    genreIds: item.genre_ids,
    addedBy: firstName(user),
    addedByUid: user.uid,
    addedAt: now,
    status,
    ...(status === "watched" ? { watchedAt: now } : {}),
  };
  const ref = await addDoc(refs.movies(), data);
  void backfillDetails({ ...data, id: ref.id });
  if (status === "pool")
    notifyPartner(user, {
      title: `🎬 ${firstName(user)} adicionou ${item.mediaType === "tv" ? "uma série" : "um filme"}`,
      body: `"${item.title}" entrou na lista`,
      tag: "lista",
    });
  return ref.id;
}

/** Completa duração, gêneros e backdrop (também nos filmes antigos). */
export async function backfillDetails(movie: SavedMovie) {
  try {
    const d = await details(movie.tmdbId, movie.mediaType ?? "movie");
    await updateDoc(refs.movie(movie.id), {
      mediaType: movie.mediaType ?? "movie",
      runtime: d.runtime ?? 0,
      genres: d.genres,
      genreIds: d.genre_ids,
      backdrop_path: d.backdrop_path,
      overview: d.overview,
      vote_average: d.vote_average,
    });
  } catch {
    /* sem internet ou item removido do TMDB: tenta de novo outro dia */
  }
}

export const removeMovie = (id: string) => deleteDoc(refs.movie(id));

/** Recria um filme apagado (botão "Desfazer"). */
export function restoreMovie(movie: SavedMovie) {
  const { id, ...data } = movie;
  return setDoc(refs.movie(id), data);
}

export async function markWatched(movie: SavedMovie) {
  await runTransaction(db, async (tx) => {
    const state = await tx.get(refs.roulette());
    const s = (state.data() ?? {}) as Partial<RouletteState>;
    tx.update(refs.movie(movie.id), {
      status: "watched",
      watchedAt: new Date().toISOString(),
      isGoldenTicket: deleteField(),
      isSelected: deleteField(),
      lockedByUid: deleteField(),
      lockedByName: deleteField(),
    });
    if (s.selectedMovieId === movie.id || s.lockedMovieId === movie.id) {
      tx.set(
        refs.roulette(),
        {
          selectedMovieId: null,
          lockedMovieId: null,
          lockedByUid: null,
          lockedByName: null,
          lastWinnerOwnerUid: movie.addedByUid,
        },
        { merge: true },
      );
    }
  });
}

export const markUnwatched = (id: string) =>
  updateDoc(refs.movie(id), { status: "pool", watchedAt: deleteField() });

export async function rateMovie(movie: SavedMovie, user: User, rating: number) {
  await updateDoc(refs.movie(movie.id), { [`ratings.${user.uid}`]: rating });
  const partnerRated = Object.entries(movie.ratings ?? {}).some(
    ([uid, n]) => uid !== user.uid && n > 0,
  );
  const hadMine = (movie.ratings?.[user.uid] ?? 0) > 0;
  if (rating > 0 && !hadMine)
    notifyPartner(user, {
      title: partnerRated ? "⭐ Notas reveladas!" : `🤫 ${firstName(user)} já deu a nota`,
      body: partnerRated
        ? `Vejam quem gostou mais de "${movie.title}"`
        : `Dê a sua nota para "${movie.title}" e revelem juntos`,
      tag: `nota-${movie.id}`,
    });
}

export const commentMovie = (id: string, uid: string, text: string) =>
  updateDoc(refs.movie(id), {
    [`comments.${uid}`]: text.trim() ? text.trim().slice(0, 140) : deleteField(),
  });

export const setProgress = (id: string, season: number, episode: number) =>
  updateDoc(refs.movie(id), {
    progress: { season: Math.max(1, season), episode: Math.max(1, episode) },
  });

/* --------------------------- Roleta (estado) ---------------------------- */

export class FriendlyError extends Error {}

export async function selectWinner(movie: SavedMovie, user: User) {
  await selectWinnerTx(movie, user);
  notifyPartner(user, {
    title: `🎰 ${firstName(user)} girou a roleta!`,
    body: `O filme de hoje é "${movie.title}" 🍿`,
    tag: "roleta",
  });
}

async function selectWinnerTx(movie: SavedMovie, user: User) {
  await runTransaction(db, async (tx) => {
    const snap = await tx.get(refs.roulette());
    const s = (snap.data() ?? {}) as Partial<RouletteState>;
    if (s.lockedMovieId)
      throw new FriendlyError("A roleta foi bloqueada por um Ingresso Dourado!");
    if (s.selectedMovieId)
      throw new FriendlyError("Já tem um filme sorteado para hoje.");
    tx.set(
      refs.roulette(),
      {
        selectedMovieId: movie.id,
        selectedAt: new Date().toISOString(),
        selectedByName: firstName(user),
      },
      { merge: true },
    );
  });
}

export async function spendGoldenTicket(movie: SavedMovie, user: User) {
  await runTransaction(db, async (tx) => {
    const [stateSnap, ticketSnap] = await Promise.all([
      tx.get(refs.roulette()),
      tx.get(refs.tickets(user.uid)),
    ]);
    const s = (stateSnap.data() ?? {}) as Partial<RouletteState>;
    const balance = (ticketSnap.data()?.ticketBalance as number) ?? 0;
    if (s.lockedMovieId)
      throw new FriendlyError("Já existe um Ingresso Dourado em uso!");
    if (balance < 1) throw new FriendlyError("Você não tem ingressos.");
    tx.update(refs.tickets(user.uid), { ticketBalance: balance - 1 });
    tx.set(
      refs.roulette(),
      {
        selectedMovieId: null,
        lockedMovieId: movie.id,
        lockedByUid: user.uid,
        lockedByName: firstName(user),
      },
      { merge: true },
    );
  });
  notifyPartner(user, {
    title: `👑 ${firstName(user)} usou o Ingresso Dourado!`,
    body: `Hoje é "${movie.title}", sem sorteio`,
    tag: "roleta",
  });
}

/** Veto: 1 por pessoa por semana. Ingresso dourado não pode ser vetado. */
export async function vetoSelection(user: User) {
  const week = isoWeek();
  await runTransaction(db, async (tx) => {
    const [stateSnap, profileSnap] = await Promise.all([
      tx.get(refs.roulette()),
      tx.get(refs.user(user.uid)),
    ]);
    const s = (stateSnap.data() ?? {}) as Partial<RouletteState>;
    if (s.lockedMovieId)
      throw new FriendlyError("Ingresso Dourado não pode ser vetado 👑");
    if (!s.selectedMovieId) return;
    if (profileSnap.data()?.vetoWeek === week)
      throw new FriendlyError("Você já usou seu veto desta semana.");
    tx.update(refs.roulette(), { selectedMovieId: null, selectedAt: null });
    tx.set(refs.user(user.uid), { vetoWeek: week }, { merge: true });
  });
  notifyPartner(user, {
    title: `🙅 ${firstName(user)} vetou o filme sorteado`,
    body: "Bora girar a roleta de novo!",
    tag: "roleta",
  });
}

/**
 * Migra o formato antigo (flags isSelected/isGoldenTicket no próprio filme)
 * para o documento único `state/roulette`. Roda uma vez só.
 */
export async function migrateLegacyState(movies: SavedMovie[]) {
  const snap = await getDoc(refs.roulette());
  if (snap.exists()) return;
  const locked = movies.find((m) => m.status === "pool" && m.isGoldenTicket);
  const selected = movies.find((m) => m.status === "pool" && m.isSelected);
  const batch = writeBatch(db);
  batch.set(refs.roulette(), {
    selectedMovieId: locked ? null : (selected?.id ?? null),
    lockedMovieId: locked?.id ?? null,
    lockedByUid: locked?.lockedByUid ?? null,
    lockedByName: locked?.lockedByName ?? null,
  });
  movies
    .filter((m) => m.isGoldenTicket || m.isSelected)
    .forEach((m) =>
      batch.update(refs.movie(m.id), {
        isGoldenTicket: deleteField(),
        isSelected: deleteField(),
        lockedByUid: deleteField(),
        lockedByName: deleteField(),
      }),
    );
  await batch.commit();
}

/* ------------------------------- Convite -------------------------------- */

export async function sendInvite(
  user: User,
  movieTitle?: string | null,
  scheduledFor?: string | null,
) {
  await setDoc(refs.invite(), {
    fromUid: user.uid,
    fromName: firstName(user),
    createdAt: new Date().toISOString(),
    movieTitle: movieTitle ?? null,
    scheduledFor: scheduledFor ?? null,
    response: null,
  } satisfies Invite);
  const when = scheduledFor
    ? new Date(scheduledFor).toLocaleString("pt-BR", {
        weekday: "short",
        day: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
      })
    : "hoje";
  notifyPartner(user, {
    title: `🍿 ${firstName(user)} chamou para assistir`,
    body: `Bora assistir ${movieTitle ? `"${movieTitle}"` : "um filme"} ${when}?`,
    tag: "convite",
  });
}

export async function respondInvite(user: User, response: "yes" | "no") {
  await updateDoc(refs.invite(), { response });
  notifyPartner(user, {
    title: response === "yes" ? `🥳 ${firstName(user)} topou!` : `😴 ${firstName(user)} não pode hoje`,
    body: response === "yes" ? "Separa a pipoca 🍿" : "Fica para a próxima",
    tag: "convite",
  });
}

export const clearInvite = () => deleteDoc(refs.invite());

/* -------------------------------- Match --------------------------------- */

export const matchId = (type: MediaType, id: number) => `${type}-${id}`;

/** Avisa o par que deu Match (chamado pela aba Match). */
export const notifyMatch = (user: User, title: string) =>
  notifyPartner(user, {
    title: "💘 Deu Match!",
    body: `Vocês dois querem ver "${title}"`,
    tag: "match",
  });

export async function voteMatch(item: TmdbItem, uid: string, like: boolean) {
  await setDoc(
    refs.match(matchId(item.mediaType, item.id)),
    {
      tmdbId: item.id,
      mediaType: item.mediaType,
      title: item.title,
      poster_path: item.poster_path,
      backdrop_path: item.backdrop_path,
      release_date: item.release_date,
      overview: item.overview,
      vote_average: item.vote_average,
      genre_ids: item.genre_ids,
      votes: { [uid]: like },
    },
    { merge: true },
  );
}

export const clearMatch = (id: string) => deleteDoc(refs.match(id));

/* ------------------------------- Sagas ---------------------------------- */

/**
 * O filme assistido era da lista do PAR: a sugestão da sequência vai para ele
 * (aparece no celular dele), pois só ele pode mexer na própria lista.
 */
export async function queueSequelFor(
  user: User,
  ownerUid: string,
  movie: { tmdbId: number; title: string },
  nextTitle: string,
) {
  await addDoc(collection(db, "sequels"), {
    ownerUid,
    afterTmdbId: movie.tmdbId,
    afterTitle: movie.title,
    createdAt: new Date().toISOString(),
  });
  notifyPartner(user, {
    title: "🎞️ Tem sequência na sua saga!",
    body: `Vocês viram "${movie.title}". Quer colocar "${nextTitle}" na sua lista?`,
    tag: "saga",
  });
}

export const clearSequel = (id: string) => deleteDoc(doc(db, "sequels", id));
