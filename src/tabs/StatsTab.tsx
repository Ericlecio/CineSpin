import { useMemo } from "react";
import { Clock, Crown, Flame, Sparkles } from "lucide-react";
import { useApp } from "../context";
import { EmptyState, SectionTitle } from "../components/ui";
import {
  agreement,
  badges,
  listAverage,
  perMonth,
  ratingDistribution,
  topGenres,
  weekStreak,
} from "../lib/stats";

export function StatsTab() {
  const { watched, user, partner, openWrapped } = useApp();
  const me = user.uid;
  const p = partner?.uid;

  const s = useMemo(() => {
    const myCount = watched.filter((m) => m.addedByUid === me).length;
    const myAvg = listAverage(watched, me);
    const partnerAvg = p ? listAverage(watched, p) : null;
    return {
      myCount,
      partnerCount: watched.length - myCount,
      myAvg,
      partnerAvg,
      ag: agreement(watched, me, p),
      hours: Math.round(watched.reduce((sum, m) => sum + (m.runtime || 110), 0) / 60),
      streak: weekStreak(watched),
      months: perMonth(watched),
      dist: ratingDistribution(watched),
      genres: topGenres(watched, 6),
      badges: badges(watched, me, p),
    };
  }, [watched, me, p]);

  if (!watched.length)
    return <EmptyState emoji="📊" title="Sem estatísticas ainda" text="Assistam e avaliem alguns filmes para o placar ganhar vida." />;

  const leader =
    s.myAvg !== null && s.partnerAvg !== null && s.myAvg !== s.partnerAvg
      ? s.myAvg > s.partnerAvg
        ? "Você"
        : partner?.name
      : null;
  const maxMonth = Math.max(1, ...s.months.map((m) => m.count));
  const maxDist = Math.max(1, ...s.dist);
  const maxGenre = Math.max(1, ...s.genres.map(([, n]) => n));
  const earned = s.badges.filter((b) => b.earned).length;

  return (
    <div>
      <button
        onClick={openWrapped}
        className="animate-fade-up relative mb-2 w-full overflow-hidden rounded-3xl bg-gradient-to-br from-accent via-accent-2 to-orange-400 p-5 text-left text-white shadow-xl"
      >
        <Sparkles className="absolute right-4 top-4 h-10 w-10 opacity-40" />
        <p className="text-xs font-bold uppercase tracking-widest opacity-80">Novo</p>
        <p className="font-display text-4xl leading-none tracking-wide">CineSpin Wrapped {new Date().getFullYear()}</p>
        <p className="mt-1 text-sm opacity-90">A retrospectiva do ano de vocês →</p>
      </button>

      <SectionTitle>Placar do bom gosto</SectionTitle>
      <div className="grid grid-cols-2 gap-3">
        <Stat label="Você indicou" value={s.myCount} sub="assistidos" tone="text-accent" />
        <Stat label={`${partner?.name ?? "Par"} indicou`} value={s.partnerCount} sub="assistidos" tone="text-accent-2" />
        <Stat label="Média da sua lista" value={s.myAvg?.toFixed(1) ?? "–"} sub="estrelas" tone="text-yellow-500" />
        <Stat label={`Média de ${partner?.name ?? "Par"}`} value={s.partnerAvg?.toFixed(1) ?? "–"} sub="estrelas" tone="text-yellow-500" />
      </div>
      {leader && (
        <div className="animate-pop-in mt-3 flex items-center gap-3 rounded-2xl border border-yellow-400/40 bg-yellow-400/10 p-3 text-sm">
          <Crown className="h-6 w-6 text-yellow-500" />
          <span>
            <b>{leader}</b> {leader === "Você" ? "está" : "está"} com o melhor gosto no momento!
          </span>
        </div>
      )}

      <div className="mt-3 grid grid-cols-3 gap-3">
        <Mini icon={<span className="text-lg">💞</span>} value={s.ag ? `${s.ag.pct}%` : "–"} label="concordância" />
        <Mini icon={<Clock className="h-4 w-4 text-accent" />} value={`${s.hours}h`} label="de sofá" />
        <Mini icon={<Flame className="h-4 w-4 text-orange-500" />} value={String(s.streak)} label="semanas seguidas" />
      </div>
      {s.ag && <p className="mt-1.5 text-center text-[11px] text-muted">Concordância = notas com até 1 estrela de diferença ({s.ag.total} títulos avaliados pelos dois)</p>}

      <SectionTitle>Títulos por mês</SectionTitle>
      <div className="rounded-2xl border border-line bg-surface p-4">
        <div className="flex h-32 items-end gap-1.5">
          {s.months.map((m) => (
            <div key={m.key} className="flex flex-1 flex-col items-center gap-1">
              <span className="text-[10px] font-bold text-muted">{m.count || ""}</span>
              <div
                className="w-full rounded-t-md bg-gradient-to-t from-accent to-accent-2 transition-all"
                style={{ height: `${(m.count / maxMonth) * 88}px`, minHeight: m.count ? 4 : 2, opacity: m.count ? 1 : 0.2 }}
              />
              <span className="text-[9px] uppercase text-muted">{m.label}</span>
            </div>
          ))}
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <SectionTitle>Notas dadas</SectionTitle>
          <div className="space-y-1.5 rounded-2xl border border-line bg-surface p-4">
            {[5, 4, 3, 2, 1].map((star) => (
              <div key={star} className="flex items-center gap-2 text-xs">
                <span className="w-8 text-yellow-500">{"★".repeat(1)} {star}</span>
                <div className="h-3 flex-1 overflow-hidden rounded-full bg-surface-2">
                  <div className="h-full rounded-full bg-yellow-400" style={{ width: `${(s.dist[star - 1] / maxDist) * 100}%` }} />
                </div>
                <span className="w-6 text-right text-muted">{s.dist[star - 1]}</span>
              </div>
            ))}
          </div>
        </div>
        <div>
          <SectionTitle>Gêneros favoritos</SectionTitle>
          <div className="space-y-1.5 rounded-2xl border border-line bg-surface p-4">
            {s.genres.length ? (
              s.genres.map(([g, n]) => (
                <div key={g} className="flex items-center gap-2 text-xs">
                  <span className="w-24 truncate">{g}</span>
                  <div className="h-3 flex-1 overflow-hidden rounded-full bg-surface-2">
                    <div className="h-full rounded-full bg-accent" style={{ width: `${(n / maxGenre) * 100}%` }} />
                  </div>
                  <span className="w-6 text-right text-muted">{n}</span>
                </div>
              ))
            ) : (
              <p className="text-xs text-muted">Carregando gêneros…</p>
            )}
          </div>
        </div>
      </div>

      <SectionTitle right={<span className="text-xs text-muted">{earned}/{s.badges.length}</span>}>Conquistas</SectionTitle>
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
        {s.badges.map((b) => (
          <div
            key={b.id}
            className={`rounded-2xl border p-3 ${b.earned ? "border-accent/40 bg-accent/10" : "border-line bg-surface opacity-60 grayscale"}`}
          >
            <div className="flex items-start justify-between">
              <span className="text-3xl">{b.emoji}</span>
              {b.progress && !b.earned && <span className="text-[10px] font-bold text-muted">{b.progress}</span>}
              {b.earned && <span className="text-[10px] font-bold text-accent">✓</span>}
            </div>
            <p className="mt-1 text-sm font-bold leading-tight">{b.title}</p>
            <p className="text-[11px] leading-snug text-muted">{b.desc}</p>
          </div>
        ))}
      </div>
    </div>
  );
}

function Stat({ label, value, sub, tone }: { label: string; value: string | number; sub: string; tone: string }) {
  return (
    <div className="rounded-2xl border border-line bg-surface p-4 text-center">
      <p className="text-xs text-muted">{label}</p>
      <p className={`font-display text-5xl leading-tight ${tone}`}>{value}</p>
      <p className="text-[11px] text-muted">{sub}</p>
    </div>
  );
}

function Mini({ icon, value, label }: { icon: React.ReactNode; value: string; label: string }) {
  return (
    <div className="flex flex-col items-center rounded-2xl border border-line bg-surface p-3 text-center">
      {icon}
      <p className="mt-1 font-display text-2xl leading-none">{value}</p>
      <p className="text-[10px] leading-tight text-muted">{label}</p>
    </div>
  );
}
