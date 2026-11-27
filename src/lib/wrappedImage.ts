// Gera a imagem do Wrapped (1080x1920, formato de story) num <canvas>.

import type { WrappedData } from "./stats";
import { img } from "./tmdb";

const W = 1080;
const H = 1920;

function loadImage(src: string, timeout = 5000) {
  return new Promise<HTMLImageElement | null>((resolve) => {
    const image = new Image();
    image.crossOrigin = "anonymous";
    const t = setTimeout(() => resolve(null), timeout);
    image.onload = () => {
      clearTimeout(t);
      resolve(image);
    };
    image.onerror = () => {
      clearTimeout(t);
      resolve(null);
    };
    image.src = src;
  });
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

function fitText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number, size: number, family: string) {
  let s = size;
  do {
    ctx.font = `${s}px ${family}`;
    s -= 4;
  } while (ctx.measureText(text).width > maxWidth && s > 20);
}

export async function renderWrappedImage(data: WrappedData, me: string, partner: string) {
  const DISPLAY = '"Bebas Neue", Impact, sans-serif';
  const SANS = 'Inter, system-ui, sans-serif';
  await Promise.all([
    document.fonts.load(`200px "Bebas Neue"`),
    document.fonts.load(`700 40px Inter`),
    document.fonts.load(`400 40px Inter`),
  ]).catch(() => {});

  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d")!;

  // Fundo
  const g = ctx.createLinearGradient(0, 0, W, H);
  g.addColorStop(0, "#4338ca");
  g.addColorStop(0.5, "#7e22ce");
  g.addColorStop(1, "#db2777");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = "rgba(255,255,255,0.08)";
  ctx.beginPath();
  ctx.arc(W - 80, 260, 360, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(60, H - 220, 300, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = "#fff";
  ctx.textAlign = "center";
  ctx.font = `700 40px ${SANS}`;
  ctx.globalAlpha = 0.85;
  ctx.fillText("CINESPIN WRAPPED", W / 2, 150);
  ctx.globalAlpha = 1;
  ctx.font = `300px ${DISPLAY}`;
  ctx.fillText(String(data.year), W / 2, 420);
  fitText(ctx, `${me} & ${partner}`, W - 160, 64, SANS);
  ctx.font = `700 ${ctx.font.split("px")[0]}px ${SANS}`;
  ctx.fillText(`${me} & ${partner}`, W / 2, 510);

  // Cartões de números
  const stats: [string, string][] = [
    [String(data.total), data.total === 1 ? "título juntos" : "títulos juntos"],
    [`${data.hours}h`, "de sofá"],
    [data.agreement !== null ? `${data.agreement}%` : "–", "concordância"],
  ];
  const cardW = 300;
  const gap = 30;
  const startX = (W - (cardW * 3 + gap * 2)) / 2;
  stats.forEach(([value, label], i) => {
    const x = startX + i * (cardW + gap);
    ctx.fillStyle = "rgba(0,0,0,0.22)";
    roundRect(ctx, x, 590, cardW, 250, 36);
    ctx.fill();
    ctx.fillStyle = "#fff";
    fitText(ctx, value, cardW - 40, 130, DISPLAY);
    ctx.fillText(value, x + cardW / 2, 740);
    ctx.font = `400 32px ${SANS}`;
    ctx.fillText(label, x + cardW / 2, 800);
  });

  // Favorito do ano
  let y = 900;
  if (data.best) {
    const poster = data.best.poster_path ? await loadImage(img(data.best.poster_path, "w500")!) : null;
    ctx.font = `700 40px ${SANS}`;
    ctx.fillText("💖 Favorito do ano", W / 2, y + 20);
    if (poster) {
      const pw = 340;
      const ph = 510;
      ctx.save();
      ctx.shadowColor = "rgba(0,0,0,0.45)";
      ctx.shadowBlur = 50;
      roundRect(ctx, (W - pw) / 2, y + 60, pw, ph, 32);
      ctx.fillStyle = "#000";
      ctx.fill();
      ctx.restore();
      ctx.save();
      roundRect(ctx, (W - pw) / 2, y + 60, pw, ph, 32);
      ctx.clip();
      ctx.drawImage(poster, (W - pw) / 2, y + 60, pw, ph);
      ctx.restore();
      y += 60 + ph + 85;
    } else y += 110;
    fitText(ctx, data.best.title.toUpperCase(), W - 160, 96, DISPLAY);
    ctx.fillText(data.best.title.toUpperCase(), W / 2, y);
    y += 30;
  }

  // Linhas extras
  const lines = [
    data.topGenre && `🎭 Gênero do casal: ${data.topGenre}`,
    data.busiestMonth && `📅 Mês mais cinéfilo: ${data.busiestMonth}`,
    data.myAvg !== null &&
      data.partnerAvg !== null &&
      data.myAvg !== data.partnerAvg &&
      `👑 Melhor gosto: ${data.myAvg > data.partnerAvg ? me : partner}`,
  ].filter(Boolean) as string[];
  ctx.font = `400 38px ${SANS}`;
  lines.forEach((line) => {
    y += 62;
    ctx.fillText(line, W / 2, y);
  });

  ctx.globalAlpha = 0.75;
  ctx.font = `700 36px ${SANS}`;
  ctx.fillText("🎬 CineSpin · a roleta de filmes do casal", W / 2, H - 70);
  ctx.globalAlpha = 1;

  return new Promise<Blob>((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("canvas"))), "image/png"),
  );
}
