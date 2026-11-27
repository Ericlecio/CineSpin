import { useState } from "react";
import { Bell, Download, EllipsisVertical, Plus, Share, SquarePlus, X } from "lucide-react";
import { useApp } from "../context";
import { platform, useInstall } from "../lib/install";
import { useLocalState } from "../hooks/usePrefs";
import { haptic } from "../lib/feedback";
import { Sheet } from "./ui";

const ICON = `${import.meta.env.BASE_URL}icon-512.png`;

/** Ícone do app como vai aparecer na tela inicial. */
function AppIconPreview() {
  return (
    <div className="flex flex-col items-center gap-1.5">
      <img src={ICON} alt="Ícone do CineSpin" className="h-20 w-20 rounded-[22%] shadow-xl ring-1 ring-white/10" />
      <span className="text-xs font-medium">CineSpin</span>
    </div>
  );
}

function Step({ n, children }: { n: number; children: React.ReactNode }) {
  return (
    <li className="flex items-start gap-3">
      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-accent text-sm font-bold text-white">
        {n}
      </span>
      <div className="flex-1 pt-0.5 text-sm leading-relaxed">{children}</div>
    </li>
  );
}

/** Desenho do item do menu do iPhone, para a pessoa reconhecer na hora. */
function IosMenuRow({ icon, label }: { icon: React.ReactNode; label: string }) {
  return (
    <div className="mt-2 flex items-center justify-between rounded-xl bg-surface-2 px-3 py-2.5 text-sm">
      <span>{label}</span>
      {icon}
    </div>
  );
}

export function InstallSheet({ onClose }: { onClose: () => void }) {
  const { toast } = useApp();
  const { canPrompt, prompt } = useInstall();

  return (
    <Sheet onClose={onClose} title="Instalar o CineSpin">
      <div className="space-y-5 px-5 pb-8">
        <div className="flex items-center gap-4 rounded-2xl bg-gradient-to-br from-accent/15 to-accent-2/15 p-4">
          <AppIconPreview />
          <p className="text-sm leading-relaxed">
            Fica na tela inicial como um app de verdade: abre em <b>tela cheia</b>, mais rápido e com
            <b> avisos no celular</b> 🔔
          </p>
        </div>

        {platform.ios ? (
          <ol className="space-y-4">
            <Step n={1}>
              {platform.iosNonSafari ? (
                <>Toque no botão <b>Compartilhar</b> <Share className="inline h-4 w-4 text-accent" /> (no Chrome fica na barra de endereço, no alto).</>
              ) : (
                <>
                  No <b>Safari</b>, toque no botão <b>Compartilhar</b>{" "}
                  <Share className="inline h-4 w-4 text-accent" /> na barra de baixo.
                </>
              )}
              <div className="mt-2 flex justify-center rounded-xl bg-surface-2 py-3">
                <span className="animate-pulse-ring rounded-lg p-1.5 text-accent">
                  <Share className="h-6 w-6" />
                </span>
              </div>
            </Step>
            <Step n={2}>
              Role a lista para baixo e toque em <b>“Adicionar à Tela de Início”</b>.
              <IosMenuRow label="Adicionar à Tela de Início" icon={<SquarePlus className="h-5 w-5" />} />
            </Step>
            <Step n={3}>
              Toque em <b>Adicionar</b>, no canto de cima. Pronto! 🎉
            </Step>
            <Step n={4}>
              Abra o CineSpin <b>pelo ícone novo</b>, toque na sua foto → <b>Ativar avisos</b>{" "}
              <Bell className="inline h-4 w-4 text-accent" />. No iPhone os avisos só funcionam pelo app instalado.
            </Step>
          </ol>
        ) : canPrompt ? (
          <button
            onClick={async () => {
              haptic.medium();
              const ok = await prompt();
              if (ok) {
                toast({ emoji: "📲", text: "Instalado! Procure o CineSpin na tela inicial" });
                onClose();
              }
            }}
            className="flex w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-accent to-accent-2 py-4 text-base font-bold text-white shadow-lg active:scale-95"
          >
            <Download className="h-5 w-5" /> Instalar agora
          </button>
        ) : platform.android ? (
          <ol className="space-y-4">
            <Step n={1}>
              No <b>Chrome</b>, toque no menu <EllipsisVertical className="inline h-4 w-4 text-accent" /> (canto de cima).
            </Step>
            <Step n={2}>
              Toque em <b>“Instalar app”</b> ou <b>“Adicionar à tela inicial”</b>.
              <IosMenuRow label="Instalar app" icon={<Plus className="h-5 w-5" />} />
            </Step>
            <Step n={3}>Abra pelo ícone novo e ative os avisos (sua foto → Ativar avisos).</Step>
          </ol>
        ) : (
          <p className="text-sm text-muted">
            No computador: clique no ícone de instalar <Download className="inline h-4 w-4" /> na barra de endereço do
            Chrome/Edge. Mas o CineSpin brilha mesmo é no celular 📱
          </p>
        )}
      </div>
    </Sheet>
  );
}

/** Card na tela inicial convidando a instalar (some depois de instalado). */
export function InstallCard() {
  const { installed } = useInstall();
  const [hiddenUntil, setHiddenUntil] = useLocalState("installCardHiddenUntil", 0);
  const [open, setOpen] = useState(false);
  const [now] = useState(() => Date.now());
  if (installed || hiddenUntil > now) return null;

  return (
    <>
      <div className="animate-fade-up relative mb-4 flex items-center gap-3 overflow-hidden rounded-2xl border border-accent/30 bg-gradient-to-r from-accent/15 via-accent-2/10 to-transparent p-3">
        <img src={ICON} alt="" className="h-12 w-12 shrink-0 rounded-[22%] shadow-lg" />
        <button onClick={() => setOpen(true)} className="min-w-0 flex-1 text-left">
          <p className="text-sm font-bold">Instale o CineSpin 📲</p>
          <p className="text-xs text-muted">Na tela inicial, em tela cheia e com avisos</p>
        </button>
        <button
          onClick={() => setOpen(true)}
          className="shrink-0 rounded-xl bg-accent px-3 py-2 text-xs font-bold text-white active:scale-95"
        >
          Instalar
        </button>
        <button
          onClick={() => setHiddenUntil(Date.now() + 3 * 86400000)}
          aria-label="Agora não"
          className="absolute right-1 top-1 p-1 text-muted"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>
      {open && <InstallSheet onClose={() => setOpen(false)} />}
    </>
  );
}

/** Botão pequeno no cabeçalho (sempre visível enquanto não estiver instalado). */
export function InstallHeaderButton() {
  const { installed } = useInstall();
  const [open, setOpen] = useState(false);
  if (installed) return null;
  return (
    <>
      <button
        onClick={() => setOpen(true)}
        aria-label="Instalar app"
        className="flex items-center gap-1 rounded-full bg-accent px-2.5 py-1 text-xs font-bold text-white shadow-md shadow-accent/30 active:scale-95"
      >
        <Download className="h-3.5 w-3.5" /> <span className="hidden min-[360px]:inline">App</span>
      </button>
      {open && <InstallSheet onClose={() => setOpen(false)} />}
    </>
  );
}
