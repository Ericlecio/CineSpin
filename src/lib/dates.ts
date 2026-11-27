export function monthsBetween(from: string, to: string) {
  const [y1, m1] = from.split("-").map(Number);
  const [y2, m2] = to.split("-").map(Number);
  return (y2 - y1) * 12 + (m2 - m1);
}

/** Semana ISO no formato "2026-W48" (usada para o limite de 1 veto por semana). */
export function isoWeek(d = new Date()) {
  const date = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  const day = date.getUTCDay() || 7;
  date.setUTCDate(date.getUTCDate() + 4 - day);
  const yearStart = new Date(Date.UTC(date.getUTCFullYear(), 0, 1));
  const week = Math.ceil(((+date - +yearStart) / 86400000 + 1) / 7);
  return `${date.getUTCFullYear()}-W${String(week).padStart(2, "0")}`;
}

export const formatDate = (iso?: string | null) =>
  iso
    ? new Date(iso).toLocaleDateString("pt-BR", {
        day: "2-digit",
        month: "short",
        year: "numeric",
      })
    : "";

export const formatMonthShort = (iso?: string | null) =>
  iso
    ? new Date(iso)
        .toLocaleDateString("pt-BR", { month: "short", year: "numeric" })
        .replace(".", "")
    : "";

export const daysSince = (iso?: string | null) =>
  iso ? Math.max(0, (Date.now() - new Date(iso).getTime()) / 86400000) : 60;

/** Link "Adicionar ao Google Agenda" (funciona no celular sem baixar arquivo). */
export function googleCalendarLink(
  title: string,
  start: Date,
  durationMin: number,
  details = "",
) {
  const fmt = (d: Date) =>
    d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
  const end = new Date(start.getTime() + durationMin * 60000);
  const qs = new URLSearchParams({
    action: "TEMPLATE",
    text: title,
    dates: `${fmt(start)}/${fmt(end)}`,
    details,
  });
  return `https://calendar.google.com/calendar/render?${qs}`;
}
