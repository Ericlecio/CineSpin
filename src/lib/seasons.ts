// Temas sazonais: o app muda de cara conforme a época do ano.

export type SeasonId =
  | "default"
  | "aniversario"
  | "namorados"
  | "junina"
  | "halloween"
  | "natal"
  | "anonovo";

export interface Season {
  id: SeasonId;
  name: string;
  emoji: string;
  accent: string;
  accent2: string;
  wheel: string[];
  particles: string[];
  banner?: string;
}

const BASE_WHEEL = [
  "#2563eb",
  "#db2777",
  "#7c3aed",
  "#059669",
  "#d97706",
  "#dc2626",
];

export const SEASONS: Record<SeasonId, Season> = {
  default: {
    id: "default",
    name: "Clássico",
    emoji: "🎬",
    accent: "#3b82f6",
    accent2: "#ec4899",
    wheel: BASE_WHEEL,
    particles: [],
  },
  aniversario: {
    id: "aniversario",
    name: "Nosso aniversário",
    emoji: "💕",
    accent: "#f43f5e",
    accent2: "#f59e0b",
    wheel: ["#e11d48", "#f472b6", "#be123c", "#fb7185", "#9d174d", "#f59e0b"],
    particles: ["💕", "💖", "✨", "🌹"],
  },
  namorados: {
    id: "namorados",
    name: "Dia dos Namorados",
    emoji: "💘",
    accent: "#ec4899",
    accent2: "#ef4444",
    wheel: ["#db2777", "#ef4444", "#f472b6", "#b91c1c", "#a21caf", "#fb7185"],
    particles: ["💘", "💗", "💌"],
    banner: "Feliz Dia dos Namorados! 💘",
  },
  junina: {
    id: "junina",
    name: "Festa Junina",
    emoji: "🌽",
    accent: "#f59e0b",
    accent2: "#dc2626",
    wheel: ["#f59e0b", "#dc2626", "#16a34a", "#2563eb", "#ea580c", "#ca8a04"],
    particles: ["🌽", "🎆", "🔥"],
    banner: "Arraiá do CineSpin! 🌽 Bora de pipoca?",
  },
  halloween: {
    id: "halloween",
    name: "Halloween",
    emoji: "🎃",
    accent: "#f97316",
    accent2: "#a855f7",
    wheel: ["#ea580c", "#7e22ce", "#c2410c", "#581c87", "#f59e0b", "#3f3f46"],
    particles: ["🎃", "🦇", "👻", "🕸️"],
    banner: "Temporada de terror! 🎃 Que tal um filme de medo?",
  },
  natal: {
    id: "natal",
    name: "Natal",
    emoji: "🎄",
    accent: "#ef4444",
    accent2: "#22c55e",
    wheel: ["#dc2626", "#15803d", "#b91c1c", "#16a34a", "#ca8a04", "#991b1b"],
    particles: ["❄️", "❄️", "✨", "⛄"],
    banner: "Feliz Natal! 🎄 Hora daquele filme de fim de ano",
  },
  anonovo: {
    id: "anonovo",
    name: "Ano Novo",
    emoji: "🥂",
    accent: "#eab308",
    accent2: "#e5e7eb",
    wheel: ["#ca8a04", "#a16207", "#eab308", "#78716c", "#facc15", "#57534e"],
    particles: ["✨", "🎆", "🥂"],
    banner: "Feliz Ano Novo! 🥂 Que venham mais filmes juntos",
  },
};

/** Converte "2023-09-12" ou "09-12" em { year?, month, day } */
export function parseAnniversary(value: string | undefined) {
  const v = value || "09-12";
  const parts = v.split("-").map(Number);
  if (parts.length === 3)
    return { year: parts[0], month: parts[1], day: parts[2] };
  return { year: undefined, month: parts[0], day: parts[1] };
}

export function seasonFor(date: Date, anniversary?: string): Season {
  const m = date.getMonth() + 1;
  const d = date.getDate();
  const ann = parseAnniversary(anniversary);

  if (m === ann.month && Math.abs(d - ann.day) <= 3) {
    const s = { ...SEASONS.aniversario };
    s.banner =
      d === ann.day
        ? `Hoje é o nosso dia! 💕 ${anniversaryText(date, anniversary)}`
        : d < ann.day
          ? `Faltam ${ann.day - d} dia(s) para o nosso aniversário 💕`
          : "Semana do nosso aniversário 💕";
    return s;
  }
  if (m === 6 && d >= 9 && d <= 13) return SEASONS.namorados;
  if (m === 6) return SEASONS.junina;
  if ((m === 10 && d >= 15) || (m === 11 && d <= 2)) return SEASONS.halloween;
  if (m === 12 && d <= 26) return SEASONS.natal;
  if ((m === 12 && d >= 27) || (m === 1 && d <= 3)) return SEASONS.anonovo;
  return SEASONS.default;
}

export function anniversaryText(today: Date, anniversary?: string) {
  const ann = parseAnniversary(anniversary);
  if (!ann.year) return "";
  let years = today.getFullYear() - ann.year;
  const before =
    today.getMonth() + 1 < ann.month ||
    (today.getMonth() + 1 === ann.month && today.getDate() < ann.day);
  if (before) years--;
  return years > 0 ? `${years} ano${years > 1 ? "s" : ""} juntos!` : "";
}

/** Mensagem do "mêsversário" (dia 12 de cada mês) e dias juntos. */
export function monthiversary(today: Date, anniversary?: string) {
  const ann = parseAnniversary(anniversary);
  if (today.getDate() !== ann.day || today.getMonth() + 1 === ann.month)
    return null;
  if (!ann.year) return "Feliz mêsversário! 💗";
  const months =
    (today.getFullYear() - ann.year) * 12 + (today.getMonth() + 1 - ann.month);
  return months > 0
    ? `Feliz mêsversário! ${months} meses juntos 💗`
    : "Feliz mêsversário! 💗";
}

export function daysTogether(today: Date, anniversary?: string) {
  const ann = parseAnniversary(anniversary);
  if (!ann.year) return null;
  const start = new Date(ann.year, ann.month - 1, ann.day);
  return Math.floor((+today - +start) / 86400000);
}
