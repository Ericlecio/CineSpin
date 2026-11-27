import { useState } from "react";
import { CalendarPlus, X } from "lucide-react";
import { useApp } from "../context";
import { clearInvite, respondInvite, sendInvite } from "../lib/db";
import { googleCalendarLink } from "../lib/dates";
import { haptic } from "../lib/feedback";
import { useNow } from "../hooks/useNow";
import { Sheet } from "./ui";

const fmtWhen = (iso?: string | null) =>
  iso
    ? new Date(iso).toLocaleString("pt-BR", {
        weekday: "short",
        day: "2-digit",
        month: "short",
        hour: "2-digit",
        minute: "2-digit",
      })
    : "hoje";

const EXPIRE_MS = 18 * 3600 * 1000;

/** Card "Bora assistir hoje?" exibido no topo da aba Sorteio. */
export function InviteCard() {
  const { invite, user, run } = useApp();
  const now = useNow();
  if (!invite) return null;
  const ref = invite.scheduledFor ?? invite.createdAt;
  if (now.getTime() - Date.parse(ref) > EXPIRE_MS) return null;
  const mine = invite.fromUid === user.uid;
  const what = invite.movieTitle ? `"${invite.movieTitle}"` : "um filme";

  return (
    <div className="animate-pop-in relative mb-4 overflow-hidden rounded-2xl border border-accent/40 bg-gradient-to-r from-accent/15 to-accent-2/15 p-4">
      <button
        onClick={() => void run(clearInvite)}
        aria-label="Fechar convite"
        className="absolute right-2 top-2 p-1 text-muted"
      >
        <X className="h-4 w-4" />
      </button>
      <p className="pr-6 text-sm">
        🍿{" "}
        {mine ? (
          <>Você chamou para assistir {what} {fmtWhen(invite.scheduledFor)}.</>
        ) : (
          <>
            <b>{invite.fromName}</b> chamou: bora assistir {what} {fmtWhen(invite.scheduledFor)}?
          </>
        )}
      </p>
      {invite.response ? (
        <p className="mt-2 text-sm font-bold">
          {invite.response === "yes" ? "🥳 Combinado!" : "😴 Hoje não rola…"}
        </p>
      ) : mine ? (
        <p className="mt-2 text-xs text-muted">Esperando resposta…</p>
      ) : (
        <div className="mt-3 flex gap-2">
          <button
            onClick={() => {
              haptic.success();
              void run(() => respondInvite(user, "yes"));
            }}
            className="flex-1 rounded-xl bg-accent py-2.5 text-sm font-bold text-white active:scale-95"
          >
            👍 Bora!
          </button>
          <button
            onClick={() => void run(() => respondInvite(user, "no"))}
            className="flex-1 rounded-xl bg-surface-2 py-2.5 text-sm font-bold active:scale-95"
          >
            😴 Hoje não
          </button>
        </div>
      )}
    </div>
  );
}

function defaultTime() {
  const d = new Date();
  d.setHours(21, 0, 0, 0);
  if (d < new Date()) d.setDate(d.getDate() + 1);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** Painel para convidar/agendar a sessão. */
export function InviteSheet({
  movieTitle,
  runtime,
  onClose,
}: {
  movieTitle?: string | null;
  runtime?: number | null;
  onClose: () => void;
}) {
  const { user, partner, run, toast } = useApp();
  const [when, setWhen] = useState(defaultTime);
  const [sent, setSent] = useState(false);

  const send = async (scheduled: boolean) => {
    haptic.medium();
    await run(() =>
      sendInvite(user, movieTitle, scheduled ? new Date(when).toISOString() : null),
    );
    setSent(true);
    toast({ emoji: "💌", text: `Convite enviado para ${partner?.name ?? "o par"}!` });
  };

  const calendar = googleCalendarLink(
    `🎬 CineSpin: ${movieTitle ?? "sessão de filme"}`,
    new Date(when),
    runtime || 120,
    "Sessão marcada pelo CineSpin 🍿",
  );

  return (
    <Sheet onClose={onClose} title="Marcar sessão">
      <div className="space-y-4 px-5 pb-8">
        <button
          onClick={() => send(false).then(onClose)}
          className="w-full rounded-2xl bg-gradient-to-r from-accent to-accent-2 py-4 text-base font-bold text-white shadow-lg active:scale-95"
        >
          🍿 Bora assistir hoje?
        </button>
        <div className="rounded-2xl border border-line bg-surface-2 p-4">
          <p className="mb-2 text-xs font-bold uppercase tracking-wider text-muted">Ou agendar</p>
          <input
            type="datetime-local"
            value={when}
            onChange={(e) => setWhen(e.target.value)}
            className="w-full rounded-xl border border-line bg-surface px-3 py-2.5 text-sm"
          />
          <div className="mt-3 grid grid-cols-2 gap-2">
            <button
              onClick={() => send(true)}
              disabled={sent}
              className="rounded-xl bg-accent py-2.5 text-sm font-bold text-white disabled:opacity-50"
            >
              {sent ? "Enviado ✓" : "Enviar convite"}
            </button>
            <a
              href={calendar}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center justify-center gap-1.5 rounded-xl border border-line py-2.5 text-sm font-bold"
            >
              <CalendarPlus className="h-4 w-4" /> Google Agenda
            </a>
          </div>
        </div>
      </div>
    </Sheet>
  );
}
