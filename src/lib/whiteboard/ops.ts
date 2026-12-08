import type { WhiteboardElement as El } from "@/types";

export const GRID = 16;
export const snapTo = (v: number, on: boolean) => (on ? Math.round(v / GRID) * GRID : Math.round(v));

export type Box = { x: number; y: number; w: number; h: number };

export function bounds(el: El): Box {
  if (el.kind === "pen" && el.points?.length) {
    const xs = el.points.map((p) => p[0]);
    const ys = el.points.map((p) => p[1]);
    const x = Math.min(...xs);
    const y = Math.min(...ys);
    return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y };
  }
  if (el.kind === "arrow" || el.kind === "line") {
    const x2 = el.x2 ?? el.x;
    const y2 = el.y2 ?? el.y;
    return { x: Math.min(el.x, x2), y: Math.min(el.y, y2), w: Math.abs(x2 - el.x), h: Math.abs(y2 - el.y) };
  }
  return { x: el.x, y: el.y, w: el.w ?? 0, h: el.h ?? 0 };
}

export function move(el: El, dx: number, dy: number): El {
  if (el.locked) return el;
  return {
    ...el,
    x: el.x + dx,
    y: el.y + dy,
    x2: el.x2 === undefined ? undefined : el.x2 + dx,
    y2: el.y2 === undefined ? undefined : el.y2 + dy,
    points: el.points?.map(([x, y]) => [x + dx, y + dy] as [number, number]),
  };
}

/** Rectangle normalisé entre deux points (dessin et redimensionnement). */
export const boxFrom = (ax: number, ay: number, bx: number, by: number): Box => ({
  x: Math.min(ax, bx),
  y: Math.min(ay, by),
  w: Math.abs(bx - ax),
  h: Math.abs(by - ay),
});

export const inside = (el: El, area: Box) => {
  const b = bounds(el);
  return b.x >= area.x && b.y >= area.y && b.x + b.w <= area.x + area.w && b.y + b.h <= area.y + area.h;
};
