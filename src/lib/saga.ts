// Sagas: descobre o próximo filme da sequência que vocês ainda não viram.

import { collectionParts, details } from "./tmdb";
import type { SavedMovie, TmdbItem } from "../types";

export interface SagaInfo {
  name: string;
  parts: TmdbItem[];
  /** posição do filme atual em `parts` */
  index: number;
}

export type WatchedRef = Pick<SavedMovie, "tmdbId" | "title" | "mediaType" | "addedByUid">;

export interface SequelSuggestion extends SagaInfo {
  after: WatchedRef;
  next: TmdbItem;
  /** posição do sugerido em `parts` */
  nextIndex: number;
  released: boolean;
}

export async function sagaOf(tmdbId: number): Promise<SagaInfo | null> {
  const d = await details(tmdbId, "movie");
  if (!d.collection) return null;
  const parts = await collectionParts(d.collection.id);
  if (parts.length < 2) return null;
  return {
    // "Transformers: Coleção" / "Coleção Harry Potter" / "Saga X - Collection" => nome limpo
    name: d.collection.name
      .replace(/\s*[-–:]\s*(Coleção|Collection)$/i, "")
      .replace(/^(Coleção|Collection)\s+/i, "")
      .replace(/\s+(Coleção|Collection)$/i, ""),
    parts,
    index: parts.findIndex((p) => p.id === tmdbId),
  };
}

/**
 * Próximo filme da saga depois de `movie` que ainda não está na lista
 * nem foi assistido. Pula os que vocês já viram/têm (ex.: viu o 1 e o 2 já
 * estava assistido => sugere o 3).
 */
export async function findNextInSaga(
  movie: WatchedRef,
  all: SavedMovie[],
): Promise<SequelSuggestion | null> {
  if ((movie.mediaType ?? "movie") !== "movie") return null;
  const saga = await sagaOf(movie.tmdbId);
  if (!saga || saga.index < 0) return null;
  const saved = new Set(
    all.filter((m) => (m.mediaType ?? "movie") === "movie").map((m) => m.tmdbId),
  );
  for (let i = saga.index + 1; i < saga.parts.length; i++) {
    const next = saga.parts[i];
    if (saved.has(next.id)) continue;
    const released = !!next.release_date && next.release_date <= new Date().toISOString().slice(0, 10);
    return { ...saga, after: movie, next, nextIndex: i, released };
  }
  return null;
}
