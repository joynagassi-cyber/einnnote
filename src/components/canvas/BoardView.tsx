import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from "react";
import { AlignHorizontalJustifyCenter, AlignVerticalJustifyCenter, ArrowDownToLine, ArrowUpRight, Circle, Copy, Diamond, Download, Eraser, Frame, Grid2X2, Hand, Image as ImageIcon, List, Lock, Maximize, MessageSquare, MousePointer2, Pencil, Presentation, Redo2, Slash, Square, StickyNote, Trash2, Type, Undo2, Unlock } from "lucide-react";
import { useHistory } from "@/hooks/useHistory";
import { bounds, boxFrom, inside, move, snapTo, type Box } from "@/lib/whiteboard/ops";
import { processImageFile } from "@/lib/imageStore";
import { cn } from "@/lib/utils";
import type { WhiteboardElement as El, WhiteboardElementKind as Kind } from "@/types";
import { isImeComposing, submitsOnEnter } from "@/lib/keyboard";

type Tool = "select" | "hand" | "eraser" | Kind;

const TOOLS = [
  ["select", MousePointer2, "Sélection", "v"], ["hand", Hand, "Main", "h"], ["pen", Pencil, "Crayon", "p"], ["eraser", Eraser, "Gomme", "e"],
  ["rect", Square, "Rectangle", "r"], ["ellipse", Circle, "Ellipse", "o"], ["diamond", Diamond, "Losange", "d"], ["line", Slash, "Ligne", "l"],
  ["arrow", ArrowUpRight, "Flèche", "a"], ["text", Type, "Texte", "t"], ["sticky", StickyNote, "Note adhésive", "n"], ["frame", Frame, "Cadre", "f"], ["image", ImageIcon, "Image", "i"],
] as const;
const NAMES: Record<Kind, string> = { rect: "Rectangle", ellipse: "Ellipse", diamond: "Losange", line: "Ligne", arrow: "Flèche", pen: "Dessin", text: "Texte", sticky: "Note adhésive", frame: "Cadre", image: "Image" };
const STROKES = [
  ["var(--ink)", "Encre"],
  ["var(--accent)", "Accent"],
  ["var(--danger)", "Alerte"],
  ["var(--muted)", "Muet"],
  ["color-mix(in srgb, var(--accent) 58%, var(--ink))", "Accent profond"],
  ["color-mix(in srgb, var(--danger) 56%, var(--ink))", "Alerte profonde"],
];
const FILLS = [
  ["", "Sans remplissage"],
  ["color-mix(in srgb, var(--highlight) 36%, var(--bg))", "Surlignage"],
  ["var(--accent-soft)", "Accent doux"],
  ["var(--danger-soft)", "Alerte douce"],
  ["var(--surface-2)", "Surface ombrée"],
  ["color-mix(in srgb, var(--muted) 12%, var(--bg))", "Neutre"],
];
const uid = () => `wb-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
const isLinear = (k: Kind) => k === "line" || k === "arrow";
const hasText = (k: Kind) => !isLinear(k) && k !== "pen" && k !== "image";
const btn = "inline-flex h-7 items-center gap-1.5 rounded-[6px] px-2 text-[12.5px] hover:bg-surface-2 disabled:opacity-40 aria-pressed:bg-accent-soft";

type Drag =
  | { type: "pan"; x: number; y: number; px: number; py: number }
  | { type: "move"; x: number; y: number; origin: El[]; saved: boolean }
  | { type: "resize"; anchorX: number; anchorY: number; id: string }
  | { type: "draw"; x: number; y: number; id: string }
  | { type: "lasso"; x: number; y: number };

function Shape({ el, editing, onText }: { el: El; editing: boolean; onText: (text: string | null) => void }) {
  const b = bounds(el);
  const stroke = { stroke: el.color, strokeWidth: el.strokeWidth ?? 2, fill: el.fill || "none", strokeLinecap: "round" as const, strokeLinejoin: "round" as const };
  const cancelled = useRef(false);
  const label = hasText(el.kind) && (
    <foreignObject x={b.x} y={el.kind === "frame" ? b.y - 26 : b.y} width={Math.max(b.w, 20)} height={el.kind === "frame" ? 24 : Math.max(b.h, 20)} style={{ pointerEvents: editing ? "auto" : "none" }}>
      {editing ? (
        <textarea
          autoFocus defaultValue={el.text} aria-label="Texte de l’objet"
          className="h-full w-full resize-none border-0 bg-bg p-2 text-[13px] text-ink outline outline-accent"
          onKeyDown={(e) => {
            e.stopPropagation();
            if (e.key === "Escape") cancelled.current = true;
            if (e.key === "Escape" || submitsOnEnter(e, { shift: false })) { e.preventDefault(); e.currentTarget.blur(); }
          }}
          onBlur={(e) => { onText(cancelled.current ? null : e.target.value); cancelled.current = false; }}
        />
      ) : (
        <div className={cn("h-full w-full whitespace-pre-wrap p-2 text-[13px] leading-snug text-ink", el.kind === "sticky" && "shadow-sm", el.kind !== "text" && el.kind !== "frame" && el.kind !== "sticky" && "grid place-items-center text-center", el.kind === "frame" && "p-0 font-semibold text-muted")}>
          {el.text}
        </div>
      )}
    </foreignObject>
  );
  let shape = null;
  if (el.kind === "rect") shape = <rect x={b.x} y={b.y} width={b.w} height={b.h} rx={6} {...stroke} />;
  else if (el.kind === "ellipse") shape = <ellipse cx={b.x + b.w / 2} cy={b.y + b.h / 2} rx={b.w / 2} ry={b.h / 2} {...stroke} />;
  else if (el.kind === "diamond") shape = <path d={`M${b.x + b.w / 2} ${b.y}L${b.x + b.w} ${b.y + b.h / 2}L${b.x + b.w / 2} ${b.y + b.h}L${b.x} ${b.y + b.h / 2}Z`} {...stroke} />;
  else if (el.kind === "sticky") shape = <rect x={b.x} y={b.y} width={b.w} height={b.h} fill={el.fill || "var(--highlight)"} />;
  else if (el.kind === "frame") shape = <rect x={b.x} y={b.y} width={b.w} height={b.h} rx={4} fill="none" stroke="var(--line-strong)" />;
  else if (el.kind === "text") shape = <rect x={b.x} y={b.y} width={b.w} height={b.h} fill="transparent" />;
  else if (el.kind === "image" && el.src) shape = <image role="img" aria-label={el.alt || el.text || "Image de la planche"} href={el.src} x={b.x} y={b.y} width={b.w} height={b.h} preserveAspectRatio="xMidYMid meet" />;
  else if (isLinear(el.kind)) shape = (
    <>
      <line x1={el.x} y1={el.y} x2={el.x2} y2={el.y2} stroke="transparent" strokeWidth={14} />
      <line x1={el.x} y1={el.y} x2={el.x2} y2={el.y2} {...stroke} markerEnd={el.kind === "arrow" ? "url(#wb-arrow)" : undefined} />
    </>
  );
  else if (el.kind === "pen" && el.points) {
    const d = el.points.map(([x, y], i) => `${i ? "L" : "M"}${x} ${y}`).join("");
    shape = <><path d={d} fill="none" stroke="transparent" strokeWidth={14} /><path d={d} {...stroke} fill="none" /></>;
  }
  return <g data-id={el.id}>{shape}{label}</g>;
}

type BoardMode = "text" | "board" | "split";
type BoardViewProps = {
  elements: El[];
  onChange: (next: El[]) => void;
  readOnly?: boolean;
  viewMode?: BoardMode;
  onViewModeChange?: (mode: BoardMode) => void;
  allowSplit?: boolean;
  textPane?: ReactNode;
  onCreateQuestion?: (selected: El[]) => void;
};

export function BoardView({ elements, onChange, readOnly = false, viewMode = "board", onViewModeChange, allowSplit = true, textPane, onCreateQuestion }: BoardViewProps) {
  const history = useHistory(elements, onChange);
  const svg = useRef<SVGSVGElement>(null);
  const board = useRef<HTMLDivElement>(null);
  const imageInput = useRef<HTMLInputElement>(null);
  const drag = useRef<Drag | null>(null);
  // Une rafale fléchée crée un seul point d’annulation ; keyup/blur ferme la rafale.
  const arrowMoveStarted = useRef(false);
  const [tool, setTool] = useState<Tool>("select");
  const [selection, setSelection] = useState<string[]>([]);
  const [editing, setEditing] = useState<string | null>(null);
  const [view, setView] = useState({ x: 30, y: 40, z: 1 });
  const [snap, setSnap] = useState(true);
  const [list, setList] = useState(true);
  const [lasso, setLasso] = useState<Box | null>(null);
  const [status, setStatus] = useState("");
  const [background, setBackground] = useState<"points" | "grid" | "plain">("points");
  const [presenting, setPresenting] = useState(false);
  const [frameIndex, setFrameIndex] = useState(0);
  const picked = elements.filter((e) => selection.includes(e.id));
  const single = picked.length === 1 ? picked[0] : null;
  const viewOptions: [BoardMode, string][] = [["text", "Texte"], ["board", "Planche"]];
  if (allowSplit) viewOptions.push(["split", "Les deux"]);

  const point = (e: { clientX: number; clientY: number }) => {
    const r = svg.current!.getBoundingClientRect();
    return { x: (e.clientX - r.left - view.x) / view.z, y: (e.clientY - r.top - view.y) / view.z };
  };

  /* molette : écouteur non passif, React ne permet pas preventDefault ici */
  useEffect(() => {
    const node = board.current;
    if (!node) return;
    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      setView((v) => (e.ctrlKey || e.metaKey ? { ...v, z: Math.min(3, Math.max(0.2, v.z * (e.deltaY < 0 ? 1.1 : 1 / 1.1))) } : { ...v, x: v.x - e.deltaX, y: v.y - e.deltaY }));
    };
    node.addEventListener("wheel", wheel, { passive: false });
    return () => node.removeEventListener("wheel", wheel);
  }, []);

  useEffect(() => {
    if (!allowSplit && viewMode === "split") onViewModeChange?.("text");
  }, [allowSplit, onViewModeChange, viewMode]);

  const down = (e: PointerEvent<SVGSVGElement>) => {
    if (readOnly || editing || e.button > 1) return;
    board.current?.focus();
    const p = point(e);
    const target = e.target as Element;
    const hit = target.closest("[data-id]")?.getAttribute("data-id");
    const handle = target.getAttribute("data-handle");
    if (e.button === 1 || tool === "hand") { drag.current = { type: "pan", x: e.clientX, y: e.clientY, px: view.x, py: view.y }; return; }
    if (tool === "eraser") {
      const el = elements.find((x) => x.id === hit);
      if (el && !el.locked) history.commit(elements.filter((x) => x.id !== hit));
      return;
    }
    if (tool === "select") {
      if (handle && single) {
        const b = bounds(single);
        const [h, v] = [Number(handle) % 2, Number(handle) < 2 ? 0 : 1];
        history.checkpoint();
        drag.current = { type: "resize", anchorX: h ? b.x : b.x + b.w, anchorY: v ? b.y : b.y + b.h, id: single.id };
      } else if (hit) {
        const ids = e.shiftKey ? (selection.includes(hit) ? selection.filter((i) => i !== hit) : [...selection, hit]) : selection.includes(hit) ? selection : [hit];
        setSelection(ids);
        drag.current = { type: "move", x: p.x, y: p.y, origin: elements.filter((x) => ids.includes(x.id)), saved: false };
      } else {
        if (!e.shiftKey) setSelection([]);
        drag.current = { type: "lasso", x: p.x, y: p.y };
      }
      return;
    }
    if (tool === "image") { imageInput.current?.click(); return; }
    const id = uid();
    const x = snapTo(p.x, snap && tool !== "pen");
    const y = snapTo(p.y, snap && tool !== "pen");
    const base: El = { id, kind: tool, x, y, color: "var(--ink)" };
    const created: El =
      tool === "pen" ? { ...base, points: [[x, y]] }
      : isLinear(tool) ? { ...base, x2: x, y2: y }
      : tool === "sticky" ? { ...base, w: 150, h: 110, fill: "var(--highlight)", text: "" }
      : tool === "text" ? { ...base, w: 170, h: 32, text: "" }
      : { ...base, w: 0, h: 0, text: tool === "frame" ? "Cadre" : "" };
    history.commit([...elements, created]);
    setSelection([id]);
    if (tool === "sticky" || tool === "text") { setEditing(id); setTool("select"); e.preventDefault(); }
    else drag.current = { type: "draw", x, y, id };
  };

  const moveTo = (e: PointerEvent<SVGSVGElement>) => {
    const d = drag.current;
    if (!d) return;
    /* capturer ici, pas au pointerdown : sinon le double-clic vise le <svg> et non l’objet */
    if (!svg.current?.hasPointerCapture?.(e.pointerId)) svg.current?.setPointerCapture?.(e.pointerId);
    if (d.type === "pan") { setView((v) => ({ ...v, x: d.px + e.clientX - d.x, y: d.py + e.clientY - d.y })); return; }
    const p = point(e);
    if (d.type === "lasso") {
      const area = boxFrom(d.x, d.y, p.x, p.y);
      setLasso(area);
      setSelection(elements.filter((x) => inside(x, area)).map((x) => x.id));
    } else if (d.type === "move") {
      const dx = snapTo(p.x - d.x, snap);
      const dy = snapTo(p.y - d.y, snap);
      if (!d.saved) { if (!dx && !dy) return; history.checkpoint(); d.saved = true; }
      onChange(elements.map((el) => { const o = d.origin.find((x) => x.id === el.id); return o ? move(o, dx, dy) : el; }));
    } else if (d.type === "resize") {
      const b = boxFrom(d.anchorX, d.anchorY, snapTo(p.x, snap), snapTo(p.y, snap));
      onChange(elements.map((el) => (el.id === d.id ? { ...el, ...b, w: Math.max(24, b.w), h: Math.max(24, b.h) } : el)));
    } else {
      onChange(elements.map((el) => {
        if (el.id !== d.id) return el;
        if (el.kind === "pen") return { ...el, points: [...(el.points ?? []), [p.x, p.y] as [number, number]] };
        if (isLinear(el.kind)) return { ...el, x2: snapTo(p.x, snap), y2: snapTo(p.y, snap) };
        return { ...el, ...boxFrom(d.x, d.y, snapTo(p.x, snap), snapTo(p.y, snap)) };
      }));
    }
  };

  const up = () => {
    const d = drag.current;
    drag.current = null;
    setLasso(null);
    if (d?.type !== "draw") return;
    /* simple clic : donner une taille utile */
    onChange(elements.map((el) => {
      if (el.id !== d.id) return el;
      if (isLinear(el.kind)) return Math.abs((el.x2 ?? el.x) - el.x) + Math.abs((el.y2 ?? el.y) - el.y) < 8 ? { ...el, x2: el.x + 120 } : el;
      if (el.kind !== "pen" && ((el.w ?? 0) < 12 || (el.h ?? 0) < 12)) return { ...el, w: el.kind === "frame" ? 300 : 128, h: el.kind === "frame" ? 200 : 80 };
      return el;
    }));
    setTool("select");
  };

  const patch = (p: Partial<El>) => history.commit(elements.map((e) => (selection.includes(e.id) && !e.locked ? { ...e, ...p } : e)));
  const remove = () => {
    const gone = picked.filter((e) => !e.locked).map((e) => e.id);
    if (!gone.length) return setStatus("Les objets verrouillés ne se suppriment pas");
    history.commit(elements.filter((e) => !gone.includes(e.id)));
    setSelection([]);
    setStatus(`${gone.length} objet(s) supprimé(s). Annulation possible`);
  };
  const duplicate = () => {
    const copies = picked.map((e) => move({ ...e, id: uid(), locked: false }, 16, 16));
    history.commit([...elements, ...copies]);
    setSelection(copies.map((c) => c.id));
  };
  const fit = () => {
    if (!elements.length || !board.current) return;
    const bs = elements.map(bounds);
    const x = Math.min(...bs.map((b) => b.x)), y = Math.min(...bs.map((b) => b.y)) - 30;
    const w = Math.max(...bs.map((b) => b.x + b.w)) - x, h = Math.max(...bs.map((b) => b.y + b.h)) - y;
    const { clientWidth: cw, clientHeight: ch } = board.current;
    const z = Math.max(0.2, Math.min(1.5, (cw - 80) / w, (ch - 80) / h));
    setView({ z, x: (cw - w * z) / 2 - x * z, y: (ch - h * z) / 2 - y * z });
  };

  const addImage = async (file: File | undefined) => {
    if (!file) return;
    setStatus("Préparation de l’image…");
    try {
      const processed = await processImageFile(file, "cover");
      const r = svg.current?.getBoundingClientRect();
      const p = r ? point({ clientX: r.left + r.width / 2, clientY: r.top + r.height / 2 }) : { x: 0, y: 0 };
      const image: El = { id: uid(), kind: "image", x: p.x - 120, y: p.y - 80, w: 240, h: 160, color: "var(--ink)", src: processed.dataUrl, alt: file.name };
      history.commit([...elements, image]);
      setSelection([image.id]);
      setStatus(`Image ajoutée à la planche (${Math.ceil(processed.bytes / 1024)} Ko)`);
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Impossible de traiter cette image.");
    }
  };

  const reorder = (front: boolean) => {
    const selected = elements.filter((el) => selection.includes(el.id));
    const rest = elements.filter((el) => !selection.includes(el.id));
    const frames = [...(front ? rest : selected)].filter((el) => el.kind === "frame");
    const others = [...(front ? rest : selected)].filter((el) => el.kind !== "frame");
    const movingFrames = [...(front ? selected : rest)].filter((el) => el.kind === "frame");
    const movingOthers = [...(front ? selected : rest)].filter((el) => el.kind !== "frame");
    history.commit([...frames, ...movingFrames, ...others, ...movingOthers]);
    setStatus(front ? "Sélection au premier plan" : "Sélection à l’arrière-plan");
  };

  const alignSelection = (axis: "x" | "y") => {
    if (picked.length < 2) return;
    const bs = picked.map(bounds);
    const center = axis === "x"
      ? bs.reduce((sum, b) => sum + b.x + b.w / 2, 0) / bs.length
      : bs.reduce((sum, b) => sum + b.y + b.h / 2, 0) / bs.length;
    history.commit(elements.map((el) => {
      if (!selection.includes(el.id) || el.locked) return el;
      const b = bounds(el);
      return axis === "x" ? move(el, center - (b.x + b.w / 2), 0) : move(el, 0, center - (b.y + b.h / 2));
    }));
    setStatus("Sélection alignée");
  };

  const distribute = (axis: "x" | "y") => {
    if (picked.length < 3) return;
    const sorted = [...picked].sort((a, b) => axis === "x" ? bounds(a).x - bounds(b).x : bounds(a).y - bounds(b).y);
    const first = bounds(sorted[0]);
    const last = bounds(sorted[sorted.length - 1]);
    const start = axis === "x" ? first.x : first.y;
    const end = axis === "x" ? last.x + last.w : last.y + last.h;
    const step = (end - start) / (sorted.length - 1);
    history.commit(elements.map((el) => {
      const i = sorted.findIndex((item) => item.id === el.id);
      if (i <= 0 || i === sorted.length - 1 || el.locked) return el;
      const b = bounds(el);
      const next = start + step * i;
      return move(el, axis === "x" ? next - b.x : 0, axis === "y" ? next - b.y : 0);
    }));
    setStatus("Objets répartis");
  };

  const exportBoard = async (format: "svg" | "png") => {
    const source = svg.current;
    if (!source) return;
    const markup = new XMLSerializer().serializeToString(source);
    const blob = new Blob([markup], { type: "image/svg+xml;charset=utf-8" });
    if (format === "svg") {
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url; anchor.download = "planche-einnote.svg"; anchor.click(); URL.revokeObjectURL(url);
      setStatus("Planche exportée en SVG");
      return;
    }
    const url = URL.createObjectURL(blob);
    const image = new window.Image();
    image.onload = () => {
      const canvas = document.createElement("canvas");
      canvas.width = source.clientWidth * 2; canvas.height = source.clientHeight * 2;
      const context = canvas.getContext("2d");
      if (!context) { URL.revokeObjectURL(url); setStatus("Export PNG impossible"); return; }
      context.scale(2, 2); context.drawImage(image, 0, 0, source.clientWidth, source.clientHeight);
      canvas.toBlob((png) => {
        if (!png) return;
        const href = URL.createObjectURL(png);
        const anchor = document.createElement("a");
        anchor.href = href; anchor.download = "planche-einnote.png"; anchor.click(); URL.revokeObjectURL(href);
        setStatus("Planche exportée en PNG");
      });
      URL.revokeObjectURL(url);
    };
    image.onerror = () => { URL.revokeObjectURL(url); setStatus("Export PNG impossible"); };
    image.src = url;
  };

  const onKeyDown = (e: KeyboardEvent) => {
    const target = e.target;
    if (readOnly || (target instanceof HTMLElement && target.closest("textarea,input,select,[contenteditable='true']"))) return;
    if (isImeComposing(e)) return;
    const k = e.key.toLowerCase();
    if (!k.startsWith("arrow")) arrowMoveStarted.current = false;
    const mod = e.ctrlKey || e.metaKey;
    const byKey = TOOLS.find((t) => t[3] === k);
    let handled = true;
    if (mod && k === "z") (e.shiftKey ? history.redo : history.undo)();
    else if (mod && k === "y") history.redo();
    else if (mod && k === "d") duplicate();
    else if (mod) handled = false;
    else if (byKey?.[0] === "image") imageInput.current?.click();
    else if (byKey) setTool(byKey[0]);
    else if (k === "escape") { setPresenting(false); setTool("select"); setSelection([]); }
    else if (k === "+" || k === "=") setView((v) => ({ ...v, z: Math.min(3, v.z * 1.1) }));
    else if (k === "-") setView((v) => ({ ...v, z: Math.max(0.2, v.z / 1.1) }));
    else if (k === "0") setView((v) => ({ ...v, z: 1 }));
    else if (k === "delete" || k === "backspace") remove();
    else if (k === "enter" && single && !single.locked && hasText(single.kind)) setEditing(single.id);
    else if (k.startsWith("arrow") && picked.length) {
      const d = e.shiftKey ? 16 : 1;
      const next = elements.map((el) => selection.includes(el.id) ? move(el, k === "arrowleft" ? -d : k === "arrowright" ? d : 0, k === "arrowup" ? -d : k === "arrowdown" ? d : 0) : el);
      if (arrowMoveStarted.current) onChange(next);
      else {
        history.commit(next);
        arrowMoveStarted.current = true;
      }
    } else {
      arrowMoveStarted.current = false;
      handled = false;
    }
    if (handled) e.preventDefault();
  };
  const onKeyUp = (e: KeyboardEvent) => {
    if (e.key.startsWith("Arrow")) arrowMoveStarted.current = false;
  };

  const ordered = [...elements].sort((a, b) => Number(a.kind !== "frame") - Number(b.kind !== "frame"));
  const frames = ordered.filter((el) => el.kind === "frame");
  const activeFrame = frames[frameIndex] ?? frames[0];
  const drawn = presenting && activeFrame ? ordered.filter((el) => el.id === activeFrame.id || inside(el, bounds(activeFrame))) : ordered;
  const area = picked.length ? picked.map(bounds).reduce((a, b) => ({ x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), w: Math.max(a.x + a.w, b.x + b.w) - Math.min(a.x, b.x), h: Math.max(a.y + a.h, b.y + b.h) - Math.min(a.y, b.y) })) : null;

  useEffect(() => {
    if (!presenting || !activeFrame || !board.current) return;
    const frame = requestAnimationFrame(() => {
      const b = bounds(activeFrame);
      const { clientWidth, clientHeight } = board.current!;
      const z = Math.max(0.2, Math.min(2, (clientWidth - 64) / Math.max(b.w, 1), (clientHeight - 64) / Math.max(b.h, 1)));
      setView({ z, x: (clientWidth - b.w * z) / 2 - b.x * z, y: (clientHeight - b.h * z) / 2 - b.y * z });
    });
    return () => cancelAnimationFrame(frame);
  }, [presenting, activeFrame, frameIndex]);

  return (
    <div className="flex h-full min-h-0 flex-col bg-bg text-ink">
      <input ref={imageInput} type="file" accept="image/*" aria-label="Choisir une image" className="sr-only" onChange={(event) => { addImage(event.target.files?.[0]); event.currentTarget.value = ""; }} />
      <div role="toolbar" aria-label="Tableau blanc" hidden={readOnly} className="flex [&[hidden]]:hidden flex-wrap items-center gap-1 border-b border-line px-2 py-1">
        <button type="button" className={btn} onClick={history.undo} disabled={!history.canUndo} aria-label="Annuler"><Undo2 size={16} aria-hidden /></button>
        <button type="button" className={btn} onClick={history.redo} disabled={!history.canRedo} aria-label="Rétablir"><Redo2 size={16} aria-hidden /></button>
        <button type="button" className={btn} onClick={fit} aria-label="Ajuster à l’écran"><Maximize size={16} aria-hidden /></button>
        <span className="w-12 text-center text-[12.5px]">{Math.round(view.z * 100)} %</span>
        <button type="button" className={btn} aria-pressed={snap} onClick={() => setSnap(!snap)}>Aimant 16 px</button>
        <div role="group" aria-label="Fond de la planche" className="flex items-center gap-0.5">
          <button type="button" className={btn} aria-pressed={background === "points"} onClick={() => setBackground("points")}>Points</button>
          <button type="button" className={btn} aria-pressed={background === "grid"} onClick={() => setBackground("grid")}><Grid2X2 size={14} aria-hidden />Quadrillé</button>
          <button type="button" className={btn} aria-pressed={background === "plain"} onClick={() => setBackground("plain")}>Uni</button>
        </div>
        <button type="button" className={btn} aria-pressed={presenting} onClick={() => { if (!frames.length) { setStatus("Ajoutez un cadre pour présenter la planche"); return; } setPresenting((v) => !v); setFrameIndex(0); }}><Presentation size={14} aria-hidden />Présenter les cadres</button>
        {presenting && frames.length > 1 && <select aria-label="Cadre présenté" className="h-7 rounded-[6px] border border-line bg-bg px-1 text-[12px]" value={frameIndex} onChange={(e) => setFrameIndex(Number(e.target.value))}>{frames.map((frame, index) => <option key={frame.id} value={index}>{frame.text || `Cadre ${index + 1}`}</option>)}</select>}
        <button type="button" className={btn} onClick={() => void exportBoard("svg")} aria-label="Exporter en SVG"><Download size={14} aria-hidden />SVG</button>
        <button type="button" className={btn} onClick={() => void exportBoard("png")} aria-label="Exporter en PNG">PNG</button>
        <div role="group" aria-label="Vue du tableau blanc" className="ml-auto flex items-center gap-0.5">
          {viewOptions.map(([mode, label]) => <button key={mode} type="button" className={btn} aria-pressed={viewMode === mode} onClick={() => onViewModeChange?.(mode)}>{label}</button>)}
        </div>
        <button type="button" className={btn} aria-pressed={list} onClick={() => setList(!list)}><List size={16} aria-hidden />Objets</button>
      </div>
      {readOnly && (
        <div role="group" aria-label="Vue du tableau blanc" className="flex items-center justify-end gap-1 border-b border-line px-2 py-1">
          {viewOptions.map(([mode, label]) => <button key={mode} type="button" className={btn} aria-pressed={viewMode === mode} onClick={() => onViewModeChange?.(mode)}>{label}</button>)}
        </div>
      )}
      <div aria-label="Style de la sélection" role="group" hidden={readOnly} className="flex [&[hidden]]:hidden min-h-[38px] flex-wrap items-center gap-1 border-b border-line px-2 text-[12.5px]">
        {!picked.length && <span className="text-muted">Sélectionnez un objet pour changer son style.</span>}
        {picked.length > 0 && (
          <>
            <span className="text-muted">{single ? NAMES[single.kind] : `${picked.length} objets`}</span>
            {STROKES.map(([v, l]) => <button key={l} type="button" aria-label={`Trait ${l}`} aria-pressed={picked[0].color === v} onClick={() => patch({ color: v })} className="h-5 w-5 rounded-full border border-line-strong aria-pressed:ring-2 aria-pressed:ring-accent" style={{ background: v }} />)}
            <span className="mx-1 h-4 w-px bg-line" />
            {FILLS.map(([v, l]) => <button key={l} type="button" aria-label={l} aria-pressed={(picked[0].fill ?? "") === v} onClick={() => patch({ fill: v })} className="h-5 w-5 rounded-[4px] border border-line-strong aria-pressed:ring-2 aria-pressed:ring-accent" style={{ background: v || "var(--bg)" }} />)}
            {([[1, "Fin"], [2, "Moyen"], [4, "Épais"]] as const).map(([v, l]) => <button key={v} type="button" className={btn} aria-pressed={(picked[0].strokeWidth ?? 2) === v} onClick={() => patch({ strokeWidth: v })}>{l}</button>)}
            <button type="button" className={btn} aria-pressed={Boolean(picked[0].locked)} onClick={() => history.commit(elements.map((e) => (selection.includes(e.id) ? { ...e, locked: !picked[0].locked } : e)))}>{picked[0].locked ? <Lock size={14} aria-hidden /> : <Unlock size={14} aria-hidden />}Verrouiller</button>
            <button type="button" className={btn} onClick={duplicate} aria-label="Dupliquer"><Copy size={14} aria-hidden /></button>
            <button type="button" className={btn} onClick={() => reorder(true)} aria-label="Premier plan"><ArrowUpRight size={14} aria-hidden />Premier plan</button>
            <button type="button" className={btn} onClick={() => reorder(false)} aria-label="Arrière-plan"><ArrowDownToLine size={14} aria-hidden />Arrière-plan</button>
            <button type="button" className={btn} onClick={() => alignSelection("x")} disabled={picked.length < 2} aria-label="Aligner horizontalement"><AlignHorizontalJustifyCenter size={14} aria-hidden /></button>
            <button type="button" className={btn} onClick={() => alignSelection("y")} disabled={picked.length < 2} aria-label="Aligner verticalement"><AlignVerticalJustifyCenter size={14} aria-hidden /></button>
            <button type="button" className={btn} onClick={() => distribute("x")} disabled={picked.length < 3} aria-label="Répartir horizontalement">Répartir H</button>
            <button type="button" className={btn} onClick={() => distribute("y")} disabled={picked.length < 3} aria-label="Répartir verticalement">Répartir V</button>
            <button type="button" className={btn} onClick={() => onCreateQuestion?.(picked)} disabled={!onCreateQuestion} aria-label="Créer une question depuis la sélection"><MessageSquare size={14} aria-hidden />Question</button>
            <button type="button" className={btn} onClick={remove} aria-label="Supprimer"><Trash2 size={14} aria-hidden /></button>
          </>
        )}
      </div>
      {viewMode === "text" && textPane ? (
        <div className="min-h-0 flex-1 overflow-auto">{textPane}</div>
      ) : (
      <div className="relative flex min-h-0 flex-1">
        {viewMode === "split" && textPane && <aside aria-label="Texte de la note" className="w-[48%] min-w-[320px] max-w-[720px] shrink-0 overflow-auto border-r border-line p-4">{textPane}</aside>}
        <div role="toolbar" aria-orientation="vertical" aria-label="Outils de dessin" hidden={readOnly} className="flex [&[hidden]]:hidden w-11 shrink-0 flex-col items-center gap-0.5 overflow-y-auto border-r border-line py-1">
          {TOOLS.map(([id, Icon, label, key]) => (
            <button key={id} type="button" aria-label={label} aria-keyshortcuts={key.toUpperCase()} title={`${label} (${key.toUpperCase()})`} aria-pressed={tool === id} onClick={() => { if (id === "image") imageInput.current?.click(); else setTool(id); }} className="grid h-[34px] w-[34px] shrink-0 place-items-center rounded-[6px] hover:bg-surface-2 aria-pressed:bg-accent-soft"><Icon size={16} aria-hidden /></button>
          ))}
        </div>
        <div ref={board} tabIndex={0} role="group" aria-label={`Planche de la note — ${elements.length} objets`} onKeyDown={onKeyDown} onKeyUp={onKeyUp} onBlur={() => { arrowMoveStarted.current = false; }} className="relative min-w-0 flex-1 overflow-hidden outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent">
          <svg
            ref={svg} className="absolute inset-0 h-full w-full touch-none select-none"
            style={{ backgroundImage: background === "points" ? "radial-gradient(var(--canvas-dot) 1px, transparent 1.2px)" : background === "grid" ? "linear-gradient(var(--line) 1px, transparent 1px), linear-gradient(90deg, var(--line) 1px, transparent 1px)" : "none", backgroundSize: `${24 * view.z}px ${24 * view.z}px`, backgroundPosition: `${view.x}px ${view.y}px`, cursor: tool === "hand" ? "grab" : tool === "select" ? "default" : "crosshair" }}
            onPointerDown={down} onPointerMove={moveTo} onPointerUp={up} onPointerCancel={up}
            onDoubleClick={(e) => { const el = elements.find((x) => x.id === (e.target as Element).closest("[data-id]")?.getAttribute("data-id")); if (!readOnly && el && !el.locked && hasText(el.kind)) setEditing(el.id); }}
          >
            <defs><marker id="wb-arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0L10 5L0 10z" fill="context-stroke" /></marker></defs>
            <g transform={`translate(${view.x} ${view.y}) scale(${view.z})`}>
              {drawn.map((el) => (
                <Shape key={el.id} el={el} editing={editing === el.id}
                  onText={(text) => { setEditing(null); if (text !== null && text !== (el.text ?? "")) history.commit(elements.map((x) => (x.id === el.id ? { ...x, text } : x))); board.current?.focus(); }} />
              ))}
              {area && <rect x={area.x - 4} y={area.y - 4} width={area.w + 8} height={area.h + 8} fill="none" stroke="var(--accent)" strokeDasharray="4 3" pointerEvents="none" />}
              {area && single && !single.locked && !isLinear(single.kind) && single.kind !== "pen" && [0, 1, 2, 3].map((i) => (
                <rect key={i} data-handle={i} x={(i % 2 ? area.x + area.w + 4 : area.x - 4) - 5} y={(i < 2 ? area.y - 4 : area.y + area.h + 4) - 5} width={10} height={10} fill="var(--bg)" stroke="var(--accent)" />
              ))}
              {lasso && <rect x={lasso.x} y={lasso.y} width={lasso.w} height={lasso.h} fill="color-mix(in srgb, var(--accent) 10%, transparent)" stroke="var(--accent)" />}
            </g>
          </svg>
        </div>
        {list && !readOnly && (
          <aside aria-label="Objets" className="absolute inset-y-2 right-2 z-20 w-[min(280px,calc(100vw-80px))] overflow-auto rounded-xl border border-line bg-surface p-2 text-[13px] shadow-float lg:static lg:w-[240px] lg:shrink-0 lg:rounded-none lg:shadow-none">
            <h2 className="mb-1 text-[15px] font-semibold">Objets ({elements.length})</h2>
            <ul>
              {elements.map((el) => (
                <li key={el.id}>
                  <button type="button" aria-pressed={selection.includes(el.id)} onClick={(e) => setSelection(e.shiftKey ? [...new Set([...selection, el.id])] : [el.id])} className="flex h-[30px] w-full items-center gap-1.5 rounded-[6px] px-1.5 text-left hover:bg-surface-2 aria-pressed:bg-accent-soft">
                    <span className="truncate">{NAMES[el.kind]}{el.text ? ` : ${el.text}` : ""}</span>
                  </button>
                </li>
              ))}
            </ul>
            {single && (
              <label className="mt-2 block text-muted">Description pour lecteur d’écran
                <textarea value={single.alt ?? ""} onFocus={history.checkpoint} onChange={(e) => onChange(elements.map((x) => (x.id === single.id ? { ...x, alt: e.target.value } : x)))} className="mt-1 w-full rounded-[6px] border border-line bg-bg p-2 text-ink" />
              </label>
            )}
          </aside>
        )}
      </div>
      )}
      <p role="status" aria-live="polite" className="sr-only">{status}</p>
    </div>
  );
}
