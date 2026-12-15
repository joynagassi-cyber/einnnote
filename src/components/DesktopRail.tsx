import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type ReactNode,
} from "react";
import { useLocation } from "react-router-dom";
import {
  Bell,
  BookHeart,
  ChevronsLeft,
  ChevronsRight,
  ChevronDown,
  ChevronRight,
  GripVertical,
  Folder,
  Settings,
  Keyboard,
  Search,
  Moon,
  SquarePlus,
  Layers,
  Sun,
  Trash2,
  type LucideIcon,
} from "lucide-react";
import { useJournalStore } from "@/stores/useJournalStore";
import { getEinnoteIcon } from "@/lib/editor/domternal/icons";
import { cn } from "@/lib/utils";
import { useContentStore } from "@/stores/useContentStore";
import { effectiveMode, useAppStore } from "@/stores/useAppStore";
import { dueReviewCount } from "@/lib/review";
import {
  forcedLayout,
  useCompactRail,
  useIsDesktop,
  useRail,
} from "@/lib/useMediaQuery";
import { wallById, wallUrl } from "@/lib/walls";
import { useWallPalette } from "@/lib/useWallPalette";
import {
  FOCUS_SEARCH_EVENT,
  SHORTCUTS,
  useDesktopShortcuts,
} from "@/lib/useDesktopShortcuts";
import { Sheet } from "@/components/Layout";
import { prefetchRoute } from "@/lib/prefetchRoutes";
import { useNavStore } from "@/stores/useNavStore";
import { resolveItems, type NavId } from "@/lib/navigation";
import { NoteIconView } from "@/components/note/NoteIconView";
import { BrandLogo } from "@/components/BrandLogo";
import { Onboarding } from "@/components/Onboarding";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { submitsOnEnter } from "@/lib/keyboard";
import { useViewNavigate } from "@/lib/useViewNavigate";

const TREE_EXPANDED_KEY = "engram.tree.expanded";
const RAIL_WIDTH_KEY = "engram.rail.width";

function readRailWidth(): number | null {
  try {
    const raw = localStorage.getItem(RAIL_WIDTH_KEY);
    if (!raw) return null;
    const n = Number.parseInt(raw, 10);
    return Number.isFinite(n) && n >= 200 && n <= 360 ? n : null;
  } catch {
    return null;
  }
}

function readExpandedIds(): string[] {
  try {
    const raw = localStorage.getItem(TREE_EXPANDED_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x) => typeof x === "string") : [];
  } catch {
    return [];
  }
}

/* ------------------------------------------------------------------ */
/* Coquille bureau : rail + colonne de contenu                         */
/* ------------------------------------------------------------------ */

