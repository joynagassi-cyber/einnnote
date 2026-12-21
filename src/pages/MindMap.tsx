import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useParams } from "react-router-dom";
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
  ChevronDown,
  ChevronRight,
  Circle,
  Diamond,
  Download,
  Eraser,
  Hexagon,
  ListTree,
  Maximize,
  Palette,
  Plus,
  RectangleHorizontal,
  Redo2,
  Sparkles,
  Square,
  Target,
  Trash2,
  Undo2,
  ZoomIn,
  ZoomOut,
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
  type GraphLayoutKind,
  type GraphStyle,
} from "@/lib/graph/styles";
import { relayoutMindmap } from "@/lib/graph/mindmapStyle";
import { GRAPH_EDGE_TYPES } from "@/lib/graph/edgeTypes";
import { MapDock } from "@/components/canvas/MapDock";
import { EinnoteNode } from "@/components/canvas/mindFlow";
import { toFlow, type FlowNode, type FlowNodeData } from "@/components/canvas/flowData";
import { depthOf as treeDepth, neighbour, type ArrowKey } from "@/lib/mindmap/tree";
import { submitsOnEnter } from "@/lib/keyboard";
import { useViewNavigate } from "@/lib/useViewNavigate";

export default function MindMap() {
  const { id = "" } = useParams();
  const navigate = useViewNavigate();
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
  const [planOpen, setPlanOpen] = useState(true);
  const [minimapOpen, setMinimapOpen] = useState(true);
  const [zoomPct, setZoomPct] = useState(100);
  const [searchQuery, setSearchQuery] = useState("");
  const collapsedIds = useMemo(() => map?.nodes.filter((node) => node.collapsed).map((node) => node.id) ?? [], [map?.nodes]);
  const [testMode, setTestMode] = useState(false);
  const [revealedIds, setRevealedIds] = useState<string[]>([]);
  const [relationFromId, setRelationFromId] = useState<string | null>(null);
  const [selectedRelationId, setSelectedRelationId] = useState<string | null>(null);
  const [past, setPast] = useState<{ nodes: MindNode[]; edges: MindEdge[]; relations?: MindMapType["relations"] }[]>([]);
  const [future, setFuture] = useState<{ nodes: MindNode[]; edges: MindEdge[]; relations?: MindMapType["relations"] }[]>([]);
  const [flow, setFlow] = useState<ReactFlowInstance<FlowNode, Edge> | null>(null);
  const mapRef = useRef<HTMLDivElement>(null);

  const pushHistory = useCallback(() => {
    const current = useContentStore.getState().mindmaps.find((m) => m.id === id);
    if (!current) return;
    setPast((prev) => [
      ...prev.slice(-40),
      {
        nodes: JSON.parse(JSON.stringify(current.nodes)) as MindNode[],
        edges: JSON.parse(JSON.stringify(current.edges)) as MindEdge[],
        relations: JSON.parse(JSON.stringify(current.relations ?? [])) as NonNullable<MindMapType["relations"]>,
      },
    ]);
    setFuture([]);
  }, [id]);

  const undoMap = useCallback(() => {
    const current = useContentStore.getState().mindmaps.find((m) => m.id === id);
    if (!current || past.length === 0) return;
    const prev = past[past.length - 1];
    setPast((p) => p.slice(0, -1));
    setFuture((f) => [
      {
        nodes: JSON.parse(JSON.stringify(current.nodes)) as MindNode[],
        edges: JSON.parse(JSON.stringify(current.edges)) as MindEdge[],
        relations: JSON.parse(JSON.stringify(current.relations ?? [])) as NonNullable<MindMapType["relations"]>,
      },
      ...f,
    ]);
    updateMindMap(id, { nodes: prev.nodes, edges: prev.edges, relations: prev.relations });
  }, [id, past, updateMindMap]);

  const redoMap = useCallback(() => {
    const current = useContentStore.getState().mindmaps.find((m) => m.id === id);
    if (!current || future.length === 0) return;
    const next = future[0];
    setFuture((f) => f.slice(1));
    setPast((p) => [
      ...p,
      {
        nodes: JSON.parse(JSON.stringify(current.nodes)) as MindNode[],
        edges: JSON.parse(JSON.stringify(current.edges)) as MindEdge[],
        relations: JSON.parse(JSON.stringify(current.relations ?? [])) as NonNullable<MindMapType["relations"]>,
      },
    ]);
    updateMindMap(id, { nodes: next.nodes, edges: next.edges, relations: next.relations });
  }, [future, id, updateMindMap]);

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
      pushHistory();
      const createdId = addMindNode(id, parentId, shape ?? defaultShape, direction);
      if (!createdId) return;
      if (map?.nodes.find((node) => node.id === parentId)?.collapsed) {
        updateMindNode(id, parentId, { collapsed: false });
      }
      setSelectedId(createdId);
      setEditingId(createdId);
      setDraftText("Nouvelle idée");
    },
    [addMindNode, id, defaultShape, pushHistory, map?.nodes, updateMindNode],
  );

  const addSibling = useCallback(
    (nodeId: string) => {
      const current = useContentStore.getState().mindmaps.find((m) => m.id === id);
      const target = current?.nodes.find((n) => n.id === nodeId);
      if (!target) return;
      const parentId = target.parentId ?? target.id;
      addChild(parentId, "bottom");
    },
    [addChild, id],
  );

  /**
   * Le geste qui pose : la barre flottante dépose une forme **libre** au centre
   * du canevas, sans lien. C’est ce qui permet de commencer une carte depuis
   * une feuille vide, puis de relier à la main.
   */
  const createShape = useCallback(
    (shape: MindNode["shape"]) => {
      pushHistory();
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
    [addMindNodeAt, flow, id, map?.nodes.length, pushHistory],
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
        `${node.id}:${node.text}:${node.shape}:${node.x}:${node.y}:${node.w ?? 0}x${node.h ?? 0}:${node.collapsed ? 1 : 0}:${node.note ?? ""}:${node.link ?? ""}:${JSON.stringify(node.paint ?? null)}`,
    )
    .join("|");

  /* L’habillage d’un trait vit dans l’arête, pas dans le style : il faut donc
     suivre aussi son contenu, sinon une couleur choisie n’arriverait jamais au
     dessin. */
  const edgesKey = [
    ...(map?.edges ?? []).map((edge) => `${edge.id}:${JSON.stringify(edge.paint ?? null)}`),
    ...(map?.relations ?? []).map((relation) => `${relation.id}:${relation.source}:${relation.target}:${relation.label}`),
  ].join("|");

  const collapsedSet = useMemo(() => new Set(collapsedIds), [collapsedIds]);

  const hiddenByCollapse = useMemo(() => {
    if (!map || collapsedIds.length === 0) return new Set<string>();
    const childrenByParent = new Map<string, string[]>();
    map.nodes.forEach((n) => {
      if (!n.parentId) return;
      const list = childrenByParent.get(n.parentId) ?? [];
      list.push(n.id);
      childrenByParent.set(n.parentId, list);
    });
    const hidden = new Set<string>();
    const walk = (nodeId: string) => {
      for (const childId of childrenByParent.get(nodeId) ?? []) {
        if (!hidden.has(childId)) {
          hidden.add(childId);
          walk(childId);
        }
      }
    };
    collapsedIds.forEach(walk);
    return hidden;
  }, [collapsedIds, map]);

  const visibleMap = useMemo(() => {
    if (!map) return undefined;
    if (hiddenByCollapse.size === 0) return map;
    return {
      ...map,
      nodes: map.nodes.filter((n) => !hiddenByCollapse.has(n.id)),
      edges: map.edges.filter(
        (e) => !hiddenByCollapse.has(e.source) && !hiddenByCollapse.has(e.target),
      ),
      relations: map.relations?.filter(
        (relation) => !hiddenByCollapse.has(relation.source) && !hiddenByCollapse.has(relation.target),
      ),
    };
  }, [hiddenByCollapse, map]);

  const collapsedKey = collapsedIds.join(",");

  useEffect(() => {
    if (!visibleMap) return;
    const flowData = toFlow(
      visibleMap,
      {
        onAdd: (nodeId, direction) => addChild(nodeId, direction),
        onOpen: openEditor,
        onResize: (nodeId, size) => updateMindNode(id, nodeId, size),
      },
      selectedId,
      graphStyle,
    );
    const childCounts = new Map<string, number>();
    map?.nodes.forEach((node) => {
      if (node.parentId) childCounts.set(node.parentId, (childCounts.get(node.parentId) ?? 0) + 1);
    });
    const flowNodes = flowData.nodes.map((node) => {
      const source = map?.nodes.find((idea) => idea.id === node.id);
      const masked = Boolean(testMode && treeDepth(map?.nodes ?? [], node.id) >= 2 && !revealedIds.includes(node.id));
      return {
        ...node,
        data: {
          ...node.data,
          text: masked ? "Idée masquée" : node.data.text,
          masked,
          collapsed: Boolean(source?.collapsed),
          childCount: childCounts.get(node.id) ?? 0,
          onToggleCollapse: toggleCollapse,
        },
      };
    });
    const relationEdges: Edge[] = (visibleMap.relations ?? []).map((relation) => ({
      id: relation.id,
      source: relation.source,
      target: relation.target,
      type: "straight",
      label: relation.label,
      style: { stroke: "var(--accent)", strokeDasharray: "6 5", strokeWidth: 1.75 },
      labelStyle: { fill: "var(--ink)", fontSize: 12 },
      labelBgStyle: { fill: "var(--bg)" },
    }));
    setNodes(flowNodes);
    setEdges([...flowData.edges, ...relationEdges]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [nodesKey, edgesKey, collapsedKey, map?.edgeStyle, map?.styleId, map?.title, selectedId, testMode, revealedIds]);

  /* Un clic sur le fond referme aussi le panneau du trait. */

  /* Affichage des nœuds : la carte reste reine, mais un plan lisible évite
     de tourner autour du canevas pour retrouver une idée. Les crochets sont
     déclarés avant la sortie « carte introuvable » : un retour anticipé ne
     doit jamais changer l’ordre des hooks. */
  const desktop = useIsDesktop();
  const selectedHasChildren = useMemo(
    () => Boolean(selectedId && map?.nodes.some((n) => n.parentId === selectedId)),
    [map?.nodes, selectedId],
  );
  const searchMatches = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q || !map) return new Set<string>();
    return new Set(
      map.nodes.filter((n) => n.text.toLowerCase().includes(q)).map((n) => n.id),
    );
  }, [map, searchQuery]);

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

  const selectedRelation = map.relations?.find((relation) => relation.id === selectedRelationId);
  const maskedCount = testMode ? map.nodes.filter((node) => treeDepth(map.nodes, node.id) >= 2 && !revealedIds.includes(node.id)).length : 0;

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
  const selectedMasked = Boolean(selected && testMode && treeDepth(map.nodes, selected.id) >= 2 && !revealedIds.includes(selected.id));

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

  const selectedCollapsed = Boolean(selected && collapsedSet.has(selected.id));

  const toggleCollapse = (nodeId: string) => {
    const current = map.nodes.find((node) => node.id === nodeId);
    if (!current) return;
    pushHistory();
    updateMindNode(map.id, nodeId, { collapsed: !current.collapsed });
    toast(current.collapsed ? "Branche dépliée" : "Branche repliée");
  };

  const applyDisposition = (layout: GraphLayoutKind | "free") => {
    if (layout === "free") {
      setKeepPositions(true);
      toast("Mode libre : positions conservées");
      return;
    }
    pushHistory();
    setKeepPositions(false);
    const matching =
      layout === "tree-both"
        ? "arbre-binaire"
        : layout === "radial"
          ? "reseau"
          : layout === "tree-tb"
            ? "direct"
            : layout === "columns"
              ? "colonnes"
              : layout === "timeline"
                ? "frise"
                : "carte-conceptuelle";
    updateMindMap(map.id, {
      styleId: matching,
      nodes: relayoutMindmap(map, layout),
    });
    window.setTimeout(() => flow?.fitView({ padding: 0.25, duration: 240 }), 40);
  };

  const exportMapJson = () => {
    const payload = JSON.stringify(map, null, 2);
    const blob = new Blob([payload], { type: "application/json;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${(map.title || "carte-mentale").toLowerCase().replace(/\s+/g, "-")}.json`;
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1200);
    toast("Carte exportée en JSON", "accent");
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
              onClick={() => setStyleOpen(true)}
              className="notion-btn hidden h-7 min-h-0 px-2.5 text-[12.5px] sm:inline-flex"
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
            <button
              type="button"
              onClick={exportMapJson}
              className="notion-btn-primary hidden h-7 min-h-0 px-2.5 text-[12.5px] md:inline-flex"
            >
              <Download size={13} aria-hidden />
              Exporter
            </button>
          </div>
        }
      />
      <h1 className="sr-only">{map.title} — carte mentale</h1>

      {/* Barre d’outils plate v10 (.v10-mmbar) */}
      <div className="v10-mmbar" role="toolbar" aria-label="Outils de la carte mentale">
        <button
          type="button"
          onClick={() => {
            const targetId = selectedId ?? map.nodes[0]?.id;
            if (targetId) addChild(targetId, "right");
            else createShape(defaultShape);
          }}
        >
          <Plus size={14} aria-hidden />
          Enfant (Tab)
        </button>
        <button
          type="button"
          disabled={!selectedId}
          onClick={() => {
            if (selectedId) addSibling(selectedId);
          }}
        >
          <Plus size={14} aria-hidden />
          Frère (Maj+Entrée)
        </button>
        <button type="button" onClick={() => createShape(defaultShape)}>
          <Plus size={14} aria-hidden />
          Libre
        </button>
        <button
          type="button"
          aria-pressed={testMode}
          onClick={() => { setTestMode((value) => !value); setRevealedIds([]); }}
        >
          <Target size={14} aria-hidden />Mode test{testMode ? ` · ${maskedCount} masquée(s)` : ""}
        </button>
        <button
          type="button"
          disabled={!selectedId}
          aria-pressed={Boolean(relationFromId)}
          onClick={() => {
            if (!selectedId) return;
            setRelationFromId(selectedId);
            setSelectedRelationId(null);
            toast("Choisissez l’idée cible sur la carte");
          }}
        >
          Relier
        </button>

        <span className="v10-sep" aria-hidden />

        <button
          type="button"
          onClick={undoMap}
          disabled={past.length === 0}
          aria-label="Annuler (Ctrl Z)"
          title="Annuler (Ctrl Z)"
        >
          <Undo2 size={14} aria-hidden />
        </button>
        <button
          type="button"
          onClick={redoMap}
          disabled={future.length === 0}
          aria-label="Rétablir (Ctrl Y)"
          title="Rétablir (Ctrl Y)"
        >
          <Redo2 size={14} aria-hidden />
        </button>

        <span className="v10-sep" aria-hidden />

        <button
          type="button"
          onClick={() => flow?.zoomOut({ duration: 180 })}
          aria-label="Zoom arrière"
        >
          <ZoomOut size={14} aria-hidden />
        </button>
        <span className="min-w-[40px] text-center text-[12.5px] tabular-nums text-muted">
          {zoomPct} %
        </span>
        <button
          type="button"
          onClick={() => flow?.zoomIn({ duration: 180 })}
          aria-label="Zoom avant"
        >
          <ZoomIn size={14} aria-hidden />
        </button>
        <button
          type="button"
          onClick={() => flow?.fitView({ padding: 0.25, duration: 240 })}
          aria-label="Ajuster la vue"
        >
          <Maximize size={14} aria-hidden />
        </button>

        <span className="v10-sep" aria-hidden />

        <label className="sr-only" htmlFor="mm-disposition">
          Disposition
        </label>
        <select
          id="mm-disposition"
          value={keepPositions ? "free" : graphStyle.layout}
          onChange={(e) => applyDisposition(e.target.value as GraphLayoutKind | "free")}
        >
          <option value="tree-both">Organique</option>
          <option value="radial">Radial</option>
          <option value="tree-lr">Arbre horizontal</option>
          <option value="tree-tb">Arbre vertical</option>
          <option value="columns">Colonnes</option>
          <option value="timeline">Frise</option>
          <option value="free">Libre</option>
        </select>

        {selectedHasChildren && selected && (
          <button
            type="button"
            aria-pressed={selectedCollapsed}
            onClick={() => toggleCollapse(selected.id)}
          >
            {selectedCollapsed ? (
              <ChevronRight size={14} aria-hidden />
            ) : (
              <ChevronDown size={14} aria-hidden />
            )}
            {selectedCollapsed ? "Déplier" : "Replier"}
          </button>
        )}

        <span className="flex-1" />

        <input
          type="search"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          onKeyDown={(e) => {
            if (submitsOnEnter(e) && searchMatches.size > 0) {
              const firstId = Array.from(searchMatches)[0];
              const target = map.nodes.find((n) => n.id === firstId);
              if (target) {
                setSelectedId(target.id);
                flow?.setCenter(target.x + 70, target.y + 24, {
                  duration: 240,
                  zoom: Math.max(flow.getZoom(), 0.9),
                });
              }
            }
          }}
          placeholder="Chercher un nœud…"
          aria-label="Chercher un nœud"
          className="hidden w-[160px] md:inline-block"
        />

        {desktop && (
          <>
            <button
              type="button"
              aria-pressed={planOpen}
              onClick={() => setPlanOpen((v) => !v)}
            >
              Plan
            </button>
            <button
              type="button"
              aria-pressed={minimapOpen}
              onClick={() => setMinimapOpen((v) => !v)}
            >
              Mini-carte
            </button>
          </>
        )}
      </div>

      <div className="flex min-h-0 flex-1">
        {desktop && planOpen && (
          <aside
            id="mmplan"
            aria-label="Plan et inspecteur de la carte"
            className="flex w-[230px] shrink-0 flex-col border-r border-line bg-bg"
          >
            <div className="flex items-center justify-between border-b border-line px-3 py-2">
              <span className="text-[12.5px] font-semibold text-ink">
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
            <ul role="tree" aria-label="Plan de la carte" className="flex min-h-0 flex-1 flex-col gap-0.5 overflow-y-auto px-2 py-2">
              {(visibleMap?.nodes ?? map.nodes).map((node) => {
                const depth = depthOf(node.id);
                const isSelected = selectedId === node.id;
                const isMatch = searchMatches.has(node.id);
                const isRoot = !node.parentId;
                  const isFolded = collapsedSet.has(node.id);
                  const isMasked = testMode && depth >= 2 && !revealedIds.includes(node.id);
                  const hasChildren = map.nodes.some((child) => child.parentId === node.id);
                  return (
                    <li key={node.id} role="none" className="flex items-center gap-1">
                      <button
                        type="button"
                        role="treeitem"
                        aria-level={depth + 1}
                        aria-selected={isSelected}
                        aria-expanded={hasChildren ? !isFolded : undefined}
                      onClick={() => {
                        setSelectedId(node.id);
                        setSelectedEdgeId(null);
                        setSelectedRelationId(null);
                        if (isMasked) {
                          setRevealedIds((current) => current.includes(node.id) ? current : [...current, node.id]);
                          toast("Idée révélée");
                        }
                        const size = nodes.find((item) => item.id === node.id)?.data;
                        flow?.setCenter(node.x + (size?.w ?? 140) / 2, node.y + (size?.h ?? 48) / 2, {
                          duration: 240,
                          zoom: Math.max(flow.getZoom(), 0.85),
                        });
                      }}
                      onDoubleClick={() => openEditor(node.id)}
                      style={{ paddingLeft: `${8 + Math.min(depth, 4) * 12}px` }}
                      className={cn(
                        "flex min-w-0 flex-1 items-center gap-2 rounded-field py-1.5 pr-2 text-left text-[12.5px] transition-colors",
                        isSelected
                          ? "bg-surface-2 font-semibold text-ink"
                          : isMatch
                            ? "bg-accent-soft text-accent-ink"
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
                      <span className="flex-1 truncate">{isMasked ? "Idée masquée" : node.text || "Sans titre"}</span>
                      {isFolded && (
                        <span className="text-[11px] font-medium text-muted">…</span>
                      )}
                    </button>
                    {hasChildren && (
                      <button type="button" aria-label={`${isFolded ? "Déplier" : "Replier"} la branche de ${isMasked ? "l’idée masquée" : node.text}`} aria-expanded={!isFolded} onClick={() => toggleCollapse(node.id)} className="grid h-[22px] min-w-[22px] place-items-center rounded-full border border-line bg-bg px-1 text-[11px] text-muted hover:bg-surface-2">
                        {isFolded ? map.nodes.filter((child) => child.parentId === node.id).length : "−"}
                      </button>
                    )}
                  </li>
                );
              })}
            </ul>

            {/* Inspecteur du nœud intégré en bas du volet Plan (maquette v10) */}
            <div id="mminsp" className="border-t border-line px-3 py-3">
              <p className="mb-2 text-[12px] font-semibold text-muted">
                Inspecteur du nœud
              </p>
              {selected && !selectedMasked ? (
                <div className="flex flex-col gap-2.5">
                  <label htmlFor="mm-insp-text" className="sr-only">
                    Libellé
                  </label>
                  <input
                    id="mm-insp-text"
                    value={selected.text}
                    onChange={(e) =>
                      updateMindNode(map.id, selected.id, { text: e.target.value })
                    }
                    className="field h-8 px-2 text-[12.5px]"
                  />
                  <div className="grid grid-cols-6 gap-1">
                    {(["circle", "rect", "square", "diamond", "pill", "hex"] as const).map(
                      (shape) => (
                        <button
                          key={shape}
                          type="button"
                          onClick={() => updateMindNode(map.id, selected.id, { shape })}
                          aria-label={`Forme ${shapeLabel(shape)}`}
                          aria-pressed={selected.shape === shape}
                          className={cn(
                            "flex h-7 items-center justify-center rounded-field border",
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
                            "h-5 w-5 rounded-full border",
                            active ? "ring-2 ring-accent ring-offset-1" : "border-line",
                          )}
                          style={{ background: c.swatch }}
                        />
                      );
                    })}
                  </div>
                  {selected.parentId && (
                    <button
                      type="button"
                      onClick={() => {
                        pushHistory();
                        removeMindNode(map.id, selected.id);
                        setSelectedId(selected.parentId ?? null);
                        toast("Branche supprimée");
                      }}
                      className="notion-btn min-h-[28px] justify-start text-[12px] text-danger"
                    >
                      <Trash2 size={13} aria-hidden />
                      Supprimer la branche
                    </button>
                  )}
                </div>
              ) : (
                <p className="text-[12px] text-muted">
                  Sélectionnez un nœud pour éditer sa couleur, sa forme ou le lier.
                </p>
              )}
            </div>
          </aside>
        )}

      <div
        ref={mapRef}
        tabIndex={0}
        aria-label="Zone interactive de la carte mentale"
        onKeyDownCapture={(event) => {
          const target = event.target as HTMLElement | null;
          if (target && ["INPUT", "TEXTAREA", "SELECT", "BUTTON"].includes(target.tagName)) return;
          if (editingId) return;
          const mod = event.metaKey || event.ctrlKey;
          if (mod && event.key.toLowerCase() === "z") {
            event.preventDefault();
            if (event.shiftKey) redoMap(); else undoMap();
            return;
          }
          if (mod && event.key.toLowerCase() === "y") { event.preventDefault(); redoMap(); return; }
          if (!selectedId) return;
          if (event.key === "Tab" && !event.shiftKey) {
            event.preventDefault();
            addChild(selectedId, "right");
            return;
          }
          if (event.key === "Enter") {
            event.preventDefault();
            if (event.shiftKey) addSibling(selectedId); else addChild(selectedId, "right");
            return;
          }
          if (event.key === "F2") { event.preventDefault(); openEditor(selectedId); return; }
          if (event.key === " ") { event.preventDefault(); toggleCollapse(selectedId); return; }
          if (event.key === "Delete" || event.key === "Backspace") {
            const current = map.nodes.find((node) => node.id === selectedId);
            if (current?.parentId) {
              event.preventDefault();
              pushHistory();
              removeMindNode(id, current.id);
              setSelectedId(current.parentId);
              requestAnimationFrame(() => mapRef.current?.focus());
            }
            return;
          }
          if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(event.key)) {
            const to = neighbour(map.nodes, selectedId, event.key as ArrowKey, graphStyle.layout === "tree-tb" ? "down" : graphStyle.layout === "tree-lr" ? "right" : "balanced");
            if (to) {
              event.preventDefault();
              setSelectedId(to);
              const node = map.nodes.find((item) => item.id === to);
              const flowNode = nodes.find((item) => item.id === to);
              if (node && flowNode) flow?.setCenter(node.x + flowNode.data.w / 2, node.y + flowNode.data.h / 2, { duration: 140, zoom: flow.getZoom() });
            }
          }
        }}
        className="relative min-h-0 flex-1 outline-none"
      >
        <div className="flow-fill">
        <ReactFlow
          onInit={(instance) => {
            setFlow(instance);
            setZoomPct(Math.round(instance.getZoom() * 100));
          }}
          onMoveEnd={(_, viewport) => {
            setZoomPct(Math.round(viewport.zoom * 100));
          }}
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
          disableKeyboardA11y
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
            if (relationFromId && relationFromId !== node.id) {
              pushHistory();
              const relation = { id: `rel-${Date.now().toString(36)}`, source: relationFromId, target: node.id, label: "Relie" };
              updateMindMap(map.id, { relations: [...(map.relations ?? []), relation] });
              setRelationFromId(null);
              setSelectedRelationId(relation.id);
              toast("Relation ajoutée");
            } else if (relationFromId === node.id) {
              toast("Choisissez une autre idée comme cible");
            }
            setSelectedId(node.id);
            setSelectedEdgeId(null);
            if (testMode && treeDepth(map.nodes, node.id) >= 2 && !revealedIds.includes(node.id)) {
              setRevealedIds((current) => [...current, node.id]);
              toast("Idée révélée");
            }
          }}
          /* Toucher un trait ouvre son habillage : couleur, épaisseur, pointillé,
             forme de la pointe. */
          onEdgeClick={(_, edge) => {
            if (map.relations?.some((relation) => relation.id === edge.id)) {
              setSelectedRelationId(edge.id);
              setSelectedEdgeId(null);
            } else {
              setSelectedEdgeId(edge.id);
              setSelectedRelationId(null);
              setDockOpen(true);
            }
            setSelectedId(null);
          }}
          onNodeDoubleClick={(_, node) => openEditor(node.id)}
          onNodeDragStop={(_, node) => {
            updateMindNode(map.id, node.id, {
              x: Math.round(node.position.x - node.data.w / 2),
              y: Math.round(node.position.y - node.data.h / 2),
            });
          }}
          onPaneClick={() => {
            setSelectedId(null);
            setSelectedEdgeId(null);
            setSelectedRelationId(null);
            setRelationFromId(null);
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
                className="!bottom-14 !left-4 !rounded-rect !border !border-line !bg-surface !shadow-float [&_button]:!border-line [&_button]:!bg-surface [&_button]:!fill-ink"
              />
              {minimapOpen && (
                <MiniMap
                  pannable
                  zoomable
                  position="bottom-right"
                  ariaLabel="Aperçu de la carte"
                  className="!bottom-14 !right-4 !rounded-rect !border !border-line !bg-surface"
                  maskColor="var(--surface-2)"
                  nodeColor={(node) =>
                    (node.data as FlowNodeData).root ? "var(--accent)" : "var(--line-strong)"
                  }
                  nodeStrokeWidth={0}
                  nodeBorderRadius={4}
                />
              )}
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

        {/* Barre d’état v10 en bas de la carte (.v10-mmst) */}
        <div className="v10-mmst">
          <span className="hidden truncate sm:inline">
            Entrée : enfant · Maj+Entrée : frère · Espace : replier · Double-clic ou F2 : éditer · Flèches : naviguer
          </span>
          <span role="status" aria-live="polite" className="sr-only">
            {testMode ? `Mode test activé, ${maskedCount} idées masquées.` : relationFromId ? "Choisissez l’idée cible pour créer la relation." : ""}
          </span>
          <span className="flex-1" />
          <span className="tabular-nums">
            {(visibleMap?.nodes ?? map.nodes).length} nœuds · {((visibleMap?.edges ?? map.edges).length + (visibleMap?.relations?.length ?? 0))} liens
          </span>
        </div>
      </div>
        {desktop && (
          <aside aria-label="Propriétés de l’idée" className="hidden w-[290px] shrink-0 flex-col gap-3 overflow-y-auto border-l border-line bg-bg p-3 text-[13px] lg:flex">
            {selectedRelation ? (
              <>
                <h2 className="text-[14px] font-semibold">Propriétés de la relation</h2>
                <label className="block text-muted">Libellé
                  <input value={selectedRelation.label} onFocus={pushHistory} onChange={(event) => updateMindMap(map.id, { relations: map.relations?.map((relation) => relation.id === selectedRelation.id ? { ...relation, label: event.target.value } : relation) })} className="field mt-1 h-8 w-full px-2 text-ink" />
                </label>
                <button type="button" className="notion-btn justify-start text-danger" onClick={() => { pushHistory(); updateMindMap(map.id, { relations: map.relations?.filter((relation) => relation.id !== selectedRelation.id) }); setSelectedRelationId(null); }}>Supprimer la relation</button>
              </>
            ) : selectedMasked ? (
              <p className="text-muted">Cette idée est masquée. Cliquez dessus pour la révéler.</p>
            ) : selected ? (
              <>
                <h2 className="text-[14px] font-semibold">Propriétés de l’idée</h2>
                <label className="block text-muted">Texte
                  <input value={selected.text} onFocus={pushHistory} onChange={(event) => updateMindNode(map.id, selected.id, { text: event.target.value })} className="field mt-1 h-8 w-full px-2 text-ink" />
                </label>
                <label className="block text-muted">Note jointe
                  <textarea value={selected.note ?? ""} onFocus={pushHistory} onChange={(event) => updateMindNode(map.id, selected.id, { note: event.target.value })} className="field mt-1 min-h-16 w-full p-2 text-ink" />
                </label>
                <label className="block text-muted">Lien vers une note
                  <input value={selected.link ?? ""} onFocus={pushHistory} onChange={(event) => updateMindNode(map.id, selected.id, { link: event.target.value })} className="field mt-1 h-8 w-full px-2 text-ink" />
                </label>
                <div role="group" aria-label="Couleur" className="flex flex-wrap gap-1.5">
                  {PAINT_COLORS.slice(0, 6).map((choice) => <button key={choice.label} type="button" aria-label={`Couleur ${choice.label}`} aria-pressed={(selected.paint?.fill ?? null) === choice.value} onClick={() => { pushHistory(); updateMindNode(map.id, selected.id, { paint: { ...selected.paint, fill: choice.value ?? undefined } }); }} className="h-6 w-6 rounded-full border border-line-strong aria-pressed:ring-2 aria-pressed:ring-accent" style={{ background: choice.swatch }} />)}
                </div>
                <button type="button" className="notion-btn justify-start text-danger" disabled={!selected.parentId} onClick={() => { if (!selected.parentId) return; pushHistory(); removeMindNode(map.id, selected.id); setSelectedId(selected.parentId); }}>Supprimer la branche</button>
              </>
            ) : <p className="text-muted">Sélectionnez une idée pour afficher ses propriétés.</p>}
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
              onKeyDown={(event) => {
                if (!event.defaultPrevented && submitsOnEnter(event)) {
                  event.preventDefault();
                  if (draftText.trim()) {
                    updateMindNode(map.id, editing.id, { text: draftText.trim() });
                  }
                  setEditingId(null);
                }
              }}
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
