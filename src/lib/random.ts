import type { SavedMovie } from "../types";
import { daysSince } from "./dates";

/** Número aleatório em [0, 1) usando a Web Crypto API. */
export function cryptoRandom() {
  const buf = new Uint32Array(1);
  crypto.getRandomValues(buf);
  return buf[0] / 0x100000000;
}

export function shuffle<T>(arr: T[]): T[] {
  const out = [...arr];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(cryptoRandom() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

export type SpinMode = "justo" | "classico" | "alternado";

export const SPIN_MODES: Record<SpinMode, { label: string; desc: string }> = {
  justo: {
    label: "Justo",
    desc: "50% de chance para cada lista, não importa quantos filmes cada um tem",
  },
  classico: {
    label: "Clássico",
    desc: "Todos os filmes com a mesma chance",
  },
  alternado: {
    label: "Alternado",
    desc: "Vez de quem não foi sorteado da última vez",
  },
};

export interface Weighted {
  movie: SavedMovie;
  weight: number;
}

/**
 * Calcula o peso de cada filme. As fatias da roleta são desenhadas
 * proporcionais ao peso, então o que você vê é a chance real.
 */
export function weigh(
  movies: SavedMovie[],
  mode: SpinMode,
  boostForgotten: boolean,
  lastWinnerOwnerUid?: string | null,
): Weighted[] {
  let pool = movies;
  if (mode === "alternado" && lastWinnerOwnerUid) {
    const others = movies.filter((m) => m.addedByUid !== lastWinnerOwnerUid);
    if (others.length) pool = others;
  }

  const owners = new Map<string, number>();
  pool.forEach((m) => owners.set(m.addedByUid, (owners.get(m.addedByUid) ?? 0) + 1));

  return pool.map((movie) => {
    let weight =
      mode === "justo" ? 1 / owners.size / owners.get(movie.addedByUid)! : 1;
    if (boostForgotten) weight *= 1 + Math.min(daysSince(movie.addedAt) / 30, 3);
    return { movie, weight };
  });
}

export function pickWeighted(items: Weighted[]) {
  const total = items.reduce((s, i) => s + i.weight, 0);
  let r = cryptoRandom() * total;
  for (let i = 0; i < items.length; i++) {
    r -= items[i].weight;
    if (r < 0) return i;
  }
  return items.length - 1;
}