export function AppShell({ children }: { children: ReactNode }) {
  const rail = useRail();
  const widthCompact = useCompactRail();
  const railPreference = useAppStore((s) => s.settings.rail ?? "auto");
  const setRail = useAppStore((s) => s.setRail);
  const compact =
    railPreference === "collapsed"
      ? true
      : railPreference === "expanded"
        ? false
        : widthCompact;
  const desktop = useIsDesktop();
  const navigate = useViewNavigate();
  const [helpOpen, setHelpOpen] = useState(false);
  const layout = useAppStore((s) => s.settings.layout);

  useEffect(() => {
    const forced = forcedLayout() ?? layout ?? "auto";
    document.documentElement.dataset.layout = forced;
  }, [layout, rail]);

  useEffect(() => {
    document.documentElement.dataset.rail = railPreference;
  }, [railPreference]);

  useDesktopShortcuts(desktop, {
    onSearch: () => {
      if (window.location.pathname !== "/") navigate("/");
      document.dispatchEvent(new Event(FOCUS_SEARCH_EVENT));
    },
    onNew: () => navigate("/new"),
    onHelp: () => setHelpOpen(true),
    onNavigate: (path) => navigate(path),
  });

  return (
    <div className="app-shell">
      <WallLayer />
      {rail && (
        <DesktopRail
          compact={compact}
          onToggleWidth={() =>
            setRail(
              railPreference === "collapsed"
                ? "expanded"
                : railPreference === "expanded"
                  ? "collapsed"
                  : compact
                    ? "expanded"
                    : "collapsed",
            )
          }
          onShowShortcuts={() => setHelpOpen(true)}
        />
      )}
      <a className="skip-link" href="#main-content">
        Passer au contenu principal
      </a>
      <main id="main-content" className="app-main" tabIndex={-1} aria-label="Contenu principal">
        {children}
      </main>
      <Sheet
        open={helpOpen}
        onClose={() => setHelpOpen(false)}
        title="Raccourcis clavier"
      >
        <p className="mb-3 text-[14px] leading-[21px] text-muted">
          Actifs uniquement en bureau, et jamais pendant que vous écrivez.
        </p>
        <ul className="flex flex-col">
          {SHORTCUTS.map((shortcut) => (
            <li
              key={shortcut.label}
              className="flex items-center justify-between gap-3 border-b border-line py-2.5 text-[14.5px] last:border-0"
            >
              <span>{shortcut.label}</span>
              <span className="flex shrink-0 items-center gap-1">
                {shortcut.keys.map((key, index) => (
                  <kbd key={index} className="kbd">
                    {key}
                  </kbd>
                ))}
              </span>
            </li>
          ))}
        </ul>
      </Sheet>
      <Onboarding />
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Fond « verre »                                                      */
/* ------------------------------------------------------------------ */

export function WallLayer() {
  const wallpaper = useAppStore((s) => s.settings.wallpaper);
  useWallPalette();
  if (!wallpaper || !wallById(wallpaper)) return null;
  return (
    <div className="wall-layer" aria-hidden="true" data-wall-layer={wallpaper}>
      <div
        className="wall-image"
        style={{ backgroundImage: `url(${wallUrl(wallpaper)})` }}
      />
      <div className="wall-veil" />
      <div className="wall-grain" />
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Barre latérale à arbre                                              */
/* ------------------------------------------------------------------ */

export function DesktopRail({
  compact = false,
  onToggleWidth,
  onShowShortcuts,
}: {
  compact?: boolean;
  onToggleWidth?: () => void;
  onShowShortcuts?: () => void;
}) {
  const navigate = useViewNavigate();
  const { pathname } = useLocation();
  const notes = useContentStore((s) => s.notes);
  const questions = useContentStore((s) => s.questions);
  const links = useContentStore((s) => s.links);
  const cards = useContentStore((s) => s.cards);
  const zettel = useContentStore((s) => s.zettel);
  const vaults = useContentStore((s) => s.vaults);
  const projects = useContentStore((s) => s.projects);
  const journals = useJournalStore((s) => s.journals);
  const [journalsOpen, setJournalsOpen] = useState(true);
  const [spacesOpen, setSpacesOpen] = useState(true);
  const settings = useAppStore((s) => s.settings);
  const toggleTheme = useAppStore((s) => s.toggleTheme);
  const setNotebookName = useAppStore((s) => s.setNotebookName);

  const due = useMemo(
    () => dueReviewCount({ notes, questions, links, cards, zettel, vaults, projects }),
    [notes, questions, links, cards, zettel, vaults, projects],
  );
  const isDark = effectiveMode(settings) === "dark";
  const notebookName = settings.notebookName?.trim() || "Mon carnet";
  const notebookInitial = notebookName.slice(0, 1).toUpperCase() || "E";

  const [editingBook, setEditingBook] = useState(false);
  const [bookDraft, setBookDraft] = useState(notebookName);
  const [resizing, setResizing] = useState(false);
  const [railWidth, setRailWidth] = useState<number>(() => readRailWidth() ?? 256);

  const applyRailWidth = (raw: number) => {
    const next = Math.max(200, Math.min(360, Math.round(raw)));
    setRailWidth(next);
    document.documentElement.style.setProperty("--rail-custom", `${next}px`);
    try {
      localStorage.setItem(RAIL_WIDTH_KEY, String(next));
    } catch {
      /* stockage indisponible */
    }
  };

  useEffect(() => {
    const savedWidth = readRailWidth();
    if (savedWidth && !compact) {
      setRailWidth(savedWidth);
      document.documentElement.style.setProperty("--rail-custom", `${savedWidth}px`);
    }
  }, [compact]);

  const startResize = (event: React.PointerEvent<HTMLDivElement>) => {
    if (compact) return;
    event.preventDefault();
    setResizing(true);
    const onMove = (moveEvent: PointerEvent) => {
      applyRailWidth(moveEvent.clientX);
    };
    const onUp = () => {
      setResizing(false);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  };

  const navItems = useNavStore((state) => state.desktop);
  const moveNav = useNavStore((state) => state.move);
  const placeBeforeNav = useNavStore((state) => state.placeBefore);
  const [dragId, setDragId] = useState<NavId | null>(null);
  const [overId, setOverId] = useState<NavId | null>(null);
  const [moveMenuId, setMoveMenuId] = useState<NavId | null>(null);
  const desktopNav = resolveItems(navItems);

  const finishDrag = () => {
    if (dragId && overId && dragId !== overId) {
      placeBeforeNav("desktop", dragId, overId);
    }
    setDragId(null);
    setOverId(null);
  };

  const isMain = (to: string) =>
    to === "/" ? pathname === "/" : pathname.startsWith(to);

  /* Arbre Espaces → Projets → Vaults / Notes */
  const liveNotes = useMemo(
    () => notes.filter((n) => !n.deletedAt),
    [notes],
  );

  const [expandedIds, setExpandedIds] = useState<string[]>(() => {
    const saved = readExpandedIds();
    if (saved.length > 0) return saved;
    return projects[0]?.id ? [projects[0].id] : [];
  });

  useEffect(() => {
    try {
      localStorage.setItem(TREE_EXPANDED_KEY, JSON.stringify(expandedIds));
    } catch {
      /* stockage plein ou désactivé */
    }
  }, [expandedIds]);

  const expandedSet = useMemo(() => new Set(expandedIds), [expandedIds]);
  const toggleExpanded = useCallback((id: string) => {
    setExpandedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  }, []);

  /* Liste linéaire des nœuds visibles dans l’arbre pour le clavier (WAI-ARIA TreeView) */
  interface FlatTreeNode {
    key: string;
    parentKey?: string;
    expandable?: boolean;
    expanded?: boolean;
    onActivate: () => void;
    onExpand?: () => void;
    onCollapse?: () => void;
  }

  const flatNodes = useMemo<FlatTreeNode[]>(() => {
    if (compact) return [];
    const list: FlatTreeNode[] = [];
    for (const project of projects) {
      const pKey = `project:${project.id}`;
      const pOpen = expandedSet.has(project.id);
      const pVaults = vaults.filter((v) => v.projectId === project.id);
      const pNotes = liveNotes.filter((n) => n.projectId === project.id && !n.vaultId);
      const hasChildren = pVaults.length > 0 || pNotes.length > 0;
      list.push({
        key: pKey,
        expandable: hasChildren,
        expanded: pOpen,
        onActivate: () => navigate(`/spaces/${project.id}`),
        onExpand: () => {
          if (hasChildren && !pOpen) toggleExpanded(project.id);
        },
        onCollapse: () => {
          if (pOpen) toggleExpanded(project.id);
        },
      });
      if (pOpen) {
        for (const vault of pVaults) {
          const vKey = `vault:${vault.id}`;
          const vOpen = expandedSet.has(vault.id);
          const vNotes = liveNotes.filter((n) => n.vaultId === vault.id);
          list.push({
            key: vKey,
            parentKey: pKey,
            expandable: vNotes.length > 0,
            expanded: vOpen,
            onActivate: () => navigate(`/vault/${vault.id}`),
            onExpand: () => {
              if (vNotes.length > 0 && !vOpen) toggleExpanded(vault.id);
            },
            onCollapse: () => {
              if (vOpen) toggleExpanded(vault.id);
            },
          });
          if (vOpen) {
            for (const note of vNotes) {
              list.push({
                key: `note:${note.id}`,
                parentKey: vKey,
                onActivate: () => navigate(`/note/${note.id}`),
              });
            }
          }
        }
        for (const note of pNotes) {
          list.push({
            key: `note:${note.id}`,
            parentKey: pKey,
            onActivate: () => navigate(`/note/${note.id}`),
          });
        }
      }
    }
    return list;
  }, [compact, projects, vaults, liveNotes, expandedSet, navigate, toggleExpanded]);

  const [focusedTreeKey, setFocusedTreeKey] = useState<string>(
    () => flatNodes[0]?.key ?? "",
  );
  const treeRef = useRef<HTMLUListElement>(null);

  useEffect(() => {
    if (flatNodes.length > 0 && !flatNodes.some((n) => n.key === focusedTreeKey)) {
      setFocusedTreeKey(flatNodes[0].key);
    }
  }, [flatNodes, focusedTreeKey]);

  const focusTreeKey = (key: string) => {
    setFocusedTreeKey(key);
    window.requestAnimationFrame(() => {
      const target = treeRef.current?.querySelector<HTMLElement>(
        `[data-tree-key="${CSS.escape(key)}"]`,
      );
      target?.focus();
    });
  };

  const handleTreeKeyDown = (
    event: ReactKeyboardEvent<HTMLElement>,
    node: FlatTreeNode,
  ) => {
    const idx = flatNodes.findIndex((item) => item.key === node.key);
    if (idx === -1) return;
    if (event.key === "ArrowDown") {
      event.preventDefault();
      const next = flatNodes[Math.min(flatNodes.length - 1, idx + 1)];
      if (next) focusTreeKey(next.key);
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      const prev = flatNodes[Math.max(0, idx - 1)];
      if (prev) focusTreeKey(prev.key);
    } else if (event.key === "Home") {
      event.preventDefault();
      if (flatNodes[0]) focusTreeKey(flatNodes[0].key);
    } else if (event.key === "End") {
      event.preventDefault();
      const last = flatNodes[flatNodes.length - 1];
      if (last) focusTreeKey(last.key);
    } else if (event.key === "ArrowRight") {
      event.preventDefault();
      if (node.expandable && !node.expanded) {
        node.onExpand?.();
      } else if (node.expandable && node.expanded) {
        const next = flatNodes[idx + 1];
        if (next && next.parentKey === node.key) focusTreeKey(next.key);
      }
    } else if (event.key === "ArrowLeft") {
      event.preventDefault();
      if (node.expandable && node.expanded) {
        node.onCollapse?.();
      } else if (node.parentKey) {
        focusTreeKey(node.parentKey);
      }
    } else if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      node.onActivate();
    }
  };

  return (
    <aside
      className="rail"
      aria-label="Barre latérale"
      data-compact={compact ? "true" : "false"}
      onPointerUp={finishDrag}
      onPointerLeave={() => setOverId(null)}
    >
      {/* 1. En-tête du carnet (.ws dans v10) */}
      <div
        className={cn(
          "flex items-center justify-between gap-2",
          compact ? "flex-col gap-2 px-2 pb-2 pt-3" : "px-3 pb-1 pt-2.5",
        )}
      >
        {compact ? (
          <button
            type="button"
            onClick={() => navigate("/")}
            aria-label={`${notebookName} — accueil`}
            title={notebookName}
            className="grid h-[30px] w-[30px] place-items-center overflow-hidden rounded-[7px]"
          >
            <BrandLogo className="h-full w-full" />
          </button>
        ) : (
          <div className="flex min-w-0 flex-1 items-center gap-2">
            <button
              type="button"
              onClick={() => navigate("/")}
              aria-label="Accueil Einnote"
              className="grid h-[28px] w-[28px] shrink-0 place-items-center overflow-hidden rounded-[6px]"
            >
              <BrandLogo className="h-full w-full" />
            </button>
            {editingBook ? (
              <input
                value={bookDraft}
                onChange={(e) => setBookDraft(e.target.value)}
                onBlur={() => {
                  setNotebookName(bookDraft);
                  setEditingBook(false);
                }}
                onKeyDown={(e) => {
                  if (submitsOnEnter(e)) {
                    setNotebookName(bookDraft);
                    setEditingBook(false);
                  } else if (e.key === "Escape") {
                    setBookDraft(notebookName);
                    setEditingBook(false);
                  }
                }}
                autoFocus
                aria-label="Nom du carnet"
                className="h-7 min-w-0 flex-1 rounded-rect border border-accent bg-bg px-1.5 text-[14px] font-semibold text-ink outline-none"
              />
            ) : (
              <button
                type="button"
                onClick={() => {
                  setBookDraft(notebookName);
                  setEditingBook(true);
                }}
                title="Renommer le carnet"
                className="min-w-0 flex-1 truncate rounded-rect px-1 py-0.5 text-left text-[14px] font-semibold text-ink hover:bg-surface-2"
              >
                {notebookName === "Mon carnet" ? "Einnote" : notebookName}
              </button>
            )}
          </div>
        )}

        <div className={cn("flex shrink-0 items-center", compact ? "flex-col gap-1" : "gap-0.5")}>
          <button
            type="button"
            onClick={() => navigate("/review")}
            aria-label={
              due > 0
                ? `${due} carte${due > 1 ? "s" : ""} à réviser`
                : "Rappels et révision"
            }
            title={due > 0 ? `${due} à réviser` : "Révision"}
            className="icon-btn relative h-7 w-7 shrink-0 text-muted hover:text-ink"
          >
            <Bell size={15} strokeWidth={1.75} aria-hidden />
            {due > 0 && (
              <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-accent px-1 text-[10px] font-bold leading-none text-on-accent">
                {due}
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={onToggleWidth}
            aria-label={compact ? "Déplier la barre latérale" : "Replier la barre latérale"}
            title={compact ? "Déplier" : "Replier (Ctrl \\)"}
            aria-expanded={!compact}
            className="icon-btn h-7 w-7 shrink-0 text-muted hover:text-ink"
          >
            {compact ? (
              <ChevronsRight size={15} strokeWidth={1.75} aria-hidden />
            ) : (
              <ChevronsLeft size={15} strokeWidth={1.75} aria-hidden />
            )}
          </button>
        </div>
      </div>

      {/* 2. Actions rapides & Navigation principale + Sections (.scroll dans v10) */}
      <nav
        className={cn(
          "flex-1 overflow-y-auto pb-3 pt-1",
          compact ? "px-1.5" : "px-2",
        )}
        aria-label="Navigation du bureau"
      >
        <div className={cn("mb-0.5 flex flex-col gap-0.5", compact && "items-center")}>
          <button
            type="button"
            onClick={() => {
              if (pathname !== "/") navigate("/");
              window.requestAnimationFrame(() =>
                document.dispatchEvent(new Event(FOCUS_SEARCH_EVENT)),
              );
            }}
            aria-label="Rechercher"
            title="Rechercher (/)"
            className={cn(
              "flex items-center rounded-rect text-[13.5px] font-medium text-muted transition-colors hover:bg-surface-2 hover:text-ink",
              compact ? "h-9 w-9 justify-center" : "min-h-[30px] w-full gap-2 px-2",
            )}
          >
            <Search size={16} strokeWidth={1.75} className="shrink-0" aria-hidden />
            {!compact && <span className="flex-1 truncate text-left">Rechercher</span>}
            {!compact && <small className="text-[11.5px] font-normal text-muted">Ctrl K</small>}
          </button>

          <button
            type="button"
            onClick={() => navigate("/new")}
            aria-label="Nouvelle note"
            title="Nouvelle note"
            aria-current={pathname === "/new" ? "page" : undefined}
            className={cn(
              "flex items-center rounded-rect text-[13.5px] font-medium transition-colors",
              pathname === "/new"
                ? "bg-surface-2 font-semibold text-ink"
                : "text-muted hover:bg-surface-2 hover:text-ink",
              compact ? "h-9 w-9 justify-center" : "min-h-[30px] w-full gap-2 px-2",
            )}
          >
            <SquarePlus size={16} strokeWidth={1.75} className="shrink-0" aria-hidden />
            {!compact && <span className="flex-1 truncate text-left">Nouvelle note</span>}
          </button>
        </div>
        <div
          className="flex flex-col gap-0.5"
          onPointerUp={finishDrag}
          onPointerLeave={() => setOverId(null)}
        >
          {desktopNav.map((item) => (
            <div
              key={item.id}
              className="group relative"
              onPointerEnter={() => {
                if (dragId && dragId !== item.id) setOverId(item.id);
              }}
              onPointerMove={() => {
                if (dragId && dragId !== item.id && overId !== item.id) setOverId(item.id);
              }}
            >
              <RailItem
                compact={compact}
                icon={item.icon}
                label={item.label}
                badge={item.id === "review" && due > 0 ? due : undefined}
                active={isMain(item.to)}
                prefetch={item.to}
                selected={dragId === item.id}
                outlined={Boolean(dragId)}
                onClick={() => {
                  if (dragId) {
                    finishDrag();
                    return;
                  }
                  navigate(item.to);
                }}
                handle={
                  <Popover
                    open={moveMenuId === item.id}
                    onOpenChange={(open) => setMoveMenuId(open ? item.id : null)}
                  >
                    <PopoverTrigger asChild>
                      <button
                        type="button"
                        aria-label={`Déplacer ${item.label}`}
                        title="Glisser ou appuyer sur Flèche haut / bas pour déplacer"
                        onPointerDown={(event) => {
                          event.preventDefault();
                          event.stopPropagation();
                          setDragId(item.id);
                          setOverId(null);
                        }}
                        onClick={(event) => event.stopPropagation()}
                        onKeyDown={(event) => {
                          if (event.key === "ArrowUp") {
                            event.preventDefault();
                            moveNav("desktop", item.id, -1);
                          }
                          if (event.key === "ArrowDown") {
                            event.preventDefault();
                            moveNav("desktop", item.id, 1);
                          }
                        }}
                        className={cn(
                          "flex shrink-0 cursor-grab touch-none items-center justify-center rounded-md text-muted transition-opacity",
                          "hover:bg-surface-2 hover:text-ink focus-visible:opacity-100 active:cursor-grabbing",
                          compact
                            ? "absolute right-0.5 top-0.5 h-4 w-4 opacity-0 group-hover:opacity-100"
                            : "h-7 w-6 opacity-35 group-hover:opacity-100",
                        )}
                      >
                        <GripVertical size={13} aria-hidden />
                      </button>
                    </PopoverTrigger>
                    <PopoverContent side="right" align="start" className="w-44 p-1.5">
                      <p className="px-2 py-1 text-[11.5px] font-medium text-muted">
                        Déplacer vers…
                      </p>
                      <button
                        type="button"
                        onClick={() => {
                          moveNav("desktop", item.id, -1);
                          setMoveMenuId(null);
                        }}
                        className="flex w-full items-center rounded-md px-2 py-1.5 text-left text-[13px] text-ink hover:bg-surface-2"
                      >
                        Monter
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          moveNav("desktop", item.id, 1);
                          setMoveMenuId(null);
                        }}
                        className="flex w-full items-center rounded-md px-2 py-1.5 text-left text-[13px] text-ink hover:bg-surface-2"
                      >
                        Descendre
                      </button>
                    </PopoverContent>
                  </Popover>
                }
              />
              {overId === item.id && (
                <span
                  className="pointer-events-none absolute inset-x-1 -top-px h-0.5 rounded-full bg-accent"
                  aria-hidden
                />
              )}
            </div>
          ))}
        </div>

        {/* Section Journaux (maquette v10) */}
        {!compact && (
          <div className="mt-3.5">
            <div className="px-1 pb-0.5">
              <button
                type="button"
                aria-expanded={journalsOpen}
                aria-label="Section Journaux"
                onClick={() => setJournalsOpen((v) => !v)}
                className="flex min-h-[24px] w-full items-center gap-1 rounded-rect px-1.5 text-[12px] font-semibold text-muted hover:bg-surface-2 hover:text-ink"
              >
                {journalsOpen ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
                <span>Journaux</span>
              </button>
            </div>
            {journalsOpen && (
              <div className="flex flex-col gap-0.5">
                <button
                  type="button"
                  onClick={() => navigate("/journals")}
                  aria-current={pathname === "/journals" ? "page" : undefined}
                  className={cn(
                    "flex min-h-[30px] w-full items-center gap-2 rounded-rect px-2 text-[13.5px] font-medium transition-colors",
                    pathname === "/journals"
                      ? "bg-surface-2 font-semibold text-ink"
                      : "text-muted hover:bg-surface-2 hover:text-ink",
                  )}
                >
                  <BookHeart size={16} strokeWidth={1.75} className="shrink-0" aria-hidden />
                  <span className="truncate">Tous les journaux</span>
                </button>
                {journals.map((j) => {
                  const IconComp = getEinnoteIcon(j.icon).component;
                  const jActive = pathname === `/journals/${j.id}`;
                  return (
                    <button
                      key={j.id}
                      type="button"
                      onClick={() => navigate(`/journals/${j.id}`)}
                      aria-current={jActive ? "page" : undefined}
                      className={cn(
                        "flex min-h-[28px] w-full items-center gap-2 rounded-rect pl-6 pr-2 text-[13px] font-medium transition-colors",
                        jActive
                          ? "bg-surface-2 font-semibold text-ink"
                          : "text-muted hover:bg-surface-2 hover:text-ink",
                      )}
                    >
                      <IconComp size={15} strokeWidth={1.75} className="shrink-0" aria-hidden />
                      <span className="truncate">{j.name}</span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* Section Espaces : arborescence Projet -> Vault / Notes */}
        {!compact && projects.length > 0 && (
          <div className="mt-3.5">
            <div className="flex items-center justify-between px-1 pb-0.5">
              <button
                type="button"
                aria-expanded={spacesOpen}
                aria-label="Section Espaces"
                onClick={() => setSpacesOpen((v) => !v)}
                className="flex min-h-[24px] items-center gap-1 rounded-rect px-1.5 text-[12px] font-semibold text-muted hover:bg-surface-2 hover:text-ink"
              >
                {spacesOpen ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
                <span>Espaces</span>
              </button>
              <button
                type="button"
                onClick={() => navigate("/spaces")}
                aria-label="Ouvrir tous les espaces"
                className="rounded-md px-1.5 py-0.5 text-[11.5px] text-muted hover:bg-surface-2 hover:text-ink"
              >
                Tout voir
              </button>
            </div>
            <ul
              ref={treeRef}
              role="tree"
              aria-label="Arborescence des espaces et notes"
              hidden={!spacesOpen}
              className="flex flex-col gap-0.5"
            >
              {projects.map((project) => {
                const pKey = `project:${project.id}`;
                const pOpen = expandedSet.has(project.id);
                const pVaults = vaults.filter((v) => v.projectId === project.id);
                const pNotes = liveNotes.filter(
                  (n) => n.projectId === project.id && !n.vaultId,
                );
                const hasChildren = pVaults.length > 0 || pNotes.length > 0;
                const pActive = pathname === `/spaces/${project.id}`;
                const pNode = flatNodes.find((n) => n.key === pKey);

                return (
                  <li
                    key={project.id}
                    role="treeitem"
                    aria-expanded={hasChildren ? pOpen : undefined}
                    aria-selected={pActive}
                    className="flex flex-col"
                  >
                    <div
                      data-tree-key={pKey}
                      tabIndex={focusedTreeKey === pKey ? 0 : -1}
                      onKeyDown={(e) => pNode && handleTreeKeyDown(e, pNode)}
                      onFocus={() => setFocusedTreeKey(pKey)}
                      className={cn(
                        "flex items-center gap-1 rounded-rect px-1.5 py-1 text-[13px] outline-none focus-visible:ring-2 focus-visible:ring-accent",
                        pActive
                          ? "bg-surface-2 font-semibold text-ink"
                          : "text-ink hover:bg-surface-2",
                      )}
                    >
                      {hasChildren ? (
                        <button
                          type="button"
                          tabIndex={-1}
                          aria-label={pOpen ? `Replier ${project.name}` : `Déplier ${project.name}`}
                          onClick={(e) => {
                            e.stopPropagation();
                            toggleExpanded(project.id);
                          }}
                          className="flex h-5 w-5 shrink-0 items-center justify-center rounded text-muted hover:text-ink"
                        >
                          {pOpen ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
                        </button>
                      ) : (
                        <span className="w-5 shrink-0" aria-hidden />
                      )}
                      <button
                        type="button"
                        tabIndex={-1}
                        onClick={() => navigate(`/spaces/${project.id}`)}
                        aria-current={pActive ? "page" : undefined}
                        className="flex min-w-0 flex-1 items-center gap-1.5 text-left"
                      >
                        <Folder size={15} className="shrink-0 text-muted" aria-hidden />
                        <span className="truncate">{project.name}</span>
                      </button>
                    </div>

                    {hasChildren && pOpen && (
                      <ul role="group" className="ml-3 flex flex-col gap-0.5 border-l border-line pl-1.5">
                        {pVaults.map((vault) => {
                          const vKey = `vault:${vault.id}`;
                          const vOpen = expandedSet.has(vault.id);
                          const vNotes = liveNotes.filter((n) => n.vaultId === vault.id);
                          const vActive = pathname === `/vault/${vault.id}`;
                          const vNode = flatNodes.find((n) => n.key === vKey);
                          return (
                            <li
                              key={vault.id}
                              role="treeitem"
                              aria-expanded={vNotes.length > 0 ? vOpen : undefined}
                              aria-selected={vActive}
                              className="flex flex-col"
                            >
                              <div
                                data-tree-key={vKey}
                                tabIndex={focusedTreeKey === vKey ? 0 : -1}
                                onKeyDown={(e) => vNode && handleTreeKeyDown(e, vNode)}
                                onFocus={() => setFocusedTreeKey(vKey)}
                                className={cn(
                                  "flex items-center gap-1 rounded-rect px-1.5 py-1 text-[13px] outline-none focus-visible:ring-2 focus-visible:ring-accent",
                                  vActive
                                    ? "bg-surface-2 font-semibold text-ink"
                                    : "text-ink hover:bg-surface-2",
                                )}
                              >
                                {vNotes.length > 0 ? (
                                  <button
                                    type="button"
                                    tabIndex={-1}
                                    aria-label={vOpen ? `Replier ${vault.name}` : `Déplier ${vault.name}`}
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      toggleExpanded(vault.id);
                                    }}
                                    className="flex h-4 w-4 shrink-0 items-center justify-center rounded text-muted hover:text-ink"
                                  >
                                    {vOpen ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
                                  </button>
                                ) : (
                                  <span className="w-4 shrink-0" aria-hidden />
                                )}
                                <button
                                  type="button"
                                  tabIndex={-1}
                                  onClick={() => navigate(`/vault/${vault.id}`)}
                                  aria-current={vActive ? "page" : undefined}
                                  className="flex min-w-0 flex-1 items-center gap-1.5 text-left"
                                >
                                  <Layers size={14} className="shrink-0 text-muted" aria-hidden />
                                  <span className="truncate">{vault.name}</span>
                                </button>
                              </div>

                              {vNotes.length > 0 && vOpen && (
                                <ul role="group" className="ml-3 flex flex-col gap-0.5 border-l border-line pl-1.5">
                                  {vNotes.map((note) => {
                                    const nKey = `note:${note.id}`;
                                    const nActive = pathname === `/note/${note.id}`;
                                    const nNode = flatNodes.find((n) => n.key === nKey);
                                    return (
                                      <li key={note.id} role="treeitem" aria-selected={nActive}>
                                        <button
                                          type="button"
                                          data-tree-key={nKey}
                                          tabIndex={focusedTreeKey === nKey ? 0 : -1}
                                          onKeyDown={(e) => nNode && handleTreeKeyDown(e, nNode)}
                                          onFocus={() => setFocusedTreeKey(nKey)}
                                          onClick={() => navigate(`/note/${note.id}`)}
                                          aria-current={nActive ? "page" : undefined}
                                          className={cn(
                                            "flex w-full items-center gap-1.5 rounded-rect px-1.5 py-1 text-left text-[12.5px] outline-none focus-visible:ring-2 focus-visible:ring-accent",
                                            nActive
                                              ? "bg-surface-2 font-semibold text-ink"
                                              : "text-ink hover:bg-surface-2",
                                          )}
                                        >
                                          <NoteIconView icon={note.icon} method={note.method} size={14} />
                                          <span className="truncate">{note.title || "Note sans titre"}</span>
                                        </button>
                                      </li>
                                    );
                                  })}
                                </ul>
                              )}
                            </li>
                          );
                        })}

                        {pNotes.map((note) => {
                          const nKey = `note:${note.id}`;
                          const nActive = pathname === `/note/${note.id}`;
                          const nNode = flatNodes.find((n) => n.key === nKey);
                          return (
                            <li key={note.id} role="treeitem" aria-selected={nActive}>
                              <button
                                type="button"
                                data-tree-key={nKey}
                                tabIndex={focusedTreeKey === nKey ? 0 : -1}
                                onKeyDown={(e) => nNode && handleTreeKeyDown(e, nNode)}
                                onFocus={() => setFocusedTreeKey(nKey)}
                                onClick={() => navigate(`/note/${note.id}`)}
                                aria-current={nActive ? "page" : undefined}
                                className={cn(
                                  "flex w-full items-center gap-1.5 rounded-rect px-1.5 py-1 text-left text-[12.5px] outline-none focus-visible:ring-2 focus-visible:ring-accent",
                                  nActive
                                    ? "bg-surface-2 font-semibold text-ink"
                                    : "text-ink hover:bg-surface-2",
                                )}
                              >
                                <NoteIconView icon={note.icon} method={note.method} size={14} />
                                <span className="truncate">{note.title || "Note sans titre"}</span>
                              </button>
                            </li>
                          );
                        })}
                      </ul>
                    )}
                  </li>
                );
              })}
            </ul>
          </div>
        )}
      </nav>

      {/* 4. Pied de barre : Corbeille, Thème, Réglages (+ raccourcis) */}
      <div
        className={cn(
          "flex items-center border-t border-line",
          compact ? "flex-col gap-1 px-1.5 py-2" : "justify-between gap-1 px-2.5 py-2",
        )}
      >
        <button
          type="button"
          onClick={() => navigate("/settings/trash")}
          aria-label="Corbeille"
          title="Corbeille"
          aria-current={pathname === "/settings/trash" || pathname === "/trash" ? "page" : undefined}
          className={cn(
            "icon-btn h-9 w-9",
            (pathname === "/settings/trash" || pathname === "/trash") && "bg-accent-soft text-accent-ink",
          )}
        >
          <Trash2 size={16} aria-hidden />
        </button>

        <button
          type="button"
          onClick={() => toggleTheme()}
          aria-label={isDark ? "Passer au thème clair" : "Passer au thème sombre OLED"}
          aria-pressed={isDark}
          title={isDark ? "Thème clair" : "Sombre OLED"}
          className="icon-btn h-9 w-9"
        >
          {isDark ? (
            <Sun size={16} aria-hidden />
          ) : (
            <Moon size={16} aria-hidden />
          )}
        </button>

        <button
          type="button"
          onClick={() => navigate("/settings")}
          aria-label="Réglages"
          title="Réglages"
          aria-current={pathname.startsWith("/settings") && pathname !== "/settings/trash" ? "page" : undefined}
          className={cn(
            "icon-btn h-9 w-9",
            pathname.startsWith("/settings") &&
              pathname !== "/settings/trash" &&
              "bg-accent-soft text-accent-ink",
          )}
        >
          <Settings size={16} aria-hidden />
        </button>

        {!compact && onShowShortcuts && (
          <button
            type="button"
            onClick={onShowShortcuts}
            aria-label="Raccourcis clavier"
            title="Raccourcis (?)"
            className="icon-btn h-9 w-9"
          >
            <Keyboard size={16} aria-hidden />
          </button>
        )}
      </div>

      {!compact && (
        <div
          role="separator"
          tabIndex={0}
          aria-orientation="vertical"
          aria-label="Redimensionner la barre latérale"
          aria-valuemin={200}
          aria-valuemax={360}
          aria-valuenow={railWidth}
          data-dragging={resizing ? "true" : "false"}
          onPointerDown={startResize}
          onKeyDown={(event) => {
            if (event.key === "ArrowRight") {
              event.preventDefault();
              applyRailWidth(railWidth + 12);
            } else if (event.key === "ArrowLeft") {
              event.preventDefault();
              applyRailWidth(railWidth - 12);
            } else if (event.key === "Home") {
              event.preventDefault();
              applyRailWidth(200);
            } else if (event.key === "End") {
              event.preventDefault();
              applyRailWidth(360);
            }
          }}
          className="notion-rail-grip"
        />
      )}
    </aside>
  );
}

function RailItem({
  icon: LucideIcon,
  label,
  badge,
  active,
  compact = false,
  selected = false,
  outlined = false,
  onClick,
  handle,
  prefetch,
}: {
  icon: LucideIcon;
  label: string;
  badge?: number;
  active: boolean;
  compact?: boolean;
  selected?: boolean;
  outlined?: boolean;
  onClick: () => void;
  handle?: ReactNode;
  /** Route dont le morceau est préchargé au survol et au focus. */
  prefetch?: string;
}) {
  return (
    <div
      data-active={active}
      className={cn(
        "group/row flex items-center rounded-rect transition-colors",
        compact ? "relative" : "gap-0.5 pr-1",
        active || selected
          ? "bg-surface-2 font-semibold text-ink"
          : "text-ink hover:bg-surface-2",
        outlined && "border border-dashed border-line-strong",
      )}
    >
      <button
        type="button"
        onClick={onClick}
        onPointerEnter={prefetch ? () => prefetchRoute(prefetch) : undefined}
        onFocus={prefetch ? () => prefetchRoute(prefetch) : undefined}
        aria-current={active ? "page" : undefined}
        aria-pressed={selected || undefined}
        aria-label={compact ? label : undefined}
        title={compact ? label : undefined}
        className={cn(
          "flex min-w-0 flex-1 items-center rounded-rect text-[13.5px] transition-colors",
          compact ? "h-9 justify-center px-0" : "gap-2.5 px-2.5 py-1.5",
        )}
      >
        <LucideIcon
          size={16}
          aria-hidden="true"
          className={active ? "text-ink" : "text-muted"}
        />
        {compact ? (
          <span className="sr-only">{label}</span>
        ) : (
          <span className="flex-1 truncate text-left">{label}</span>
        )}
        {badge !== undefined && !compact && (
          <span className="rounded-full bg-accent px-1.5 py-0.5 text-[11px] font-bold leading-none text-on-accent">
            {badge}
          </span>
        )}
      </button>

      {badge !== undefined && compact && (
        <span className="pointer-events-none absolute right-1 top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-accent px-1 text-[9.5px] font-bold leading-none text-on-accent">
          {badge}
        </span>
      )}

      {handle}
    </div>
  );
}
