import { useEffect, useMemo, useState, type ReactNode } from "react";
import { Loader2, Share2, X } from "lucide-react";
import { renderWrappedImage } from "../lib/wrappedImage";
import { saveFile } from "../lib/backup";
import { useApp } from "../context";
import { wrapped } from "../lib/stats";
import { Poster } from "./ui";

const DURATION = 6000;

/** Retrospectiva anual em formato de stories (toque para avançar). */
export function Wrapped({ onClose }: { onClose: () => void }) {
  const { watched, user, partner, toast } = useApp();
  const years = useMemo(() => {
    const ys = new Set(watched.map((m) => Number(m.watchedAt?.slice(0, 4))).filter(Boolean));
    ys.add(new Date().getFullYear());
    return [...ys].sort((a, b) => b - a);
  }, [watched]);
  const [year, setYear] = useState(years[0]);
  const data = useMemo(() => wrapped(watched, year, user.uid, partner?.uid), [watched, year, user.uid, partner?.uid]);
  const myName = user.displayName?.split(" ")[0] ?? "Você";
  const pName = partner?.name ?? "Par";

  const slides: { bg: string; content: ReactNode }[] = [];
  slides.push({
    bg: "from-indigo-600 via-purple-600 to-pink-500",
    content: (
      <>
        <p className="text-lg opacity-80">CineSpin Wrapped</p>
        <p className="font-display text-8xl leading-none">{year}</p>
        <p className="mt-4 text-xl">{myName} & {pName}</p>
        <p className="mt-10 text-sm opacity-70">toque para continuar →</p>
      </>
    ),
  });
  if (!data.total) {
    slides.push({
      bg: "from-zinc-800 to-zinc-950",
      content: <p className="text-2xl">Nenhum título assistido em {year} ainda… bora começar? 🍿</p>,
    });
  } else {
    slides.push({
      bg: "from-blue-600 to-cyan-500",
      content: (
        <>
          <p className="text-xl">Esse ano vocês assistiram</p>
          <p className="font-display text-[9rem] leading-none">{data.total}</p>
          <p className="text-xl">títulos juntos</p>
          <p className="mt-6 text-lg opacity-90">
            {data.movies} filme{data.movies === 1 ? "" : "s"} · {data.series} série{data.series === 1 ? "" : "s"}
          </p>
        </>
      ),
    });
    slides.push({
      bg: "from-orange-500 to-rose-600",
      content: (
        <>
          <p className="text-xl">Isso dá umas</p>
          <p className="font-display text-[8rem] leading-none">{data.hours}h</p>
          <p className="text-xl">de sofá, pipoca e conchinha 🛋️</p>
        </>
      ),
    });
    if (data.topGenre)
      slides.push({
        bg: "from-emerald-600 to-teal-500",
        content: (
          <>
            <p className="text-xl">O gênero do casal foi</p>
            <p className="mt-2 font-display text-7xl leading-none">{data.topGenre}</p>
            {data.busiestMonth && <p className="mt-8 text-lg">e o mês mais cinéfilo foi <b>{data.busiestMonth}</b> 📅</p>}
          </>
        ),
      });
    slides.push({
      bg: "from-yellow-500 to-amber-700",
      content: (
        <>
          <p className="text-xl">Quem escolheu melhor? 👑</p>
          <div className="mt-6 grid w-full grid-cols-2 gap-4">
            <div className="rounded-2xl bg-black/20 p-4">
              <p className="text-sm">{myName}</p>
              <p className="font-display text-6xl">{data.myAvg?.toFixed(1) ?? "–"}</p>
              <p className="text-xs opacity-80">{data.myCount} indicações</p>
            </div>
            <div className="rounded-2xl bg-black/20 p-4">
              <p className="text-sm">{pName}</p>
              <p className="font-display text-6xl">{data.partnerAvg?.toFixed(1) ?? "–"}</p>
              <p className="text-xs opacity-80">{data.partnerCount} indicações</p>
            </div>
          </div>
          {data.myAvg !== null && data.partnerAvg !== null && data.myAvg !== data.partnerAvg && (
            <p className="mt-6 text-2xl font-bold">{data.myAvg > data.partnerAvg ? myName : pName} venceu! 🏆</p>
          )}
        </>
      ),
    });
    if (data.best)
      slides.push({
        bg: "from-fuchsia-600 to-purple-800",
        content: (
          <>
            <p className="text-xl">O favorito do ano 💖</p>
            <Poster path={data.best.poster_path} title={data.best.title} size="w500" className="mt-5 aspect-[2/3] w-44 rounded-2xl shadow-2xl" />
            <p className="mt-4 font-display text-4xl leading-none">{data.best.title}</p>
          </>
        ),
      });
    if (data.flop)
      slides.push({
        bg: "from-stone-600 to-stone-900",
        content: (
          <>
            <p className="text-xl">E o maior flop… 🥴</p>
            <Poster path={data.flop.poster_path} title={data.flop.title} size="w500" className="mt-5 aspect-[2/3] w-40 rounded-2xl grayscale" />
            <p className="mt-4 font-display text-4xl leading-none">{data.flop.title}</p>
            <p className="mt-2 text-sm opacity-80">indicado por {data.flop.addedBy} 👀</p>
          </>
        ),
      });
    if (data.divisive && partner)
      slides.push({
        bg: "from-red-600 to-orange-600",
        content: (
          <>
            <p className="text-xl">O filme que dividiu o casal 😤</p>
            <p className="mt-4 font-display text-5xl leading-none">{data.divisive.movie.title}</p>
            <div className="mt-6 flex gap-6 text-lg">
              <span>{myName}: {"⭐".repeat(data.divisive.movie.ratings![user.uid])}</span>
            </div>
            <div className="flex gap-6 text-lg">
              <span>{pName}: {"⭐".repeat(data.divisive.movie.ratings![partner.uid])}</span>
            </div>
          </>
        ),
      });
    if (data.agreement !== null)
      slides.push({
        bg: "from-pink-500 to-rose-500",
        content: (
          <>
            <p className="text-xl">Vocês concordaram em</p>
            <p className="font-display text-[8rem] leading-none">{data.agreement}%</p>
            <p className="text-xl">das notas {data.agreement >= 70 ? "💞 almas gêmeas!" : "😅 o amor supera"}</p>
          </>
        ),
      });
  }
  slides.push({
    bg: "from-indigo-700 via-violet-700 to-pink-600",
    content: (
      <>
        <p className="font-display text-6xl leading-none">Que venham mais sessões! 🍿</p>
        <p className="mt-4 opacity-80">{myName} & {pName} · {year}</p>
      </>
    ),
  });

  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const total = slides.length;

  useEffect(() => {
    if (paused || index >= total - 1) return;
    const t = setTimeout(() => setIndex((i) => Math.min(i + 1, total - 1)), DURATION);
    return () => clearTimeout(t);
  }, [index, paused, total]);

  const [sharing, setSharing] = useState(false);
  const share = async () => {
    setPaused(true);
    setSharing(true);
    try {
      // Imagem no formato de story (dá para postar ou mandar no WhatsApp)
      const blob = await renderWrappedImage(data, myName, pName);
      await saveFile(blob, `cinespin-wrapped-${year}.png`);
    } catch {
      const text = `🎬 Nosso CineSpin Wrapped ${year}: ${data.total} títulos, ${data.hours}h de sofá${data.topGenre ? `, gênero favorito: ${data.topGenre}` : ""}${data.best ? `, favorito: ${data.best.title}` : ""} 🍿`;
      try {
        if (navigator.share) await navigator.share({ text });
        else {
          await navigator.clipboard.writeText(text);
          toast({ emoji: "📋", text: "Resumo copiado!" });
        }
      } catch {
        /* cancelado */
      }
    } finally {
      setSharing(false);
      setPaused(false);
    }
  };

  const slide = slides[Math.min(index, total - 1)];

  return (
    <div className="animate-fade-in fixed inset-0 z-[90] flex items-center justify-center bg-black" data-noswipe>
      <div className={`relative flex h-full w-full max-w-md flex-col overflow-hidden bg-gradient-to-br text-white sm:h-[90dvh] sm:rounded-3xl ${slide.bg}`}>
        <div className="pt-safe absolute inset-x-0 top-0 z-10 px-3 pt-3">
          <div className="flex gap-1">
            {slides.map((_, i) => (
              <div key={i} className="h-1 flex-1 overflow-hidden rounded-full bg-white/30">
                <div
                  key={`${i}-${index}-${year}`}
                  className="h-full bg-white"
                  style={
                    i < index
                      ? { width: "100%" }
                      : i === index
                        ? {
                            width: 0,
                            animation: `story-progress ${DURATION}ms linear forwards`,
                            animationPlayState: paused ? "paused" : "running",
                          }
                        : { width: 0 }
                  }
                />
              </div>
            ))}
          </div>
          <div className="mt-3 flex items-center justify-between">
            <select
              value={year}
              onChange={(e) => {
                setYear(Number(e.target.value));
                setIndex(0);
              }}
              className="rounded-full bg-black/30 px-3 py-1 text-sm font-bold"
            >
              {years.map((y) => (
                <option key={y} value={y} className="text-black">
                  {y}
                </option>
              ))}
            </select>
            <div className="flex gap-2">
              <button onClick={share} disabled={sharing} aria-label="Salvar imagem" className="flex items-center gap-1.5 rounded-full bg-black/30 px-3 py-2 text-xs font-bold">
                {sharing ? <Loader2 className="h-4 w-4 animate-spin" /> : <Share2 className="h-4 w-4" />} Imagem
              </button>
              <button onClick={onClose} aria-label="Fechar" className="rounded-full bg-black/30 p-2">
                <X className="h-5 w-5" />
              </button>
            </div>
          </div>
        </div>

        <div
          key={`${year}-${index}`}
          className="animate-fade-up flex flex-1 flex-col items-center justify-center px-8 text-center"
          onPointerDown={() => setPaused(true)}
          onPointerUp={(e) => {
            setPaused(false);
            const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
            if (e.clientX - rect.left < rect.width / 3) setIndex((i) => Math.max(0, i - 1));
            else if (index < total - 1) setIndex((i) => i + 1);
            else onClose();
          }}
        >
          {slide.content}
        </div>
      </div>
    </div>
  );
}
