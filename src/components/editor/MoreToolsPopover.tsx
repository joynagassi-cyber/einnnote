import {
  useEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type RefObject,
} from "react";
import { DEFAULT_TEXT_COLORS } from "@domternal/core";
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  Bold,
  Check,
  ChevronDown,
  ChevronRight,
  Code,
  Copy,
  Download,
  Ellipsis,
  FileCode2,
  Highlighter,
  Image,
  IndentDecrease,
  IndentIncrease,
  Info,
  Italic,
  Link,
  Link2,
  List,
  ListChecks,
  ListOrdered,
  MessageCircleQuestion,
  Minus,
  Palette,
  PenLine,
  Quote,
  Redo2,
  RemoveFormatting,
  Search,
  Sigma,
  Sparkles,
  Strikethrough,
  Subscript,
  Superscript,
  Table2,
  Trash2,
  Type,
  Underline,
  Undo2,
  type LucideIcon,
} from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import type { EditorHost } from "@/lib/editor/host";
import { isPageShortcut } from "@/lib/surfaceKeys";
import { cn } from "@/lib/utils";

type ToolSection = "texte" | "blocs" | "insertion" | "outils";

interface ToolEntry {
  id: string;
  label: string;
  shortcut?: string;
  section: ToolSection;
  icon: LucideIcon;
  run: () => void;
  /** État d’une bascule. Absent pour un geste ponctuel (Annuler, Insérer…). */
  active?: boolean;
  danger?: boolean;
  /**
   * L’outil ouvre sa propre surface — dialogue, popover, feuille — qui prend
   * le focus à son tour. Le catalogue ne rend alors pas le focus à la note.
   */
  surface?: boolean;
  /** L’outil reste dans le catalogue (changement de vue) : rien à fermer. */
  keepOpen?: boolean;
}

const SECTIONS: { id: ToolSection; title: string }[] = [
  { id: "texte", title: "Texte et mise en forme" },
  { id: "blocs", title: "Blocs et structure" },
  { id: "insertion", title: "Insertion" },
  { id: "outils", title: "Outils de la note" },
];

const COLOR_COLUMNS = 5;

/** Noms français de la palette de Domternal, dans son ordre (5 × 5). */
const TEXT_COLOR_NAMES = [
  "Noir",
  "Gris foncé",
  "Gris",
  "Gris clair",
  "Blanc",
  "Rose pâle",
  "Jaune pâle",
  "Vert pâle",
  "Bleu pâle",
  "Violet pâle",
  "Rouge",
  "Orange",
  "Vert",
  "Bleu",
  "Violet",
  "Corail",
  "Jaune",
  "Vert clair",
  "Bleu clair",
  "Violet clair",
  "Rouge foncé",
  "Orange foncé",
  "Vert foncé",
  "Bleu foncé",
  "Violet foncé",
];

interface ColorEntry {
  /** `null` : la couleur du thème */
  value: string | null;
  name: string;
}

const COLOR_ENTRIES: ColorEntry[] = [
  { value: null, name: "Couleur du thème" },
  ...DEFAULT_TEXT_COLORS.map((value, index) => ({
    value,
    name: TEXT_COLOR_NAMES[index] ?? value,
  })),
];

/** La coche d’un échantillon se lit sur les tons clairs comme sur les foncés. */
function isLightColor(hex: string): boolean {
  const rgb = Number.parseInt(hex.slice(1), 16);
  if (Number.isNaN(rgb)) return true;
  const [r, g, b] = [(rgb >> 16) & 255, (rgb >> 8) & 255, rgb & 255];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 150;
}

/**
 * Clé de comparaison d’une couleur. Le navigateur réécrit `#e03131` en
 * `rgb(224, 49, 49)` dès que le texte passe dans le document : après un
 * rechargement, la note garde cette seconde forme.
 */
