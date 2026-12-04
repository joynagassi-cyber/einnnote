import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from "react";
import {
  ArrowRight,
  Diamond,
  Download,
  MousePointer,
  PenTool,
  Redo2,
  RotateCcw,
  Square,
  Trash2,
  Type,
  Undo2,
} from "lucide-react";
import { cn } from "@/lib/utils";
import type { WhiteboardElement } from "@/types";

type Tool = "select" | "rect" | "diamond" | "text" | "pen" | "arrow";

const WB_COLORS = [
  { id: "ink", value: "var(--ink)", label: "Encre" },
  { id: "accent", value: "var(--accent)", label: "Accent" },
  { id: "blue", value: "#2f80ed", label: "Bleu" },
  { id: "amber", value: "#d99600", label: "Ambre" },
  { id: "violet", value: "#8b5cf6", label: "Violet" },
];

const TOOLS: { id: Tool; label: string; icon: typeof MousePointer }[] = [
  { id: "select", label: "Sélection", icon: MousePointer },
  { id: "rect", label: "Rectangle", icon: Square },
  { id: "diamond", label: "Losange", icon: Diamond },
  { id: "text", label: "Texte", icon: Type },
  { id: "pen", label: "Crayon", icon: PenTool },
  { id: "arrow", label: "Flèche", icon: ArrowRight },
];

