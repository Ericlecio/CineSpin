import { useState } from "react";
import { useApp } from "../context";
import { commentMovie, rateMovie } from "../lib/db";
import { haptic, playPop } from "../lib/feedback";
import { bothRated } from "../lib/stats";
import type { SavedMovie } from "../types";
import { Stars } from "./ui";

const QUICK = ["😍", "😂", "😭", "😱", "🥱", "🤯", "🔥", "💩"];

/**
 * Notas "às cegas": cada um avalia sem ver a nota do outro.
 * Quando os dois avaliam, as notas são reveladas juntas.
 */
export function RatingPanel({ movie }: { movie: SavedMovie }) {
  const { user, partner, run } = useApp();
  const mine = movie.ratings?.[user.uid] ?? 0;
  const theirs = partner ? (movie.ratings?.[partner.uid] ?? 0) : 0;
  const revealed = bothRated(movie, user.uid, partner?.uid);
  const myComment = movie.comments?.[user.uid] ?? "";
  const [draft, setDraft] = useState(myComment);
  const [editing, setEditing] = useState(false);
  const partnerComment = partner ? movie.comments?.[partner.uid] : undefined;

  const rate = (v: number) => {
    haptic.light();
    if (v > 0 && theirs > 0 && mine === 0) {
      playPop();
      haptic.success();
    }
    void run(() => rateMovie(movie, user, v));
  };

  const saveComment = (text: string) => {
    setEditing(false);
    if (text.trim() === myComment) return;
    void run(() => commentMovie(movie.id, user.uid, text));
  };

  return (
    <div className="space-y-3 rounded-2xl border border-line bg-surface-2 p-4">
      <div>
        <p className="mb-1.5 text-xs font-bold uppercase tracking-wider text-muted">Sua nota</p>
        <Stars value={mine} onChange={rate} />
      </div>

      {partner && (
        <div>
          <p className="mb-1.5 text-xs font-bold uppercase tracking-wider text-muted">
            Nota de {partner.name}
          </p>
          {revealed ? (
            <div className="animate-flip-in flex items-center gap-3">
              <Stars value={theirs} />
              {Math.abs(mine - theirs) >= 3 && <span className="text-xs">😤 Treta!</span>}
              {mine === theirs && <span className="text-xs">💞 Mesma nota!</span>}
            </div>
          ) : theirs > 0 ? (
            <p className="text-sm text-muted">
              🤫 {partner.name} já avaliou. Dê a sua nota para revelar as duas!
            </p>
          ) : mine > 0 ? (
            <p className="text-sm text-muted">
              🙈 Esperando {partner.name} avaliar… sua nota fica escondida até lá.
            </p>
          ) : (
            <p className="text-sm text-muted">Ninguém avaliou ainda.</p>
          )}
        </div>
      )}

      <div className="border-t border-line pt-3">
        <p className="mb-1.5 text-xs font-bold uppercase tracking-wider text-muted">Comentário</p>
        {editing || !myComment ? (
          <>
            <input
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onFocus={() => setEditing(true)}
              onBlur={() => saveComment(draft)}
              onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()}
              maxLength={140}
              placeholder="Em uma linha: o que achou?"
              className="w-full rounded-xl border border-line bg-surface px-3 py-2.5 text-sm outline-none focus:border-accent"
            />
            <div className="no-scrollbar mt-2 flex gap-1.5 overflow-x-auto" data-noswipe>
              {QUICK.map((e) => (
                <button
                  key={e}
                  onMouseDown={(ev) => ev.preventDefault()}
                  onClick={() => {
                    const t = `${draft} ${e}`.trim();
                    setDraft(t);
                    saveComment(t);
                  }}
                  className="rounded-lg bg-surface px-2 py-1 text-lg active:scale-90"
                >
                  {e}
                </button>
              ))}
            </div>
          </>
        ) : (
          <button
            onClick={() => setEditing(true)}
            className="w-full rounded-xl bg-surface px-3 py-2.5 text-left text-sm"
          >
            “{myComment}” <span className="text-xs text-muted">(editar)</span>
          </button>
        )}
        {partnerComment && (revealed || !partner) && (
          <p className="animate-fade-up mt-2 rounded-xl bg-accent/10 px-3 py-2 text-sm">
            <span className="font-bold">{partner?.name}:</span> “{partnerComment}”
          </p>
        )}
        {partnerComment && !revealed && (
          <p className="mt-2 text-xs text-muted">💬 {partner?.name} deixou um comentário (aparece quando as notas forem reveladas)</p>
        )}
      </div>
    </div>
  );
}
