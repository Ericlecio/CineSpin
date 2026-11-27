import type {
  CastMember,
  MediaType,
  Provider,
  TmdbDetails,
  TmdbItem,
} from "../types";

const API = "https://api.themoviedb.org/3";
const KEY = import.meta.env.VITE_TMDB_API_KEY as string;

export const img = (path: string | null | undefined, size = "w342") =>
  path ? `https://image.tmdb.org/t/p/${size}${path}` : null;

async function get<T>(
  path: string,
  params: Record<string, string> = {},
  signal?: AbortSignal,
): Promise<T> {
  const qs = new URLSearchParams({
    api_key: KEY,
    language: "pt-BR",
    ...params,
  });
  const res = await fetch(`${API}${path}?${qs}`, { signal });
  if (!res.ok) throw new Error(`TMDB ${res.status}`);
  return res.json() as Promise<T>;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Raw = Record<string, any>;

export function normalize(raw: Raw, fallbackType?: MediaType): TmdbItem | null {
  const mediaType: MediaType | undefined =
    raw.media_type === "movie" || raw.media_type === "tv"
      ? raw.media_type
      : fallbackType;
  if (!mediaType) return null;
  return {
    id: raw.id,
    mediaType,
    title: raw.title ?? raw.name ?? "Sem título",
    poster_path: raw.poster_path ?? null,
    backdrop_path: raw.backdrop_path ?? null,
    release_date: raw.release_date ?? raw.first_air_date ?? "",
    overview: raw.overview ?? "",
    vote_average: raw.vote_average ?? 0,
    genre_ids: raw.genre_ids ?? (raw.genres ?? []).map((g: Raw) => g.id),
  };
}

const normalizeList = (results: Raw[] = [], type?: MediaType) =>
  results
    .map((r) => normalize(r, type))
    .filter((r): r is TmdbItem => r !== null);

/** Busca filmes E séries, mantendo a ordem de relevância do TMDB. */
export async function searchMulti(query: string, signal?: AbortSignal) {
  const data = await get<{ results: Raw[] }>(
    "/search/multi",
    { query, include_adult: "false" },
    signal,
  );
  return normalizeList(data.results);
}

export async function trending() {
  const data = await get<{ results: Raw[] }>("/trending/all/week");
  return normalizeList(data.results);
}

export async function recommendations(id: number, type: MediaType) {
  const data = await get<{ results: Raw[] }>(`/${type}/${id}/recommendations`);
  return normalizeList(data.results, type);
}

export async function discoverPopular(page = 1) {
  const data = await get<{ results: Raw[] }>("/movie/popular", {
    page: String(page),
    region: "BR",
  });
  return normalizeList(data.results, "movie");
}

/** Converte um id do IMDb (tt1234567) em item do TMDB. */
export async function findByImdb(imdbId: string) {
  const data = await get<{ movie_results: Raw[]; tv_results: Raw[] }>(
    `/find/${imdbId}`,
    { external_source: "imdb_id" },
  );
  return (
    normalizeList(data.movie_results, "movie")[0] ??
    normalizeList(data.tv_results, "tv")[0] ??
    null
  );
}

const detailsCache = new Map<string, Promise<TmdbDetails>>();

export function details(id: number, type: MediaType): Promise<TmdbDetails> {
  const key = `${type}-${id}`;
  const cached = detailsCache.get(key);
  if (cached) return cached;
  const promise = fetchDetails(id, type).catch((e) => {
    detailsCache.delete(key);
    throw e;
  });
  detailsCache.set(key, promise);
  return promise;
}

async function fetchDetails(id: number, type: MediaType): Promise<TmdbDetails> {
  const extra =
    type === "movie"
      ? "videos,credits,release_dates,watch/providers,recommendations"
      : "videos,credits,content_ratings,watch/providers,recommendations";
  const data = await get<Raw>(`/${type}/${id}`, {
    append_to_response: extra,
    include_video_language: "pt,en,null",
  });
  const base = normalize(data, type)!;

  const videos: Raw[] = data.videos?.results ?? [];
  const trailer =
    videos.find((v) => v.type === "Trailer" && v.site === "YouTube") ??
    videos.find((v) => v.site === "YouTube");

  let certification: string | null;
  if (type === "movie") {
    const br = (data.release_dates?.results ?? []).find(
      (r: Raw) => r.iso_3166_1 === "BR",
    );
    certification =
      br?.release_dates?.find((d: Raw) => d.certification)?.certification ??
      null;
  } else {
    certification =
      (data.content_ratings?.results ?? []).find(
        (r: Raw) => r.iso_3166_1 === "BR",
      )?.rating ?? null;
  }

  const br = data["watch/providers"]?.results?.BR ?? {};
  const runtime =
    type === "movie"
      ? (data.runtime ?? null)
      : (data.episode_run_time?.[0] ?? null);

  return {
    ...base,
    runtime,
    genres: (data.genres ?? []).map((g: Raw) => g.name as string),
    certification,
    cast: (data.credits?.cast ?? []).slice(0, 10).map(
      (c: Raw): CastMember => ({
        id: c.id,
        name: c.name,
        character: c.character ?? "",
        profile_path: c.profile_path ?? null,
      }),
    ),
    trailerKey: trailer?.key ?? null,
    providers: (br.flatrate ?? []) as Provider[],
    rentProviders: [...(br.rent ?? []), ...(br.buy ?? [])].filter(
      (p: Provider, i: number, arr: Provider[]) =>
        arr.findIndex((q) => q.provider_id === p.provider_id) === i,
    ),
    recommendations: normalizeList(data.recommendations?.results, type).slice(
      0,
      12,
    ),
    seasons: data.number_of_seasons,
    episodes: data.number_of_episodes,
    collection: data.belongs_to_collection
      ? { id: data.belongs_to_collection.id, name: data.belongs_to_collection.name }
      : null,
  };
}

const collectionCache = new Map<number, Promise<TmdbItem[]>>();

/** Filmes de uma saga, em ordem de lançamento (os sem data vão para o fim). */
export function collectionParts(id: number): Promise<TmdbItem[]> {
  const cached = collectionCache.get(id);
  if (cached) return cached;
  const promise = get<{ parts: Raw[] }>(`/collection/${id}`)
    .then((data) =>
      normalizeList(data.parts, "movie").sort((a, b) => {
        if (!a.release_date) return 1;
        if (!b.release_date) return -1;
        return a.release_date.localeCompare(b.release_date);
      }),
    )
    .catch((e) => {
      collectionCache.delete(id);
      throw e;
    });
  collectionCache.set(id, promise);
  return promise;
}

/** Lista de streamings disponíveis no Brasil (para a configuração "Nossos streamings"). */
export async function brProviders(): Promise<Provider[]> {
  const data = await get<{ results: Provider[] }>("/watch/providers/movie", {
    watch_region: "BR",
  });
  return (data.results ?? [])
    .sort((a, b) => (a.display_priority ?? 99) - (b.display_priority ?? 99))
    .slice(0, 24);
}

/** Interpreta links colados: TMDB, IMDb e Letterboxd. */
export async function resolveLink(
  text: string,
): Promise<TmdbItem | string | null> {
  const t = text.trim();
  const tmdb = t.match(/themoviedb\.org\/(movie|tv)\/(\d+)/i);
  if (tmdb) {
    const type = tmdb[1].toLowerCase() as MediaType;
    const d = await details(Number(tmdb[2]), type);
    return d;
  }
  const imdb = t.match(/(tt\d{5,10})/i);
  if (imdb && /imdb|^tt\d/i.test(t)) return findByImdb(imdb[1]);
  const lb = t.match(/letterboxd\.com\/film\/([^/?#]+)/i);
  // Letterboxd não tem API pública: transformamos o "slug" em termo de busca.
  if (lb) return lb[1].replace(/-\d{4}$/, "").replace(/-/g, " ");
  return null;
}

export const GENRE_NAMES: Record<number, string> = {
  28: "Ação",
  12: "Aventura",
  16: "Animação",
  35: "Comédia",
  80: "Crime",
  99: "Documentário",
  18: "Drama",
  10751: "Família",
  14: "Fantasia",
  36: "História",
  27: "Terror",
  10402: "Música",
  9648: "Mistério",
  10749: "Romance",
  878: "Ficção científica",
  10770: "Cinema TV",
  53: "Thriller",
  10752: "Guerra",
  37: "Faroeste",
  10759: "Ação e Aventura",
  10762: "Kids",
  10763: "News",
  10764: "Reality",
  10765: "Sci-Fi e Fantasia",
  10766: "Novela",
  10767: "Talk",
  10768: "Guerra e Política",
};

export const yearOf = (date?: string) => (date ? date.slice(0, 4) : "");

export const formatRuntime = (min?: number | null) => {
  if (!min) return null;
  const h = Math.floor(min / 60);
  const m = min % 60;
  return h ? `${h}h${m ? ` ${String(m).padStart(2, "0")}min` : ""}` : `${m}min`;
};
