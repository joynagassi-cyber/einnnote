import { useMemo, useState } from "react";
import {
  BookBookmark,
  CaretDown,
  CaretRight,
  Code,
  DotsThree,
  Highlighter,
  ImageSquare,
  Info,
  LinkSimple,
  ListBullets,
  ListChecks,
  ListNumbers,
  MagnifyingGlass,
  Minus,
  Quotes,
  Sparkle,
  Table as TableIcon,
  TextAlignRight,
  TextB,
  TextIndent,
  TextItalic,
  TextOutdent,
  TextStrikethrough,
  TextUnderline,
} from "@phosphor-icons/react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import type { EditorHost } from "@/lib/editor/host";
import { cn } from "@/lib/utils";

interface ToolEntry {
  id: string;
  label: string;
  shortcut?: string;
  tier: "essentiels" | "courants" | "avances";
  icon: typeof TextB;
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
        icon: BookBookmark,
        run: onAskQuestion,
      },
      {
        id: "bold",
        label: "Gras",
        shortcut: "Ctrl+B",
        tier: "essentiels",
        icon: TextB,
        run: () => host?.toggleMark("bold"),
      },
      {
        id: "italic",
        label: "Italique",
        shortcut: "Ctrl+I",
        tier: "essentiels",
        icon: TextItalic,
        run: () => host?.toggleMark("italic"),
      },
      {
        id: "underline",
        label: "Souligné",
        shortcut: "Ctrl+U",
        tier: "essentiels",
        icon: TextUnderline,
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
        icon: TextOutdent,
        run: () => host?.outdent(),
      },
      {
        id: "indent",
        label: "Indenter",
        shortcut: "Tab",
        tier: "essentiels",
        icon: TextIndent,
        run: () => host?.indent(),
      },
      {
        id: "bullet",
        label: "Liste à puces",
        tier: "essentiels",
        icon: ListBullets,
        run: () => host?.toggleBullet(),
      },
      {
        id: "task",
        label: "Liste à cocher",
        tier: "essentiels",
        icon: ListChecks,
        run: () => host?.toggleTask(),
      },
      {
        id: "ordered",
        label: "Liste numérotée",
        tier: "courants",
        icon: ListNumbers,
        run: () => host?.toggleMeta("ordered"),
      },
      {
        id: "link",
        label: "Lien web",
        tier: "courants",
        icon: LinkSimple,
        run: onInsertLink,
      },
      {
        id: "image",
        label: "Image",
        tier: "courants",
        icon: ImageSquare,
        run: onInsertImage,
      },
      {
        id: "table",
        label: "Tableau",
        tier: "courants",
        icon: TableIcon,
        run: onInsertTable,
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
        icon: CaretRight,
        run: onToggleAccordion,
      },
      {
        id: "strike",
        label: "Barré",
        tier: "avances",
        icon: TextStrikethrough,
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
        id: "quote",
        label: "Citation",
        tier: "avances",
        icon: Quotes,
        run: () => host?.setKind("quote"),
      },
      {
        id: "align-right",
        label: "Aligner à droite",
        tier: "avances",
        icon: TextAlignRight,
        run: () => host?.setAlign("right"),
      },
      {
        id: "notelink",
        label: "Référence [[Note]]",
        shortcut: "[[",
        tier: "avances",
        icon: LinkSimple,
        run: onOpenLink,
      },
      {
        id: "icon",
        label: "Icône",
        tier: "avances",
        icon: Sparkle,
        run: onOpenIconPicker,
      },
      {
        id: "rule",
        label: "Séparateur",
        tier: "avances",
        icon: Minus,
        run: () => host?.insertRule(),
      },
      {
        id: "find",
        label: "Chercher dans la note",
        shortcut: "Ctrl+F",
        tier: "avances",
        icon: MagnifyingGlass,
        run: onOpenFind,
      },
    ],
    [
      host,
      onAskQuestion,
      onInsertImage,
      onInsertLink,
      onInsertTable,
      onOpenFind,
      onOpenIconPicker,
      onOpenLink,
      onToggleAccordion,
      onToggleCallout,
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
            "flex h-8 shrink-0 items-center gap-1 rounded-rect border border-line bg-bg px-2.5 text-[12.5px] font-medium text-ink transition-colors hover:bg-surface-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent",
            open && "border-accent bg-accent-soft text-accent-ink",
          )}
        >
          <DotsThree size={15} weight="bold" aria-hidden />
          <span className="hidden sm:inline">Plus d’outils</span>
          <CaretDown size={11} aria-hidden />
        </button>
      </PopoverTrigger>
      <PopoverContent align="end" aria-label="Plus d’outils" className="w-[310px] p-2.5">
        <div className="relative mb-2">
          <MagnifyingGlass
            size={14}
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
                          <Icon size={15} className="text-muted" aria-hidden />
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