function colorKey(value: string): string {
  const trimmed = value.trim();
  const hex = /^#([0-9a-f]{6})$/i.exec(trimmed);
  if (!hex) return trimmed.toLocaleLowerCase("fr").replace(/\s+/g, "");
  const rgb = Number.parseInt(hex[1], 16);
  return `rgb(${(rgb >> 16) & 255},${(rgb >> 8) & 255},${rgb & 255})`;
}

const isTouch = () =>
  typeof window !== "undefined" && window.matchMedia("(pointer: coarse)").matches;

/* ------------------------------------------------------------------ */
/* Raccourcis                                                          */
/* ------------------------------------------------------------------ */

/** Sur Mac, le modificateur principal est ⌘ ; ailleurs, Ctrl. */
const IS_MAC =
  typeof navigator !== "undefined" &&
  /Mac|iPhone|iPad|iPod/i.test(`${navigator.platform ?? ""} ${navigator.userAgent}`);

const KEY_NAMES: Record<string, string> = {
  ArrowUp: "↑",
  ArrowDown: "↓",
};

/** `Mod+Shift+ArrowUp` → « Ctrl+Maj+↑ » (ou « ⇧⌘↑ » sur Mac). */
function shortcutLabel(shortcut: string): string {
  const parts = shortcut.split("+");
  if (IS_MAC) {
    /* L’usage d’Apple place ⇧ avant ⌘. */
    const ordered = [...parts.filter((part) => part === "Shift"), ...parts.filter((part) => part !== "Shift")];
    return ordered.map((part) => (part === "Mod" ? "⌘" : part === "Shift" ? "⇧" : part === "Alt" ? "⌥" : part)).join("");
  }
  return parts
    .map((part) => {
      if (part === "Mod") return "Ctrl";
      if (part === "Shift") return "Maj";
      if (part === "Alt") return "Alt";
      return KEY_NAMES[part] ?? part;
    })
    .join("+");
}

/**
 * `Mod+Shift+ArrowUp` → `Control+Shift+ArrowUp`, pour `aria-keyshortcuts`.
 * « [[ » est une saisie, pas un accord de touches : l’attribut ne le décrit pas.
 */
function shortcutKeys(shortcut: string): string | undefined {
  if (shortcut === "[[") return undefined;
  return shortcut
    .split("+")
    .map((part) => (part === "Mod" ? (IS_MAC ? "Meta" : "Control") : part))
    .join("+");
}

