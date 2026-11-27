import { createContext, useContext } from "react";
import type { User } from "firebase/auth";
import type { CineData } from "./hooks/useCineData";
import type { ThemeMode } from "./hooks/usePrefs";
import type { Season, SeasonId } from "./lib/seasons";
import type { SavedMovie, TabId, TmdbItem } from "./types";

export interface ToastInput {
  text: string;
  emoji?: string;
  action?: { label: string; run: () => void };
  tone?: "default" | "error" | "success";
}

export interface AppContextValue extends CineData {
  user: User;
  season: Season;
  dark: boolean;
  tab: TabId;
  setTab: (t: TabId) => void;
  toast: (t: ToastInput) => void;
  openDetails: (item: TmdbItem, saved?: SavedMovie) => void;
  openTrailer: (key: string) => void;
  openSettings: () => void;
  openWrapped: () => void;
  /** Depois de marcar como assistido: se for de uma saga, sugere a sequência. */
  afterWatched: (movie: Pick<SavedMovie, "tmdbId" | "title" | "mediaType" | "addedByUid">) => void;
  themeMode: ThemeMode;
  setThemeMode: (m: ThemeMode) => void;
  seasonOverride: SeasonId | "auto" | "off";
  setSeasonOverride: (s: SeasonId | "auto" | "off") => void;
  /** Executa uma ação async mostrando erro amigável se falhar. */
  run: <T>(fn: () => Promise<T>) => Promise<T | undefined>;
}

export const AppContext = createContext<AppContextValue | null>(null);

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error("useApp fora do AppContext");
  return ctx;
}

export const savedToItem = (m: SavedMovie): TmdbItem => ({
  id: m.tmdbId,
  mediaType: m.mediaType ?? "movie",
  title: m.title,
  poster_path: m.poster_path,
  backdrop_path: m.backdrop_path ?? null,
  release_date: m.release_date,
  overview: m.overview ?? "",
  vote_average: m.vote_average ?? 0,
  genre_ids: m.genreIds ?? [],
});

/** "Lista da Clara" / "Lista do Eric" / "Lista de Fulano" */
export function partnerLabel(name?: string, pronoun?: string | null) {
  if (!name) return "Lista do par";
  const prep = pronoun === "ela" ? "da" : pronoun === "ele" ? "do" : "de";
  return `${prep} ${name}`;
}
