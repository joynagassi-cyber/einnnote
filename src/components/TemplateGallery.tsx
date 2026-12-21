import { useMemo } from "react";
import {
  ArrowRight,
  Check,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { layoutMindmap, LAYOUT_LABELS } from "@/lib/mindmap/layout";
import type { MindmapTemplate } from "@/lib/templates/mindmaps";
import type { NoteTemplate, ZettelTemplate } from "@/lib/templates/notes";
import type { VaultTemplate } from "@/lib/templates/graphs";
import { vaultSignature } from "@/lib/templates/graphs";
import { templateSignature } from "@/lib/templates/apply";
import { graphStyleById } from "@/lib/graph/styles";
import { CARD_H, CARD_W, layoutZettelGraph, zettelGraph } from "@/lib/graph/zettel";
import type { ZettelCard } from "@/types";

/**
 * Galerie de modèles — commune aux quatre méthodes.
 *
 * Deux principes :
 * 1. **L’aperçu est calculé, pas dessiné.** La vignette d’une carte mentale est
 *    la projection SVG du vrai moteur de disposition : ce qu’on voit est ce
 *    qu’on obtient, au nœud près.
 * 2. **Un modèle annonce son usage**, pas sa beauté : « à quoi ça sert », pour
 *    qui, et d’où vient la méthode.
 */

export interface TemplateCardProps {
  name: string;
  intent: string;
  audience: string;
  meta: string;
  preview: React.ReactNode;
  selected?: boolean;
  onPick: () => void;
  actionLabel?: string;
}

function TemplateCard({
  name,
  intent,
  audience,
  meta,
  preview,
  selected,
  onPick,
  actionLabel,
}: TemplateCardProps) {
  return (
    <button
      type="button"
      onClick={onPick}
      aria-pressed={selected}
      className={cn(
        "notion-gal-card group h-full w-full",
        selected && "border-accent ring-1 ring-accent",
      )}
    >
      <span className="notion-gal-thumb flex w-full items-center justify-center">
        {preview}
      </span>
      <span className="notion-gal-body">
        <span className="flex items-start gap-2">
          <span className="min-w-0 flex-1 font-serif text-[15px] font-semibold leading-tight text-ink">
            {name}
          </span>
          {selected && <Check size={15} className="mt-0.5 shrink-0 text-accent" />}
        </span>
        <span className="line-clamp-2 text-[12.5px] leading-[17px] text-muted">
          {intent}
        </span>
        <span className="mt-auto flex flex-wrap items-center gap-1.5 pt-1.5 text-[11px]">
          <span className="notion-tag" data-tone="accent">
            {audience}
          </span>
          <span className="text-muted">{meta}</span>
        </span>
        {actionLabel && (
          <span className="mt-1 flex items-center gap-1 text-[12px] font-semibold text-accent">
            {actionLabel}
            <ArrowRight size={13} aria-hidden />
          </span>
        )}
      </span>
    </button>
  );
}

/* ------------------------------------------------------------------ */
/* Aperçus                                                             */
/* ------------------------------------------------------------------ */

/**
 * Vignette d’un vault : la **vraie** disposition du graphe, réduite.
 * Les cartes du modèle deviennent des fiches jetables, on appelle le même
 * moteur que la page Graphe, puis on dessine les liens et les cartes à
 * l’échelle du cadre. Aucune maquette à maintenir en parallèle du moteur.
 */
export function VaultPreview({ template }: { template: VaultTemplate }) {
  const { positions, links, width, height } = useMemo(() => {
    const style = graphStyleById(template.style);
    const cards: ZettelCard[] = template.cards.map((card, index) => ({
      id: `preview-${template.id}-${index}`,
      code: card.code,
      vaultId: "preview",
      title: card.title,
      body: card.body,
      source: card.source,
      refs: [...card.refs],
      createdAt: "",
      updatedAt: "",
    }));
    const graph = zettelGraph(cards);
    const layout = layoutZettelGraph(graph, style.layout);
    return {
      positions: layout.positions,
      links: [...graph.treeLinks, ...graph.echoes.map((link) => ({ ...link, echo: true }))],
      width: layout.width,
      height: layout.height,
    };
  }, [template]);

  const byCode = useMemo(
    () => new Map(positions.map((position) => [position.code, position])),
    [positions],
  );

  return (
    <svg
      viewBox={`-20 -20 ${Math.max(width, 100) + 40} ${Math.max(height, 100) + 40}`}
      role="img"
      aria-label={`Aperçu : ${template.name}, ${template.cards.length} fiches`}
      className="h-full w-full"
      preserveAspectRatio="xMidYMid meet"
    >
      {links.map((link, index) => {
        const from = byCode.get(link.source);
        const to = byCode.get(link.target);
        if (!from || !to) return null;
        const echo = "echo" in link && link.echo;
        return (
          <line
            key={`${link.source}-${link.target}-${index}`}
            x1={from.x + CARD_W / 2}
            y1={from.y + CARD_H / 2}
            x2={to.x + CARD_W / 2}
            y2={to.y + CARD_H / 2}
            stroke={echo ? "var(--line-strong)" : "var(--accent)"}
            strokeWidth={echo ? 2 : 4}
            strokeLinecap="round"
            opacity={echo ? 0.55 : 0.85}
          />
        );
      })}
      {positions.map((position) => (
        <rect
          key={position.code}
          x={position.x}
          y={position.y}
          width={CARD_W}
          height={CARD_H}
          rx={12}
          fill={position.root ? "var(--accent-soft)" : "var(--surface)"}
          stroke={position.root ? "var(--accent)" : "var(--line-strong)"}
          strokeWidth={position.root ? 4 : 3}
        />
      ))}
    </svg>
  );
}

/** Vignette d’une carte mentale : la vraie disposition, réduite. */
export function MindmapPreview({ template }: { template: MindmapTemplate }) {
  const { nodes, edges } = useMemo(
    () => layoutMindmap(template.spec, template.layout),
    [template],
  );

  const box = useMemo(() => {
    const width = Math.max(...nodes.map((node) => node.x)) + 170;
    const height = Math.max(...nodes.map((node) => node.y)) + 110;
    return { width, height };
  }, [nodes]);

  const byId = useMemo(
    () => new Map(nodes.map((node) => [node.id, node])),
    [nodes],
  );

  return (
    <svg
      viewBox={`0 0 ${box.width} ${box.height}`}
      role="img"
      aria-label={`Aperçu : ${template.name}, disposition ${LAYOUT_LABELS[template.layout]}`}
      className="h-full w-full"
      preserveAspectRatio="xMidYMid meet"
    >
      {edges.map((edge) => {
        const from = byId.get(edge.source);
        const to = byId.get(edge.target);
        if (!from || !to) return null;
        return (
          <line
            key={edge.id}
            x1={from.x + 60}
            y1={from.y + 48}
            x2={to.x + 60}
            y2={to.y + 48}
            stroke="var(--line-strong)"
            strokeWidth={3}
            strokeLinecap="round"
          />
        );
      })}
      {nodes.map((node) => {
        const isRoot = node.depth === 0;
        const fill = isRoot ? "var(--accent)" : "var(--surface)";
        const stroke = isRoot ? "var(--accent)" : "var(--line-strong)";
        const cx = node.x + 60;
        const cy = node.y + 48;
        if (node.shape === "circle") {
          return (
            <circle
              key={node.id}
              cx={cx}
              cy={cy}
              r={isRoot ? 26 : 18}
              fill={fill}
              stroke={stroke}
              strokeWidth={2.5}
            />
          );
        }
        if (node.shape === "diamond") {
          return (
            <polygon
              key={node.id}
              points={`${cx},${cy - 22} ${cx + 30},${cy} ${cx},${cy + 22} ${cx - 30},${cy}`}
              fill={fill}
              stroke={stroke}
              strokeWidth={2.5}
            />
          );
        }
        const w = node.shape === "square" ? 46 : 62;
        const h = node.shape === "square" ? 46 : 30;
        return (
          <rect
            key={node.id}
            x={cx - w / 2}
            y={cy - h / 2}
            width={w}
            height={h}
            rx={8}
            fill={fill}
            stroke={stroke}
            strokeWidth={2.5}
          />
        );
      })}
    </svg>
  );
}

/** Vignette d’une note : la silhouette réelle des blocs du modèle. */
function NotePreview({ template }: { template: NoteTemplate }) {
  const rows = template.blocks.slice(0, 9);
  return (
    <span className="note-template-preview" aria-hidden="true">
      {rows.map((block, index) => {
        if (block.kind === "h1") {
          return (
            <span key={index} className="note-template-preview__heading" data-level="1">
              <span />
            </span>
          );
        }
        if (block.kind === "h2") {
          return (
            <span key={index} className="note-template-preview__heading" data-level="2">
              <span />
            </span>
          );
        }
        if (block.kind === "quote") {
          return (
            <span key={index} className="note-template-preview__quote">
              <span />
            </span>
          );
        }
        return (
          <span
            key={index}
            className={cn(
              "note-template-preview__line",
              block.bullet && "note-template-preview__line--bullet",
              block.marked && "note-template-preview__line--marked",
            )}
            style={{
              width: `${72 - (index % 3) * 12}%`,
              marginInlineStart: block.bullet ? `${Math.min(block.indent ?? 0, 2) * 5 + 7}px` : 0,
            }}
          />
        );
      })}
    </span>
  );
}

/* ------------------------------------------------------------------ */
/* Galeries                                                            */
/* ------------------------------------------------------------------ */

export function MindmapTemplateGallery({
  templates,
  selectedId,
  onPick,
}: {
  templates: MindmapTemplate[];
  selectedId?: string | null;
  onPick: (template: MindmapTemplate) => void;
}) {
  return (
    <ul className="notion-gal">
      {templates.map((template) => (
        <li key={template.id}>
          <TemplateCard
            name={template.name}
            intent={template.intent}
            audience={template.audience}
            meta={`${LAYOUT_LABELS[template.layout]} · ${template.discipline}`}
            preview={<MindmapPreview template={template} />}
            selected={selectedId === template.id}
            onPick={() => onPick(template)}
          />
        </li>
      ))}
    </ul>
  );
}

export function NoteTemplateGallery({
  templates,
  onPick,
}: {
  templates: NoteTemplate[];
  onPick: (template: NoteTemplate) => void;
}) {
  return (
    <ul className="notion-gal">
      {templates.map((template) => (
        <li key={template.id}>
          <TemplateCard
            name={template.name}
            intent={template.intent}
            audience={template.audience}
            meta={templateSignature(template)}
            preview={<NotePreview template={template} />}
            onPick={() => onPick(template)}
            actionLabel="Utiliser"
          />
        </li>
      ))}
    </ul>
  );
}

export function ZettelTemplateGallery({
  templates,
  onPick,
}: {
  templates: ZettelTemplate[];
  onPick: (template: ZettelTemplate) => void;
}) {
  return (
    <ul className="notion-gal">
      {templates.map((template) => (
        <li key={template.id}>
          <TemplateCard
            name={template.name}
            intent={template.intent}
            audience={template.audience}
            meta={template.discipline}
            preview={
              <span className="flex w-full flex-col gap-1.5 text-left" aria-hidden="true">
                <span className="notion-tag w-fit" data-tone="muted">
                  Fiche · {template.discipline}
                </span>
                <span className="line-clamp-2 font-serif text-[13px] text-ink">
                  {template.title}
                </span>
              </span>
            }
            onPick={() => onPick(template)}
            actionLabel="Utiliser"
          />
        </li>
      ))}
    </ul>
  );
}

export function VaultTemplateGallery({
  templates,
  selectedId,
  onPick,
}: {
  templates: VaultTemplate[];
  selectedId?: string | null;
  onPick: (template: VaultTemplate) => void;
}) {
  return (
    <ul className="notion-gal">
      {templates.map((template) => (
        <li key={template.id}>
          <TemplateCard
            name={template.name}
            intent={template.intent}
            audience={template.audience}
            meta={`${vaultSignature(template)} · ${template.discipline}`}
            preview={<VaultPreview template={template} />}
            selected={selectedId === template.id}
            onPick={() => onPick(template)}
            actionLabel="Créer le vault"
          />
        </li>
      ))}
    </ul>
  );
}
