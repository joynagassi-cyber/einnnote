import { describe, expect, it } from "vitest";
import { bounds, boxFrom, inside, move, snapTo } from "./ops";

const arrow = { id: "a", kind: "arrow" as const, x: 40, y: 10, x2: 10, y2: 50, color: "var(--ink)" };

describe("tableau blanc", () => {
  it("aimante à 16 px", () => expect([snapTo(23, true), snapTo(25, true), snapTo(23.4, false)]).toEqual([16, 32, 23]));
  it("borne une flèche tracée à l’envers", () => expect(bounds(arrow)).toEqual({ x: 10, y: 10, w: 30, h: 40 }));
  it("déplace les deux extrémités, pas un objet verrouillé", () => {
    expect(move(arrow, 5, 5)).toMatchObject({ x: 45, x2: 15, y2: 55 });
    expect(move({ ...arrow, locked: true }, 5, 5).x).toBe(40);
  });
  it("sélectionne au lasso", () => expect(inside(arrow, boxFrom(60, 60, 0, 0))).toBe(true));
});
