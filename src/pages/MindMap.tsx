import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import {
  ReactFlow,
  Background,
  BackgroundVariant,
  Controls,
  Handle,
  MiniMap,
  Position,
  useEdgesState,
  useNodesState,
  type Edge,
  type Node,
  type NodeProps,
  type ReactFlowInstance,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import {
  Eraser,
  Circle,
  Diamond,
  Hexagon,
  ListTree,
  Palette,
  Plus,
  RectangleHorizontal,
  Sparkles,
  Square,
  Trash2,
} from "lucide-react";
import { AppBar, EmptyState, Screen, Sheet } from "@/components/Layout";
import { TopBar } from "@/components/TopBar";
import { MindmapTemplateGallery } from "@/components/TemplateGallery";
import { useIsDesktop } from "@/lib/useMediaQuery";
import { useContentStore } from "@/stores/useContentStore";
import { useAppStore } from "@/stores/useAppStore";
import { canvasGap, canvasSize, canvasVariant } from "@/lib/graph/background";
import { useToast } from "@/stores/useToast";
import { cn } from "@/lib/utils";
import type {
  EdgePaint,
  EdgeStyle,
  MindEdge,
  MindMap as MindMapType,
  MindNode,
} from "@/types";
import type { MindDirection } from "@/stores/useContentStore";
import {
  ARROWS,
  EDGE_WIDTHS,
  PAINT_COLORS,
  TEXTURES,
  edgeLook,
  nodeLook,
  textureBackground,
  type ArrowKind,
} from "@/lib/graph/paint";
import { MINDMAP_TEMPLATES, type MindmapTemplate } from "@/lib/templates/mindmaps";
import { mindmapFromTemplate } from "@/lib/templates/apply";
import { GraphStyleGallery } from "@/components/GraphStyleGallery";
import {
  graphStyleById,
  type GraphEdgeKind,
  type GraphStyle,
} from "@/lib/graph/styles";
import { relayoutMindmap } from "@/lib/graph/mindmapStyle";
import { GRAPH_EDGE_TYPES } from "@/lib/graph/edgeTypes";
import { MapDock } from "@/components/canvas/MapDock";
import { EinnoteNode } from "@/components/canvas/mindFlow";
import { toFlow, type FlowNode, type FlowNodeData } from "@/components/canvas/flowData";

export default function MindMap() {
  const { id = "" } = useParams();
  const navigate = useNavigate();
  const map = useContentStore((s) => s.mindmaps.find((m) => m.id === id));
  const graphStyle = graphStyleById(map?.styleId);
  /* **Un seul fond.** La page ne peint rien ; c’est le canevas qui dessine sa
     grille, donc elle suit le déplacement et le zoom. Deux couches de
     pointillés, c’était deux grilles qui glissaient à des vitesses
     différentes : le fond « double » qu’on voyait en bougeant. */
  const canvasPref = useAppStore((s) => s.settings.canvas);
  const background = canvasVariant(canvasPref);
  const updateMindMap = useContentStore((s) => s.updateMindMap);
  const addMindNode = useContentStore((s) => s.addMindNode);
  const addMindNodeAt = useContentStore((s) => s.addMindNodeAt);
  const updateMindNode = useContentStore((s) => s.updateMindNode);
  const updateMindEdge = useContentStore((s) => s.updateMindEdge);
  const removeMindNode = useContentStore((s) => s.removeMindNode);
  const setEdgeStyle = useContentStore((s) => s.setEdgeStyle);
  const toast = useToast((s) => s.show);

  const [selectedId, setSelectedId] = useState<string | null>(null);
  /* Sélection multiple : le canevas doit permettre de ranger un groupe
     (aligner, répartir, supprimer) sans déplacer les nœuds un par un. */
  const [selection, setSelection] = useState<string[]>([]);
  const [snap, setSnap] = useState(true);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftText, setDraftText] = useState("");
  const [templatesOpen, setTemplatesOpen] = useState(false);
  const [pickedTemplate, setPickedTemplate] = useState<string | null>(null);
  const [styleOpen, setStyleOpen] = useState(false);
  /* Réorganiser = accepter que le style recalcule les positions. Sans cette
     case, un nœud déplacé à la main le reste : la présentation seule change. */
  const [keepPositions, setKeepPositions] = useState(false);
  const [defaultShape, setDefaultShape] = useState<MindNode["shape"]>("rect");
  const [selectedEdgeId, setSelectedEdgeId] = useState<string | null>(null);
  /* La barre flottante se replie : dépliée elle porte tous les outils, repliée
     elle ne laisse qu’une poignée. Sur un canevas, la place est au dessin. */
  /* Replié au départ : sur un canevas, le premier regard doit aller au dessin. */
  const [dockOpen, setDockOpen] = useState(false);
  const [planSheetOpen, setPlanSheetOpen] = useState(false);
  const [flow, setFlow] = useState<ReactFlowInstance<FlowNode, Edge> | null>(null);
  const mapRef = useRef<HTMLDivElement>(null);

  const openEditor = useCallback((nodeId: string) => {
    const node = useContentStore
      .getState()
      .mindmaps.find((m) => m.id === id)
      ?.nodes.find((n) => n.id === nodeId);
    setEditingId(nodeId);
    setDraftText(node?.text ?? "");
  }, [id]);

  /**
   * Le geste qui relie : la poignée `+` d’une forme pose une branche du côté
   * touché et ouvre son texte. Rien d’autre ne crée de lien.
   */
  const addChild = useCallback(
    (parentId: string, direction: MindDirection, shape?: MindNode["shape"]) => {
      const createdId = addMindNode(id, parentId, shape ?? defaultShape, direction);
      if (!createdId) return;
      setSelectedId(createdId);
      setEditingId(createdId);
      setDraftText("Nouvelle idée");
    },
    [addMindNode, id, defaultShape],
  );

  /**
   * Le geste qui pose : la barre flottante dépose une forme **libre** au centre
   * du canevas, sans lien. C’est ce qui permet de commencer une carte depuis
   * une feuille vide, puis de relier à la main.
   */
  const createShape = useCallback(
    (shape: MindNode["shape"]) => {
      const rect = mapRef.current?.getBoundingClientRect();
      const center = flow && rect
        ? flow.screenToFlowPosition({ x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 })
        : { x: 0, y: 0 };
      /* Un léger décalage à chaque pose : deux formes créées d’affilée ne se
         superposent pas exactement, on les voit toutes les deux. */
      const drift = (map?.nodes.length ?? 0) * 14;
      const createdId = addMindNodeAt(id, {
        x: center.x - 70 + drift,
        y: center.y - 30 + drift,
        shape,
      });
      setDefaultShape(shape);
      setSelectedId(createdId);
      setEditingId(createdId);
      setDraftText("Nouvelle idée");
      setSelectedEdgeId(null);
    },
    [addMindNodeAt, flow, id, map?.nodes.length],
  );

  const initial = useMemo(
    () =>
      map
        ? toFlow(
            map,
            {
              onAdd: (nodeId, direction) => addChild(nodeId, direction),
              onOpen: openEditor,
              onResize: (nodeId, size) => updateMindNode(id, nodeId, size),
            },
            null,
            graphStyle,
          )
        : { nodes: [], edges: [] },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  const [nodes, setNodes, onNodesChange] = useNodesState<FlowNode>(initial.nodes);
  const [edges, setEdges, onEdgesChange] = useEdgesState<Edge>(initial.edges);

  /* Reflète l’état enregistré (texte, forme, ajout, suppression, style) */
  const nodesKey = (map?.nodes ?? [])
    .map(
      (node) =>
        `${node.id}:${node.text}:${node.shape}:${node.x}:${node.y}:${node.w ?? 0}x${node.h ?? 0}:${JSON.stringify(node.paint ?? null)}`,
    )
    .join("|");

  /* L’habillage d’un trait vit dans l’arête, pas dans le style : il faut donc
     suivre aussi son contenu, sinon une couleur choisie n’arriverait jamais au
     dessin. */
  const edgesKey = (map?.edges ?? [])
    .map((edge) => `${edge.id}:${JSON.stringify(edge.paint ?? null)}`)
    .join("|");

  useEffect(() => {
    if (!map) return;
    const flow = toFlow(
      map,
      {
        onAdd: (nodeId, direction) => addChild(nodeId, direction),
        onOpen: openEditor,
        onResize: (nodeId, size) => updateMindNode(id, nodeId, size),
      },
      selectedId,
      graphStyle,
    );
    setNodes(flow.nodes);
    setEdges(flow.edges);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [nodesKey, edgesKey, map?.edgeStyle, map?.styleId, map?.title, selectedId]);

  /* Un clic sur le fond referme aussi le panneau du trait. */

  /* Affichage des nœuds : la carte reste reine, mais un plan lisible évite
     de tourner autour du canevas pour retrouver une idée. Les crochets sont
     déclarés avant la sortie « carte introuvable » : un retour anticipé ne
     doit jamais changer l’ordre des hooks. */
  const desktop = useIsDesktop();

  if (!map) {
  return (
      <Screen className="px-5">
        <AppBar back title="" />
        <EmptyState
          title="Carte introuvable"
          description="Cette carte mentale n’existe plus."
          action={
            <button className="btn-primary" onClick={() => navigate("/")}>
              Retour à la bibliothèque
            </button>
          }
        />
      </Screen>
    );
  }

  /* Alignement et répartition : les deux gestes de rangement attendus sur un
     canevas infini. Ils écrivent des positions entières, donc stables après
     rechargement. */
  const alignSelection = (edge: "left" | "top") => {
    if (!map || selection.length < 2) return;
    const nodes = map.nodes.filter((node) => selection.includes(node.id));
    const target =
      edge === "left"
        ? Math.min(...nodes.map((node) => node.x))
        : Math.min(...nodes.map((node) => node.y));
    nodes.forEach((node) =>
      updateMindNode(id, node.id, edge === "left" ? { x: target } : { y: target }),
    );
  };

  const distributeSelection = () => {
    if (!map || selection.length < 3) return;
    const nodes = [...map.nodes]
      .filter((node) => selection.includes(node.id))
      .sort((a, b) => a.x - b.x);
    const first = nodes[0];
    const last = nodes[nodes.length - 1];
    const step = (last.x - first.x) / (nodes.length - 1);
    nodes.forEach((node, index) => {
      if (index === 0 || index === nodes.length - 1) return;
      updateMindNode(id, node.id, { x: Math.round(first.x + step * index) });
    });
  };

  const depthOf = (nodeId: string): number => {
    let depth = 0;
    let current = map.nodes.find((node) => node.id === nodeId);
    const guard = new Set<string>();
    while (current?.parentId && !guard.has(current.id)) {
      guard.add(current.id);
      current = map.nodes.find((node) => node.id === current?.parentId);
      depth += 1;
    }
    return depth;
  };

  const editing = map.nodes.find((n) => n.id === editingId);
  const selected = map.nodes.find((n) => n.id === selectedId);

  /**
   * La barre de formes fait exactement deux choses, et elles sont distinctes :
   * avec une forme sélectionnée elle la **change** ; sans sélection elle en
   * **pose une nouvelle**, libre, au centre. L’ancienne version ne faisait que
   * mémoriser une préférence invisible — d’où l’impression que rien ne se
   * passait.
   */
  const applyShape = (shape: MindNode["shape"]) => {
    if (selected) {
      updateMindNode(map.id, selected.id, { shape });
    } else {
      createShape(shape);
    }
  };

  const selectedEdge = map.edges.find((edge) => edge.id === selectedEdgeId) ?? null;

  const paintNode = (patch: Partial<NonNullable<MindNode["paint"]>>) => {
    if (!selected) return;
    updateMindNode(map.id, selected.id, {
      paint: { ...(selected.paint ?? {}), ...patch },
    });
  };

  const paintEdge = (patch: Partial<EdgePaint>) => {
    if (!selectedEdge) return;
    updateMindEdge(map.id, selectedEdge.id, {
      paint: { ...(selectedEdge.paint ?? {}), ...patch },
    });
  };

  /**
   * Repartir de zéro : plus aucun nœud, plus aucun trait.
   *
   * C’est le geste qui manquait pour « corriger une carte à la main » : on vide,
   * puis on pose les formes une à une avec la barre, et on relie avec les
   * poignées. Une carte vide reste utilisable — le canevas, lui, est toujours là.
   */
  const blankMap = () => {
    updateMindMap(map.id, { nodes: [], edges: [] });
    setSelectedId(null);
    setSelectedEdgeId(null);
    setTemplatesOpen(false);
    setPickedTemplate(null);
    toast("Carte vierge : posez votre première forme", "accent");
  };

  const deleteNode = () => {
    if (!editing) return;
    removeMindNode(map.id, editing.id);
    setEditingId(null);
    setSelectedId(null);
    toast("Branche supprimée");
  };

  /* Un style ne touche jamais au texte : il applique une disposition (sauf si
     l’on garde ses positions) et une forme de lien. */
  const applyStyle = (style: GraphStyle) => {
    const patch: Partial<MindMapType> = { styleId: style.id };
    if (!keepPositions) {
      patch.nodes = relayoutMindmap(map, style.layout);
    }
    updateMindMap(map.id, patch);
    setStyleOpen(false);
    toast(`Style « ${style.label} » appliqué`, "accent");
  };

  /* Changer de modèle remplace la carte, mais seulement après un second
     geste : une carte de 25 nœuds ne doit pas disparaître sur un appui. */
  const applyTemplate = (template: MindmapTemplate) => {
    const seed = mindmapFromTemplate(template);
    updateMindMap(map.id, {
      nodes: seed.nodes,
      edges: seed.edges,
      edgeStyle: seed.edgeStyle,
      title: map.title,
    });
    setSelectedId(null);
    setEditingId(null);
    setPickedTemplate(null);
    setTemplatesOpen(false);
    toast(`Modèle « ${template.name} » appliqué`, "accent");
  };

  return (
    <div className="screen screen-canvas" data-canvas="blank">
      <TopBar
        backTo="/"
        trail={[
          { label: "Einnote", to: "/" },
          { label: "Carte mentale" },
          { label: map.title },
        ]}
        right={
          <div className="flex items-center gap-1 sm:gap-1.5">
            {!desktop && (
              <button
                type="button"
                aria-label="Ouvrir le plan de la carte"
                onClick={() => setPlanSheetOpen(true)}
                className="notion-btn h-7 min-h-0 px-2 text-[12.5px]"
              >
                <ListTree size={14} aria-hidden />
                <span className="hidden sm:inline">Plan</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => createShape(defaultShape)}
              className="notion-btn hidden sm:inline-flex"
            >
              <Plus size={14} aria-hidden />
              Nœud
            </button>
            <button
              type="button"
              onClick={() => setStyleOpen(true)}
              className="notion-btn hidden sm:inline-flex"
            >
              <Palette size={14} aria-hidden />
              {graphStyle.label}
            </button>
            <button
              type="button"
              aria-label="Modèles de carte"
              title="Modèles"
              onClick={() => setTemplatesOpen(true)}
              className="notion-btn h-7 min-h-0 px-2 sm:px-2.5 text-[12.5px] text-accent"
            >
              <Sparkles size={14} aria-hidden />
              {desktop && "Modèles"}
            </button>
          </div>
        }
      />

      <div className="flex min-h-0 flex-1">
        {desktop && (
          <aside
            id="mmplan"
            aria-label="Plan de la carte"
            className="flex w-[232px] shrink-0 flex-col border-r border-line bg-surface px-2.5 py-3"
          >
            <div className="mb-2 flex items-center justify-between px-1.5">
              <span className="text-[12px] font-semibold text-muted">
                Plan ({map.nodes.length})
              </span>
              <button
                type="button"
                onClick={() =>
                  selectedId ? addChild(selectedId, "right") : createShape(defaultShape)
                }
                aria-label="Ajouter un nœud au plan"
                className="notion-btn min-h-[24px] px-1.5 py-0 text-[11.5px]"
              >
                <Plus size={12} aria-hidden />
              </button>
            </div>
            <ul className="flex min-h-0 flex-1 flex-col gap-0.5 overflow-y-auto">
              {map.nodes.map((node) => {
                const depth = depthOf(node.id);
                const isSelected = selectedId === node.id;
                const isRoot = !node.parentId;
                return (
                  <li key={node.id}>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedId(node.id);
                        setSelectedEdgeId(null);
                        flow?.setCenter(node.x + 70, node.y + 24, {
                          duration: 240,
                          zoom: Math.max(flow.getZoom(), 0.85),
                        });
                      }}
                      onDoubleClick={() => openEditor(node.id)}
                      style={{ paddingLeft: `${8 + Math.min(depth, 4) * 12}px` }}
                      className={cn(
                        "flex w-full items-center gap-2 rounded-field py-1.5 pr-2 text-left text-[12.5px] transition-colors",
                        isSelected
                          ? "bg-surface-2 font-medium text-ink"
                          : "text-muted hover:bg-surface-2 hover:text-ink",
                      )}
                    >
                      <span
                        className={cn(
                          "h-1.5 w-1.5 shrink-0 rounded-full",
                          isRoot ? "bg-accent" : isSelected ? "bg-ink" : "bg-line-strong",
                        )}
                        aria-hidden
                      />
                      <span className="truncate">{node.text || "Sans titre"}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </aside>
        )}

      <div
        ref={mapRef}
        tabIndex={0}
        aria-label="Zone interactive de la carte mentale"
        onKeyDown={(event) => {
          const target = event.target as HTMLElement | null;
          if (target && ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName)) return;
          if (editingId) return;
          const ordered = map.nodes;
          if (ordered.length === 0) return;

          if (event.key === "Tab") {
            event.preventDefault();
            const idx = ordered.findIndex((n) => n.id === selectedId);
            const nextIdx = event.shiftKey
              ? (idx <= 0 ? ordered.length - 1 : idx - 1)
              : (idx + 1) % ordered.length;
            setSelectedId(ordered[nextIdx].id);
            return;
          }
          if (
            event.key === "ArrowUp" ||
            event.key === "ArrowDown" ||
            event.key === "ArrowLeft" ||
            event.key === "ArrowRight"
          ) {
            event.preventDefault();
            const current = ordered.find((n) => n.id === selectedId);
            if (!current) {
              setSelectedId(ordered[0].id);
              return;
            }
            const candidates = ordered.filter((candidate) => {
              if (candidate.id === current.id) return false;
              const dx = candidate.x - current.x;
              const dy = candidate.y - current.y;
              if (event.key === "ArrowRight") return dx > 10;
              if (event.key === "ArrowLeft") return dx < -10;
              if (event.key === "ArrowDown") return dy > 10;
              return dy < -10;
            });
            if (candidates.length > 0) {
              candidates.sort((a, b) => {
                const distA = Math.hypot(a.x - current.x, a.y - current.y);
                const distB = Math.hypot(b.x - current.x, b.y - current.y);
                return distA - distB;
              });
              setSelectedId(candidates[0].id);
            }
            return;
          }
          if (event.key === "Enter" && selectedId) {
            event.preventDefault();
            addChild(selectedId, "right");
            return;
          }
          if (event.key === "F2" && selectedId) {
            event.preventDefault();
            openEditor(selectedId);
            return;
          }
          if ((event.key === "Delete" || event.key === "Backspace") && selectedId) {
            const current = ordered.find((n) => n.id === selectedId);
            if (current && current.parentId) {
              event.preventDefault();
              removeMindNode(id, current.id);
              setSelectedId(current.parentId ?? null);
            }
          }
        }}
        className="relative min-h-0 flex-1 outline-none"
      >
        <div className="flow-fill">
        <ReactFlow
          onInit={setFlow}
          nodes={nodes}
          edges={edges}
          onNodesChange={onNodesChange}
          onEdgesChange={onEdgesChange}
          nodeTypes={{ engram: EinnoteNode }}
          edgeTypes={GRAPH_EDGE_TYPES}
          fitView
          /* Sur téléphone, ne pas dézoomer au point que le texte devienne
             illisible : mieux vaut une carte qu’on fait glisser qu’une carte
             entière réduite à des taches. */
          fitViewOptions={{
            padding: desktop ? 0.3 : 0.08,
            minZoom: desktop ? 0.5 : 0.6,
            maxZoom: 1.1,
          }}
          /* Un canevas sans limite : on peut s’éloigner jusqu’à voir la carte
             entière comme une planète, et zoomer jusqu’au détail du texte. */
          minZoom={0.08}
          maxZoom={2.4}
          panOnScroll
          zoomOnPinch
          /* Miro et tldraw ont la même grammaire : le glissement déplace le
             canevas, Maj + glissement trace un rectangle de sélection, et
             Cmd/Ctrl + clic ajoute un nœud à la sélection. */
          selectionKeyCode="Shift"
          multiSelectionKeyCode={["Meta", "Control"]}
          snapToGrid={snap}
          snapGrid={[16, 16]}
          onSelectionChange={({ nodes: selectedNodes }) =>
            setSelection((previous) => {
              /* React Flow rappelle cette fonction à chaque rendu avec un
                 tableau neuf : sans comparaison, on déclencherait un rendu
                 infini (boucle constatée en test). */
              const next = selectedNodes.map((node) => node.id);
              if (
                next.length === previous.length &&
                next.every((id, index) => id === previous[index])
              ) {
                return previous;
              }
              return next;
            })
          }
          onNodeClick={(_, node) => {
            setSelectedId(node.id);
            setSelectedEdgeId(null);
          }}
          /* Toucher un trait ouvre son habillage : couleur, épaisseur, pointillé,
             forme de la pointe. */
          onEdgeClick={(_, edge) => {
            setSelectedEdgeId(edge.id);
            setSelectedId(null);
            setDockOpen(true);
          }}
          onNodeDoubleClick={(_, node) => openEditor(node.id)}
          onNodeDragStop={(_, node) => {
            updateMindNode(map.id, node.id, {
              x: Math.round(node.position.x),
              y: Math.round(node.position.y),
            });
          }}
          onPaneClick={() => {
            setSelectedId(null);
            setSelectedEdgeId(null);
          }}
          proOptions={{ hideAttribution: true }}
          nodesFocusable
          edgesFocusable
          aria-label={`Carte mentale ${map.title} — ${map.nodes.length} nœuds`}
          className="[&_.react-flow__pane]:cursor-default"
        >
          {background && (
            <Background
              variant={background}
              gap={canvasGap(background)}
              size={canvasSize(background)}
              color="var(--canvas-dot)"
            />
          )}
          {desktop && (
            <>
              <Controls
                showInteractive={false}
                position="bottom-left"
                className="!bottom-24 !left-4 !rounded-rect !border !border-line !bg-surface !shadow-float [&_button]:!border-line [&_button]:!bg-surface [&_button]:!fill-ink"
              />
              <MiniMap
                pannable
                zoomable
                position="bottom-right"
                ariaLabel="Aperçu de la carte"
                className="!bottom-24 !right-4 !rounded-rect !border !border-line !bg-surface"
                maskColor="var(--surface-2)"
                nodeColor={(node) =>
                  (node.data as FlowNodeData).root ? "var(--accent)" : "var(--line-strong)"
                }
                nodeStrokeWidth={0}
                nodeBorderRadius={4}
              />
            </>
          )}
        </ReactFlow>
        </div>

        {selection.length > 1 && (
          <div className="absolute inset-x-0 top-3 z-10 mx-auto flex w-fit items-center gap-1 rounded-full border border-line bg-surface px-1.5 py-1 shadow-float">
            <span className="px-2 text-[12.5px] font-semibold tabnum">
              {selection.length} nœuds
            </span>
            <SelectionAction
              label="Aligner à gauche"
              onClick={() => alignSelection("left")}
            >
              ⇤
            </SelectionAction>
            <SelectionAction label="Aligner en haut" onClick={() => alignSelection("top")}>
              ⇧
            </SelectionAction>
            <SelectionAction label="Répartir horizontalement" onClick={distributeSelection}>
              ⇹
            </SelectionAction>
            <SelectionAction
              label="Supprimer la sélection"
              destructive
              onClick={() => {
                selection.forEach((nodeId) => removeMindNode(id, nodeId));
                setSelection([]);
                setSelectedId(null);
              }}
            >
              ✕
            </SelectionAction>
          </div>
        )}

        {map.nodes.length === 0 && (
          <div className="pointer-events-none absolute inset-x-0 top-3 mx-auto w-fit rounded-full bg-surface px-3 py-1.5 text-[13px] text-muted shadow-float">
            Carte vide — la barre du bas pose la première forme
          </div>
        )}
        {map.nodes.length > 0 && map.nodes.length < 3 && (
          <div className="pointer-events-none absolute inset-x-0 top-3 mx-auto w-fit rounded-full bg-surface px-3 py-1.5 text-[13px] text-muted shadow-float">
            Touchez un nœud, puis « + » pour créer une liane
          </div>
        )}
      </div>

      {desktop && (
        <aside
          id="mminsp"
          aria-label="Inspecteur de la carte"
          className="flex w-[244px] shrink-0 flex-col gap-4 border-l border-line bg-bg px-3.5 py-3 overflow-y-auto"
        >
          <span className="text-[12px] font-semibold text-muted">
            Inspecteur
          </span>
          {selected ? (
            <div className="flex flex-col gap-3.5">
              <div>
                <label
                  htmlFor="mm-insp-text"
                  className="mb-1 block text-[11.5px] font-medium text-muted"
                >
                  Libellé
                </label>
                <input
                  id="mm-insp-text"
                  value={selected.text}
                  onChange={(e) =>
                    updateMindNode(map.id, selected.id, { text: e.target.value })
                  }
                  className="field h-9 px-2.5 text-[13px]"
                />
              </div>

              <div>
                <p className="mb-1.5 text-[11.5px] font-medium text-muted">Forme</p>
                <div className="grid grid-cols-3 gap-1.5">
                  {(["circle", "rect", "square", "diamond", "pill", "hex"] as const).map(
                    (shape) => (
                      <button
                        key={shape}
                        type="button"
                        onClick={() => updateMindNode(map.id, selected.id, { shape })}
                        aria-label={`Forme ${shapeLabel(shape)}`}
                        aria-pressed={selected.shape === shape}
                        className={cn(
                          "flex h-9 items-center justify-center rounded-field border",
                          selected.shape === shape
                            ? "border-accent bg-accent-soft text-accent-ink"
                            : "border-line bg-surface text-ink hover:bg-surface-2",
                        )}
                      >
                        {shapeIcon(shape)}
                      </button>
                    ),
                  )}
                </div>
              </div>

              <div>
                <p className="mb-1.5 text-[11.5px] font-medium text-muted">Couleur</p>
                <div className="flex flex-wrap gap-1.5">
                  {PAINT_COLORS.slice(0, 7).map((c) => {
                    const key = c.value ?? "auto";
                    const active = (selected.paint?.fill ?? null) === c.value;
                    return (
                      <button
                        key={key}
                        type="button"
                        onClick={() => paintNode({ fill: c.value ?? undefined })}
                        aria-label={`Couleur ${c.label}`}
                        aria-pressed={active}
                        className={cn(
                          "h-6 w-6 rounded-full border",
                          active ? "ring-2 ring-accent ring-offset-1" : "border-line",
                        )}
                        style={{ background: c.swatch }}
                      />
                    );
                  })}
                </div>
              </div>

              <div className="flex flex-col gap-1.5 border-t border-line pt-3">
                <button
                  type="button"
                  onClick={() => addChild(selected.id, "right")}
                  className="notion-btn justify-start"
                >
                  <Plus size={14} aria-hidden />
                  Ajouter une branche
                </button>
                {selected.parentId && (
                  <button
                    type="button"
                    onClick={() => {
                      removeMindNode(map.id, selected.id);
                      setSelectedId(selected.parentId ?? null);
                      toast("Branche supprimée");
                    }}
                    className="notion-btn justify-start text-danger"
                  >
                    <Trash2 size={14} aria-hidden />
                    Supprimer le nœud
                  </button>
                )}
              </div>
            </div>
          ) : selectedEdge ? (
            <div className="flex flex-col gap-3">
              <p className="text-[12.5px] text-muted">Lien sélectionné</p>
              <div className="flex flex-wrap gap-1.5">
                {PAINT_COLORS.slice(0, 7).map((c) => (
                  <button
                    key={c.value ?? "auto"}
                    type="button"
                    onClick={() => paintEdge({ color: c.value ?? undefined })}
                    aria-label={`Couleur du lien ${c.label}`}
                    className="h-6 w-6 rounded-full border border-line"
                    style={{ background: c.swatch }}
                  />
                ))}
              </div>
            </div>
          ) : (
            <div className="flex flex-col gap-3 text-[12.5px] text-muted">
              <p>Cliquez sur un nœud du canevas ou du plan pour modifier son texte, sa forme ou sa couleur.</p>
              <dl className="notion-props">
                <dt>Nœuds</dt>
                <dd className="tabular-nums text-ink">{map.nodes.length}</dd>
                <dt>Liens</dt>
                <dd className="tabular-nums text-ink">{map.edges.length}</dd>
                <dt>Style</dt>
                <dd className="text-ink">{graphStyle.label}</dd>
              </dl>
              <button
                type="button"
                onClick={() => setStyleOpen(true)}
                className="notion-btn justify-start"
              >
                <Palette size={14} aria-hidden />
                Changer de style
              </button>
            </div>
          )}
        </aside>
      )}
      </div>

      <MapDock
        open={dockOpen}
        onToggle={() => setDockOpen((value) => !value)}
        selected={selected}
        edge={selectedEdge}
        snap={snap}
        onSnap={() => setSnap((value) => !value)}
        onShape={applyShape}
        onPaintNode={paintNode}
        onPaintEdge={paintEdge}
        size={
          selected
            ? {
                w: nodes.find((n) => n.id === selected.id)?.data.w ?? 0,
                h: nodes.find((n) => n.id === selected.id)?.data.h ?? 0,
              }
            : undefined
        }
        onSize={(size) => {
          if (!selected) return;
          updateMindNode(map.id, selected.id, size ?? { w: undefined, h: undefined });
        }}
        onStyle={() => setStyleOpen(true)}
        styleLabel={graphStyle.label}
      />

      {/* Édition d’un nœud */}
      <Sheet
        open={Boolean(editing)}
        onClose={() => setEditingId(null)}
        title="Nœud"
      >
        {editing && (
          <>
            <label htmlFor="node-text" className="mb-1.5 block text-[14px] font-semibold text-muted">
              Texte
            </label>
            <input
              id="node-text"
              value={draftText}
              onChange={(event) => {
                setDraftText(event.target.value);
                updateMindNode(map.id, editing.id, { text: event.target.value });
              }}
              autoFocus
              className="field h-12"
            />
            <p className="mb-2 mt-4 text-[14px] font-semibold text-muted">Forme</p>
            <div className="flex gap-2">
              {(["circle", "rect", "square", "diamond", "pill", "hex"] as const).map((shape) => (
                <button
                  key={shape}
                  type="button"
                  onClick={() => updateMindNode(map.id, editing.id, { shape })}
                  aria-label={shapeLabel(shape)}
                  aria-pressed={editing.shape === shape}
                  className={cn(
                    "flex h-12 flex-1 items-center justify-center rounded-field border",
                    editing.shape === shape
                      ? "border-accent bg-accent-soft text-accent-ink"
                      : "border-line bg-surface text-ink",
                  )}
                >
                  {shapeIcon(shape)}
                </button>
              ))}
            </div>
            <div className="mt-4 flex gap-2">
              {editing.parentId && (
                <button type="button" onClick={deleteNode} className="btn-secondary flex-1 text-danger">
                  <Trash2 size={18} />
                  Supprimer
                </button>
              )}
              <button
                type="button"
                className="btn-primary flex-1"
                onClick={() => {
                  if (draftText.trim()) {
                    updateMindNode(map.id, editing.id, { text: draftText.trim() });
                  }
                  setEditingId(null);
                }}
              >
                Terminé
              </button>
            </div>
            <button
              type="button"
              className="btn-quiet mt-2 w-full"
              onClick={() => {
                addChild(editing.id, "right");
              }}
            >
              <Plus size={18} /> Ajouter un enfant
            </button>
          </>
        )}
      </Sheet>

      {/* Styles : la présentation d’un graphe, pas son contenu */}
      <Sheet
        open={styleOpen}
        onClose={() => setStyleOpen(false)}
        title={`Styles · ${graphStyle.label}`}
        size="wide"
      >
        <p className="mb-2 text-[13.5px] leading-[20px] text-muted">
          Un style change la disposition et la forme des liens, jamais le texte.
          Il est mémorisé avec cette carte.
        </p>
        <label className="mb-3 flex items-center gap-2.5 rounded-field border border-line bg-surface px-3 py-2.5">
          <input
            type="checkbox"
            checked={keepPositions}
            onChange={(event) => setKeepPositions(event.target.checked)}
            className="h-4 w-4 accent-[var(--accent)]"
          />
          <span className="text-[13px] leading-[18px]">
            Garder mes positions
            <span className="block text-[11.5px] text-muted">
              Décoché, le style range les nœuds selon sa disposition.
            </span>
          </span>
        </label>
        <GraphStyleGallery
          scope="mindmap"
          selectedId={graphStyle.id}
          onPick={applyStyle}
        />
      </Sheet>

      {/* Modèles : 14 manières de penser, une galerie unique */}
      <Sheet
        open={templatesOpen}
        onClose={() => {
          setTemplatesOpen(false);
          setPickedTemplate(null);
        }}
        title={`Modèles · ${MINDMAP_TEMPLATES.length}`}
        size="wide"
      >
        <p className="mb-3 text-[14px] leading-[21px] text-muted">
          Chaque modèle encode une méthode réelle : Ishikawa pour les causes,
          Toulmin pour l’argumentation, croissance de Bloom pour la progression.
          L’aperçu est la disposition exacte qui sera créée. Remplacer efface les
          nœuds actuels ; renommer et déplacer reste possible après.
        </p>
        <MindmapTemplateGallery
          templates={MINDMAP_TEMPLATES}
          selectedId={pickedTemplate}
          onPick={(template) => setPickedTemplate(template.id)}
        />
        <button
          type="button"
          onClick={blankMap}
          className="btn-secondary mt-3 flex w-full items-center justify-center gap-2"
        >
          <Eraser size={18} aria-hidden /> Partir d’une carte vierge
        </button>
        <button
          type="button"
          disabled={!pickedTemplate}
          onClick={() => {
            const template = MINDMAP_TEMPLATES.find(
              (item) => item.id === pickedTemplate,
            );
            if (template) applyTemplate(template);
          }}
          className="btn-primary mt-3 w-full disabled:opacity-50"
        >
          {pickedTemplate ? "Remplacer la carte par ce modèle" : "Choisissez un modèle"}
        </button>
      </Sheet>

      <Sheet
        open={planSheetOpen}
        onClose={() => setPlanSheetOpen(false)}
        title={`Plan (${map.nodes.length})`}
      >
        <div className="flex flex-col gap-2">
          <button
            type="button"
            onClick={() => {
              if (selectedId) addChild(selectedId, "right");
              else createShape(defaultShape);
              setPlanSheetOpen(false);
            }}
            className="notion-btn justify-start"
          >
            <Plus size={14} aria-hidden />
            Ajouter un nœud
          </button>
          <ul className="flex max-h-[55vh] flex-col gap-1 overflow-y-auto">
            {map.nodes.map((node) => {
              const depth = depthOf(node.id);
              const isSelected = selectedId === node.id;
              return (
                <li key={node.id}>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedId(node.id);
                      setSelectedEdgeId(null);
                      setPlanSheetOpen(false);
                      flow?.setCenter(node.x + 70, node.y + 24, {
                        duration: 240,
                        zoom: Math.max(flow.getZoom(), 0.85),
                      });
                    }}
                    style={{ paddingLeft: `${10 + Math.min(depth, 4) * 14}px` }}
                    className={cn(
                      "flex w-full items-center gap-2 rounded-field py-2 pr-2 text-left text-[13.5px]",
                      isSelected ? "bg-surface-2 font-semibold text-ink" : "text-ink hover:bg-surface-2",
                    )}
                  >
                    <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-accent" aria-hidden />
                    <span className="truncate">{node.text || "Sans titre"}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      </Sheet>
    </div>
  );
}

/* ------------------------------------------------------------------ */

function shapeLabel(shape: MindNode["shape"]) {
  return {
    circle: "Cercle",
    rect: "Rectangle",
    square: "Carré",
    diamond: "Losange",
    pill: "Pilule",
    hex: "Hexagone",
  }[shape];
}

function shapeIcon(shape: MindNode["shape"]) {
  if (shape === "circle") return <Circle size={20} />;
  if (shape === "square") return <Square size={20} />;
  if (shape === "diamond") return <Diamond size={20} />;
  if (shape === "hex") return <Hexagon size={20} />;
  if (shape === "pill") {
    return <span className="h-[11px] w-[22px] rounded-full border-2 border-current" aria-hidden />;
  }
  return <RectangleHorizontal size={20} />;
}

function SelectionAction({
  label,
  onClick,
  destructive = false,
  children,
}: {
  label: string;
  onClick: () => void;
  destructive?: boolean;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      title={label}
      className={
        destructive
          ? "flex h-8 w-8 items-center justify-center rounded-full text-[14px] font-bold text-danger hover:bg-surface-2"
          : "flex h-8 w-8 items-center justify-center rounded-full text-[14px] font-bold text-ink hover:bg-surface-2"
      }
    >
      {children}
    </button>
  );
}
