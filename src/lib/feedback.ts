// Sons (Web Audio) e vibração. Um único AudioContext é reutilizado:
// criar um novo a cada "tick" vazava memória e esbarrava no limite do navegador.

let ctx: AudioContext | null = null;

function audio(): AudioContext | null {
  try {
    if (!ctx) {
      const Ctor =
        window.AudioContext ??
        (window as unknown as { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext;
      if (!Ctor) return null;
      ctx = new Ctor();
    }
    if (ctx.state === "suspended") void ctx.resume();
    return ctx;
  } catch {
    return null;
  }
}

function note(
  freq: number,
  start: number,
  duration: number,
  volume: number,
  type: OscillatorType,
) {
  const c = audio();
  if (!c) return;
  const osc = c.createOscillator();
  const gain = c.createGain();
  osc.type = type;
  osc.frequency.value = freq;
  gain.gain.setValueAtTime(volume, start);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
  osc.connect(gain).connect(c.destination);
  osc.start(start);
  osc.stop(start + duration + 0.02);
}

export function playTick() {
  const c = audio();
  if (c) note(900, c.currentTime, 0.035, 0.04, "square");
}

export function playWin() {
  const c = audio();
  if (!c) return;
  const now = c.currentTime;
  [523.25, 659.25, 783.99, 1046.5].forEach((f, i) =>
    note(f, now + i * 0.11, 0.5, 0.09, "triangle"),
  );
}

export function playPop() {
  const c = audio();
  if (c) note(660, c.currentTime, 0.12, 0.06, "sine");
}

/** Prepara o áudio após um gesto do usuário (exigência do iOS). */
export const unlockAudio = () => void audio();

export function vibrate(pattern: number | number[]) {
  try {
    navigator.vibrate?.(pattern);
  } catch {
    /* iOS Safari não suporta: ignora */
  }
}

export const haptic = {
  tick: () => vibrate(6),
  light: () => vibrate(12),
  medium: () => vibrate(25),
  success: () => vibrate([80, 60, 160]),
  warn: () => vibrate([40, 40, 40]),
};
