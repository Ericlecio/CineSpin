import { useEffect, useState } from "react";
import { signOut } from "firebase/auth";
import { Bell, BellOff, Download, HardDriveDownload, LogOut, Monitor, Moon, Sun, Upload } from "lucide-react";
import { useApp } from "../context";
import { auth } from "../lib/firebase";
import { saveProfile, saveSettings } from "../lib/db";
import { currentSubscription, disablePush, enablePush, pushConfigured, pushSupported, sendTestPush } from "../lib/push";
import { downloadBackup, restoreMissingMovies } from "../lib/backup";
import { isStandalone } from "../lib/install";
import { InstallSheet } from "./Install";
import { brProviders, img } from "../lib/tmdb";
import { daysTogether, parseAnniversary, SEASONS, type SeasonId } from "../lib/seasons";
import type { Provider, Pronoun } from "../types";
import { Chip, Sheet } from "./ui";

export function SettingsSheet({ onClose }: { onClose: () => void }) {
  const { user, me, settings, themeMode, setThemeMode, seasonOverride, setSeasonOverride, run, toast } = useApp();
  const [providers, setProviders] = useState<Provider[]>([]);
  const [pushOn, setPushOn] = useState<boolean | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [installOpen, setInstallOpen] = useState(false);
  const ann = parseAnniversary(settings.anniversary);
  const together = daysTogether(new Date(), settings.anniversary);
  const isIOS = /iphone|ipad|ipod/i.test(navigator.userAgent);
  const standalone = isStandalone();

  useEffect(() => {
    brProviders().then(setProviders).catch(() => {});
    currentSubscription()
      .then((s) => setPushOn(!!s && Notification.permission === "granted"))
      .catch(() => setPushOn(false));
  }, []);

  const task = async (name: string, fn: () => Promise<void>) => {
    setBusy(name);
    try {
      await fn();
    } catch (e) {
      console.error(e);
      toast({ tone: "error", emoji: "⚠️", text: e instanceof Error && e.message === "Arquivo inválido" ? "Esse arquivo não é um backup do CineSpin." : "Não deu certo. Tente de novo." });
    } finally {
      setBusy(null);
    }
  };

  const toggleStreaming = (id: number) => {
    const set = new Set(settings.streamings);
    if (set.has(id)) set.delete(id);
    else set.add(id);
    void run(() => saveSettings({ streamings: [...set] }));
  };

  return (
    <Sheet onClose={onClose} title="Configurações" full>
      <div className="space-y-6 px-5 pb-10">
        <div className="flex items-center gap-3">
          {user.photoURL && <img src={user.photoURL} referrerPolicy="no-referrer" alt="" className="h-14 w-14 rounded-full" />}
          <div>
            <p className="text-lg font-bold">{user.displayName}</p>
            <p className="text-xs text-muted">{user.email}</p>
          </div>
        </div>

        <Section title="Aparência">
          <div className="grid grid-cols-3 gap-2">
            {([
              ["system", "Sistema", Monitor],
              ["light", "Claro", Sun],
              ["dark", "Escuro", Moon],
            ] as const).map(([id, label, Icon]) => (
              <button
                key={id}
                onClick={() => setThemeMode(id)}
                className={`flex flex-col items-center gap-1 rounded-2xl border py-3 text-xs font-semibold ${themeMode === id ? "border-accent bg-accent/10 text-accent" : "border-line"}`}
              >
                <Icon className="h-5 w-5" /> {label}
              </button>
            ))}
          </div>
        </Section>

        <Section title="Tema sazonal" hint="Muda sozinho: Festa Junina, Dia dos Namorados, nosso aniversário, Halloween, Natal e Ano Novo. Toque para pré-visualizar.">
          <div className="flex flex-wrap gap-2">
            <Chip active={seasonOverride === "auto"} onClick={() => setSeasonOverride("auto")}>✨ Automático</Chip>
            {(Object.keys(SEASONS) as SeasonId[]).map((id) => (
              <Chip key={id} active={seasonOverride === id} onClick={() => setSeasonOverride(id)}>
                {SEASONS[id].emoji} {SEASONS[id].name}
              </Chip>
            ))}
            <Chip active={seasonOverride === "off"} onClick={() => setSeasonOverride("off")}>Desligado</Chip>
          </div>
        </Section>

        <Section title="Nosso namoro 💕" hint="Usado no tema do aniversário, no mêsversário e no contador de dias.">
          <input
            type="date"
            value={ann.year ? `${ann.year}-${String(ann.month).padStart(2, "0")}-${String(ann.day).padStart(2, "0")}` : ""}
            onChange={(e) => e.target.value && void run(() => saveSettings({ anniversary: e.target.value }))}
            className="w-full rounded-xl border border-line bg-surface-2 px-3 py-2.5"
          />
          <p className="mt-1.5 text-xs text-muted">
            {ann.year
              ? together !== null && together >= 0 && `${together.toLocaleString("pt-BR")} dias juntos 💗`
              : `Dia ${ann.day}/${String(ann.month).padStart(2, "0")} — informe o ano para contar os dias juntos.`}
          </p>
        </Section>

        <Section title="Como te chamam" hint="Para o app escrever “Lista dele/dela” certinho.">
          <div className="flex gap-2">
            {(["ele", "ela"] as Pronoun[]).map((p) => (
              <Chip key={p} active={me?.pronoun === p} onClick={() => void run(() => saveProfile(user.uid, { pronoun: p }))}>
                {p === "ele" ? "Ele" : "Ela"}
              </Chip>
            ))}
          </div>
        </Section>

        <Section title="Nossos streamings" hint="O app destaca onde vocês já podem assistir, e a roleta pode filtrar só por eles.">
          <div className="grid grid-cols-4 gap-2 sm:grid-cols-6">
            {providers.length
              ? providers.map((p) => {
                  const on = settings.streamings.includes(p.provider_id);
                  return (
                    <button
                      key={p.provider_id}
                      onClick={() => toggleStreaming(p.provider_id)}
                      className={`flex flex-col items-center gap-1 rounded-xl border p-2 text-[10px] leading-tight ${on ? "border-emerald-500 bg-emerald-500/10" : "border-line opacity-70"}`}
                    >
                      <img src={img(p.logo_path, "w92")!} alt="" className="h-10 w-10 rounded-lg" />
                      <span className="line-clamp-2 text-center">{p.provider_name}</span>
                    </button>
                  );
                })
              : Array.from({ length: 8 }, (_, i) => <div key={i} className="skeleton h-16 rounded-xl" />)}
          </div>
        </Section>

        <Section
          title="Avisos no celular"
          hint="Notificação mesmo com o app fechado quando o par adicionar filme, girar a roleta, usar ingresso, dar nota, der Match ou chamar para assistir. Ative em cada celular."
        >
          {!pushSupported() ? (
            <p className="text-sm text-muted">
              Este navegador não suporta avisos.{" "}
              {isIOS && "No iPhone (iOS 16.4+), instale o app na tela inicial e abra por lá."}
            </p>
          ) : !pushConfigured() ? (
            <p className="text-sm text-muted">Falta configurar o servidor de avisos (VITE_PUSH_URL). Veja o README.</p>
          ) : pushOn ? (
            <div className="flex flex-wrap gap-2">
              <span className="flex items-center text-sm font-semibold text-emerald-500">✓ Ativados neste aparelho</span>
              <button
                disabled={!!busy}
                onClick={() =>
                  task("test", async () => {
                    const n = await sendTestPush(user);
                    toast({ emoji: n ? "📨" : "🤔", text: n ? "Aviso de teste enviado!" : "Nenhum aparelho inscrito." });
                  })
                }
                className="rounded-xl bg-surface-2 px-3 py-2 text-sm font-bold"
              >
                {busy === "test" ? "Enviando…" : "Testar"}
              </button>
              <button
                disabled={!!busy}
                onClick={() => task("off", async () => { await disablePush(user.uid); setPushOn(false); })}
                className="flex items-center gap-1.5 rounded-xl px-3 py-2 text-sm font-bold text-muted"
              >
                <BellOff className="h-4 w-4" /> Desativar
              </button>
            </div>
          ) : (
            <button
              disabled={!!busy}
              onClick={() =>
                task("on", async () => {
                  const ok = await enablePush(user.uid);
                  setPushOn(ok);
                  toast(ok ? { emoji: "🔔", text: "Avisos ativados neste aparelho!" } : { tone: "error", text: "Permissão negada. Libere as notificações nas configurações do navegador." });
                })
              }
              className="flex items-center gap-2 rounded-xl bg-accent px-4 py-2.5 text-sm font-bold text-white"
            >
              <Bell className="h-4 w-4" /> {busy === "on" ? "Ativando…" : "Ativar avisos"}
            </button>
          )}
        </Section>

        <Section title="Backup" hint="Baixa tudo (filmes, notas, ingressos) em um arquivo. Restaurar só recria filmes apagados, nunca sobrescreve nada.">
          <div className="flex flex-wrap gap-2">
            <button
              disabled={!!busy}
              onClick={() =>
                task("backup", async () => {
                  const n = await downloadBackup();
                  toast({ emoji: "💾", text: `Backup pronto: ${n} títulos salvos` });
                })
              }
              className="flex items-center gap-2 rounded-xl bg-surface-2 px-4 py-2.5 text-sm font-bold"
            >
              <HardDriveDownload className="h-4 w-4" /> {busy === "backup" ? "Gerando…" : "Baixar backup"}
            </button>
            <label className="flex cursor-pointer items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-bold text-muted">
              <Upload className="h-4 w-4" /> {busy === "restore" ? "Restaurando…" : "Restaurar"}
              <input
                type="file"
                accept="application/json,.json"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  e.target.value = "";
                  if (file)
                    void task("restore", async () => {
                      const n = await restoreMissingMovies(file);
                      toast({ emoji: "♻️", text: n ? `${n} título(s) restaurado(s)` : "Nada para restaurar: está tudo aí!" });
                    });
                }}
              />
            </label>
          </div>
        </Section>

        {!standalone && (
          <Section title="Instalar o app">
            <button
              onClick={() => setInstallOpen(true)}
              className="flex items-center gap-2 rounded-xl bg-accent px-4 py-2.5 text-sm font-bold text-white"
            >
              <Download className="h-4 w-4" /> Instalar na tela inicial
            </button>
          </Section>
        )}

        <Section title="Sobre">
          <p className="text-sm text-muted">Desenvolvido com 💙 por Ericlecio.</p>
          <div className="mt-2 flex gap-4 text-sm font-semibold">
            <a href="https://www.linkedin.com/in/ericlecio-thiago/" target="_blank" rel="noopener noreferrer" className="text-accent">
              LinkedIn
            </a>
            <a href="https://github.com/Ericlecio" target="_blank" rel="noopener noreferrer" className="text-accent">
              GitHub
            </a>
          </div>
        </Section>

        <button
          onClick={() => {
            onClose();
            void signOut(auth);
          }}
          className="flex w-full items-center justify-center gap-2 rounded-2xl border border-red-500/40 py-3 font-bold text-red-500"
        >
          <LogOut className="h-4 w-4" /> Sair
        </button>
      </div>
      {installOpen && <InstallSheet onClose={() => setInstallOpen(false)} />}
    </Sheet>
  );
}

function Section({ title, hint, children }: { title: string; hint?: string; children: React.ReactNode }) {
  return (
    <section>
      <h3 className="text-xs font-bold uppercase tracking-wider text-muted">{title}</h3>
      {hint && <p className="mb-2 mt-0.5 text-xs text-muted/80">{hint}</p>}
      <div className={hint ? "" : "mt-2"}>{children}</div>
    </section>
  );
}
