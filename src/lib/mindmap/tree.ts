import type { MindMap, MindNode } from "@/types";

export type TreeLayout = "balanced" | "right" | "down";

export function childrenMap(nodes: MindNode[]) {
  const map = new Map<string, MindNode[]>();
  for (const n of nodes) {
    if (n.parentId) map.set(n.parentId, [...(map.get(n.parentId) ?? []), n]);
  }
  return map;
}

/** Ids cachés parce qu’un ancêtre est replié. */
export function hiddenIds(nodes: MindNode[]): Set<string> {
  const kids = childrenMap(nodes);
  const hidden = new Set<string>();
  const hide = (id: string) => {
    for (const c of kids.get(id) ?? []) {
      if (hidden.has(c.id)) continue;
      hidden.add(c.id);
      hide(c.id);
    }
  };
  nodes.filter((n) => n.collapsed).forEach((n) => hide(n.id));
  return hidden;
}

export function depthOf(nodes: MindNode[], id: string): number {
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const seen = new Set<string>();
  let depth = 0;
  let node = byId.get(id);
  while (node?.parentId && !seen.has(node.id)) {
    seen.add(node.id);
    node = byId.get(node.parentId);
    depth += 1;
  }
  return depth;
}

/** Positions calculées (centre du premier nœud conservé). Les formes sans parent ne bougent pas. */
export function layoutTree(nodes: MindNode[], layout: TreeLayout): MindNode[] {
  const root = nodes.find((n) => !n.parentId);
  if (!root) return nodes;
  const kids = childrenMap(nodes);
  const leaves = (n: MindNode): number => {
    const c = n.collapsed ? [] : (kids.get(n.id) ?? []);
    return c.length ? c.reduce((s, x) => s + leaves(x), 0) : 1;
  };
  const pos = new Map<string, { x: number; y: number }>();
  const put = (n: MindNode, start: number, depth: number, dir: 1 | -1) => {
    const along = start + leaves(n) / 2;
    pos.set(n.id, layout === "down"
      ? { x: root.x + along * 190, y: root.y + depth * 110 }
      : { x: root.x + dir * depth * 230, y: root.y + along * 62 });
    if (n.collapsed) return;
    let cursor = start;
    for (const c of kids.get(n.id) ?? []) {
      put(c, cursor, depth + 1, dir);
      cursor += leaves(c);
    }
  };
  const side = (list: MindNode[], dir: 1 | -1) => {
    let cursor = -list.reduce((s, c) => s + leaves(c), 0) / 2;
    for (const c of list) {
      put(c, cursor, 1, dir);
      cursor += leaves(c);
    }
  };
  const first = kids.get(root.id) ?? [];
  const half = layout === "balanced" ? Math.ceil(first.length / 2) : first.length;
  side(first.slice(0, half), 1);
  side(first.slice(half), -1);
  return nodes.map((n) => ({ ...n, ...(pos.get(n.id) ?? {}) }));
}

export type ArrowKey = "ArrowUp" | "ArrowDown" | "ArrowLeft" | "ArrowRight";

/** Nœud atteint au clavier, ou null. */
export function neighbour(nodes: MindNode[], id: string, key: ArrowKey, layout: TreeLayout): string | null {
  const node = nodes.find((n) => n.id === id);
  if (!node) return null;
  const kids = childrenMap(nodes);
  const own = node.collapsed ? [] : (kids.get(id) ?? []);
  const siblings = node.parentId ? (kids.get(node.parentId) ?? []) : [];
  const i = siblings.findIndex((s) => s.id === id);
  const down = layout === "down";
  if (key === (down ? "ArrowRight" : "ArrowDown")) return siblings[i + 1]?.id ?? null;
  if (key === (down ? "ArrowLeft" : "ArrowUp")) return siblings[i - 1]?.id ?? null;
  const root = nodes.find((n) => !n.parentId);
  if (!down && node.id === root?.id) {
    const side = own.find((c) => (key === "ArrowRight" ? c.x >= node.x : c.x < node.x));
    return side?.id ?? null;
  }
  const parent = nodes.find((n) => n.id === node.parentId);
  const leftSide = !down && root !== undefined && node.x < root.x;
  const outward = down ? "ArrowDown" : leftSide ? "ArrowLeft" : "ArrowRight";
  if (key === outward) return own[0]?.id ?? null;
  return parent?.id ?? null;
}

/** Ajoute une idée (enfant, ou frère si `sibling`). */
export function addIdea(map: MindMap, fromId: string, sibling: boolean, newId: string): MindMap {
  const from = map.nodes.find((n) => n.id === fromId);
  if (!from) return map;
  const parentId = sibling && from.parentId ? from.parentId : from.id;
  const node: MindNode = { id: newId, text: "Nouvelle idée", shape: "rect", x: from.x, y: from.y, parentId };
  return {
    ...map,
    nodes: [...map.nodes.map((n) => (n.id === parentId ? { ...n, collapsed: false } : n)), node],
    edges: [...map.edges, { id: `e-${newId}`, source: parentId, target: newId }],
  };
}

/** Supprime une branche entière ; la racine est protégée. */
export function removeBranch(map: MindMap, id: string): MindMap {
  const target = map.nodes.find((n) => n.id === id);
  if (!target?.parentId) return map;
  const kids = childrenMap(map.nodes);
  const gone = new Set<string>();
  const walk = (x: string) => {
    gone.add(x);
    (kids.get(x) ?? []).forEach((c) => !gone.has(c.id) && walk(c.id));
  };
  walk(id);
  const keep = (e: { source: string; target: string }) => !gone.has(e.source) && !gone.has(e.target);
  return {
    ...map,
    nodes: map.nodes.filter((n) => !gone.has(n.id)),
    edges: map.edges.filter(keep),
    relations: map.relations?.filter(keep),
  };
}
