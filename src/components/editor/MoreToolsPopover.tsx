import { useMemo, useState } from "react";
import {
  AlignRight,
  Bold,
  Bookmark,
  ChevronDown,
  ChevronRight,
  Code,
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
  List,
  ListChecks,
  ListOrdered,
  Minus,
  Palette,
  PenLine,
  Quote,
  Search,
  Sigma,
  Sparkles,
  Strikethrough,
  Table2,
  Underline,
  type LucideIcon,
} from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import type { EditorHost } from "@/lib/editor/host";
import { cn } from "@/lib/utils";

interface ToolEntry {
  id: string;
  label: string;
  shortcut?: string;
  tier: "essentiels" | "courants" | "avances";
  icon: LucideIcon;
  run: () => void;
}

export function MoreToolsPopover({
  host,
  onAskQuestion,
  onOpenFind,
  onOpenLink,
  onOpenIconPicker,
  onInsertTable,
  onInsertImage,
  onInsertLink,
  onToggleCallout,
  onToggleAccordion,
  onToggleCodeBlock,
  onInsertFormula,
  onInsertFootnote,
  onCycleTextColor,
  onExportSelection,
}: {
  host: EditorHost | null;
  onAskQuestion: () => void;
  onOpenFind: () => void;
  onOpenLink: () => void;
  onOpenIconPicker: () => void;
  onInsertTable: () => void;
  onInsertImage: () => void;
  onInsertLink: () => void;
  onToggleCallout: () => void;
  onToggleAccordion: () => void;
  onToggleCodeBlock: () => void;
  onInsertFormula: () => void;
  onInsertFootnote: () => void;
  onCycleTextColor: () => void;
  onExportSelection: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");

  const tools = useMemo<ToolEntry[]>(
    () => [
      {
        id: "question",
        label: "Créer une question",
        shortcut: "Alt+Q",
        tier: "essentiels",
        icon: Bookmark,
        run: onAskQuestion,
      },
      {
        id: "bold",
        label: "Gras",
        shortcut: "Ctrl+B",
        tier: "essentiels",
        icon: Bold,
        run: () => host?.toggleMark("bold"),
      },
      {
        id: "italic",
        label: "Italique",
        shortcut: "Ctrl+I",
        tier: "essentiels",
        icon: Italic,
        run: () => host?.toggleMark("italic"),
      },
      {
        id: "underline",
        label: "Souligné",
        shortcut: "Ctrl+U",
        tier: "essentiels",
        icon: Underline,
        run: () => host?.toggleMark("underline"),
      },
      {
        id: "highlight",
        label: "Surligner",
        shortcut: "Ctrl+Maj+H",
        tier: "essentiels",
        icon: Highlighter,
        run: () => host?.highlight("#f6e3a1"),
      },
      {
        id: "outdent",
        label: "Désindenter",
        shortcut: "Maj+Tab",
        tier: "essentiels",
        icon: IndentDecrease,
        run: () => host?.changeIndent(-1),
      },
      {
        id: "indent",
        label: "Indenter",
        shortcut: "Tab",
        tier: "essentiels",
        icon: IndentIncrease,
        run: () => host?.changeIndent(1),
      },
      {
        id: "bullet",
        label: "Liste à puces",
        tier: "essentiels",
        icon: List,
        run: () => host?.toggleMeta("bullet"),
      },
      {
        id: "task",
        label: "Liste à cocher",
        tier: "essentiels",
        icon: ListChecks,
        run: () => host?.toggleTask(),
      },
      {
        id: "link",
        label: "Lien web",
        tier: "courants",
        icon: Link,
        run: onInsertLink,
      },
      {
        id: "image",
        label: "Image",
        tier: "courants",
        icon: Image,
        run: onInsertImage,
      },
      {
        id: "table",
        label: "Tableau",
        tier: "courants",
        icon: Table2,
        run: onInsertTable,
      },
      {
        id: "ordered",
        label: "Liste numérotée",
        tier: "courants",
        icon: ListOrdered,
        run: () => host?.toggleMeta("ordered"),
      },
      {
        id: "callout",
        label: "Encadré",
        tier: "courants",
        icon: Info,
        run: onToggleCallout,
      },
      {
        id: "accordion",
        label: "Accordéon",
        tier: "courants",
        icon: ChevronRight,
        run: onToggleAccordion,
      },
      {
        id: "text-color",
        label: "Couleur du texte",
        tier: "avances",
        icon: Palette,
        run: onCycleTextColor,
      },
      {
        id: "quote",
        label: "Citation",
        tier: "avances",
        icon: Quote,
        run: () => host?.turnInto("quote"),
      },
      {
        id: "code-block",
        label: "Bloc de code",
        tier: "avances",
        icon: FileCode2,
        run: onToggleCodeBlock,
      },
      {
        id: "formula",
        label: "Formule",
        tier: "avances",
        icon: Sigma,
        run: onInsertFormula,
      },
      {
        id: "footnote",
        label: "Note de bas de page",
        tier: "avances",
        icon: PenLine,
        run: onInsertFootnote,
      },
      {
        id: "rule",
        label: "Séparateur",
        tier: "avances",
        icon: Minus,
        run: () => host?.insertRule(),
      },
      {
        id: "notelink",
        label: "Référence [[Note]]",
        shortcut: "[[",
        tier: "avances",
        icon: Link,
        run: onOpenLink,
      },
      {
        id: "export-selection",
        label: "Exporter la sélection",
        shortcut: "Ctrl+Maj+E",
        tier: "avances",
        icon: Download,
        run: onExportSelection,
      },
      {
        id: "strike",
        label: "Barré",
        tier: "avances",
        icon: Strikethrough,
        run: () => host?.toggleMark("strike"),
      },
      {
        id: "code",
        label: "Code en ligne",
        tier: "avances",
        icon: Code,
        run: () => host?.toggleMark("code"),
      },
      {
        id: "align-right",
        label: "Aligner à droite",
        tier: "avances",
        icon: AlignRight,
        run: () => host?.setAlign("right"),
      },
      {
        id: "icon",
        label: "Icône",
        tier: "avances",
        icon: Sparkles,
        run: onOpenIconPicker,
      },
      {
        id: "find",
        label: "Chercher dans la note",
        shortcut: "Ctrl+F",
        tier: "avances",
        icon: Search,
        run: onOpenFind,
      },
    ],
    [
      host,
      onAskQuestion,
      onCycleTextColor,
      onExportSelection,
      onInsertFootnote,
      onInsertFormula,
      onInsertImage,
      onInsertLink,
      onInsertTable,
      onOpenFind,
      onOpenIconPicker,
      onOpenLink,
      onToggleAccordion,
      onToggleCallout,
      onToggleCodeBlock,
    ],
  );

  const sections: { id: ToolEntry["tier"]; title: string }[] = [
    { id: "essentiels", title: "Essentiels — à chaque note" },
    { id: "courants", title: "Courants — selon le contenu" },
    { id: "avances", title: "Avancés — plus rarement" },
  ];

  const q = query.trim().toLowerCase();
  const filtered = q
    ? tools.filter(
        (t) =>
          t.label.toLowerCase().includes(q) ||
          (t.shortcut ?? "").toLowerCase().includes(q),
      )
    : tools;

  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) setQuery("");
      }}
    >
      <PopoverTrigger asChild>
        <button
          type="button"
          aria-expanded={open}
          aria-haspopup="dialog"
          aria-label="Plus d’outils"
          className={cn(
            "flex h-7 shrink-0 items-center gap-1 rounded-rect px-2 text-[12.5px] font-medium text-muted transition-colors hover:bg-surface-2 hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent",
            open && "bg-accent-soft text-accent-ink",
          )}
        >
          <Ellipsis size={15} strokeWidth={1.75} aria-hidden />
          <span className="hidden sm:inline">Plus d’outils</span>
          <ChevronDown size={12} strokeWidth={1.75} aria-hidden />
        </button>
      </PopoverTrigger>
      <PopoverContent align="end" aria-label="Plus d’outils" className="w-[310px] p-2.5">
        <div className="relative mb-2">
          <Search
            size={14}
            strokeWidth={1.75}
            className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-muted"
            aria-hidden
          />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filtrer les outils…"
            aria-label="Filtrer les outils"
            autoFocus
            className="field h-8 pl-8 text-[12.5px]"
          />
        </div>

        <div className="max-h-72 overflow-y-auto pr-1">
          {sections.map((section) => {
            const items = filtered.filter((t) => t.tier === section.id);
            if (items.length === 0) return null;
            return (
              <div key={section.id} className="mb-2.5 last:mb-0">
                <p className="mb-1 px-1.5 text-[11.5px] font-semibold text-muted">
                  {section.title}
                </p>
                <div className="flex flex-col gap-0.5">
                  {items.map((tool) => {
                    const Icon = tool.icon;
                    return (
                      <button
                        key={tool.id}
                        type="button"
                        onClick={() => {
                          setOpen(false);
                          tool.run();
                        }}
                        className="flex w-full items-center justify-between gap-2 rounded-md px-2 py-1.5 text-left text-[13px] text-ink hover:bg-surface-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                      >
                        <span className="flex items-center gap-2">
                          <Icon size={15} strokeWidth={1.75} className="text-muted" aria-hidden />
                          <span>{tool.label}</span>
                        </span>
                        {tool.shortcut && (
                          <kbd className="kbd text-[10.5px]">{tool.shortcut}</kbd>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
          {filtered.length === 0 && (
            <p className="py-5 text-center text-[12.5px] text-muted">
              Aucun outil trouvé pour « {query} ».
            </p>
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}
