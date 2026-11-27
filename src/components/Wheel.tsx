import { useImperativeHandle, useMemo, useRef, type Ref } from "react";
import { haptic, playTick } from "../lib/feedback";
import { cryptoRandom } from "../lib/random";

export interface WheelItem {
  id: string;
  label: string;
  weight: number;
}

export interface WheelHandle {
  /** Gira até o item `index`. Resolve quando a roleta para. */
  spin: (index: number) => Promise<void>;
}

const SIZE = 400;
const C = SIZE / 2;
const R = 176;
const BULBS = 28;

const point = (deg: number, r: number) => {
  const a = (deg * Math.PI) / 180;
  return [C + r * Math.sin(a), C - r * Math.cos(a)] as const;
};

function slicePath(a0: number, a1: number) {
  if (a1 - a0 >= 359.99)
    return `M ${C} ${C - R} A ${R} ${R} 0 1 1 ${C - 0.01} ${C - R} Z`;
  const [x0, y0] = point(a0, R);
  const [x1, y1] = point(a1, R);
  const large = a1 - a0 > 180 ? 1 : 0;
  return `M ${C} ${C} L ${x0} ${y0} A ${R} ${R} 0 ${large} 1 ${x1} ${y1} Z`;
}

const easeOut = (t: number) => 1 - Math.pow(1 - t, 4);

