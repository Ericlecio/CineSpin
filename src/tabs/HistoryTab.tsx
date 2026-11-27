import { useMemo, useState } from "react";
import { Star } from "lucide-react";
import { savedToItem, useApp } from "../context";
import { Chip, EmptyState, Poster } from "../components/ui";
import { avgRating, bothRated } from "../lib/stats";
import type { SavedMovie } from "../types";

type Filter = "all" | "movie" | "tv" | "pending";

export function HistoryTab() {
  const { watched, user, partner, openDetails, setTab } = useApp();
  const [filter, setFilter] = useState<Filter>("all");

  const pending = watched.filter((m) => !((m.ratings?.[user.uid] ?? 0) > 0));

  const list = watched.filter((m) =>
    filter === "movie"
      ? m.mediaType !== "tv"
      : filter === "tv"
        ? m.mediaType === "tv"
        : filter === "pending"
          ? !((m.ratings?.[user.uid] ?? 0) > 0)
          : true,
  );

  // Agrupa por mês (lista já vem ordenada do mais recente para o mais antigo)
  const groups = useMemo(() => {
    const out: { label: string; items: SavedMovie[] }[] = [];
    list.forEach((m) => {
      const label = m.watchedAt
        ? new Date(m.watchedAt).toLocaleDateString("pt-BR", { month: "long", year: "numeric" })
        : "Sem data";
      const last = out[out.length - 1];
      if (last?.label === label) last.items.push(m);
      else out.push({ label, items: [m] });
    });
    return out;
  }, [list]);

  if (!watched.length)
    return (
      <EmptyState
        emoji="🎞️"
        title="Nada assistido ainda"
        text="Girem a roleta e marquem como assistido para começar o histórico de vocês."
        action={
          <button onClick={() => setTab("roleta")} className="rounded-2xl bg-accent px-6 py-3 font-bold text-white">
            Ir para a roleta
          </button>
        }
      />
    );

  return (
    <div>
      <div className="mb-3 flex items-end justify-between">
        <h2 className="font-display text-3xl tracking-wide">Já assistidos</h2>
        <span className="text-sm text-muted">{watched.length} títulos</span>
      </div>

      {pending.length > 0 && filter !== "pending" && (
        <button
          onClick={() => setFilter("pending")}
          className="animate-fade-up mb-3 flex w-full items-center gap-2 rounded-2xl border border-yellow-400/40 bg-yellow-400/10 px-4 py-3 text-left text-sm"
        >
          <span className="text-xl">⭐</span>
          <span className="flex-1">
            <b>{pending.length}</b> título{pending.length > 1 ? "s" : ""} esperando sua nota
          </span>
          <span className="text-xs font-bold text-accent">Avaliar</span>
        </button>
      )}

      <div className="no-scrollbar -mx-4 mb-4 flex gap-2 overflow-x-auto px-4" data-noswipe>
        <Chip active={filter === "all"} onClick={() => setFilter("all")}>Todos</Chip>
        <Chip active={filter === "movie"} onClick={() => setFilter("movie")}>Filmes</Chip>
        <Chip active={filter === "tv"} onClick={() => setFilter("tv")}>Séries</Chip>
        <Chip active={filter === "pending"} onClick={() => setFilter("pending")}>Sem minha nota ({pending.length})</Chip>
      </div>

      {groups.map((g) => (
        <section key={g.label} className="mb-6">
          <h3 className="mb-2 text-xs font-bold uppercase tracking-wider text-muted">{g.label}</h3>
          <div className="grid grid-cols-3 gap-3 sm:grid-cols-5">
            {g.items.map((m) => {
              const revealed = bothRated(m, user.uid, partner?.uid);
              const avg = avgRating(m);
              const mine = m.ratings?.[user.uid] ?? 0;
              const theirs = partner ? (m.ratings?.[partner.uid] ?? 0) : 0;
              return (
                <button key={m.id} onClick={() => openDetails(savedToItem(m), m)} className="animate-fade-up text-left">
                  <div className="relative">
                    <Poster path={m.poster_path} title={m.title} mediaType={m.mediaType} className="aspect-[2/3] w-full rounded-xl" />
                    <span className="absolute bottom-1 left-1 right-1 flex items-center justify-center gap-1 rounded-md bg-black/75 py-0.5 text-[10px] font-bold text-white backdrop-blur">
                      {revealed && avg ? (
                        <>
                          <Star className="h-3 w-3 fill-yellow-400 text-yellow-400" /> {avg.toFixed(1)}
                        </>
                      ) : !mine && theirs ? (
                        "🤫 Avalie para revelar"
                      ) : !mine ? (
                        "⭐ Dar nota"
                      ) : (
                        `🙈 Esperando ${partner?.name ?? ""}`
                      )}
                    </span>
                    {!mine && <span className="absolute right-1 top-1 h-2.5 w-2.5 rounded-full bg-accent-2 ring-2 ring-surface" />}
                  </div>
                  <p className="mt-1 line-clamp-1 text-xs font-semibold">{m.title}</p>
                </button>
              );
            })}
          </div>
        </section>
      ))}

      {list.length === 0 && <p className="py-10 text-center text-sm text-muted">Nada por aqui 🎉</p>}
    </div>
  );
}
