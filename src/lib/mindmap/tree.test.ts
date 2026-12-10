import { describe, expect, it } from "vitest";
import type { MindMap } from "@/types";
import { addIdea, hiddenIds, layoutTree, neighbour, removeBranch } from "./tree";

const n = (id: string, parentId?: string) => ({ id, text: id, shape: "rect" as const, x: 0, y: 0, parentId });
const map: MindMap = {
  id: "m", noteId: "n", title: "t", edgeStyle: "curved", updatedAt: "",
  nodes: [n("r"), n("a", "r"), n("b", "r"), n("a1", "a")], edges: [],
};

describe("carte mentale", () => {
  it("équilibre les deux côtés sans déplacer la racine", () => {
    const out = layoutTree(map.nodes, "balanced");
    const x = (id: string) => out.find((o) => o.id === id)!.x;
    expect([x("r"), x("a"), x("b"), x("a1")]).toEqual([0, 230, -230, 460]);
  });
  it("replie sans supprimer", () => {
    const nodes = map.nodes.map((o) => (o.id === "a" ? { ...o, collapsed: true } : o));
    expect([...hiddenIds(nodes)]).toEqual(["a1"]);
  });
  it("navigue au clavier", () => {
    const placed = layoutTree(map.nodes, "balanced");
    expect(neighbour(placed, "r", "ArrowLeft", "balanced")).toBe("b");
    expect(neighbour(placed, "a", "ArrowRight", "balanced")).toBe("a1");
    expect(neighbour(placed, "a1", "ArrowLeft", "balanced")).toBe("a");
  });
  it("ajoute un frère et protège la racine", () => {
    expect(addIdea(map, "a", true, "z").nodes.at(-1)?.parentId).toBe("r");
    expect(removeBranch(map, "r")).toBe(map);
    expect(removeBranch(map, "a").nodes.map((o) => o.id)).toEqual(["r", "b"]);
  });
});