export function MoreToolsPopover({
  host,
  triggerRef,
  onAskQuestion,
  onOpenFind,
  onOpenNoteLink,
  onOpenIconPicker,
  onInsertTable,
  onInsertImage,
  onInsertLink,
  onToggleCallout,
  onToggleAccordion,
  onToggleCodeBlock,
  onInsertFormula,
  onInsertFootnote,
  onExportSelection,
}: {
  host: EditorHost | null;
  /** le déclencheur « Tous les outils » : les dialogues qu’il ouvre lui rendent le focus */
  triggerRef: RefObject<HTMLButtonElement | null>;
  onAskQuestion: () => void;
  onOpenFind: () => void;
  onOpenNoteLink: () => void;
  onOpenIconPicker: () => void;
  onInsertTable: () => void;
  onInsertImage: () => void;
  onInsertLink: () => void;
  onToggleCallout: () => void;
  onToggleAccordion: () => void;
  onToggleCodeBlock: () => void;
  onInsertFormula: () => void;
  onInsertFootnote: () => void;
  onExportSelection: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [view, setView] = useState<"tools" | "colors">("tools");
  const [query, setQuery] = useState("");
  /* Le geste attendu : il part une fois le catalogue fermé (voir plus bas). */
  const [queued, setQueued] = useState<ToolEntry | null>(null);
  /* Vrai tant que la fermeture du panneau doit laisser le focus au geste. */
  const handoff = useRef(false);
  const searchRef = useRef<HTMLInputElement>(null);
  const previousView = useRef(view);
  const entryRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const [colorFocus, setColorFocus] = useState(0);

  const currentColor = host?.currentColor() ?? null;
  const isCurrentColor = (value: string | null) =>
    value === null
      ? currentColor === null
      : currentColor !== null && colorKey(currentColor) === colorKey(value);

  /* En entrant dans la palette, le focus rejoint la couleur courante. */
  const openColors = () => {
    setColorFocus(Math.max(0, COLOR_ENTRIES.findIndex((entry) => isCurrentColor(entry.value))));
    setView("colors");
  };

  const attrs = host?.attrs();

  /* Volontairement recalculé à chaque rendu : le parent suit les transactions
     de l’éditeur, donc les états Gras/Liste/Alignement restent fidèles même si
     l’instance `host`, elle, ne change pas. */
  const tools: ToolEntry[] = [
    {
      id: "bold",
      label: "Gras",
      shortcut: "Mod+B",
      section: "texte",
      icon: Bold,
      active: host?.isMarkActive("bold"),
      run: () => host?.toggleMark("bold"),
    },
    {
      id: "italic",
      label: "Italique",
      shortcut: "Mod+I",
      section: "texte",
      icon: Italic,
      active: host?.isMarkActive("italic"),
      run: () => host?.toggleMark("italic"),
    },
    {
      id: "underline",
      label: "Souligné",
      shortcut: "Mod+U",
      section: "texte",
      icon: Underline,
      active: host?.isMarkActive("underline"),
      run: () => host?.toggleMark("underline"),
    },
    {
      id: "strike",
      label: "Barré",
      section: "texte",
      icon: Strikethrough,
      active: host?.isMarkActive("strike"),
      run: () => host?.toggleMark("strike"),
    },
    {
      id: "code",
      label: "Code en ligne",
      section: "texte",
      icon: Code,
      active: host?.isMarkActive("code"),
      run: () => host?.toggleMark("code"),
    },
    {
      id: "highlight",
      label: "Surligner",
      shortcut: "Mod+Shift+H",
      section: "texte",
      icon: Highlighter,
      active: host?.isMarkActive("highlight"),
      run: () => host?.highlight("#f6e3a1"),
    },
    {
      id: "text-color",
      label: "Couleur du texte",
      section: "texte",
      icon: Palette,
      active: Boolean(currentColor),
      keepOpen: true,
      run: openColors,
    },
    {
      id: "superscript",
      label: "Exposant",
      section: "texte",
      icon: Superscript,
      active: host?.isMarkActive("superscript"),
      run: () => host?.toggleMark("superscript"),
    },
    {
      id: "subscript",
      label: "Indice",
      section: "texte",
      icon: Subscript,
      active: host?.isMarkActive("subscript"),
      run: () => host?.toggleMark("subscript"),
    },
    {
      id: "clear-formatting",
      label: "Effacer la mise en forme",
      section: "texte",
      icon: RemoveFormatting,
      run: () => host?.clearFormatting(),
    },
    {
      id: "bullet",
      label: "Liste à puces",
      section: "blocs",
      icon: List,
      active: attrs?.bullet,
      run: () => host?.toggleMeta("bullet"),
    },
    {
      id: "ordered",
      label: "Liste numérotée",
      section: "blocs",
      icon: ListOrdered,
      active: attrs?.ordered,
      run: () => host?.toggleMeta("ordered"),
    },
    {
      id: "task",
      label: "Liste à cocher",
      section: "blocs",
      icon: ListChecks,
      active: attrs?.task,
      run: () => host?.toggleTask(),
    },
    {
      id: "outdent",
      label: "Désindenter",
      shortcut: "Shift+Tab",
      section: "blocs",
      icon: IndentDecrease,
      run: () => host?.changeIndent(-1),
    },
    {
      id: "indent",
      label: "Indenter",
      shortcut: "Tab",
      section: "blocs",
      icon: IndentIncrease,
      run: () => host?.changeIndent(1),
    },
    {
      id: "quote",
      label: "Citation",
      section: "blocs",
      icon: Quote,
      active: attrs?.kind === "quote",
      run: () => host?.turnInto("quote"),
    },
    {
      id: "code-block",
      label: "Bloc de code",
      section: "blocs",
      icon: FileCode2,
      run: onToggleCodeBlock,
    },
    {
      id: "accordion",
      label: "Accordéon",
      section: "blocs",
      icon: ChevronRight,
      run: onToggleAccordion,
    },
    {
      id: "align-left",
      label: "Aligner à gauche",
      section: "blocs",
      icon: AlignLeft,
      active: attrs?.align === "left",
      run: () => host?.setAlign("left"),
    },
    {
      id: "align-center",
      label: "Centrer",
      section: "blocs",
      icon: AlignCenter,
      active: attrs?.align === "center",
      run: () => host?.setAlign("center"),
    },
    {
      id: "align-right",
      label: "Aligner à droite",
      section: "blocs",
      icon: AlignRight,
      active: attrs?.align === "right",
      run: () => host?.setAlign("right"),
    },
    {
      id: "move-up",
      label: "Déplacer le bloc vers le haut",
      shortcut: "Mod+Shift+ArrowUp",
      section: "blocs",
      icon: ArrowUp,
      run: () => host?.moveBlock(-1),
    },
    {
      id: "move-down",
      label: "Déplacer le bloc vers le bas",
      shortcut: "Mod+Shift+ArrowDown",
      section: "blocs",
      icon: ArrowDown,
      run: () => host?.moveBlock(1),
    },
    {
      id: "duplicate",
      label: "Dupliquer le bloc",
      section: "blocs",
      icon: Copy,
      run: () => host?.duplicateBlock(),
    },
    {
      id: "delete",
      label: "Supprimer le bloc",
      section: "blocs",
      icon: Trash2,
      danger: true,
      run: () => host?.deleteBlock(),
    },
    {
      id: "link",
      label: "Lien web",
      section: "insertion",
      icon: Link,
      active: host?.isMarkActive("link"),
      surface: true,
      run: onInsertLink,
    },
    {
      id: "notelink",
      label: "Référence [[Note]]",
      shortcut: "[[",
      section: "insertion",
      icon: Link2,
      surface: true,
      run: onOpenNoteLink,
    },
    {
      id: "image",
      label: "Image",
      section: "insertion",
      icon: Image,
      surface: true,
      run: onInsertImage,
    },
    {
      id: "table",
      label: "Tableau",
      section: "insertion",
      icon: Table2,
      run: onInsertTable,
    },
    {
      id: "callout",
      label: "Encadré",
      section: "insertion",
      icon: Info,
      run: onToggleCallout,
    },
    {
      id: "formula",
      label: "Formule",
      section: "insertion",
      icon: Sigma,
      surface: true,
      run: onInsertFormula,
    },
    {
      id: "footnote",
      label: "Note de bas de page",
      section: "insertion",
      icon: PenLine,
      surface: true,
      run: onInsertFootnote,
    },
    {
      id: "icon",
      label: "Icône",
      section: "insertion",
      icon: Sparkles,
      surface: true,
      run: onOpenIconPicker,
    },
    {
      id: "rule",
      label: "Séparateur",
      section: "insertion",
      icon: Minus,
      run: () => host?.insertRule(),
    },
    {
      id: "question",
      label: "Créer une question",
      shortcut: "Alt+Q",
      section: "outils",
      icon: MessageCircleQuestion,
      /* Avec une sélection, la feuille de question prend le focus ; sans, un
         message explique, et l’on retrouve le curseur dans la note. */
      surface: Boolean(host?.hasSelection()),
      run: onAskQuestion,
    },
    {
      id: "find",
      label: "Chercher dans la note",
      shortcut: "Mod+F",
      section: "outils",
      icon: Search,
      surface: true,
      run: onOpenFind,
    },
    {
      id: "undo",
      label: "Annuler",
      shortcut: "Mod+Z",
      section: "outils",
      icon: Undo2,
      run: () => host?.undo(),
    },
    {
      id: "redo",
      label: "Rétablir",
      shortcut: "Mod+Shift+Z",
      section: "outils",
      icon: Redo2,
      run: () => host?.redo(),
    },
    {
      id: "export-selection",
      label: "Exporter la sélection",
      shortcut: "Mod+Shift+E",
      section: "outils",
      icon: Download,
      run: onExportSelection,
    },
  ];

  /* Un geste part catalogue fermé. Pendant que son panneau vit encore, le
     focus lui reviendrait (puis tomberait au vide à sa disparition) : il faut
     donc rendre le focus à la note — ou à la surface que l’outil ouvre — une
     fois le panneau parti, et non depuis le bouton qu’on quitte. */
  useEffect(() => {
    if (!queued) return;
    setQueued(null);
    queued.run();
    if (!queued.surface) host?.focus();
  }, [queued, host]);

  useEffect(() => {
    if (view === "colors") {
      /* Le focus suit l’échantillon courant (tabindex flottant). */
      entryRefs.current.find((node) => node?.tabIndex === 0)?.focus();
    } else if (previousView.current === "colors" && !isTouch()) {
      /* Retour de la palette : la recherche reprend le focus, hors tactile où
         ce champ ferait monter le clavier. */
      searchRef.current?.focus();
    }
    previousView.current = view;
  }, [view]);

  const launch = (tool: ToolEntry) => {
    handoff.current = true;
    setQueued(tool);
    setOpen(false);
  };

  const pickColor = (entry: ColorEntry) =>
    launch({
      id: entry.value ? `text-color-${entry.value}` : "text-color-theme",
      label: entry.name,
      section: "texte",
      icon: Palette,
      run: () => host?.setColor(entry.value),
    });

  /* Les flèches déplacent le focus dans la palette : « Couleur du thème » est
     une rangée à part, au-dessus de la grille de cinq colonnes. Entrée ou
     Espace choisit la couleur atteinte. */
  const onPaletteKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const last = COLOR_ENTRIES.length - 1;
    const row = colorFocus === 0 ? -1 : Math.floor((colorFocus - 1) / COLOR_COLUMNS);
    const column = colorFocus === 0 ? 0 : (colorFocus - 1) % COLOR_COLUMNS;
    let next: number | null = null;
    switch (event.key) {
      case "ArrowRight":
        next = colorFocus === 0 ? 1 : column === COLOR_COLUMNS - 1 ? null : colorFocus + 1;
        break;
      case "ArrowLeft":
        next = colorFocus === 0 || column === 0 ? null : colorFocus - 1;
        break;
      case "ArrowDown":
        next = colorFocus === 0 ? 1 : row === 4 ? null : colorFocus + COLOR_COLUMNS;
        break;
      case "ArrowUp":
        next = colorFocus === 0 ? null : row === 0 ? 0 : colorFocus - COLOR_COLUMNS;
        break;
      case "Home":
        next = 0;
        break;
      case "End":
        next = last;
        break;
      default:
        return;
    }
    event.preventDefault();
    if (next === null || next === colorFocus) return;
    setColorFocus(next);
    entryRefs.current[next]?.focus();
  };

  const normalizedQuery = query.trim().toLocaleLowerCase("fr");
  const filtered = normalizedQuery
    ? tools.filter(
        (tool) =>
          tool.label.toLocaleLowerCase("fr").includes(normalizedQuery) ||
          (tool.shortcut ? shortcutLabel(tool.shortcut) : "")
            .toLocaleLowerCase("fr")
            .includes(normalizedQuery),
      )
    : tools;

  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        if (next) {
          handoff.current = false;
          setQuery("");
          setView("tools");
        }
        setOpen(next);
      }}
    >
      <PopoverTrigger asChild>
        <button
          ref={triggerRef}
          type="button"
          /* Surface de l’éditeur, au sens de Domternal (voir plus bas). */
          data-dm-editor-ui=""
          aria-label="Tous les outils"
          title="Tous les outils de l’éditeur"
          className={cn(
            "einnote-more-tools-trigger flex shrink-0 items-center gap-1.5 rounded-rect border border-line bg-surface px-2.5 text-[12.5px] font-medium text-ink shadow-sm transition-colors hover:bg-surface-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent",
            open && "border-accent/40 bg-accent-soft text-accent-ink",
          )}
        >
          <Ellipsis size={16} strokeWidth={1.9} aria-hidden />
          <span className="einnote-more-tools-label">Tous les outils</span>
          <ChevronDown
            size={12}
            strokeWidth={1.9}
            className="einnote-more-tools-chevron"
            aria-hidden
          />
        </button>
      </PopoverTrigger>
      <PopoverContent
        align="end"
        sideOffset={7}
        collisionPadding={8}
        /*
         * `data-dm-editor-ui` : la convention de Domternal pour ses surfaces
         * (barre, menus, popover de lien). Quand le focus quitte l’éditeur,
         * il ne conserve la sélection que vers un élément ainsi marqué — sinon
         * il la réduit au curseur, et mettre en forme un passage depuis ce
         * catalogue ne ferait rien. Le panneau vit dans un portail, hors de
         * `.dm-editor` : le déclencheur le porte aussi.
         */
        data-dm-editor-ui=""
        aria-label={view === "colors" ? "Couleur du texte" : "Tous les outils"}
        onOpenAutoFocus={(event) => {
          /* Sur tactile, ouvrir le catalogue ne doit pas faire apparaître le
             clavier et masquer précisément les outils qu’on vient consulter. */
          if (isTouch()) event.preventDefault();
        }}
        onCloseAutoFocus={(event) => {
          /* Un geste vient de partir : c’est lui qui décide du focus (la note,
             ou la surface qu’il ouvre). Le déclencheur ne le reprend pas. */
          if (handoff.current) {
            handoff.current = false;
            event.preventDefault();
          }
        }}
        onEscapeKeyDown={(event) => {
          /* Radix reçoit Échap en **capture** sur `document` : l'arrêter ici
             le retient avant qu'il n'atteigne la cible, donc avant tout
             gestionnaire React du panneau. C'est nécessaire dans la vue
             palette : l'état y est vidée au point de contrôle des microtâches
             et l'échantillon focalisé est démonté avant que la touche ne
             remonte — un `onKeyDown` sur le contenu ne serait jamais appelé.

             La page écoute Échap sur `document` (`pages/Editor.tsx`) et
             replie le panneau des questions : refermer le catalogue, ou
             revenir à la liste depuis la palette, serait une touche, deux
             effets.

             Deux gardes. Un catalogue déjà en train de se fermer après un
             geste n'a plus sa couche à lui : la touche appartient à la
             surface qui s'ouvre (dialogue « Formule », sélecteur d'icône) —
             l'arrêter maintenant l'avalerait. Et pendant une composition
             (saisie avec IME), Échap annule la composition, pas le panneau :
             on le retient, sans laisser Radix fermer. */
          if (!open) return;
          event.stopPropagation();
          if (event.isComposing) {
            event.preventDefault();
            return;
          }
          if (view !== "colors") return;
          event.preventDefault();
          setView("tools");
        }}
        onKeyDown={(event) => {
          /* Les touches nues (`/`, `n`, `?`, `g`…) hors du champ de recherche
             sont les raccourcis de navigation de la page : elles faisaient
             quitter la note pendant qu'on choisissait un outil. Elles restent
             au catalogue. Les raccourcis avec modificateur (Ctrl+K…) restent
             globaux, comme depuis n'importe quel bouton de la page ; et dans
             le champ de recherche, on écrit. Échap, lui, est déjà arrêté plus
             haut : il n'arrive jamais ici. */
          if (isPageShortcut(event)) event.stopPropagation();
        }}
        className="einnote-more-tools-panel w-[min(22.5rem,calc(100vw-1rem))] overflow-hidden rounded-xl p-0 shadow-xl"
      >
        {view === "colors" ? (
          <>
            <div className="flex items-center gap-1 border-b border-line bg-surface px-2 py-2">
              <button
                type="button"
                onClick={() => setView("tools")}
                aria-label="Retour aux outils"
                className="icon-btn h-9 w-9"
              >
                <ArrowLeft size={18} strokeWidth={1.85} aria-hidden />
              </button>
              <p className="text-[14px] font-semibold text-ink">Couleur du texte</p>
            </div>
            <div className="p-3" onKeyDown={onPaletteKeyDown}>
              {/* « Couleur du thème » : l’entrée 0, à part hors de la grille. */}
              <button
                ref={(node) => {
                  entryRefs.current[0] = node;
                }}
                type="button"
                aria-label={COLOR_ENTRIES[0].name}
                aria-pressed={isCurrentColor(null)}
                tabIndex={colorFocus === 0 ? 0 : -1}
                onClick={() => pickColor(COLOR_ENTRIES[0])}
                className={cn(
                  "flex h-11 w-full items-center gap-2.5 rounded-lg border border-line px-2.5 text-[13px] font-medium text-ink transition-colors hover:bg-surface-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-surface",
                  isCurrentColor(null) && "border-accent bg-accent-soft text-accent-ink hover:bg-accent-soft",
                )}
              >
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-surface-2 text-ink">
                  <Type size={15} strokeWidth={1.85} aria-hidden />
                </span>
                <span className="flex-1 text-left">{COLOR_ENTRIES[0].name}</span>
                {isCurrentColor(null) && (
                  <Check size={15} className="shrink-0" aria-hidden />
                )}
              </button>

              {/* Les cinq rangées de la palette de Domternal. */}
              <div
                role="group"
                aria-label="Palette de couleurs"
                className="mt-2.5 grid grid-cols-5 gap-2.5"
              >
                {COLOR_ENTRIES.slice(1).map((entry, offset) => {
                  const index = offset + 1;
                  const active = isCurrentColor(entry.value);
                  return (
                    <button
                      key={entry.value}
                      ref={(node) => {
                        entryRefs.current[index] = node;
                      }}
                      type="button"
                      aria-label={entry.name}
                      title={entry.name}
                      aria-pressed={active}
                      tabIndex={index === colorFocus ? 0 : -1}
                      onClick={() => pickColor(entry)}
                      style={{ backgroundColor: entry.value }}
                      className={cn(
                        "flex h-10 w-full min-w-0 items-center justify-center rounded-[10px] outline-none ring-accent ring-offset-surface transition-[box-shadow,transform] focus-visible:ring-2 focus-visible:ring-offset-2 active:scale-95 [@media(pointer:coarse)]:h-11",
                        active && "ring-2 ring-offset-2",
                      )}
                    >
                      {active && (
                        <Check
                          size={16}
                          strokeWidth={2.4}
                          className={isLightColor(entry.value) ? "text-ink" : "text-white"}
                          aria-hidden
                        />
                      )}
                    </button>
                  );
                })}
              </div>
              <p className="mt-2 flex min-h-9 items-center gap-2 px-0.5 text-[12.5px] text-muted">
                <span className="font-medium text-ink">{COLOR_ENTRIES[colorFocus]?.name}</span>
                {COLOR_ENTRIES[colorFocus]?.value !== null && (
                  <span className="font-mono text-[11.5px]">
                    {COLOR_ENTRIES[colorFocus]?.value}
                  </span>
                )}
              </p>
            </div>
          </>
        ) : (
          <>
            <div className="border-b border-line bg-surface px-3 pb-2.5 pt-3">
              <div className="mb-2 flex items-baseline justify-between gap-3 px-0.5">
                <p className="text-[13px] font-semibold text-ink">Tous les outils</p>
                <span className="text-[11px] tabular-nums text-muted">
                  {tools.length} actions
                </span>
              </div>
              <div className="relative">
                <Search
                  size={15}
                  strokeWidth={1.8}
                  className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-muted"
                  aria-hidden
                />
                <input
                  ref={searchRef}
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder="Rechercher un outil…"
                  aria-label="Filtrer les outils"
                  className="field h-9 pl-8 text-[13px]"
                />
              </div>
            </div>

            <div className="einnote-more-tools-scroll max-h-[min(62vh,29rem)] overflow-y-auto overscroll-contain p-2">
              {SECTIONS.map((section) => {
                const items = filtered.filter((tool) => tool.section === section.id);
                if (items.length === 0) return null;
                return (
                  <section key={section.id} aria-label={section.title} className="mb-2 last:mb-0">
                    <h3 className="px-2 pb-1 pt-1.5 text-[11px] font-semibold uppercase tracking-[0.07em] text-muted">
                      {section.title}
                    </h3>
                    <div className="flex flex-col gap-0.5">
                      {items.map((tool) => {
                        const Icon = tool.icon;
                        const current =
                          tool.active === undefined ? undefined : Boolean(tool.active);
                        /* Le nom accessible reste le seul libellé de l’outil : le
                           raccourci est annoncé par `aria-keyshortcuts`, pas lu
                           comme une fin de phrase (« … vers le haut Ctrl+Maj+↑ »). */
                        const hint = tool.shortcut ? shortcutLabel(tool.shortcut) : null;
                        const keys = tool.shortcut ? shortcutKeys(tool.shortcut) : undefined;
                        return (
                          <button
                            key={tool.id}
                            type="button"
                            aria-pressed={current}
                            aria-keyshortcuts={keys}
                            onClick={() => {
                              if (tool.keepOpen) tool.run();
                              else launch(tool);
                            }}
                            title={hint ? `${tool.label} (${hint})` : undefined}
                            className={cn(
                              "group flex min-h-9 w-full items-center justify-between gap-3 rounded-lg px-2 py-1.5 text-left text-[13px] text-ink transition-colors hover:bg-surface-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent [@media(pointer:coarse)]:min-h-11",
                              current && "bg-accent-soft text-accent-ink hover:bg-accent-soft",
                              tool.danger && !current && "text-danger hover:bg-danger/10 hover:text-danger",
                            )}
                          >
                            <span className="flex min-w-0 items-center gap-2.5">
                              <span
                                className={cn(
                                  "flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-surface-2 text-muted transition-colors group-hover:bg-surface",
                                  current && "bg-accent/12 text-accent-ink",
                                  tool.danger && !current && "bg-danger/8 text-danger",
                                )}
                              >
                                <Icon size={15} strokeWidth={1.85} aria-hidden />
                              </span>
                              <span className="truncate">{tool.label}</span>
                            </span>
                            {current ? (
                              <Check size={15} className="shrink-0 text-accent-ink" aria-hidden />
                            ) : (
                              hint && (
                                <kbd
                                  aria-hidden="true"
                                  className="kbd shrink-0 text-[10px] font-normal text-muted"
                                >
                                  {hint}
                                </kbd>
                              )
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </section>
                );
              })}
              {filtered.length === 0 && (
                <p className="py-8 text-center text-[12.5px] text-muted">
                  Aucun outil trouvé pour « {query} ».
                </p>
              )}
            </div>
          </>
        )}
      </PopoverContent>
    </Popover>
  );
}