function uid() {
  return `wb-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

function pointsToPath(points: [number, number][]) {
  if (points.length === 0) return "";
  return points
    .map(([x, y], index) => `${index === 0 ? "M" : "L"} ${x.toFixed(1)} ${y.toFixed(1)}`)
    .join(" ");
}

export function WhiteboardCanvas({
  elements,
  onChange,
  readOnly = false,
}: {
  elements: WhiteboardElement[];
  onChange: (next: WhiteboardElement[]) => void;
  readOnly?: boolean;
}) {
  const svgRef = useRef<SVGSVGElement>(null);
  const [tool, setTool] = useState<Tool>("rect");
  const [color, setColor] = useState(WB_COLORS[0].value);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState("");
  const [past, setPast] = useState<WhiteboardElement[][]>([]);
  const [future, setFuture] = useState<WhiteboardElement[][]>([]);
  const [draftEl, setDraftEl] = useState<WhiteboardElement | null>(null);

  const dragRef = useRef<{
    mode: "draw" | "move";
    startX: number;
    startY: number;
    originX: number;
    originY: number;
    originX2?: number;
    originY2?: number;
    originPoints?: [number, number][];
    elId?: string;
  } | null>(null);

  const commit = useCallback(
    (next: WhiteboardElement[]) => {
      setPast((prev) => [...prev.slice(-30), elements]);
      setFuture([]);
      onChange(next);
    },
    [elements, onChange],
  );

  const undo = useCallback(() => {
    if (past.length === 0) return;
    const prev = past[past.length - 1];
    setPast((p) => p.slice(0, -1));
    setFuture((f) => [elements, ...f]);
    onChange(prev);
  }, [elements, onChange, past]);

  const redo = useCallback(() => {
    if (future.length === 0) return;
    const next = future[0];
    setFuture((f) => f.slice(1));
    setPast((p) => [...p, elements]);
    onChange(next);
  }, [elements, future, onChange]);

  const deleteSelected = useCallback(() => {
    if (!selectedId || readOnly) return;
    commit(elements.filter((el) => el.id !== selectedId));
    setSelectedId(null);
  }, [commit, elements, readOnly, selectedId]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (readOnly || editingId) return;
      if ((event.key === "Delete" || event.key === "Backspace") && selectedId) {
        const activeTag = (document.activeElement as HTMLElement | null)?.tagName;
        if (activeTag === "INPUT" || activeTag === "TEXTAREA") return;
        event.preventDefault();
        deleteSelected();
      } else if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "z") {
        if (event.shiftKey) {
          redo();
        } else {
          undo();
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [deleteSelected, editingId, readOnly, redo, selectedId, undo]);

  const getCoords = (event: ReactPointerEvent<SVGSVGElement>): [number, number] => {
    const rect = svgRef.current?.getBoundingClientRect();
    if (!rect) return [0, 0];
    return [
      Math.round(event.clientX - rect.left),
      Math.round(event.clientY - rect.top),
    ];
  };

  const beginEdit = (el: WhiteboardElement) => {
    if (readOnly) return;
    if (el.kind === "pen" || el.kind === "arrow") return;
    setEditingId(el.id);
    setEditDraft(el.text ?? "");
  };

  const commitEdit = () => {
    if (!editingId) return;
    commit(
      elements.map((el) =>
        el.id === editingId ? { ...el, text: editDraft.trim() || undefined } : el,
      ),
    );
    setEditingId(null);
  };

  const onPointerDown = (event: ReactPointerEvent<SVGSVGElement>) => {
    if (readOnly) return;
    const [x, y] = getCoords(event);

    if (tool === "select") {
      const hitTarget = (event.target as Element).closest("[data-wb-id]");
      const hitId = hitTarget?.getAttribute("data-wb-id") ?? null;
      setSelectedId(hitId);
      if (hitId) {
        const el = elements.find((item) => item.id === hitId);
        if (el) {
          svgRef.current?.setPointerCapture(event.pointerId);
          dragRef.current = {
            mode: "move",
            startX: x,
            startY: y,
            originX: el.x,
            originY: el.y,
            originX2: el.x2,
            originY2: el.y2,
            originPoints: el.points ? [...el.points] : undefined,
            elId: el.id,
          };
        }
      }
      return;
    }

    if (tool === "text") {
      const created: WhiteboardElement = {
        id: uid(),
        kind: "text",
        x,
        y,
        w: 160,
        h: 36,
        text: "Texte",
        color,
      };
      commit([...elements, created]);
      setSelectedId(created.id);
      setEditingId(created.id);
      setEditDraft("Texte");
      return;
    }

    svgRef.current?.setPointerCapture(event.pointerId);
    dragRef.current = {
      mode: "draw",
      startX: x,
      startY: y,
      originX: x,
      originY: y,
    };

    if (tool === "pen") {
      setDraftEl({
        id: uid(),
        kind: "pen",
        x,
        y,
        points: [[x, y]],
        color,
      });
    } else if (tool === "arrow") {
      setDraftEl({
        id: uid(),
        kind: "arrow",
        x,
        y,
        x2: x,
        y2: y,
        color,
      });
    } else {
      setDraftEl({
        id: uid(),
        kind: tool,
        x,
        y,
        w: 2,
        h: 2,
        color,
      });
    }
  };

  const onPointerMove = (event: ReactPointerEvent<SVGSVGElement>) => {
    const drag = dragRef.current;
    if (!drag) return;
    const [x, y] = getCoords(event);

    if (drag.mode === "move" && drag.elId) {
      const dx = x - drag.startX;
      const dy = y - drag.startY;
      onChange(
        elements.map((el) => {
          if (el.id !== drag.elId) return el;
          if (el.kind === "pen" && drag.originPoints) {
            return {
              ...el,
              x: drag.originX + dx,
              y: drag.originY + dy,
              points: drag.originPoints.map(([px, py]) => [px + dx, py + dy]),
            };
          }
          if (el.kind === "arrow") {
            return {
              ...el,
              x: drag.originX + dx,
              y: drag.originY + dy,
              x2: (drag.originX2 ?? drag.originX) + dx,
              y2: (drag.originY2 ?? drag.originY) + dy,
            };
          }
          return {
            ...el,
            x: drag.originX + dx,
            y: drag.originY + dy,
          };
        }),
      );
      return;
    }

    setDraftEl((prev) => {
      if (!prev) return null;
      if (prev.kind === "pen") {
        return { ...prev, points: [...(prev.points ?? []), [x, y]] };
      }
      if (prev.kind === "arrow") {
        return { ...prev, x2: x, y2: y };
      }
      const nx = Math.min(drag.startX, x);
      const ny = Math.min(drag.startY, y);
      const nw = Math.max(20, Math.abs(x - drag.startX));
      const nh = Math.max(20, Math.abs(y - drag.startY));
      return { ...prev, x: nx, y: ny, w: nw, h: nh };
    });
  };

  const onPointerUp = () => {
    const drag = dragRef.current;
    dragRef.current = null;
    if (!drag) return;
    if (drag.mode === "draw" && draftEl) {
      const normalized =
        (draftEl.kind === "rect" || draftEl.kind === "diamond") &&
        (draftEl.w ?? 0) < 24 &&
        (draftEl.h ?? 0) < 24
          ? { ...draftEl, w: 140, h: 72 }
          : draftEl;
      commit([...elements, normalized]);
      setSelectedId(normalized.id);
      setDraftEl(null);
    }
  };

  const exportSvg = () => {
    if (!svgRef.current) return;
    const serializer = new XMLSerializer();
    const raw = serializer.serializeToString(svgRef.current);
    const blob = new Blob([raw], { type: "image/svg+xml;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "tableau-blanc.svg";
    link.click();
    URL.revokeObjectURL(url);
  };

  const rendered = draftEl ? [...elements, draftEl] : elements;
  const editingEl = editingId ? elements.find((el) => el.id === editingId) : null;

  return (
    <section aria-label="Planche de la note" className="mx-auto max-w-[1040px] px-3 pb-10 pt-2">
      {/* Barre d’outils du tableau blanc (.wbx) */}
      {!readOnly && (
        <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2 rounded-card border border-line bg-surface px-2.5 py-1.5">
          <div className="flex flex-wrap items-center gap-1" role="toolbar" aria-label="Outils de dessin">
            {TOOLS.map((t) => {
              const Icon = t.icon;
              const active = tool === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setTool(t.id)}
                  aria-pressed={active}
                  title={t.label}
                  className={cn(
                    "flex h-8 items-center gap-1.5 rounded-rect px-2.5 text-[12.5px] font-medium transition-colors",
                    active
                      ? "bg-accent-soft text-accent-ink"
                      : "text-muted hover:bg-surface-2 hover:text-ink",
                  )}
                >
                  <Icon size={14} aria-hidden />
                  <span className="hidden sm:inline">{t.label}</span>
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-2">
            <div className="flex items-center gap-1" role="group" aria-label="Couleur du trait">
              {WB_COLORS.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setColor(c.value)}
                  aria-label={`Couleur ${c.label}`}
                  aria-pressed={color === c.value}
                  className={cn(
                    "h-5 w-5 rounded-full border transition-transform",
                    color === c.value
                      ? "scale-110 border-ink ring-2 ring-accent/40"
                      : "border-line-strong hover:scale-105",
                  )}
                  style={{ background: c.value }}
                />
              ))}
            </div>

            <span className="h-4 w-px bg-line" aria-hidden />

            <button
              type="button"
              onClick={undo}
              disabled={past.length === 0}
              aria-label="Annuler"
              title="Annuler (Ctrl Z)"
              className="icon-btn h-8 w-8 disabled:opacity-35"
            >
              <Undo2 size={14} aria-hidden />
            </button>
            <button
              type="button"
              onClick={redo}
              disabled={future.length === 0}
              aria-label="Rétablir"
              title="Rétablir (Ctrl Maj Z)"
              className="icon-btn h-8 w-8 disabled:opacity-35"
            >
              <Redo2 size={14} aria-hidden />
            </button>
            {selectedId && (
              <button
                type="button"
                onClick={deleteSelected}
                aria-label="Supprimer l’élément sélectionné"
                title="Supprimer (Suppr)"
                className="icon-btn h-8 w-8 text-danger"
              >
                <Trash2 size={14} aria-hidden />
              </button>
            )}
            {elements.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  commit([]);
                  setSelectedId(null);
                }}
                aria-label="Effacer le tableau blanc"
                title="Tout effacer"
                className="icon-btn h-8 w-8"
              >
                <RotateCcw size={14} aria-hidden />
              </button>
            )}
            <button
              type="button"
              onClick={exportSvg}
              aria-label="Exporter en SVG"
              title="Exporter en SVG"
              className="icon-btn h-8 w-8"
            >
              <Download size={14} aria-hidden />
            </button>
          </div>
        </div>
      )}

      {/* Planche à dessin SVG */}
      <div className="wbx-stage h-[340px] w-full sm:h-[440px] lg:h-[520px]">
        <svg
          ref={svgRef}
          className={cn(
            "h-full w-full select-none",
            tool === "select" ? "cursor-default" : "cursor-crosshair",
          )}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
        >
          <defs>
            <marker
              id="wb-arrowhead"
              markerWidth="10"
              markerHeight="8"
              refX="8"
              refY="4"
              orient="auto"
            >
              <polygon points="0 0, 10 4, 0 8" fill="currentColor" />
            </marker>
          </defs>

          {rendered.map((el) => {
            const selected = el.id === selectedId;
            if (el.kind === "rect") {
              const w = el.w ?? 120;
              const h = el.h ?? 70;
              return (
                <g
                  key={el.id}
                  data-wb-id={el.id}
                  onDoubleClick={() => beginEdit(el)}
                >
                  <rect
                    x={el.x}
                    y={el.y}
                    width={w}
                    height={h}
                    rx={8}
                    fill="var(--surface)"
                    fillOpacity={0.9}
                    stroke={el.color}
                    strokeWidth={selected ? 2.5 : 1.75}
                    strokeDasharray={selected ? "5 3" : undefined}
                  />
                  {el.text && (
                    <text
                      x={el.x + w / 2}
                      y={el.y + h / 2}
                      textAnchor="middle"
                      dominantBaseline="central"
                      fill="var(--ink)"
                      fontSize="14"
                      fontWeight="500"
                    >
                      {el.text}
                    </text>
                  )}
                </g>
              );
            }
            if (el.kind === "diamond") {
              const w = el.w ?? 120;
              const h = el.h ?? 80;
              const cx = el.x + w / 2;
              const cy = el.y + h / 2;
              const pts = `${cx},${el.y} ${el.x + w},${cy} ${cx},${el.y + h} ${el.x},${cy}`;
              return (
                <g
                  key={el.id}
                  data-wb-id={el.id}
                  onDoubleClick={() => beginEdit(el)}
                >
                  <polygon
                    points={pts}
                    fill="var(--surface)"
                    fillOpacity={0.9}
                    stroke={el.color}
                    strokeWidth={selected ? 2.5 : 1.75}
                    strokeDasharray={selected ? "5 3" : undefined}
                  />
                  {el.text && (
                    <text
                      x={cx}
                      y={cy}
                      textAnchor="middle"
                      dominantBaseline="central"
                      fill="var(--ink)"
                      fontSize="13.5"
                      fontWeight="500"
                    >
                      {el.text}
                    </text>
                  )}
                </g>
              );
            }
            if (el.kind === "text") {
              return (
                <g
                  key={el.id}
                  data-wb-id={el.id}
                  onDoubleClick={() => beginEdit(el)}
                >
                  <rect
                    x={el.x - 4}
                    y={el.y - 4}
                    width={el.w ?? 150}
                    height={el.h ?? 34}
                    rx={6}
                    fill="transparent"
                    stroke={selected ? "var(--accent)" : "transparent"}
                    strokeDasharray="4 3"
                  />
                  <text
                    x={el.x + 4}
                    y={el.y + 18}
                    fill={el.color}
                    fontSize="15"
                    fontWeight="500"
                  >
                    {el.text || "Texte"}
                  </text>
                </g>
              );
            }
            if (el.kind === "pen" && el.points) {
              return (
                <path
                  key={el.id}
                  data-wb-id={el.id}
                  d={pointsToPath(el.points)}
                  fill="none"
                  stroke={el.color}
                  strokeWidth={selected ? 3.5 : 2.25}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              );
            }
            if (el.kind === "arrow") {
              return (
                <line
                  key={el.id}
                  data-wb-id={el.id}
                  x1={el.x}
                  y1={el.y}
                  x2={el.x2 ?? el.x}
                  y2={el.y2 ?? el.y}
                  stroke={el.color}
                  color={el.color}
                  strokeWidth={selected ? 3 : 2}
                  markerEnd="url(#wb-arrowhead)"
                />
              );
            }
            return null;
          })}
        </svg>

        {elements.length === 0 && !draftEl && (
          <div className="pointer-events-none absolute inset-0 grid place-items-center text-center">
            <p className="rounded-rect bg-bg/90 px-3 py-1.5 text-[13px] text-muted">
              Dessinez une forme, une flèche ou tracez librement. Double-cliquez pour nommer un bloc.
            </p>
          </div>
        )}

        {editingEl && (
          <div
            className="absolute z-10 rounded-rect border border-accent bg-bg p-1 shadow-sm"
            style={{ left: Math.max(8, editingEl.x), top: Math.max(8, editingEl.y) }}
          >
            <input
              autoFocus
              value={editDraft}
              onChange={(e) => setEditDraft(e.target.value)}
              onBlur={commitEdit}
              onKeyDown={(e) => {
                if (e.key === "Enter") commitEdit();
                if (e.key === "Escape") setEditingId(null);
              }}
              aria-label="Texte du bloc"
              className="h-7 w-40 bg-transparent px-1.5 text-[13px] text-ink outline-none"
            />
          </div>
        )}
      </div>
    </section>
  );
}