export function Wheel({
  items,
  colors,
  spinning,
  onHubClick,
  ref,
}: {
  items: WheelItem[];
  colors: string[];
  spinning: boolean;
  onHubClick?: () => void;
  ref?: Ref<WheelHandle>;
}) {
  const rotor = useRef<SVGGElement>(null);
  const pointer = useRef<SVGGElement>(null);
  const rotation = useRef(0);

  const slices = useMemo(() => {
    const total = items.reduce((s, i) => s + i.weight, 0) || 1;
    const ends = items.reduce<number[]>(
      (arr, item) => [...arr, (arr.at(-1) ?? 0) + (item.weight / total) * 360],
      [],
    );
    return items.map((item, i) => {
      const a0 = i ? ends[i - 1] : 0;
      const a1 = ends[i];
      let color = colors[i % colors.length];
      if (i === items.length - 1 && i > 0 && color === colors[0])
        color = colors[(i + 1) % colors.length];
      return { ...item, a0, a1, color };
    });
  }, [items, colors]);

  const indexAt = (rot: number) => {
    const local = ((-rot % 360) + 360) % 360;
    return slices.findIndex((s) => local >= s.a0 && local < s.a1);
  };

  const apply = (rot: number) => {
    rotation.current = rot;
    rotor.current?.setAttribute("transform", `rotate(${rot} ${C} ${C})`);
  };

  const wiggle = () => {
    const p = pointer.current;
    if (!p) return;
    p.style.transform = "rotate(-18deg)";
    setTimeout(() => (p.style.transform = ""), 70);
  };

  useImperativeHandle(ref, () => ({
    spin: (index) =>
      new Promise<void>((resolve) => {
        const s = slices[index];
        if (!s) return resolve();
        // 50% das vezes para "raspando" na borda (o famoso quase!)
        const nearMiss = cryptoRandom() < 0.5;
        const f = nearMiss ? 0.82 + cryptoRandom() * 0.12 : 0.25 + cryptoRandom() * 0.5;
        const targetLocal = s.a0 + f * (s.a1 - s.a0);
        const start = rotation.current;
        const windUp = 12;
        const from = start - windUp;
        const delta = (((-targetLocal - from) % 360) + 360) % 360;
        const end = from + 360 * (6 + Math.floor(cryptoRandom() * 3)) + delta;
        const duration = 6500 + cryptoRandom() * 1500;
        const windMs = 350;
        let last = indexAt(start);
        const t0 = performance.now();

        const frame = (now: number) => {
          const el = now - t0;
          let rot: number;
          if (el < windMs) {
            rot = start - windUp * Math.sin((el / windMs) * (Math.PI / 2));
          } else {
            const t = Math.min(1, (el - windMs) / duration);
            rot = from + (end - from) * easeOut(t);
          }
          apply(rot);
          const idx = indexAt(rot);
          if (idx !== last) {
            last = idx;
            playTick();
            haptic.tick();
            wiggle();
          }
          if (el - windMs < duration) requestAnimationFrame(frame);
          else resolve();
        };
        requestAnimationFrame(frame);
      }),
  }));

  return (
    <div className={`relative w-full ${spinning ? "spinning" : ""}`} data-noswipe>
      <svg viewBox={`0 0 ${SIZE} ${SIZE}`} className="h-auto w-full select-none overflow-visible">
        <defs>
          <radialGradient id="hub" cx="50%" cy="35%" r="70%">
            <stop offset="0%" stopColor="#fff" stopOpacity="0.9" />
            <stop offset="100%" stopColor="var(--accent)" />
          </radialGradient>
          <radialGradient id="shade" cx="50%" cy="50%" r="50%">
            <stop offset="70%" stopColor="#000" stopOpacity="0" />
            <stop offset="100%" stopColor="#000" stopOpacity="0.35" />
          </radialGradient>
        </defs>

        {/* Moldura com luzes de letreiro de cinema */}
        <circle cx={C} cy={C} r={R + 18} fill="#18181b" stroke="#3f3f46" strokeWidth="2" />
        {Array.from({ length: BULBS }, (_, i) => {
          const [x, y] = point((i / BULBS) * 360, R + 10);
          return (
            <circle
              key={i}
              cx={x}
              cy={y}
              r="4"
              className="marquee-light"
              fill={i % 2 ? "#fde68a" : "var(--accent)"}
              color={i % 2 ? "#fde68a" : "var(--accent)"}
              style={{ animationDelay: `${(i % 2) * 0.7}s` }}
            />
          );
        })}

        <g ref={rotor}>
          {slices.map((s) => {
            const mid = (s.a0 + s.a1) / 2;
            const span = s.a1 - s.a0;
            // Espaço do aro até o centro; fonte encolhe para caber o título
            const avail = R - 14 - 46;
            const byAngle = ((span * Math.PI) / 180) * 120 * 0.5;
            const fontSize = Math.max(9, Math.min(17, byAngle, avail / (s.label.length * 0.6)));
            const maxChars = Math.floor(avail / (fontSize * 0.6) + 0.01);
            const label = s.label.length > maxChars ? `${s.label.slice(0, maxChars - 1)}…` : s.label;
            // Metade esquerda: gira 180° para o texto não ficar de cabeça para baixo
            const left = mid > 180;
            return (
              <g key={s.id}>
                <path d={slicePath(s.a0, s.a1)} fill={s.color} stroke="#0008" strokeWidth="1.5" />
                {span > 5 && (
                  <text
                    transform={`rotate(${left ? mid + 90 : mid - 90} ${C} ${C})`}
                    x={left ? C - R + 14 : C + R - 14}
                    y={C}
                    textAnchor={left ? "start" : "end"}
                    dominantBaseline="middle"
                    fill="#fff"
                    fontSize={fontSize}
                    fontWeight={700}
                    style={{ paintOrder: "stroke", stroke: "#0006", strokeWidth: 3 }}
                  >
                    {label}
                  </text>
                )}
              </g>
            );
          })}
          <circle cx={C} cy={C} r={R} fill="url(#shade)" pointerEvents="none" />
        </g>

        {/* Centro clicável */}
        <g onClick={onHubClick} className={onHubClick ? "cursor-pointer" : ""}>
          <circle cx={C} cy={C} r="38" fill="#18181b" stroke="#3f3f46" strokeWidth="3" />
          <circle cx={C} cy={C} r="30" fill="url(#hub)" />
          <text x={C} y={C + 1} textAnchor="middle" dominantBaseline="middle" fontSize="24">
            🎬
          </text>
        </g>

        {/* Ponteiro */}
        <g
          ref={pointer}
          style={{ transformOrigin: `${C}px 6px`, transition: "transform 70ms" }}
        >
          <path
            d={`M ${C - 16} -6 L ${C + 16} -6 L ${C} 34 Z`}
            fill="#fafafa"
            stroke="#18181b"
            strokeWidth="3"
            strokeLinejoin="round"
          />
          <circle cx={C} cy="2" r="5" fill="var(--accent)" />
        </g>
      </svg>
    </div>
  );
}
