import type { TabId } from "../types";

/**
 * Animação do pôster "voando" até um ícone da barra de abas
 * (ex.: ao marcar como assistido, ele voa até o Histórico).
 * Resolve quando a animação termina (ou na hora, se não der para animar).
 */
export function flyToTab(from: Element | null | undefined, tab: TabId): Promise<void> {
  const image = from instanceof HTMLImageElement ? from : from?.querySelector("img");
  const target = document.querySelector(`[data-tab="${tab}"]`);
  if (!image || !target || matchMedia("(prefers-reduced-motion: reduce)").matches)
    return Promise.resolve();

  const a = image.getBoundingClientRect();
  const b = target.getBoundingClientRect();
  if (!a.width) return Promise.resolve();

  const clone = image.cloneNode() as HTMLImageElement;
  Object.assign(clone.style, {
    position: "fixed",
    left: `${a.left}px`,
    top: `${a.top}px`,
    width: `${a.width}px`,
    height: `${a.height}px`,
    zIndex: "95",
    borderRadius: "12px",
    objectFit: "cover",
    pointerEvents: "none",
    boxShadow: "0 20px 40px rgba(0,0,0,.45)",
    opacity: "1",
  });
  document.body.appendChild(clone);

  const dx = b.left + b.width / 2 - (a.left + a.width / 2);
  const dy = b.top + b.height / 2 - (a.top + a.height / 2);

  return new Promise((resolve) => {
    const anim = clone.animate(
      [
        { transform: "translate(0,0) scale(1) rotate(0deg)", opacity: 1 },
        {
          transform: `translate(${dx * 0.35}px, ${dy * 0.35 - 140}px) scale(.65) rotate(-10deg)`,
          opacity: 1,
          offset: 0.45,
        },
        { transform: `translate(${dx}px, ${dy}px) scale(.06) rotate(14deg)`, opacity: 0.3 },
      ],
      { duration: 850, easing: "cubic-bezier(.5,0,.35,1)" },
    );
    anim.onfinish = () => {
      clone.remove();
      target.animate(
        [{ transform: "scale(1)" }, { transform: "scale(1.35)" }, { transform: "scale(1)" }],
        { duration: 380, easing: "ease-out" },
      );
      resolve();
    };
  });
}
