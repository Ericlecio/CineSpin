import type { SavedMovie } from "../types";
import { GENRE_NAMES } from "./tmdb";

export const validRatings = (m: SavedMovie) =>
  Object.entries(m.ratings ?? {}).filter(([, n]) => n > 0);

export const avgRating = (m: SavedMovie) => {
  const r = validRatings(m);
  return r.length ? r.reduce((s, [, n]) => s + n, 0) / r.length : null;
};

/** As notas só são reveladas quando os dois avaliaram. */
export const bothRated = (m: SavedMovie, a?: string, b?: string) =>
  !!a && !!b && (m.ratings?.[a] ?? 0) > 0 && (m.ratings?.[b] ?? 0) > 0;

export const genresOf = (m: SavedMovie) =>
  m.genres?.length
    ? m.genres
    : (m.genreIds ?? []).map((id) => GENRE_NAMES[id]).filter(Boolean);

export function listAverage(watched: SavedMovie[], ownerUid: string) {
  let sum = 0;
  let n = 0;
  watched
    .filter((m) => m.addedByUid === ownerUid)
    .forEach((m) =>
      validRatings(m).forEach(([, r]) => {
        sum += r;
        n++;
      }),
    );
  return n ? sum / n : null;
}

/** % de filmes avaliados pelos dois em que as notas diferem no máximo 1 estrela. */
export function agreement(watched: SavedMovie[], a?: string, b?: string) {
  const both = watched.filter((m) => bothRated(m, a, b));
  if (!both.length || !a || !b) return null;
  const close = both.filter(
    (m) => Math.abs(m.ratings![a] - m.ratings![b]) <= 1,
  ).length;
  return { pct: Math.round((close / both.length) * 100), total: both.length };
}

export function topGenres(watched: SavedMovie[], limit = 5) {
  const count = new Map<string, number>();
  watched.forEach((m) =>
    genresOf(m).forEach((g) => count.set(g, (count.get(g) ?? 0) + 1)),
  );
  return [...count.entries()].sort((a, b) => b[1] - a[1]).slice(0, limit);
}

export function perMonth(watched: SavedMovie[], months = 12) {
  const now = new Date();
  const out: { key: string; label: string; count: number }[] = [];
  for (let i = months - 1; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
    out.push({
      key,
      label: d.toLocaleDateString("pt-BR", { month: "short" }).replace(".", ""),
      count: 0,
    });
  }
  watched.forEach((m) => {
    const k = m.watchedAt?.slice(0, 7);
    const slot = out.find((o) => o.key === k);
    if (slot) slot.count++;
  });
  return out;
}

export function ratingDistribution(watched: SavedMovie[]) {
  const dist = [0, 0, 0, 0, 0];
  watched.forEach((m) => validRatings(m).forEach(([, r]) => dist[r - 1]++));
  return dist;
}

/** Semanas consecutivas (até a atual ou a anterior) com pelo menos 1 filme. */
export function weekStreak(watched: SavedMovie[]) {
  const weekIndex = (d: Date) => Math.floor((+d + 3 * 86400000) / (7 * 86400000));
  const weeks = new Set(
    watched.filter((m) => m.watchedAt).map((m) => weekIndex(new Date(m.watchedAt!))),
  );
  let w = weekIndex(new Date());
  if (!weeks.has(w)) w--;
  let streak = 0;
  while (weeks.has(w)) {
    streak++;
    w--;
  }
  return streak;
}

export interface Badge {
  id: string;
  emoji: string;
  title: string;
  desc: string;
  earned: boolean;
  progress?: string;
}

