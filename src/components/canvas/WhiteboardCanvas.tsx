import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
  type WheelEvent as ReactWheelEvent,
} from "react";
import {
  AlignHorizontalDistributeCenter,
  AlignStartVertical,
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  Circle,
  Copy,
  Diamond,
  Download,
  Eraser,
  Frame,
  Hand,
  Image as ImageIcon,
  List,
  Lock,
  Maximize,
  MessageSquare,
  MousePointer2,
  Pencil,
  Play,
  Redo2,
  Slash,
  Square,
  StickyNote,
  Trash2,
  Type,
  Undo2,
  Unlock,
  X,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { cn } from "@/lib/utils";
import type { WhiteboardElement, WhiteboardElementKind } from "@/types";
import { submitsOnEnter } from "@/lib/keyboard";

export type WhiteboardTool =
  | "select"
  | "hand"
  | "pen"
  | "eraser"
  | "rect"
  | "ellipse"
  | "diamond"
  | "line"
  | "arrow"
  | "text"
  | "sticky"
  | "frame";

export type WhiteboardGrid = "dots" | "grid" | "none";
export type WhiteboardViewMode = "text" | "board" | "split";

const WB_STROKE_COLORS = [
  { id: "ink", value: "var(--ink)", label: "Encre" },
  { id: "accent", value: "var(--accent)", label: "Accent" },
  { id: "blue", value: "#2f80ed", label: "Bleu" },
  { id: "green", value: "#10a36b", label: "Vert" },
  { id: "amber", value: "#d99600", label: "Ambre" },
  { id: "rose", value: "#e0527a", label: "Rose" },
] as const;

const WB_FILL_COLORS = [
  { id: "none", value: "", label: "Sans remplissage" },
  { id: "yellow", value: "#fff3b8", label: "Jaune" },
  { id: "green", value: "#d7f0e3", label: "Vert" },
  { id: "blue", value: "#dbe8fb", label: "Bleu" },
  { id: "rose", value: "#f6d9e2", label: "Rose" },
  { id: "violet", value: "#e9e0fb", label: "Violet" },
] as const;

const KIND_LABELS: Record<WhiteboardElementKind, string> = {
  frame: "Cadre",
  sticky: "Note adhésive",
  rect: "Rectangle",
  ellipse: "Ellipse",
  diamond: "Losange",
  line: "Ligne",
  arrow: "Flèche",
  pen: "Dessin",
  text: "Texte",
  image: "Image",
};

const KIND_ICONS: Record<WhiteboardElementKind, typeof Square> = {
  frame: Frame,
  sticky: StickyNote,
  rect: Square,
  ellipse: Circle,
  diamond: Diamond,
  line: Slash,
  arrow: ArrowUpRight,
  pen: Pencil,
  text: Type,
  image: ImageIcon,
};

const TOOL_GROUPS: {
  id: WhiteboardTool | "image";
  shortcut?: string;
  label: string;
  title: string;
  icon: typeof MousePointer2;
}[][] = [
  [
    { id: "select", shortcut: "v", label: "Sélection", title: "Sélection (V)", icon: MousePointer2 },
    { id: "hand", shortcut: "h", label: "Main", title: "Main (H)", icon: Hand },
  ],
  [
    { id: "pen", shortcut: "p", label: "Crayon", title: "Crayon (P)", icon: Pencil },
    { id: "eraser", shortcut: "e", label: "Gomme", title: "Gomme (E)", icon: Eraser },
  ],
  [
    { id: "rect", shortcut: "r", label: "Rectangle", title: "Rectangle (R)", icon: Square },
    { id: "ellipse", shortcut: "o", label: "Ellipse", title: "Ellipse (O)", icon: Circle },
    { id: "diamond", shortcut: "d", label: "Losange", title: "Losange (D)", icon: Diamond },
    { id: "line", shortcut: "l", label: "Ligne", title: "Ligne (L)", icon: Slash },
    { id: "arrow", shortcut: "a", label: "Flèche", title: "Flèche (A)", icon: ArrowUpRight },
  ],
  [
    { id: "text", shortcut: "t", label: "Texte", title: "Texte (T)", icon: Type },
    { id: "sticky", shortcut: "n", label: "Note adhésive", title: "Note adhésive (N)", icon: StickyNote },
    { id: "frame", shortcut: "f", label: "Cadre", title: "Cadre (F)", icon: Frame },
    { id: "image", shortcut: "i", label: "Image", title: "Image (I)", icon: ImageIcon },
  ],
];

function uid() {
  return `wb-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

function getBounds(el: WhiteboardElement): { x: number; y: number; w: number; h: number } {
  if (el.kind === "pen" && el.points && el.points.length > 0) {
    const xs = el.points.map((p) => p[0]);
    const ys = el.points.map((p) => p[1]);
    const x0 = Math.min(...xs);
    const y0 = Math.min(...ys);
    return {
      x: x0,
      y: y0,
      w: Math.max(8, Math.max(...xs) - x0),
      h: Math.max(8, Math.max(...ys) - y0),
    };
  }
  if (el.kind === "line" || el.kind === "arrow") {
    const x2 = el.x2 ?? el.x;
    const y2 = el.y2 ?? el.y;
    return {
      x: Math.min(el.x, x2),
      y: Math.min(el.y, y2),
      w: Math.max(8, Math.abs(x2 - el.x)),
      h: Math.max(8, Math.abs(y2 - el.y)),
    };
  }
  return {
    x: el.x,
    y: el.y,
    w: el.w ?? (el.kind === "text" ? 170 : el.kind === "frame" ? 320 : 140),
    h: el.h ?? (el.kind === "text" ? 32 : el.kind === "frame" ? 200 : 84),
  };
}

function moveElement(el: WhiteboardElement, dx: number, dy: number): WhiteboardElement {
  if (el.locked) return el;
  if (el.kind === "pen" && el.points) {
    return {
      ...el,
      x: el.x + dx,
      y: el.y + dy,
      points: el.points.map(([px, py]) => [px + dx, py + dy]),
    };
  }
  if (el.kind === "line" || el.kind === "arrow") {
    return {
      ...el,
      x: el.x + dx,
      y: el.y + dy,
      x2: (el.x2 ?? el.x) + dx,
      y2: (el.y2 ?? el.y) + dy,
    };
  }
  return { ...el, x: el.x + dx, y: el.y + dy };
}

function smoothPenPath(points: [number, number][]): string {
  if (points.length === 0) return "";
  if (points.length === 1) return `M ${points[0][0]} ${points[0][1]} l 1 1`;
  let d = `M ${points[0][0].toFixed(1)} ${points[0][1].toFixed(1)}`;
  for (let i = 1; i < points.length - 1; i++) {
    const mx = ((points[i][0] + points[i + 1][0]) / 2).toFixed(1);
    const my = ((points[i][1] + points[i + 1][1]) / 2).toFixed(1);
    d += ` Q ${points[i][0].toFixed(1)} ${points[i][1].toFixed(1)} ${mx} ${my}`;
  }
  const last = points[points.length - 1];
  d += ` L ${last[0].toFixed(1)} ${last[1].toFixed(1)}`;
  return d;
}

export function WhiteboardCanvas({
  elements,
  onChange,
  readOnly = false,
  textPane,
  viewMode: controlledView,
  onViewModeChange,
  onCreateQuestion,
  onExportNote,
}: {
  elements: WhiteboardElement[];
  onChange: (next: WhiteboardElement[]) => void;
  readOnly?: boolean;
  textPane?: ReactNode;
  viewMode?: WhiteboardViewMode;
  onViewModeChange?: (mode: WhiteboardViewMode) => void;
  onCreateQuestion?: (elements: WhiteboardElement[]) => void;
  onExportNote?: () => void;
}) {
  const stageRef = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const editInputRef = useRef<HTMLTextAreaElement>(null);

  const [internalView, setInternalView] = useState<WhiteboardViewMode>(
    textPane ? "split" : "board",
  );
  const viewMode = controlledView ?? internalView;
  const setViewMode = (mode: WhiteboardViewMode) => {
    setInternalView(mode);
    onViewModeChange?.(mode);
  };

  const [tool, setTool] = useState<WhiteboardTool>("select");
  const [grid, setGrid] = useState<WhiteboardGrid>("dots");
  const [snap, setSnap] = useState(true);
  const [listOpen, setListOpen] = useState(true);
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 32, y: 28 });
  const [spaceDown, setSpaceDown] = useState(false);

  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState("");
  const [draftEl, setDraftEl] = useState<WhiteboardElement | null>(null);
  const [marquee, setMarquee] = useState<{ x: number; y: number; w: number; h: number } | null>(null);
  const [liveStatus, setLiveStatus] = useState("");
  const [presentingIndex, setPresentingIndex] = useState<number | null>(null);

  const [past, setPast] = useState<WhiteboardElement[][]>([]);
  const [future, setFuture] = useState<WhiteboardElement[][]>([]);

  const elementsRef = useRef(elements);
  elementsRef.current = elements;

  const dragRef = useRef<
    | { mode: "pan"; startX: number; startY: number; px: number; py: number }
    | {
        mode: "draw";
        startX: number;
        startY: number;
        el: WhiteboardElement;
      }
    | {
        mode: "move";
        lastX: number;
        lastY: number;
        ox: number;
        oy: number;
        moved: boolean;
      }
    | {
        mode: "resize";
        handle: number;
        id: string;
        origin: { x: number; y: number; w: number; h: number };
      }
    | { mode: "marquee"; startX: number; startY: number }
    | { mode: "erase" }
    | null
  >(null);

  const snapVal = useCallback(
    (v: number) => (snap ? Math.round(v / 16) * 16 : Math.round(v)),
    [snap],
  );

  const commit = useCallback(
    (next: WhiteboardElement[], recordHistory = true) => {
      if (recordHistory) {
        setPast((p) => [...p.slice(-50), elementsRef.current]);
        setFuture([]);
      }
      onChange(next);
    },
    [onChange],
  );

  const undo = useCallback(() => {
    if (past.length === 0) {
      setLiveStatus("Rien à annuler");
      return;
    }
    const prev = past[past.length - 1];
    setPast((p) => p.slice(0, -1));
    setFuture((f) => [elementsRef.current, ...f]);
    onChange(prev);
    setLiveStatus("Action annulée");
  }, [onChange, past]);

  const redo = useCallback(() => {
    if (future.length === 0) {
      setLiveStatus("Rien à rétablir");
      return;
    }
    const next = future[0];
    setFuture((f) => f.slice(1));
    setPast((p) => [...p, elementsRef.current]);
    onChange(next);
    setLiveStatus("Action rétablie");
  }, [future, onChange]);

  const selected = useMemo(
    () => elements.filter((el) => selectedIds.includes(el.id)),
    [elements, selectedIds],
  );
  const singleSelected = selected.length === 1 ? selected[0] : null;
  const frames = useMemo(() => elements.filter((el) => el.kind === "frame"), [elements]);

  const fitToScreen = useCallback(() => {
    const stage = stageRef.current;
    if (!stage || elementsRef.current.length === 0) {
      setZoom(1);
      setPan({ x: 32, y: 28 });
      return;
    }
    const bs = elementsRef.current.map(getBounds);
    const x0 = Math.min(...bs.map((b) => b.x));
    const y0 = Math.min(...bs.map((b) => b.y));
    const x1 = Math.max(...bs.map((b) => b.x + b.w));
    const y1 = Math.max(...bs.map((b) => b.y + b.h));
    const cw = Math.max(240, stage.clientWidth);
    const ch = Math.max(220, stage.clientHeight);
    const nextZoom = Math.max(
      0.25,
      Math.min(1.4, Math.min((cw - 80) / Math.max(60, x1 - x0), (ch - 90) / Math.max(60, y1 - y0 + 28))),
    );
    setZoom(nextZoom);
    setPan({
      x: (cw - (x1 - x0) * nextZoom) / 2 - x0 * nextZoom,
      y: (ch - (y1 - y0) * nextZoom) / 2 - y0 * nextZoom + 12,
    });
  }, []);

  useEffect(() => {
    if (elements.length > 0) {
      const t = window.setTimeout(fitToScreen, 40);
      return () => window.clearTimeout(t);
    }
  }, [fitToScreen, viewMode]); // eslint-disable-line react-hooks/exhaustive-deps

  const focusFrame = useCallback(
    (idx: number) => {
      const f = frames[idx];
      const stage = stageRef.current;
      if (!f || !stage) return;
      const b = getBounds(f);
      const cw = Math.max(240, stage.clientWidth);
      const ch = Math.max(220, stage.clientHeight);
      const z = Math.max(0.4, Math.min(1.5, Math.min((cw - 80) / b.w, (ch - 100) / b.h)));
      setZoom(z);
      setPan({
        x: (cw - b.w * z) / 2 - b.x * z,
        y: (ch - b.h * z) / 2 - b.y * z + 10,
      });
    },
    [frames],
  );

  const deleteSelected = useCallback(() => {
    if (readOnly) return;
    const removable = selected.filter((el) => !el.locked);
    if (removable.length === 0) {
      if (selected.length > 0) setLiveStatus("Les objets verrouillés ne se suppriment pas");
      return;
    }
    const drop = new Set(removable.map((el) => el.id));
    commit(elementsRef.current.filter((el) => !drop.has(el.id)));
    setSelectedIds([]);
    setLiveStatus(`${removable.length} objet(s) supprimé(s)`);
  }, [commit, readOnly, selected]);

  const duplicateSelected = useCallback(() => {
    if (readOnly || selected.length === 0) return;
    const copies = selected.map((el) => {
      const clone = JSON.parse(JSON.stringify(el)) as WhiteboardElement;
      clone.id = uid();
      clone.locked = false;
      return moveElement(clone, 24, 24);
    });
    commit([...elementsRef.current, ...copies]);
    setSelectedIds(copies.map((c) => c.id));
    setLiveStatus("Dupliqué");
  }, [commit, readOnly, selected]);

  const beginEdit = useCallback(
    (el: WhiteboardElement) => {
      if (readOnly || el.locked) return;
      if (el.kind === "pen" || el.kind === "line" || el.kind === "arrow" || el.kind === "image") {
        return;
      }
      setEditingId(el.id);
      setEditDraft(el.text ?? "");
      window.requestAnimationFrame(() => {
        editInputRef.current?.focus();
        editInputRef.current?.select();
      });
    },
    [readOnly],
  );

  const commitEdit = useCallback(
    (save: boolean) => {
      if (!editingId) return;
      if (save) {
        const nextText = editDraft.trim();
        const prev = elementsRef.current.find((el) => el.id === editingId);
        if (prev && nextText !== (prev.text ?? "")) {
          commit(
            elementsRef.current.map((el) =>
              el.id === editingId ? { ...el, text: nextText || undefined } : el,
            ),
          );
        }
      }
      setEditingId(null);
    },
    [commit, editDraft, editingId],
  );

  const toCanvasPoint = useCallback(
    (clientX: number, clientY: number) => {
      const rect = stageRef.current?.getBoundingClientRect();
      if (!rect) return { x: 0, y: 0 };
      return {
        x: (clientX - rect.left - pan.x) / zoom,
        y: (clientY - rect.top - pan.y) / zoom,
      };
    },
    [pan.x, pan.y, zoom],
  );

  const onStageKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (readOnly || editingId) return;
    const target = event.target as HTMLElement | null;
    if (target && ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName)) return;

    const k = event.key;
    if ((event.metaKey || event.ctrlKey) && k.toLowerCase() === "z") {
      event.preventDefault();
      if (event.shiftKey) redo();
      else undo();
      return;
    }
    if ((event.metaKey || event.ctrlKey) && k.toLowerCase() === "y") {
      event.preventDefault();
      redo();
      return;
    }
    if ((event.metaKey || event.ctrlKey) && k.toLowerCase() === "d") {
      event.preventDefault();
      duplicateSelected();
      return;
    }
    if (k === " ") {
      event.preventDefault();
      setSpaceDown(true);
      return;
    }
    if (!event.metaKey && !event.ctrlKey && k.length === 1) {
      const mapShortcut: Record<string, WhiteboardTool> = {
        v: "select",
        h: "hand",
        p: "pen",
        e: "eraser",
        r: "rect",
        o: "ellipse",
        d: "diamond",
        l: "line",
        a: "arrow",
        t: "text",
        n: "sticky",
        f: "frame",
      };
      const lower = k.toLowerCase();
      if (lower === "i") {
        fileInputRef.current?.click();
        return;
      }
      if (mapShortcut[lower]) {
        event.preventDefault();
        setTool(mapShortcut[lower]);
        return;
      }
    }
    if (k === "Escape") {
      setTool("select");
      setSelectedIds([]);
      setPresentingIndex(null);
      return;
    }
    if (k === "Delete" || k === "Backspace") {
      event.preventDefault();
      deleteSelected();
      return;
    }
    if (k === "Enter" && singleSelected) {
      event.preventDefault();
      beginEdit(singleSelected);
      return;
    }
    if (k.startsWith("Arrow") && selected.length > 0) {
      event.preventDefault();
      const step = event.shiftKey ? 16 : 2;
      const dx = k === "ArrowLeft" ? -step : k === "ArrowRight" ? step : 0;
      const dy = k === "ArrowUp" ? -step : k === "ArrowDown" ? step : 0;
      const selSet = new Set(selectedIds);
      commit(
        elementsRef.current.map((el) => (selSet.has(el.id) ? moveElement(el, dx, dy) : el)),
      );
    }
  };

  const onStageKeyUp = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (event.key === " ") setSpaceDown(false);
  };

  const onWheel = (event: ReactWheelEvent<HTMLDivElement>) => {
    if (event.ctrlKey || event.metaKey) {
      event.preventDefault();
      const factor = event.deltaY < 0 ? 1.1 : 1 / 1.1;
      setZoom((z) => Math.max(0.25, Math.min(3, z * factor)));
    } else {
      setPan((p) => ({ x: p.x - event.deltaX, y: p.y - event.deltaY }));
    }
  };

  const onPointerDown = (event: ReactPointerEvent<SVGSVGElement>) => {
    if (readOnly) return;
    stageRef.current?.focus();
    const target = event.target as Element;
    const p = toCanvasPoint(event.clientX, event.clientY);

    if (event.button === 1 || tool === "hand" || spaceDown) {
      svgRef.current?.setPointerCapture?.(event.pointerId);
      dragRef.current = {
        mode: "pan",
        startX: event.clientX,
        startY: event.clientY,
        px: pan.x,
        py: pan.y,
      };
      return;
    }

    if (tool === "select") {
      const handleAttr = target.closest("[data-wb-handle]")?.getAttribute("data-wb-handle");
      if (handleAttr !== null && handleAttr !== undefined && singleSelected && !singleSelected.locked) {
        svgRef.current?.setPointerCapture?.(event.pointerId);
        dragRef.current = {
          mode: "resize",
          handle: Number(handleAttr),
          id: singleSelected.id,
          origin: getBounds(singleSelected),
        };
        return;
      }

      const hitId = target.closest("[data-wb-id]")?.getAttribute("data-wb-id") ?? null;
      if (hitId) {
        let nextSel = selectedIds;
        if (event.shiftKey) {
          nextSel = selectedIds.includes(hitId)
            ? selectedIds.filter((i) => i !== hitId)
            : [...selectedIds, hitId];
          setSelectedIds(nextSel);
        } else if (!selectedIds.includes(hitId)) {
          nextSel = [hitId];
          setSelectedIds(nextSel);
        }
        svgRef.current?.setPointerCapture?.(event.pointerId);
        dragRef.current = {
          mode: "move",
          lastX: p.x,
          lastY: p.y,
          ox: 0,
          oy: 0,
          moved: false,
        };
        return;
      }

      if (!event.shiftKey) setSelectedIds([]);
      svgRef.current?.setPointerCapture?.(event.pointerId);
      dragRef.current = { mode: "marquee", startX: p.x, startY: p.y };
      return;
    }

    if (tool === "eraser") {
      svgRef.current?.setPointerCapture?.(event.pointerId);
      dragRef.current = { mode: "erase" };
      const hit = elementsRef.current.find((el) => {
        if (el.locked || el.kind === "frame") return false;
        const b = getBounds(el);
        return p.x >= b.x - 6 && p.x <= b.x + b.w + 6 && p.y >= b.y - 6 && p.y <= b.y + b.h + 6;
      });
      if (hit) commit(elementsRef.current.filter((el) => el.id !== hit.id));
      return;
    }

    if (tool === "text" || tool === "sticky") {
      const sx = snapVal(p.x);
      const sy = snapVal(p.y);
      const created: WhiteboardElement = {
        id: uid(),
        kind: tool,
        x: sx,
        y: sy,
        w: tool === "text" ? 180 : 150,
        h: tool === "text" ? 32 : 112,
        text: tool === "text" ? "Texte" : "",
        color: "var(--ink)",
        fill: tool === "sticky" ? "#fff3b8" : "",
        strokeWidth: 2,
      };
      commit([...elementsRef.current, created]);
      setSelectedIds([created.id]);
      setTool("select");
      window.setTimeout(() => beginEdit(created), 20);
      return;
    }

    svgRef.current?.setPointerCapture?.(event.pointerId);
    const sx = snapVal(p.x);
    const sy = snapVal(p.y);
    let newEl: WhiteboardElement;
    if (tool === "pen") {
      newEl = {
        id: uid(),
        kind: "pen",
        x: p.x,
        y: p.y,
        points: [[p.x, p.y]],
        color: "var(--ink)",
        strokeWidth: 2,
      };
    } else if (tool === "line" || tool === "arrow") {
      newEl = {
        id: uid(),
        kind: tool,
        x: sx,
        y: sy,
        x2: sx,
        y2: sy,
        color: "var(--ink)",
        strokeWidth: 2,
      };
    } else {
      newEl = {
        id: uid(),
        kind: tool,
        x: sx,
        y: sy,
        w: 0,
        h: 0,
        text: tool === "frame" ? "Cadre" : undefined,
        color: "var(--ink)",
        fill: "",
        strokeWidth: 2,
      };
    }
    setDraftEl(newEl);
    dragRef.current = { mode: "draw", startX: sx, startY: sy, el: newEl };
  };

  const onPointerMove = (event: ReactPointerEvent<SVGSVGElement>) => {
    const drag = dragRef.current;
    if (!drag) return;
    if (drag.mode === "pan") {
      setPan({
        x: drag.px + (event.clientX - drag.startX),
        y: drag.py + (event.clientY - drag.startY),
      });
      return;
    }
    const p = toCanvasPoint(event.clientX, event.clientY);

    if (drag.mode === "resize") {
      const { origin, handle, id } = drag;
      const x0 = handle % 2 === 1 ? origin.x : snapVal(p.x);
      const x1 = handle % 2 === 1 ? snapVal(p.x) : origin.x + origin.w;
      const y0 = handle < 2 ? snapVal(p.y) : origin.y;
      const y1 = handle < 2 ? origin.y + origin.h : snapVal(p.y);
      const nx = Math.min(x0, x1);
      const ny = Math.min(y0, y1);
      const nw = Math.max(24, Math.abs(x1 - x0));
      const nh = Math.max(24, Math.abs(y1 - y0));
      onChange(
        elementsRef.current.map((el) =>
          el.id === id ? { ...el, x: nx, y: ny, w: nw, h: nh } : el,
        ),
      );
      return;
    }

    if (drag.mode === "move") {
      drag.ox += p.x - drag.lastX;
      drag.oy += p.y - drag.lastY;
      drag.lastX = p.x;
      drag.lastY = p.y;
      const dx = snap ? Math.round(drag.ox / 16) * 16 : drag.ox;
      const dy = snap ? Math.round(drag.oy / 16) * 16 : drag.oy;
      if (dx !== 0 || dy !== 0) {
        if (!drag.moved) {
          setPast((prev) => [...prev.slice(-50), elementsRef.current]);
          setFuture([]);
          drag.moved = true;
        }
        drag.ox -= dx;
        drag.oy -= dy;
        const selSet = new Set(selectedIds);
        onChange(
          elementsRef.current.map((el) => (selSet.has(el.id) ? moveElement(el, dx, dy) : el)),
        );
      }
      return;
    }

    if (drag.mode === "marquee") {
      const rx = Math.min(drag.startX, p.x);
      const ry = Math.min(drag.startY, p.y);
      const rw = Math.abs(p.x - drag.startX);
      const rh = Math.abs(p.y - drag.startY);
      setMarquee({ x: rx, y: ry, w: rw, h: rh });
      setSelectedIds(
        elementsRef.current
          .filter((el) => {
            const b = getBounds(el);
            return b.x >= rx && b.y >= ry && b.x + b.w <= rx + rw && b.y + b.h <= ry + rh;
          })
          .map((el) => el.id),
      );
      return;
    }

    if (drag.mode === "erase") {
      const hit = elementsRef.current.find((el) => {
        if (el.locked || el.kind === "frame") return false;
        const b = getBounds(el);
        return p.x >= b.x - 6 && p.x <= b.x + b.w + 6 && p.y >= b.y - 6 && p.y <= b.y + b.h + 6;
      });
      if (hit) commit(elementsRef.current.filter((el) => el.id !== hit.id), false);
      return;
    }

    if (drag.mode === "draw") {
      const base = drag.el;
      if (base.kind === "pen") {
        const updated: WhiteboardElement = {
          ...base,
          points: [...(base.points ?? []), [p.x, p.y]],
        };
        drag.el = updated;
        setDraftEl(updated);
      } else if (base.kind === "line" || base.kind === "arrow") {
        const updated: WhiteboardElement = {
          ...base,
          x2: snapVal(p.x),
          y2: snapVal(p.y),
        };
        drag.el = updated;
        setDraftEl(updated);
      } else {
        const px = snapVal(p.x);
        const py = snapVal(p.y);
        const updated: WhiteboardElement = {
          ...base,
          x: Math.min(drag.startX, px),
          y: Math.min(drag.startY, py),
          w: Math.abs(px - drag.startX),
          h: Math.abs(py - drag.startY),
        };
        drag.el = updated;
        setDraftEl(updated);
      }
    }
  };

  const onPointerUp = (event: ReactPointerEvent<SVGSVGElement>) => {
    const drag = dragRef.current;
    dragRef.current = null;
    if (svgRef.current?.hasPointerCapture?.(event.pointerId)) {
      svgRef.current.releasePointerCapture(event.pointerId);
    }
    setMarquee(null);
    if (!drag) return;

    if (drag.mode === "draw") {
      let finalEl = drag.el;
      if (finalEl.kind === "pen") {
        if ((finalEl.points?.length ?? 0) < 2) {
          const pt = finalEl.points?.[0] ?? [finalEl.x, finalEl.y];
          finalEl = { ...finalEl, points: [pt, [pt[0] + 1, pt[1] + 1]] };
        }
      } else if (finalEl.kind === "line" || finalEl.kind === "arrow") {
        if (
          Math.abs((finalEl.x2 ?? finalEl.x) - finalEl.x) +
            Math.abs((finalEl.y2 ?? finalEl.y) - finalEl.y) <
          8
        ) {
          finalEl = { ...finalEl, x2: finalEl.x + 120, y2: finalEl.y };
        }
      } else if ((finalEl.w ?? 0) < 12 || (finalEl.h ?? 0) < 12) {
        finalEl = {
          ...finalEl,
          w: finalEl.kind === "frame" ? 320 : 140,
          h: finalEl.kind === "frame" ? 200 : 80,
        };
      }
      commit([...elementsRef.current, finalEl]);
      setSelectedIds([finalEl.id]);
      setDraftEl(null);
      if (finalEl.kind !== "pen") setTool("select");
      setLiveStatus(`${KIND_LABELS[finalEl.kind]} ajouté`);
    }
  };

  const patchSelected = (patch: Partial<WhiteboardElement>) => {
    if (selected.length === 0) return;
    const selSet = new Set(selectedIds);
    commit(
      elementsRef.current.map((el) => (selSet.has(el.id) ? { ...el, ...patch } : el)),
    );
  };

  const bringToFront = () => {
    if (selected.length === 0) return;
    const selSet = new Set(selectedIds);
    commit([
      ...elementsRef.current.filter((el) => !selSet.has(el.id)),
      ...elementsRef.current.filter((el) => selSet.has(el.id)),
    ]);
  };

  const sendToBack = () => {
    if (selected.length === 0) return;
    const selSet = new Set(selectedIds);
    commit([
      ...elementsRef.current.filter((el) => selSet.has(el.id)),
      ...elementsRef.current.filter((el) => !selSet.has(el.id)),
    ]);
  };

  const alignSelected = (axis: "left" | "top") => {
    if (selected.length < 2) return;
    const bs = selected.map(getBounds);
    const min = Math.min(...bs.map((b) => (axis === "left" ? b.x : b.y)));
    const selSet = new Set(selectedIds);
    commit(
      elementsRef.current.map((el) => {
        if (!selSet.has(el.id)) return el;
        const b = getBounds(el);
        return axis === "left" ? moveElement(el, min - b.x, 0) : moveElement(el, 0, min - b.y);
      }),
    );
  };

  const distributeSelected = () => {
    if (selected.length < 3) return;
    const sorted = [...selected].sort((a, b) => getBounds(a).x - getBounds(b).x);
    const firstX = getBounds(sorted[0]).x;
    const lastX = getBounds(sorted[sorted.length - 1]).x;
    const step = (lastX - firstX) / (sorted.length - 1);
    const offsets = new Map<string, number>();
    sorted.forEach((el, idx) => {
      offsets.set(el.id, firstX + step * idx - getBounds(el).x);
    });
    commit(
      elementsRef.current.map((el) => {
        const dx = offsets.get(el.id);
        return dx ? moveElement(el, dx, 0) : el;
      }),
    );
  };

  const exportSvg = () => {
    const svg = svgRef.current;
    if (!svg) return;
    const serializer = new XMLSerializer();
    const content = serializer.serializeToString(svg);
    const blob = new Blob([content], { type: "image/svg+xml;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "tableau-blanc-einnote.svg";
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1200);
  };

  const onImageUpload = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const stage = stageRef.current;
      const cx = stage ? (stage.clientWidth / 2 - pan.x) / zoom - 110 : 80;
      const cy = stage ? (stage.clientHeight / 2 - pan.y) / zoom - 80 : 80;
      const imgEl: WhiteboardElement = {
        id: uid(),
        kind: "image",
        x: snapVal(cx),
        y: snapVal(cy),
        w: 220,
        h: 160,
        color: "var(--ink)",
        src: String(reader.result ?? ""),
        text: file.name,
      };
      commit([...elementsRef.current, imgEl]);
      setSelectedIds([imgEl.id]);
      setTool("select");
    };
    reader.readAsDataURL(file);
    event.target.value = "";
  };

  const orderedElements = useMemo(() => {
    const list = [...elements].sort(
      (a, b) => (a.kind === "frame" ? 0 : 1) - (b.kind === "frame" ? 0 : 1),
    );
    return draftEl ? [...list, draftEl] : list;
  }, [draftEl, elements]);

  const selectionBox = useMemo(() => {
    if (selected.length === 0) return null;
    const bs = selected.map(getBounds);
    const x0 = Math.min(...bs.map((b) => b.x));
    const y0 = Math.min(...bs.map((b) => b.y));
    const x1 = Math.max(...bs.map((b) => b.x + b.w));
    const y1 = Math.max(...bs.map((b) => b.y + b.h));
    return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
  }, [selected]);

  const gridSizePx = zoom * (grid === "grid" ? 32 : 24);
  const gridBgStyle =
    grid === "dots"
      ? {
          backgroundImage: "radial-gradient(var(--line-strong) 1px, transparent 1.2px)",
          backgroundSize: `${gridSizePx}px ${gridSizePx}px`,
          backgroundPosition: `${pan.x}px ${pan.y}px`,
        }
      : grid === "grid"
        ? {
            backgroundImage:
              "linear-gradient(var(--line) 1px, transparent 1px), linear-gradient(90deg, var(--line) 1px, transparent 1px)",
            backgroundSize: `${gridSizePx}px ${gridSizePx}px`,
            backgroundPosition: `${pan.x}px ${pan.y}px`,
          }
        : {};

  const editingEl = editingId ? elements.find((e) => e.id === editingId) : null;
  const editingBounds = editingEl ? getBounds(editingEl) : null;

  return (
    <div className="flex h-full min-h-[520px] flex-1 flex-col bg-bg">
      {/* Barre supérieure plate (maquette v10 .mmbar) */}
      {!readOnly && (
        <div className="v10-mmbar" role="toolbar" aria-label="Tableau blanc">
          {textPane && (
            <>
              <span className="v10-seg" role="group" aria-label="Vue du tableau blanc">
                {(
                  [
                    { value: "text", label: "Texte" },
                    { value: "board", label: "Planche" },
                    { value: "split", label: "Les deux" },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.value}
                    type="button"
                    aria-pressed={viewMode === tab.value}
                    onClick={() => setViewMode(tab.value)}
                  >
                    {tab.label}
                  </button>
                ))}
              </span>
              <span className="v10-sep" aria-hidden />
            </>
          )}

          <button
            type="button"
            onClick={undo}
            disabled={past.length === 0}
            aria-label="Annuler (Ctrl Z)"
            title="Annuler (Ctrl Z)"
          >
            <Undo2 size={15} aria-hidden />
          </button>
          <button
            type="button"
            onClick={redo}
            disabled={future.length === 0}
            aria-label="Rétablir (Ctrl Y)"
            title="Rétablir (Ctrl Y)"
          >
            <Redo2 size={15} aria-hidden />
          </button>

          <span className="v10-sep" aria-hidden />

          <button
            type="button"
            onClick={() => setZoom((z) => Math.max(0.25, z / 1.2))}
            aria-label="Zoom arrière"
          >
            <ZoomOut size={15} aria-hidden />
          </button>
          <span className="min-w-[40px] text-center text-[12.5px] tabular-nums text-muted">
            {Math.round(zoom * 100)} %
          </span>
          <button
            type="button"
            onClick={() => setZoom((z) => Math.min(3, z * 1.2))}
            aria-label="Zoom avant"
          >
            <ZoomIn size={15} aria-hidden />
          </button>
          <button type="button" onClick={fitToScreen} aria-label="Ajuster à l’écran">
            <Maximize size={15} aria-hidden />
          </button>

          <span className="v10-sep" aria-hidden />

          <label className="sr-only" htmlFor="wb-grid-select">
            Fond de la planche
          </label>
          <select
            id="wb-grid-select"
            value={grid}
            onChange={(e) => setGrid(e.target.value as WhiteboardGrid)}
          >
            <option value="dots">Points</option>
            <option value="grid">Quadrillé</option>
            <option value="none">Uni</option>
          </select>

          <button
            type="button"
            aria-pressed={snap}
            onClick={() => setSnap((v) => !v)}
          >
            Aimant 16 px
          </button>

          <span className="flex-1" />

          {frames.length > 0 && (
            <button
              type="button"
              className="border border-line"
              onClick={() => {
                setPresentingIndex(0);
                focusFrame(0);
              }}
            >
              <Play size={14} aria-hidden />
              <span className="hidden md:inline">Présenter les cadres</span>
            </button>
          )}
          <button
            type="button"
            className="border border-line"
            onClick={() => (onExportNote ? onExportNote() : exportSvg())}
            aria-label="Exporter la planche en SVG"
          >
            <Download size={14} aria-hidden />
            <span className="hidden sm:inline">Exporter</span>
          </button>
          <button
            type="button"
            aria-pressed={listOpen}
            onClick={() => setListOpen((v) => !v)}
          >
            <List size={14} aria-hidden />
            <span className="hidden sm:inline">Objets</span>
          </button>
        </div>
      )}

      {/* Barre de style contextuelle (maquette v10 .selbar) */}
      {!readOnly && viewMode !== "text" && (
        <div className="v10-selbar">
          {selected.length === 0 ? (
            <span className="px-1.5 text-[13px] text-muted">
              Sélectionnez un objet pour changer son style. Maj + clic ajoute à la sélection.
            </span>
          ) : (
            <>
              <span className="px-1.5 text-[12.5px] font-medium text-muted">
                {selected.length > 1
                  ? `${selected.length} objets`
                  : KIND_LABELS[selected[0].kind]}
              </span>
              <span className="v10-swatches" role="group" aria-label="Couleur du trait">
                {WB_STROKE_COLORS.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    aria-label={`Trait ${c.label}`}
                    aria-pressed={(selected[0].color || "var(--ink)") === c.value}
                    onClick={() => patchSelected({ color: c.value })}
                    style={{ background: c.value }}
                  />
                ))}
              </span>
              <span className="v10-sep" aria-hidden />
              <span className="v10-swatches" role="group" aria-label="Remplissage">
                {WB_FILL_COLORS.map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    aria-label={f.label}
                    aria-pressed={(selected[0].fill ?? "") === f.value}
                    onClick={() => patchSelected({ fill: f.value })}
                    style={{ background: f.value || "var(--bg)" }}
                  >
                    {!f.value && <Slash size={12} className="text-muted" aria-hidden />}
                  </button>
                ))}
              </span>
              <span className="v10-sep" aria-hidden />
              <span className="v10-seg" role="group" aria-label="Épaisseur">
                {[
                  { v: 1, label: "Fin" },
                  { v: 2, label: "Moyen" },
                  { v: 4, label: "Épais" },
                ].map((sw) => (
                  <button
                    key={sw.v}
                    type="button"
                    aria-pressed={(selected[0].strokeWidth ?? 2) === sw.v}
                    onClick={() => patchSelected({ strokeWidth: sw.v })}
                  >
                    {sw.label}
                  </button>
                ))}
              </span>
              <span className="v10-sep" aria-hidden />
              <button type="button" onClick={bringToFront}>
                Premier plan
              </button>
              <button type="button" onClick={sendToBack}>
                Arrière-plan
              </button>
              <button
                type="button"
                aria-pressed={Boolean(selected[0].locked)}
                onClick={() => patchSelected({ locked: !selected[0].locked })}
              >
                {selected[0].locked ? (
                  <Lock size={13} aria-hidden />
                ) : (
                  <Unlock size={13} aria-hidden />
                )}
                Verrouiller
              </button>
              <button type="button" onClick={duplicateSelected} aria-label="Dupliquer">
                <Copy size={14} aria-hidden />
              </button>
              <button type="button" onClick={deleteSelected} aria-label="Supprimer">
                <Trash2 size={14} aria-hidden />
              </button>
              {onCreateQuestion && (
                <button
                  type="button"
                  onClick={() => onCreateQuestion(selected)}
                >
                  <MessageSquare size={14} aria-hidden />
                  Créer une question
                </button>
              )}
              {selected.length > 1 && (
                <>
                  <span className="v10-sep" aria-hidden />
                  <button type="button" onClick={() => alignSelected("left")}>
                    <AlignStartVertical size={14} aria-hidden />
                    Aligner à gauche
                  </button>
                  <button type="button" onClick={() => alignSelected("top")}>
                    Aligner en haut
                  </button>
                  {selected.length > 2 && (
                    <button type="button" onClick={distributeSelected}>
                      <AlignHorizontalDistributeCenter size={14} aria-hidden />
                      Répartir
                    </button>
                  )}
                </>
              )}
            </>
          )}
        </div>
      )}

      {/* Corps à trois volets (.wbb) */}
      <div className="flex min-h-0 flex-1 overflow-hidden">
        {textPane && viewMode !== "board" && (
          <div
            className={cn(
              "overflow-y-auto bg-bg",
              viewMode === "text"
                ? "mx-auto w-full max-w-[760px] px-6 py-8"
                : "hidden w-[340px] shrink-0 border-r border-line px-5 py-4 lg:block",
            )}
          >
            {textPane}
          </div>
        )}

        {viewMode !== "text" && (
          <div className="flex min-w-0 flex-1 overflow-hidden">
            {/* Barre verticale d’outils 44 px */}
            {!readOnly && (
              <div
                className="v10-wb-tools"
                role="toolbar"
                aria-orientation="vertical"
                aria-label="Outils de dessin"
              >
                {TOOL_GROUPS.map((group, gIdx) => (
                  <div key={gIdx} className="flex flex-col items-center gap-0.5">
                    {gIdx > 0 && <hr />}
                    {group.map((item) => {
                      const Icon = item.icon;
                      const isImage = item.id === "image";
                      return (
                        <button
                          key={item.id}
                          type="button"
                          aria-pressed={!isImage && tool === item.id}
                          aria-label={item.label}
                          title={item.title}
                          onClick={() => {
                            if (isImage) {
                              fileInputRef.current?.click();
                            } else {
                              setTool(item.id as WhiteboardTool);
                              setLiveStatus(`Outil : ${item.label}`);
                            }
                          }}
                        >
                          <Icon size={16} strokeWidth={1.75} aria-hidden />
                        </button>
                      );
                    })}
                  </div>
                ))}
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={onImageUpload}
                />
              </div>
            )}

            {/* Canevas SVG interactif */}
            <div
              ref={stageRef}
              tabIndex={0}
              role="group"
              aria-label="Planche de la note. Les outils se choisissent par lettre, les flèches déplacent la sélection, Entrée modifie le texte."
              onKeyDown={onStageKeyDown}
              onKeyUp={onStageKeyUp}
              onWheel={onWheel}
              className="relative flex-1 touch-none overflow-hidden bg-bg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent"
              style={{
                ...gridBgStyle,
                cursor:
                  tool === "hand" || spaceDown
                    ? "grab"
                    : tool === "select"
                      ? "default"
                      : "crosshair",
              }}
            >
              <svg
                ref={svgRef}
                className="block h-full w-full select-none"
                onPointerDown={onPointerDown}
                onPointerMove={onPointerMove}
                onPointerUp={onPointerUp}
              >
                <defs>
                  <marker
                    id="wb-v10-arrow"
                    viewBox="0 0 10 10"
                    refX="8"
                    refY="5"
                    markerWidth="7"
                    markerHeight="7"
                    orient="auto-start-reverse"
                  >
                    <path d="M 0 0 L 10 5 L 0 10 z" fill="context-stroke" />
                  </marker>
                </defs>

                <g transform={`translate(${pan.x} ${pan.y}) scale(${zoom})`}>
                  {orderedElements.map((el) => {
                    const b = getBounds(el);
                    const stroke = el.color || "var(--ink)";
                    const sw = el.strokeWidth ?? 2;

                    return (
                      <g
                        key={el.id}
                        data-wb-id={el.id}
                        onDoubleClick={() => beginEdit(el)}
                      >
                        {el.kind === "frame" && (
                          <>
                            <rect
                              x={b.x}
                              y={b.y}
                              width={b.w}
                              height={b.h}
                              rx={4}
                              fill={el.fill || "none"}
                              stroke="var(--line-strong)"
                              strokeWidth={1.5}
                            />
                            <text
                              x={b.x + 2}
                              y={b.y - 6}
                              fill="var(--muted)"
                              fontSize="13"
                              fontWeight="600"
                            >
                              {el.text || "Cadre"}
                            </text>
                            <rect
                              x={b.x}
                              y={b.y - 24}
                              width={Math.min(b.w, 220)}
                              height={24}
                              fill="transparent"
                            />
                          </>
                        )}

                        {el.kind === "sticky" && (
                          <>
                            <rect
                              x={b.x}
                              y={b.y}
                              width={b.w}
                              height={b.h}
                              rx={3}
                              fill={el.fill || "#fff3b8"}
                              style={{ filter: "drop-shadow(0 1px 3px rgba(0,0,0,0.22))" }}
                            />
                            {editingId !== el.id && (
                              <foreignObject
                                x={b.x}
                                y={b.y}
                                width={b.w}
                                height={b.h}
                                style={{ pointerEvents: "none" }}
                              >
                                <div className="flex h-full w-full items-start justify-start overflow-hidden p-2.5 text-left font-sans text-[13.5px] leading-[1.35] text-[#1f1d1a]">
                                  {el.text || ""}
                                </div>
                              </foreignObject>
                            )}
                          </>
                        )}

                        {el.kind === "rect" && (
                          <>
                            <rect
                              x={b.x}
                              y={b.y}
                              width={b.w}
                              height={b.h}
                              rx={6}
                              fill={el.fill || "none"}
                              stroke={stroke}
                              strokeWidth={sw}
                            />
                            {el.text && editingId !== el.id && (
                              <foreignObject
                                x={b.x}
                                y={b.y}
                                width={b.w}
                                height={b.h}
                                style={{ pointerEvents: "none" }}
                              >
                                <div className="flex h-full w-full items-center justify-center overflow-hidden px-2 text-center font-sans text-[14px] leading-[1.35] text-ink">
                                  {el.text}
                                </div>
                              </foreignObject>
                            )}
                          </>
                        )}

                        {el.kind === "ellipse" && (
                          <>
                            <ellipse
                              cx={b.x + b.w / 2}
                              cy={b.y + b.h / 2}
                              rx={b.w / 2}
                              ry={b.h / 2}
                              fill={el.fill || "none"}
                              stroke={stroke}
                              strokeWidth={sw}
                            />
                            {el.text && editingId !== el.id && (
                              <foreignObject
                                x={b.x}
                                y={b.y}
                                width={b.w}
                                height={b.h}
                                style={{ pointerEvents: "none" }}
                              >
                                <div className="flex h-full w-full items-center justify-center overflow-hidden px-2 text-center font-sans text-[14px] leading-[1.35] text-ink">
                                  {el.text}
                                </div>
                              </foreignObject>
                            )}
                          </>
                        )}

                        {el.kind === "diamond" && (
                          <>
                            <path
                              d={`M ${b.x + b.w / 2} ${b.y} L ${b.x + b.w} ${b.y + b.h / 2} L ${b.x + b.w / 2} ${b.y + b.h} L ${b.x} ${b.y + b.h / 2} Z`}
                              fill={el.fill || "none"}
                              stroke={stroke}
                              strokeWidth={sw}
                              strokeLinejoin="round"
                            />
                            {el.text && editingId !== el.id && (
                              <foreignObject
                                x={b.x}
                                y={b.y}
                                width={b.w}
                                height={b.h}
                                style={{ pointerEvents: "none" }}
                              >
                                <div className="flex h-full w-full items-center justify-center overflow-hidden px-3 text-center font-sans text-[13.5px] leading-[1.3] text-ink">
                                  {el.text}
                                </div>
                              </foreignObject>
                            )}
                          </>
                        )}

                        {el.kind === "text" && (
                          <>
                            <rect
                              x={b.x}
                              y={b.y}
                              width={b.w}
                              height={b.h}
                              fill="transparent"
                            />
                            {editingId !== el.id && (
                              <foreignObject
                                x={b.x}
                                y={b.y}
                                width={b.w}
                                height={b.h}
                                style={{ pointerEvents: "none" }}
                              >
                                <div className="flex h-full w-full items-center justify-start overflow-hidden px-1 font-sans text-[14px] leading-[1.35] text-ink">
                                  {el.text || "Texte"}
                                </div>
                              </foreignObject>
                            )}
                          </>
                        )}

                        {(el.kind === "line" || el.kind === "arrow") && (
                          <>
                            <line
                              x1={el.x}
                              y1={el.y}
                              x2={el.x2 ?? el.x}
                              y2={el.y2 ?? el.y}
                              stroke="transparent"
                              strokeWidth={14}
                            />
                            <line
                              x1={el.x}
                              y1={el.y}
                              x2={el.x2 ?? el.x}
                              y2={el.y2 ?? el.y}
                              stroke={stroke}
                              strokeWidth={sw}
                              strokeLinecap="round"
                              markerEnd={el.kind === "arrow" ? "url(#wb-v10-arrow)" : undefined}
                            />
                          </>
                        )}

                        {el.kind === "pen" && el.points && (
                          <>
                            <path
                              d={smoothPenPath(el.points)}
                              fill="none"
                              stroke="transparent"
                              strokeWidth={14}
                            />
                            <path
                              d={smoothPenPath(el.points)}
                              fill="none"
                              stroke={stroke}
                              strokeWidth={sw}
                              strokeLinecap="round"
                              strokeLinejoin="round"
                            />
                          </>
                        )}

                        {el.kind === "image" && el.src && (
                          <image
                            href={el.src}
                            x={b.x}
                            y={b.y}
                            width={b.w}
                            height={b.h}
                            preserveAspectRatio="xMidYMid meet"
                          />
                        )}

                        {el.questionCount && el.questionCount > 0 && (
                          <g>
                            <rect
                              x={b.x + b.w - 30}
                              y={b.y - 10}
                              width={30}
                              height={18}
                              rx={9}
                              fill="var(--accent)"
                            />
                            <text
                              x={b.x + b.w - 15}
                              y={b.y + 3}
                              textAnchor="middle"
                              fill="var(--on-accent)"
                              fontSize="11"
                              fontWeight="600"
                            >
                              Q{el.questionCount}
                            </text>
                          </g>
                        )}

                        {el.locked && (
                          <text
                            x={b.x + 4}
                            y={b.y + b.h - 6}
                            fontSize="11"
                            fill="var(--muted)"
                          >
                            verrouillé
                          </text>
                        )}
                      </g>
                    );
                  })}

                  {/* Sélection pointillée + 4 poignées de redimensionnement */}
                  {selectionBox && (
                    <>
                      <rect
                        x={selectionBox.x - 4}
                        y={selectionBox.y - 4}
                        width={selectionBox.w + 8}
                        height={selectionBox.h + 8}
                        fill="none"
                        stroke="var(--accent)"
                        strokeWidth={1.5}
                        strokeDasharray="5 3"
                        pointerEvents="none"
                      />
                      {singleSelected &&
                        !singleSelected.locked &&
                        !["line", "arrow", "pen"].includes(singleSelected.kind) &&
                        [
                          [selectionBox.x - 4, selectionBox.y - 4, 0],
                          [selectionBox.x + selectionBox.w + 4, selectionBox.y - 4, 1],
                          [selectionBox.x - 4, selectionBox.y + selectionBox.h + 4, 2],
                          [
                            selectionBox.x + selectionBox.w + 4,
                            selectionBox.y + selectionBox.h + 4,
                            3,
                          ],
                        ].map(([hx, hy, idx]) => (
                          <rect
                            key={idx}
                            data-wb-handle={idx}
                            x={hx - 5}
                            y={hy - 5}
                            width={10}
                            height={10}
                            fill="var(--bg)"
                            stroke="var(--accent)"
                            strokeWidth={1.5}
                            style={{ cursor: "nwse-resize" }}
                          />
                        ))}
                    </>
                  )}

                  {marquee && (
                    <rect
                      x={marquee.x}
                      y={marquee.y}
                      width={marquee.w}
                      height={marquee.h}
                      fill="color-mix(in srgb, var(--accent) 12%, transparent)"
                      stroke="var(--accent)"
                    />
                  )}
                </g>
              </svg>

              {/* Édition en ligne */}
              {editingEl && editingBounds && (
                <textarea
                  ref={editInputRef}
                  aria-label="Texte de l’objet"
                  value={editDraft}
                  onChange={(e) => setEditDraft(e.target.value)}
                  onBlur={() => commitEdit(true)}
                  onKeyDown={(e) => {
                    e.stopPropagation();
                    if (e.key === "Escape") commitEdit(false);
                    if (submitsOnEnter(e, { shift: false })) {
                      e.preventDefault();
                      commitEdit(true);
                    }
                  }}
                  style={{
                    position: "absolute",
                    left: `${editingBounds.x * zoom + pan.x}px`,
                    top: `${
                      (editingEl.kind === "frame" ? editingBounds.y - 24 : editingBounds.y) *
                        zoom +
                      pan.y
                    }px`,
                    width: `${Math.max(120, editingBounds.w * zoom)}px`,
                    height: `${Math.max(
                      32,
                      (editingEl.kind === "frame" ? 24 : editingBounds.h) * zoom,
                    )}px`,
                    background:
                      editingEl.kind === "sticky"
                        ? editingEl.fill || "#fff3b8"
                        : "color-mix(in srgb, var(--bg) 92%, transparent)",
                    color: editingEl.kind === "sticky" ? "#1f1d1a" : "var(--ink)",
                  }}
                  className="z-20 resize-none rounded-sm border-2 border-accent p-1.5 text-[13.5px] leading-[1.35] outline-none"
                />
              )}

              {elements.length === 0 && !draftEl && (
                <div className="pointer-events-none absolute inset-x-0 top-4 mx-auto w-fit rounded-full border border-line bg-bg/90 px-3.5 py-1.5 text-[12.5px] text-muted">
                  Choisissez un outil à gauche (R rectangle, N note, F cadre) et tracez sur la planche.
                </div>
              )}

              {/* Contrôle de présentation des cadres */}
              {presentingIndex !== null && frames.length > 0 && (
                <div className="absolute bottom-4 left-1/2 z-20 flex -translate-x-1/2 items-center gap-2 rounded-full border border-line bg-bg px-3 py-1.5 shadow-float">
                  <button
                    type="button"
                    disabled={presentingIndex <= 0}
                    onClick={() => {
                      const next = Math.max(0, presentingIndex - 1);
                      setPresentingIndex(next);
                      focusFrame(next);
                    }}
                    aria-label="Cadre précédent"
                    className="notion-btn min-h-[26px] px-1.5"
                  >
                    <ChevronLeft size={14} aria-hidden />
                  </button>
                  <span className="text-[12.5px] font-medium tabular-nums">
                    {frames[presentingIndex]?.text || "Cadre"} ({presentingIndex + 1}/{frames.length})
                  </span>
                  <button
                    type="button"
                    disabled={presentingIndex >= frames.length - 1}
                    onClick={() => {
                      const next = Math.min(frames.length - 1, presentingIndex + 1);
                      setPresentingIndex(next);
                      focusFrame(next);
                    }}
                    aria-label="Cadre suivant"
                    className="notion-btn min-h-[26px] px-1.5"
                  >
                    <ChevronRight size={14} aria-hidden />
                  </button>
                  <button
                    type="button"
                    onClick={() => setPresentingIndex(null)}
                    aria-label="Quitter la présentation"
                    className="notion-btn min-h-[26px] px-1.5"
                  >
                    <X size={14} aria-hidden />
                  </button>
                </div>
              )}
            </div>

            {/* Volet Objets (240 px, liste équivalente accessible v10 .wbl) */}
            {!readOnly && listOpen && (
              <aside className="v10-wbl hidden md:block" aria-labelledby="wbl-h">
                <h2 id="wbl-h" className="mb-1.5 text-[15px] font-semibold text-ink">
                  Objets ({elements.length})
                </h2>
                <p className="mb-2.5 text-[12.5px] leading-[1.4] text-muted">
                  Liste équivalente à la planche, utilisable au clavier et au lecteur d’écran.
                </p>
                <ul className="flex flex-col gap-0.5">
                  {elements.map((el) => {
                    const KindIcon = KIND_ICONS[el.kind] ?? Square;
                    const active = selectedIds.includes(el.id);
                    return (
                      <li key={el.id}>
                        <button
                          type="button"
                          aria-pressed={active}
                          onClick={(e) => {
                            if (e.shiftKey) {
                              setSelectedIds((prev) =>
                                prev.includes(el.id)
                                  ? prev.filter((id) => id !== el.id)
                                  : [...prev, el.id],
                              );
                            } else {
                              setSelectedIds([el.id]);
                            }
                            setLiveStatus(`${KIND_LABELS[el.kind]}${el.text ? ` : ${el.text}` : ""}`);
                          }}
                          className={cn(
                            "flex min-h-[30px] w-full items-center gap-2 rounded-md px-2 py-1 text-left text-[13px]",
                            active ? "bg-surface-2 font-medium text-ink" : "text-ink hover:bg-surface-2",
                          )}
                        >
                          <KindIcon size={14} className="shrink-0 text-muted" aria-hidden />
                          <span className="flex-1 truncate">
                            {KIND_LABELS[el.kind]}
                            {el.text ? ` : ${el.text.slice(0, 28)}` : ""}
                          </span>
                          {el.locked && <Lock size={12} className="shrink-0 text-muted" aria-hidden />}
                          {el.questionCount ? (
                            <small className="text-[11px] font-medium text-muted">
                              Q{el.questionCount}
                            </small>
                          ) : null}
                        </button>
                      </li>
                    );
                  })}
                </ul>
                {singleSelected && (
                  <div className="mt-4 border-t border-line pt-3">
                    <label
                      htmlFor="wb-alt-input"
                      className="mb-1 block text-[12.5px] text-muted"
                    >
                      Description pour lecteur d’écran
                    </label>
                    <textarea
                      id="wb-alt-input"
                      value={singleSelected.alt ?? ""}
                      onChange={(e) => patchSelected({ alt: e.target.value })}
                      placeholder="Que montre cet objet ?"
                      className="field field-grow min-h-[68px] w-full text-[13px]"
                    />
                  </div>
                )}
              </aside>
            )}
          </div>
        )}
      </div>

      <p className="sr-only" role="status" aria-live="polite">
        {liveStatus}
      </p>
    </div>
  );
}
