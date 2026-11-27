export type MediaType = "movie" | "tv";

/** Resultado de busca/listagem vindo do TMDB, já normalizado (filme ou série). */
export interface TmdbItem {
  id: number;
  mediaType: MediaType;
  title: string;
  poster_path: string | null;
  backdrop_path: string | null;
  release_date: string;
  overview: string;
  vote_average: number;
  genre_ids: number[];
}

export interface Provider {
  provider_id: number;
  provider_name: string;
  logo_path: string;
  display_priority?: number;
}

export interface CastMember {
  id: number;
  name: string;
  character: string;
  profile_path: string | null;
}

export interface TmdbDetails extends TmdbItem {
  runtime: number | null;
  genres: string[];
  certification: string | null;
  cast: CastMember[];
  trailerKey: string | null;
  providers: Provider[];
  rentProviders: Provider[];
  recommendations: TmdbItem[];
  seasons?: number;
  episodes?: number;
  /** Saga (coleção do TMDB) da qual o filme faz parte, ex.: "Transformers – Coleção" */
  collection: { id: number; name: string } | null;
}

/** Documento da coleção `movies` (filmes e séries). */
export interface SavedMovie {
  id: string;
  tmdbId: number;
  mediaType?: MediaType; // ausente nos documentos antigos => "movie"
  title: string;
  poster_path: string | null;
  backdrop_path?: string | null;
  release_date: string;
  overview?: string;
  vote_average?: number;
  runtime?: number | null;
  genres?: string[];
  genreIds?: number[];
  addedBy: string;
  addedByUid: string;
  addedAt?: string;
  status: "pool" | "watched";
  ratings?: Record<string, number>;
  comments?: Record<string, string>;
  progress?: { season: number; episode: number };
  watchedAt?: string;
  // Campos legados (versão antiga guardava o estado da roleta no próprio filme)
  isGoldenTicket?: boolean;
  isSelected?: boolean;
  lockedByUid?: string;
  lockedByName?: string;
}

export type Pronoun = "ele" | "ela";

export interface Profile {
  uid: string;
  name: string;
  email: string;
  photoURL: string | null;
  pronoun?: Pronoun | null;
  vetoWeek?: string | null;
}

export interface CoupleSettings {
  streamings: number[];
  /** "AAAA-09-12" ou "09-12" (ano opcional) */
  anniversary: string;
}

export interface RouletteState {
  selectedMovieId: string | null;
  selectedAt?: string | null;
  selectedByName?: string | null;
  lockedMovieId: string | null;
  lockedByUid?: string | null;
  lockedByName?: string | null;
  lastWinnerOwnerUid?: string | null;
}

export interface Invite {
  fromUid: string;
  fromName: string;
  createdAt: string;
  movieTitle?: string | null;
  scheduledFor?: string | null;
  response?: "yes" | "no" | null;
}

export interface MatchDoc {
  id: string;
  tmdbId: number;
  mediaType: MediaType;
  title: string;
  poster_path: string | null;
  backdrop_path: string | null;
  release_date: string;
  overview: string;
  vote_average: number;
  genre_ids: number[];
  votes: Record<string, boolean>;
}

export interface Tickets {
  ticketBalance: number;
  lastClaimedMonth: string;
}

export type TabId = "roleta" | "lista" | "match" | "historico" | "status";