export function badges(
  watched: SavedMovie[],
  me: string,
  partner?: string,
): Badge[] {
  const total = watched.length;
  const horrorOctober = (() => {
    const byYear = new Map<number, number>();
    watched.forEach((m) => {
      if (!m.watchedAt) return;
      const d = new Date(m.watchedAt);
      const horror =
        (m.genreIds ?? []).includes(27) || genresOf(m).includes("Terror");
      if (d.getMonth() === 9 && horror)
        byYear.set(d.getFullYear(), (byYear.get(d.getFullYear()) ?? 0) + 1);
    });
    return Math.max(0, ...byYear.values());
  })();
  const streak = weekStreak(watched);
  const myRated = watched.filter((m) => (m.ratings?.[me] ?? 0) > 0).length;
  const ag = agreement(watched, me, partner);
  const series = watched.filter((m) => m.mediaType === "tv").length;

  const monthKey = new Date().toISOString().slice(0, 7);
  const thisMonth = watched.filter((m) => m.watchedAt?.startsWith(monthKey));
  const myAvgMonth = listAverage(thisMonth, me);
  const partnerAvgMonth = partner ? listAverage(thisMonth, partner) : null;

  return [
    {
      id: "first",
      emoji: "🎟️",
      title: "Primeira sessão",
      desc: "Assistir o primeiro filme juntos",
      earned: total >= 1,
    },
    {
      id: "ten",
      emoji: "🍿",
      title: "Pipoqueiros",
      desc: "10 títulos assistidos",
      earned: total >= 10,
      progress: `${Math.min(total, 10)}/10`,
    },
    {
      id: "fifty",
      emoji: "🎞️",
      title: "Cinéfilos",
      desc: "50 títulos assistidos",
      earned: total >= 50,
      progress: `${Math.min(total, 50)}/50`,
    },
    {
      id: "hundred",
      emoji: "🏛️",
      title: "Cinemateca",
      desc: "100 títulos assistidos",
      earned: total >= 100,
      progress: `${Math.min(total, 100)}/100`,
    },
    {
      id: "horror",
      emoji: "🎃",
      title: "Maratona de terror",
      desc: "5 filmes de terror em um mesmo outubro",
      earned: horrorOctober >= 5,
      progress: `${Math.min(horrorOctober, 5)}/5`,
    },
    {
      id: "streak",
      emoji: "🔥",
      title: "Em chamas",
      desc: "4 semanas seguidas assistindo algo",
      earned: streak >= 4,
      progress: `${Math.min(streak, 4)}/4`,
    },
    {
      id: "critic",
      emoji: "🧐",
      title: "Crítico de cinema",
      desc: "Avaliar 20 títulos",
      earned: myRated >= 20,
      progress: `${Math.min(myRated, 20)}/20`,
    },
    {
      id: "soulmates",
      emoji: "💞",
      title: "Almas gêmeas",
      desc: "80% de concordância (mín. 10 notas)",
      earned: !!ag && ag.total >= 10 && ag.pct >= 80,
      progress: ag ? `${ag.pct}%` : undefined,
    },
    {
      id: "binge",
      emoji: "📺",
      title: "Maratonistas",
      desc: "Terminar 3 séries",
      earned: series >= 3,
      progress: `${Math.min(series, 3)}/3`,
    },
    {
      id: "king",
      emoji: "👑",
      title: "Bom gosto do mês",
      desc: "Sua lista com a maior média neste mês",
      earned:
        myAvgMonth !== null &&
        (partnerAvgMonth === null || myAvgMonth > partnerAvgMonth),
    },
  ];
}

export interface WrappedData {
  year: number;
  total: number;
  hours: number;
  movies: number;
  series: number;
  topGenre: string | null;
  best: SavedMovie | null;
  flop: SavedMovie | null;
  divisive: { movie: SavedMovie; diff: number } | null;
  myCount: number;
  partnerCount: number;
  myAvg: number | null;
  partnerAvg: number | null;
  agreement: number | null;
  busiestMonth: string | null;
}

export function wrapped(
  all: SavedMovie[],
  year: number,
  me: string,
  partner?: string,
): WrappedData {
  const list = all.filter((m) => m.watchedAt?.startsWith(String(year)));
  const rated = list
    .map((m) => ({ m, avg: avgRating(m) }))
    .filter((x): x is { m: SavedMovie; avg: number } => x.avg !== null)
    .sort((a, b) => b.avg - a.avg);

  let divisive: WrappedData["divisive"] = null;
  if (partner)
    list
      .filter((m) => bothRated(m, me, partner))
      .forEach((m) => {
        const diff = Math.abs(m.ratings![me] - m.ratings![partner]);
        if (diff >= 2 && (!divisive || diff > divisive.diff))
          divisive = { movie: m, diff };
      });

  const months = new Map<number, number>();
  list.forEach((m) => {
    const mm = new Date(m.watchedAt!).getMonth();
    months.set(mm, (months.get(mm) ?? 0) + 1);
  });
  const busiest = [...months.entries()].sort((a, b) => b[1] - a[1])[0];

  return {
    year,
    total: list.length,
    hours: Math.round(list.reduce((s, m) => s + (m.runtime || 110), 0) / 60),
    movies: list.filter((m) => m.mediaType !== "tv").length,
    series: list.filter((m) => m.mediaType === "tv").length,
    topGenre: topGenres(list, 1)[0]?.[0] ?? null,
    best: rated[0]?.m ?? null,
    flop: rated.length > 1 ? rated[rated.length - 1].m : null,
    divisive,
    myCount: list.filter((m) => m.addedByUid === me).length,
    partnerCount: list.filter((m) => m.addedByUid !== me).length,
    myAvg: listAverage(list, me),
    partnerAvg: partner ? listAverage(list, partner) : null,
    agreement: agreement(list, me, partner)?.pct ?? null,
    busiestMonth: busiest
      ? new Date(year, busiest[0], 1).toLocaleDateString("pt-BR", {
          month: "long",
        })
      : null,
  };
}
