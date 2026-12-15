import { useMemo, useState } from "react";
import { useParams } from "react-router-dom";
import {
  BookHeart,
  Calendar,
  ChevronDown,
  CheckSquare,
  Download,
  Ellipsis,
  Image as ImageIcon,
  Lock,
  Minus,
  Music,
  Plus,
  Quote,
  RotateCcw,
  RotateCw,
  Search,
  Sparkles,
  Square,
  Star,
  StickyNote,
  Trash2,
} from "lucide-react";
import { Screen } from "@/components/Layout";
import { TopBar } from "@/components/TopBar";
import { NoteIconPicker } from "@/components/note/NoteIconPicker";
import { NoteIconView } from "@/components/note/NoteIconView";
import { JournalSticker } from "@/components/journal/JournalSticker";
import { JOURNAL_STICKERS } from "@/components/journal/journalStickers";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { getEinnoteIcon } from "@/lib/editor/domternal/icons";
import { effectiveMode, useAppStore } from "@/stores/useAppStore";
import {
  JOURNAL_COVERS,
  JOURNAL_DOMAINS,
  JOURNAL_FONTS,
  JOURNAL_MOODS,
  JOURNAL_PAPERS,
  JOURNAL_TINTS,
  useJournalStore,
  type JournalBlock,
  type JournalBook,
  type JournalCardStyle,
  type JournalEntry,
  type JournalFontKey,
  type JournalPaperKey,
  type JournalTintKey,
  type JournalStickerKind,
} from "@/stores/useJournalStore";
import { useToast } from "@/stores/useToast";
import { cn } from "@/lib/utils";
import { submitsOnEnter } from "@/lib/keyboard";
import { useViewNavigate } from "@/lib/useViewNavigate";
import type { NoteIcon } from "@/types";

function makeBlockId() {
  return `jb-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

function formatFrDate(isoDate: string) {
  const [y, m, d] = isoDate.split("-").map(Number);
  if (!y || !m || !d) return isoDate;
  return new Date(y, m - 1, d).toLocaleDateString("fr-FR", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}

function formatFrShortDate(isoDate: string) {
  const [y, m, d] = isoDate.split("-").map(Number);
  if (!y || !m || !d) return isoDate;
  return new Date(y, m - 1, d).toLocaleDateString("fr-FR", { day: "numeric", month: "short" });
}

function localIsoDate(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function entrySearchText(entry: JournalEntry) {
  const parts = [entry.title, entry.date];
  for (const block of entry.blocks) {
    if ("v" in block) parts.push(block.v);
    if (block.k === "frame") parts.push(block.t);
    if (block.k === "quote" || block.k === "music" || block.k === "meta") parts.push(block.by);
    if (block.k === "letter") parts.push(block.d);
    if (block.k === "ornament") parts.push(block.label);
    if (block.k === "decoration") parts.push(block.label, block.icon.value);
    if (block.k === "sticker") parts.push(block.label, JOURNAL_STICKERS.find((item) => item.id === block.sticker)?.label ?? "autocollant");
    if (block.k === "check") parts.push(...block.items.map(([label]) => label));
    if (block.k === "habit") parts.push(...block.items.map(([label]) => label));
  }
  return parts.join(" ").toLocaleLowerCase("fr-FR");
}

function entrySnippet(entry: JournalEntry): string {
  for (const b of entry.blocks) {
    if ("v" in b && b.v?.trim()) return b.v.trim();
    if (b.k === "ornament" && b.label.trim()) return b.label.trim();
    if (b.k === "decoration") return b.label.trim() || b.icon.value;
    if (b.k === "sticker") return b.label.trim() || JOURNAL_STICKERS.find((item) => item.id === b.sticker)?.label || "Autocollant";
  }
  return "Page blanche…";
}

// Lecture des anciens carnets : les motifs historiques restent visibles jusqu’à
// ce que l’utilisateur les remplace avec le sélecteur complet.
const LEGACY_ORNAMENT_EMOJIS = {
  sparkles: "✨",
  star: "⭐",
  heart: "💛",
  hexagon: "🔷",
} as const;

function legacyOrnamentIcon(shape: keyof typeof LEGACY_ORNAMENT_EMOJIS): NoteIcon {
  return { kind: "emoji", value: LEGACY_ORNAMENT_EMOJIS[shape] };
}

const JOURNAL_WEEKDAYS = [
  { name: "Lundi", short: "L" },
  { name: "Mardi", short: "M" },
  { name: "Mercredi", short: "M" },
  { name: "Jeudi", short: "J" },
  { name: "Vendredi", short: "V" },
  { name: "Samedi", short: "S" },
  { name: "Dimanche", short: "D" },
] as const;

const JOURNAL_CARD_STYLES: { value: JournalCardStyle; label: string }[] = [
  { value: "translucent", label: "Translucide sans contour" },
  { value: "outlined", label: "Translucide avec contour" },
  { value: "paper", label: "Papier avec contour" },
];

function JournalCardStyleSwitcher({
  value,
  onChange,
}: {
  value: JournalCardStyle;
  onChange: (style: JournalCardStyle) => void;
}) {
  const currentIndex = JOURNAL_CARD_STYLES.findIndex((style) => style.value === value);
  const currentStyle = JOURNAL_CARD_STYLES[currentIndex] ?? JOURNAL_CARD_STYLES[2];
  const nextStyle = JOURNAL_CARD_STYLES[(currentIndex + 1) % JOURNAL_CARD_STYLES.length];

  return (
    <button
      type="button"
      className="journal-card-style-switcher"
      aria-label={`Changer le style de la carte (actuel : ${currentStyle.label})`}
      title={`Style : ${currentStyle.label} · Cliquer pour passer à « ${nextStyle.label} »`}
      onClick={() => onChange(nextStyle.value)}
    >
      <RotateCw size={15} aria-hidden />
      <span className="sr-only">Style suivant : {nextStyle.label}</span>
    </button>
  );
}

function exportJournalMarkdown(book: JournalBook) {
  const lines: string[] = [`# ${book.name}`, ""];
  for (const e of book.entries) {
    lines.push(`## ${e.date} — ${e.title || "Sans titre"}`);
    for (const b of e.blocks) {
      if (b.k === "text" && b.v) lines.push("", b.v);
      if (b.k === "quote" && b.v) lines.push("", `> ${b.v}${b.by ? ` — ${b.by}` : ""}`);
      if (b.k === "frame") lines.push("", `### ${b.t}`, b.v);
      if (b.k === "check") {
        lines.push("", ...b.items.map(([t, ok]) => `- [${ok ? "x" : " "}] ${t}`));
      }
      if (b.k === "sticky" && b.v) lines.push("", `> Note : ${b.v}`);
      if (b.k === "music") lines.push("", `♪ ${b.v || "Morceau"}${b.by ? ` — ${b.by}` : ""}`);
      if (b.k === "meta") lines.push("", `Contexte : ${b.v}${b.by ? ` — ${b.by}` : ""}`);
      if (b.k === "rate") lines.push("", `${b.v || "Évaluation"} : ${"★".repeat(Math.max(0, Math.min(5, b.n)))}${"☆".repeat(Math.max(0, 5 - b.n))}`);
      if (b.k === "letter") lines.push("", `### Lettre à moi-même · ${b.d || "plus tard"}`, b.v);
      if (b.k === "photo") lines.push("", b.src ? `![${b.v || "Souvenir"}](${b.src})` : `[Photo : ${b.v || "souvenir à ajouter"}]`);
      if (b.k === "icon") lines.push("", `[Icône : ${b.v}]`);
      if (b.k === "sep") lines.push("", "---");
      if (b.k === "habit") {
        const dayNames = JOURNAL_WEEKDAYS.map(({ name }) => name);
        lines.push("", "### Habitudes de la semaine", ...b.items.map(([label, days]) =>
          `- ${label} · ${dayNames.map((day, index) => `${days[index] ? "[x]" : "[ ]"} ${day}`).join(" · ")}`,
        ));
      }
      if (b.k === "ornament") {
        lines.push("", `${LEGACY_ORNAMENT_EMOJIS[b.shape]} ${b.label || "Décoration"}`);
      }
      if (b.k === "decoration") {
        const mark = b.icon.kind === "emoji" ? b.icon.value : b.icon.kind === "image" ? "🖼️" : `:${b.icon.value}:`;
        lines.push("", `${mark}${b.label ? ` ${b.label}` : ""}`);
      }
      if (b.k === "sticker") {
        const stickerLabel = JOURNAL_STICKERS.find((item) => item.id === b.sticker)?.label ?? "Autocollant";
        lines.push("", `✨ ${b.label || stickerLabel}`);
      }
    }
    lines.push("", "---", "");
  }
  const blob = new Blob([lines.join("\n")], { type: "text/markdown;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `${book.name.toLowerCase().replace(/[^a-z0-9]+/g, "-") || "journal"}.md`;
  link.click();
  URL.revokeObjectURL(url);
}

function JournalsShelf() {
  const navigate = useViewNavigate();
  const journals = useJournalStore((s) => s.journals);
  const createJournal = useJournalStore((s) => s.createJournal);
  const [newDom, setNewDom] = useState(0);
  const [customTitle, setCustomTitle] = useState("");
  const [creating, setCreating] = useState(false);

  const handleCreate = () => {
    const created = createJournal(newDom, customTitle);
    setCustomTitle("");
    setCreating(false);
    navigate(`/journals/${created.id}`);
  };

  return (
    <Screen withNav className="screen-wide">
      <TopBar
        trail={[
          { label: "Einnote", to: "/" },
          { label: "Journaux", icon: <BookHeart size={14} className="text-muted" aria-hidden /> },
        ]}
        right={
          <Popover open={creating} onOpenChange={setCreating}>
            <PopoverTrigger asChild>
              <button
                type="button"
                aria-haspopup="dialog"
                aria-expanded={creating}
                className="notion-btn-primary"
              >
                <Plus size={14} aria-hidden />
                Nouveau journal
              </button>
            </PopoverTrigger>
            <PopoverContent align="end" sideOffset={8} className="journal-create-popover w-[min(92vw,390px)] p-4">
              <section aria-label="Créer un nouveau journal">
                <h2 className="mb-1 text-[15px] font-semibold text-ink">Votre nouveau carnet</h2>
                <p className="mb-3 text-[12.5px] text-muted">Choisissez un thème, puis donnez-lui un nom.</p>
                <div className="mb-3 flex flex-wrap gap-1.5">
                  {JOURNAL_DOMAINS.map((dom, idx) => {
                    const Icon = getEinnoteIcon(dom.icon).component;
                    return (
                      <button
                        key={dom.name}
                        type="button"
                        aria-pressed={newDom === idx}
                        onClick={() => setNewDom(idx)}
                        className={cn(
                          "notion-btn text-[12.5px]",
                          newDom === idx && "border-accent bg-accent-soft text-accent-ink",
                        )}
                      >
                        <Icon size={13} aria-hidden />
                        {dom.name}
                      </button>
                    );
                  })}
                </div>
                <label className="mb-3 block text-[12px] font-medium text-muted" htmlFor="new-journal-name">
                  Nom du carnet
                  <input
                    id="new-journal-name"
                    aria-label="Nom du nouveau journal"
                    value={customTitle}
                    onChange={(e) => setCustomTitle(e.target.value)}
                    onKeyDown={(e) => {
                      if (submitsOnEnter(e)) handleCreate();
                    }}
                    placeholder={`Ex. Journal ${JOURNAL_DOMAINS[newDom].name.toLowerCase()}`}
                    className="field mt-1 h-10 w-full px-3 text-[13.5px]"
                  />
                </label>
                <div className="flex justify-end gap-2">
                  <button type="button" onClick={() => setCreating(false)} className="notion-btn">
                    Annuler
                  </button>
                  <button type="button" onClick={handleCreate} className="notion-btn-primary">
                    <Plus size={14} aria-hidden />
                    Créer le carnet
                  </button>
                </div>
              </section>
            </PopoverContent>
          </Popover>
        }
      />

      <div className="jwrap">
        <header className="mb-4">
          <div className="notion-pic mb-1 text-accent">
            <BookHeart size={36} strokeWidth={1.75} aria-hidden />
          </div>
          <h1 className="notion-h1">Journaux</h1>
          <p className="mt-1 text-[14px] text-muted">
            Des carnets privés, teintés et adaptés à chaque humeur d’écriture.
          </p>
        </header>

        <div className="shelf">
          {journals.map((book) => {
            const BookIcon = getEinnoteIcon(book.icon).component;
            const dom = JOURNAL_DOMAINS[book.dom] ?? JOURNAL_DOMAINS[0];
            return (
              <button
                key={book.id}
                type="button"
                onClick={() => navigate(`/journals/${book.id}`)}
                className="jcard"
              >
                <div
                  className="jbook"
                  style={{ background: JOURNAL_COVERS[book.cover % JOURNAL_COVERS.length] }}
                >
                  <div className="flex items-center justify-between pl-2">
                    <BookIcon size={22} strokeWidth={1.75} aria-hidden />
                    <span className="rounded-full bg-black/20 px-2 py-0.5 text-[12px] font-medium">
                      {book.entries.length} {book.entries.length > 1 ? "pages" : "page"}
                    </span>
                  </div>
                  <div className="pl-2">
                    <div className="font-note text-[19px] font-semibold leading-snug">
                      {book.name}
                    </div>
                    <div className="mt-1 text-[12px] opacity-85">{dom.name}</div>
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </Screen>
  );
}

function JournalBookView({ book }: { book: JournalBook }) {
  const navigate = useViewNavigate();
  const toast = useToast((s) => s.show);
  const settings = useAppStore((s) => s.settings);
  const isDark = effectiveMode(settings) === "dark";

  const updateJournal = useJournalStore((s) => s.updateJournal);
  const addEntry = useJournalStore((s) => s.addEntry);
  const updateEntry = useJournalStore((s) => s.updateEntry);
  const trashEntry = useJournalStore((s) => s.trashEntry);
  const bin = useJournalStore((s) => s.bin);
  const restoreEntry = useJournalStore((s) => s.restoreEntry);

  const [selectedEntryId, setSelectedEntryId] = useState<string | null>(
    () => book.entries[0]?.id ?? null,
  );
  const [expandedEntryIds, setExpandedEntryIds] = useState<Set<string>>(() => new Set());
  const [query, setQuery] = useState("");
  const [favOnly, setFavOnly] = useState(false);
  const [showBin, setShowBin] = useState(false);
  const [pageIndexOpen, setPageIndexOpen] = useState(false);
  const [decorationPickerOpen, setDecorationPickerOpen] = useState<string | null>(null);

  const activeEntry = useMemo(
    () =>
      book.entries.find((e) => e.id === selectedEntryId) ?? book.entries[0] ?? null,
    [book.entries, selectedEntryId],
  );

  const filteredEntries = useMemo(() => {
    const q = query.trim().toLowerCase();
    return book.entries.filter((e) => {
      if (favOnly && !e.fav) return false;
      if (!q) return true;
      return entrySearchText(e).includes(q);
    });
  }, [book.entries, favOnly, query]);

  const memoryMatches = useMemo(() => {
    const today = localIsoDate();
    const mmdd = today.slice(5, 10);
    const yyyy = today.slice(0, 4);
    return book.entries.filter((e) => e.date.slice(5, 10) === mmdd && e.date.slice(0, 4) !== yyyy);
  }, [book.entries]);

  const bookBin = useMemo(
    () =>
      bin
        .map((item, idx) => ({ ...item, idx }))
        .filter((item) => item.journalId === book.id),
    [bin, book.id],
  );

  const dom = JOURNAL_DOMAINS[book.dom] ?? JOURNAL_DOMAINS[0];
  const BookIcon = getEinnoteIcon(book.icon).component;
  const pageBg = isDark ? JOURNAL_TINTS[book.tint].dark : JOURNAL_TINTS[book.tint].light;
  const fontSpec = JOURNAL_FONTS[book.font];

  const handleNewEntry = () => {
    const created = addEntry(book.id);
    setSelectedEntryId(created.id);
  };

  const patchBlock = (blockId: string, updater: (b: JournalBlock) => JournalBlock) => {
    if (!activeEntry) return;
    updateEntry(book.id, activeEntry.id, {
      blocks: activeEntry.blocks.map((b) => (b.id === blockId ? updater(b) : b)),
    });
  };

  const patchCardStyle = (blockId: string, style: JournalCardStyle) => {
    patchBlock(blockId, (current) => {
      if (current.k === "decoration" || current.k === "sticker") {
        return { ...current, cardStyle: style };
      }
      if (current.k === "ornament") {
        return {
          id: current.id,
          k: "decoration",
          icon: legacyOrnamentIcon(current.shape),
          label: current.label,
          cardStyle: style,
        };
      }
      if (current.k === "icon") {
        return {
          id: current.id,
          k: "decoration",
          icon: { kind: "lucide", value: current.v },
          label: "",
          cardStyle: style,
        };
      }
      return current;
    });
  };

  const appendBlock = (block: JournalBlock) => {
    if (!activeEntry) return;
    updateEntry(book.id, activeEntry.id, {
      blocks: [...activeEntry.blocks, block],
    });
  };

  const removeBlock = (blockId: string) => {
    if (!activeEntry) return;
    updateEntry(book.id, activeEntry.id, {
      blocks: activeEntry.blocks.filter((b) => b.id !== blockId),
    });
  };

  const insertDecoration = (icon: NoteIcon | undefined) => {
    if (!icon) return;
    appendBlock({ id: makeBlockId(), k: "decoration", icon, label: "", cardStyle: "paper" });
    setDecorationPickerOpen(null);
  };

  const insertSticker = (sticker: JournalStickerKind) => {
    appendBlock({ id: makeBlockId(), k: "sticker", sticker, label: "", cardStyle: "paper" });
  };

  const applyTemplate = (kind: "matin" | "soir" | "voyage" | "semaine") => {
    if (!activeEntry) return;
    const templates: Record<typeof kind, JournalBlock[]> = {
      matin: [
        { id: makeBlockId(), k: "frame", s: "ruban", t: "Trois intentions du jour", v: "1.\n2.\n3." },
        { id: makeBlockId(), k: "text", v: "" },
      ],
      soir: [
        { id: makeBlockId(), k: "frame", s: "filet", t: "Ce qui m’a marqué aujourd’hui", v: "" },
        { id: makeBlockId(), k: "rate", v: "Sérénité de la journée", n: 4 },
      ],
      voyage: [
        { id: makeBlockId(), k: "meta", v: "Lieu et lumière", by: "Aujourd’hui" },
        { id: makeBlockId(), k: "text", v: "" },
      ],
      semaine: [
        { id: makeBlockId(), k: "check", items: [["Moments forts", false], ["Leçon retenue", false], ["Envie pour la suite", false]] },
      ],
    };
    updateEntry(book.id, activeEntry.id, {
      blocks: [...activeEntry.blocks, ...templates[kind]],
    });
    toast("Modèle inséré dans la page", "accent");
  };

  return (
    <Screen withNav className="screen-wide">
      <TopBar
        backTo="/journals"
        trail={[
          { label: "Journaux", to: "/journals" },
          { label: book.name, to: `/journals/${book.id}`, icon: <BookIcon size={14} className="text-muted" aria-hidden /> },
          { label: activeEntry?.title.trim() || "Page sans titre" },
        ]}
        right={
          <div className="flex items-center gap-1 sm:gap-1.5">
            {bookBin.length > 0 && (
              <button
                type="button"
                aria-label={`Corbeille (${bookBin.length})`}
                onClick={() => setShowBin((v) => !v)}
                className="notion-btn h-7 min-h-0 px-2 sm:px-2.5 text-[12.5px]"
              >
                <Trash2 size={14} aria-hidden />
                <span className="hidden sm:inline">Corbeille</span>
                <span>({bookBin.length})</span>
              </button>
            )}
            <button
              type="button"
              aria-label="Exporter le journal"
              onClick={() => exportJournalMarkdown(book)}
              className="notion-btn h-7 min-h-0 px-2 sm:px-2.5 text-[12.5px]"
            >
              <Download size={14} aria-hidden />
              <span className="hidden sm:inline">Exporter</span>
            </button>
            <button
              type="button"
              aria-label="Nouvelle page"
              onClick={handleNewEntry}
              className="notion-btn-primary h-7 min-h-0 px-2.5 text-[12.5px]"
            >
              <Plus size={14} aria-hidden />
              <span className="sm:hidden">Nouvelle</span>
              <span className="hidden sm:inline">Nouvelle page</span>
            </button>
          </div>
        }
      />

      <div className="journal-layout mx-auto grid w-full max-w-[1240px] flex-1 grid-cols-1 gap-5 px-4 py-5 lg:grid-cols-[270px_minmax(0,1fr)] lg:gap-6 lg:px-8 lg:py-6">
        {/* Rail des pages : première colonne à gauche sur bureau, puis au-dessus sur mobile. */}
        <aside className="journal-rail w-full shrink-0 lg:col-start-1 lg:row-start-1 lg:w-[270px]" aria-label="Pages du journal">
          <div className="journal-rail-heading">
            <div className="journal-rail-book-icon" aria-hidden="true"><BookIcon size={18} /></div>
            <div className="min-w-0 flex-1">
              <h2 className="truncate text-[13px] font-semibold text-ink">Sommaire</h2>
              <p className="text-[12px] text-muted">{book.entries.length} {book.entries.length === 1 ? "page" : "pages"} dans {book.name}</p>
            </div>
            <Popover open={pageIndexOpen} onOpenChange={setPageIndexOpen}>
              <PopoverTrigger asChild>
                <button
                  type="button"
                  className="journal-rail-add journal-mobile-page-index lg:hidden"
                  aria-label={`Parcourir les pages (${filteredEntries.length})`}
                  aria-haspopup="dialog"
                  aria-expanded={pageIndexOpen}
                  title="Index des pages"
                >
                  <Ellipsis size={18} aria-hidden />
                </button>
              </PopoverTrigger>
              <PopoverContent
                align="end"
                side="bottom"
                sideOffset={8}
                className="journal-page-index-popover p-2"
              >
                <div className="px-2 pb-2 pt-1 text-[12px] font-semibold text-muted">
                  Index des pages · {filteredEntries.length}
                </div>
                <div className="journal-page-index-list">
                  {filteredEntries.map((entry) => (
                    <button
                      key={entry.id}
                      type="button"
                      aria-label={`Accéder à ${entry.title || "Page sans titre"} · ${formatFrShortDate(entry.date)}`}
                      aria-current={activeEntry?.id === entry.id ? "page" : undefined}
                      onClick={() => {
                        setSelectedEntryId(entry.id);
                        setPageIndexOpen(false);
                      }}
                      className="journal-page-index-item"
                    >
                      <span className="journal-page-index-date">{formatFrShortDate(entry.date)}</span>
                      <span className="min-w-0 flex-1 truncate">{entry.title || "Page sans titre"}</span>
                      {entry.fav && <Star size={12} className="shrink-0 text-accent" aria-label="Favori" />}
                    </button>
                  ))}
                  {filteredEntries.length === 0 && (
                    <p className="px-2 py-3 text-[12px] text-muted">Aucune page à afficher.</p>
                  )}
                </div>
              </PopoverContent>
            </Popover>
            <button type="button" onClick={handleNewEntry} className="journal-rail-add" aria-label="Créer une page">
              <Plus size={15} aria-hidden />
            </button>
          </div>
          <div className="mb-3 flex items-center gap-1.5">
            <div className="relative flex-1">
              <Search
                size={14}
                className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-muted"
                aria-hidden
              />
              <input
                aria-label="Rechercher dans ce journal"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Rechercher…"
                className="field h-8 w-full pl-8 pr-2.5 text-[12.5px]"
              />
            </div>
            <button
              type="button"
              onClick={() => setFavOnly((v) => !v)}
              aria-pressed={favOnly}
              aria-label="Filtrer par favoris"
              className={cn(
                "notion-btn h-8 px-2",
                favOnly && "border-accent bg-accent-soft text-accent-ink",
              )}
            >
              <Star size={13} aria-hidden />
            </button>
          </div>

          {memoryMatches.length > 0 && (
            <div className="mb-3 rounded-card border border-line bg-surface p-2.5 text-[12px]">
              <div className="flex items-center gap-1.5 font-semibold text-accent-ink">
                <Sparkles size={13} aria-hidden />
                Ce jour il y a un an
              </div>
              {memoryMatches.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setSelectedEntryId(m.id)}
                  className="mt-1 block w-full truncate text-left text-muted hover:text-ink"
                >
                  {m.date} · {m.title || "Sans titre"}
                </button>
              ))}
            </div>
          )}

          {showBin && bookBin.length > 0 && (
            <div className="mb-3 rounded-card border border-line bg-surface p-2.5 text-[12px]">
              <div className="mb-1.5 font-semibold text-ink">Pages supprimées</div>
              {bookBin.map((item) => (
                <div key={item.entry.id} className="flex items-center justify-between gap-2 py-1">
                  <span className="truncate text-muted">
                    {item.entry.date} · {item.entry.title || "Sans titre"}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      const restored = restoreEntry(item.idx);
                      if (restored) setSelectedEntryId(restored.id);
                    }}
                    className="inline-flex items-center gap-1 text-accent-ink hover:underline"
                  >
                    <RotateCcw size={12} aria-hidden />
                    Restaurer
                  </button>
                </div>
              ))}
            </div>
          )}

          <div className="journal-page-list flex max-h-[210px] flex-col gap-1 overflow-y-auto pr-0.5">
            {filteredEntries.length === 0 ? (
              book.entries.length === 0 ? (
                <div className="journal-empty-pages">
                  <p>Aucune page pour le moment.</p>
                  <button type="button" onClick={handleNewEntry} className="notion-btn-primary">
                    <Plus size={14} aria-hidden />
                    Écrire la première page
                  </button>
                </div>
              ) : (
                <div className="journal-empty-pages">
                  <p>Aucune page ne correspond à ces filtres.</p>
                  <button type="button" onClick={() => { setQuery(""); setFavOnly(false); }} className="notion-btn">
                    Effacer la recherche et les filtres
                  </button>
                </div>
              )
            ) : (
              filteredEntries.map((entry) => {
                const active = activeEntry?.id === entry.id;
                const expanded = expandedEntryIds.has(entry.id);
                const moodMeta = JOURNAL_MOODS[entry.mood] ?? JOURNAL_MOODS[1];
                const MoodIcon = getEinnoteIcon(moodMeta.icon).component;
                return (
                  <div
                    key={entry.id}
                    className={cn("journal-page-item", active && "journal-page-item-active")}
                  >
                    <div className="journal-page-title-row">
                      <button
                        type="button"
                        onClick={() => setSelectedEntryId(entry.id)}
                        aria-current={active ? "page" : undefined}
                        className="journal-page-title"
                      >
                        <span className="truncate">{entry.title || "Page sans titre"}</span>
                        {entry.fav && <Star size={12} className="shrink-0 text-accent" aria-label="Favori" />}
                      </button>
                      <button
                        type="button"
                        aria-label={`${expanded ? "Fermer" : "Ouvrir"} l’aperçu de ${entry.title || "la page sans titre"}`}
                        aria-expanded={expanded}
                        onClick={() => setExpandedEntryIds((current) => {
                          const next = new Set(current);
                          if (next.has(entry.id)) next.delete(entry.id);
                          else next.add(entry.id);
                          return next;
                        })}
                        className="journal-page-toggle"
                      >
                        <ChevronDown size={14} className={expanded ? "rotate-180" : ""} aria-hidden />
                      </button>
                    </div>
                    {expanded && (
                      <div className="journal-page-preview">
                        <div className="flex items-center gap-1.5 text-[11.5px] text-muted">
                          <MoodIcon size={12} aria-hidden />
                          {formatFrShortDate(entry.date)} · {moodMeta.label}
                        </div>
                        <p className="mt-1 line-clamp-3 text-[12px] leading-relaxed text-muted">
                          {entrySnippet(entry)}
                        </p>
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </aside>

        {/* Feuille de journal personnalisable : seconde colonne, à droite de son sommaire. */}
        <div className="journal-editor-column min-w-0 lg:col-start-2 lg:row-start-1">
          <details className="journal-disclosure journal-settings-disclosure mb-3">
            <summary className="journal-disclosure-summary">
              <span className="journal-disclosure-title">Apparence du carnet</span>
              <span className="journal-disclosure-detail">{JOURNAL_TINTS[book.tint].label} · {JOURNAL_PAPERS[book.paper]} · {JOURNAL_FONTS[book.font].label}</span>
              <ChevronDown size={16} aria-hidden className="journal-disclosure-chevron" />
            </summary>
            <div className="journal-settings-content">
            <div className="flex min-w-0 flex-wrap items-center gap-2">
              <label className="journal-name-control">
                <span>Nom du carnet</span>
                <input
                  aria-label="Nom du journal"
                  value={book.name}
                  onChange={(e) => updateJournal(book.id, { name: e.target.value })}
                  className="field h-7 w-[150px] px-2 text-[12px]"
                />
              </label>
              <span className="text-muted">Teinte :</span>
              {(Object.keys(JOURNAL_TINTS) as JournalTintKey[]).map((key) => (
                <button
                  key={key}
                  type="button"
                  aria-label={`Teinte ${JOURNAL_TINTS[key].label}`}
                  aria-pressed={book.tint === key}
                  onClick={() => updateJournal(book.id, { tint: key })}
                  className={cn(
                    "h-5 w-5 rounded-full border",
                    book.tint === key ? "border-ink ring-2 ring-accent/40" : "border-line-strong",
                  )}
                  style={{ background: isDark ? JOURNAL_TINTS[key].dark : JOURNAL_TINTS[key].light }}
                />
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <select
                aria-label="Papier du journal"
                value={book.paper}
                onChange={(e) =>
                  updateJournal(book.id, { paper: e.target.value as JournalPaperKey })
                }
                className="field h-7 px-2 text-[12px]"
              >
                {(Object.keys(JOURNAL_PAPERS) as JournalPaperKey[]).map((key) => (
                  <option key={key} value={key}>
                    {JOURNAL_PAPERS[key]}
                  </option>
                ))}
              </select>

              <select
                aria-label="Police du journal"
                value={book.font}
                onChange={(e) =>
                  updateJournal(book.id, { font: e.target.value as JournalFontKey })
                }
                className="field h-7 px-2 text-[12px]"
              >
                {(Object.keys(JOURNAL_FONTS) as JournalFontKey[]).map((key) => (
                  <option key={key} value={key}>
                    {JOURNAL_FONTS[key].label}
                  </option>
                ))}
              </select>
            </div>
            </div>
          </details>

          {!activeEntry ? (
            <div className="jpage text-center" data-paper={book.paper} style={{ backgroundColor: pageBg }}>
              <p className="text-[15px] text-muted">{dom.prompt}</p>
              <button type="button" onClick={handleNewEntry} className="notion-btn-primary mt-4">
                <Plus size={14} aria-hidden />
                Écrire la première page
              </button>
            </div>
          ) : (
            <article
              className="jpage"
              data-paper={book.paper}
              style={{
                backgroundColor: pageBg,
                fontFamily: fontSpec.css,
                fontSize: `${fontSpec.size}px`,
              }}
            >
              {/* En-tête de la page intime */}
              <div className="mb-4 flex flex-wrap items-center justify-between gap-2 text-[12.5px] font-sans text-muted">
                <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
                  <Calendar size={13} className="shrink-0" aria-hidden />
                  <input
                    type="date"
                    aria-label="Date de l’entrée"
                    value={activeEntry.date}
                    onChange={(e) =>
                      updateEntry(book.id, activeEntry.id, { date: e.target.value })
                    }
                    className="bg-transparent text-muted outline-none"
                  />
                  <span>·</span>
                  <span className="capitalize">{formatFrDate(activeEntry.date)}</span>
                </div>

                <div className="flex items-center gap-1">
                  {JOURNAL_MOODS.map((m, idx) => {
                    const MoodIcon = getEinnoteIcon(m.icon).component;
                    const active = activeEntry.mood === idx;
                    return (
                      <button
                        key={m.label}
                        type="button"
                        title={m.label}
                        aria-label={`Humeur : ${m.label}`}
                        aria-pressed={active}
                        onClick={() =>
                          updateEntry(book.id, activeEntry.id, { mood: idx })
                        }
                        className={cn(
                          "icon-btn h-7 w-7",
                          active ? "bg-accent-soft text-accent-ink" : "text-muted",
                        )}
                      >
                        <MoodIcon size={14} aria-hidden />
                      </button>
                    );
                  })}
                  <button
                    type="button"
                    aria-label={activeEntry.fav ? "Retirer des favoris" : "Marquer comme favori"}
                    aria-pressed={activeEntry.fav}
                    onClick={() =>
                      updateEntry(book.id, activeEntry.id, { fav: !activeEntry.fav })
                    }
                    className={cn(
                      "icon-btn h-7 w-7",
                      activeEntry.fav ? "text-accent" : "text-muted",
                    )}
                  >
                    <Star size={14} aria-hidden />
                  </button>
                  <button
                    type="button"
                    aria-label="Mettre cette page à la corbeille"
                    onClick={() => {
                      trashEntry(book.id, activeEntry.id);
                      setSelectedEntryId(null);
                      toast("Page déplacée dans la corbeille");
                    }}
                    className="icon-btn h-7 w-7 text-muted hover:text-danger"
                  >
                    <Trash2 size={14} aria-hidden />
                  </button>
                </div>
              </div>

              <h1 className="journal-entry-heading mb-2">
                <input
                  aria-label="Titre de la page de journal"
                  value={activeEntry.title}
                  onChange={(e) =>
                    updateEntry(book.id, activeEntry.id, { title: e.target.value })
                  }
                  placeholder="Titre de la page…"
                  className="w-full bg-transparent text-[28px] font-bold leading-tight text-ink outline-none placeholder:text-muted"
                />
              </h1>
              <p className="mb-5 font-sans text-[12.5px] italic text-muted">{dom.prompt}</p>

              {/* Blocs du journal */}
              <div className="flex flex-col gap-4">
                {activeEntry.blocks.map((block) => {
                  const existingDecoration = block.k === "decoration"
                    ? block.icon
                    : block.k === "ornament"
                      ? legacyOrnamentIcon(block.shape)
                      : block.k === "icon"
                        ? { kind: "lucide" as const, value: block.v }
                        : undefined;
                  const decorationCaption = block.k === "decoration" || block.k === "ornament" ? block.label : "";
                  const cardStyle = block.k === "decoration" || block.k === "sticker" ? block.cardStyle ?? "paper" : "paper";
                  return (
                  <div key={block.id} className="group/blk relative">
                    <button
                      type="button"
                      onClick={() => removeBlock(block.id)}
                      aria-label="Supprimer ce bloc"
                      className="absolute -right-2 -top-2 z-10 hidden h-11 w-11 items-center justify-center rounded-full border border-line bg-bg font-sans text-[12px] text-muted hover:text-danger focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent group-hover/blk:flex group-focus-within/blk:flex"
                    >
                      ×
                    </button>

                    {block.k === "text" && (
                      <textarea
                        rows={3}
                        value={block.v}
                        onChange={(e) =>
                          patchBlock(block.id, (b) =>
                            b.k === "text" ? { ...b, v: e.target.value } : b,
                          )
                        }
                        placeholder="Écrivez librement…"
                        className="field-grow w-full resize-y bg-transparent leading-[1.7] text-ink outline-none placeholder:text-muted/60"
                      />
                    )}

                    {block.k === "quote" && (
                      <blockquote className="border-l-2 border-accent pl-4 italic">
                        <textarea
                          rows={2}
                          value={block.v}
                          onChange={(e) =>
                            patchBlock(block.id, (b) =>
                              b.k === "quote" ? { ...b, v: e.target.value } : b,
                            )
                          }
                          placeholder="Citation à garder…"
                          className="field-grow w-full resize-none bg-transparent text-ink outline-none"
                        />
                        <input
                          aria-label="Auteur de la citation"
                          value={block.by}
                          onChange={(e) =>
                            patchBlock(block.id, (b) =>
                              b.k === "quote" ? { ...b, by: e.target.value } : b,
                            )
                          }
                          placeholder="Auteur"
                          className="mt-1 w-full bg-transparent font-sans text-[12px] not-italic text-muted outline-none"
                        />
                      </blockquote>
                    )}

                    {block.k === "frame" && (
                      <div className="rounded-card border border-line bg-bg/55 p-3.5">
                        <input
                          value={block.t}
                          aria-label="Titre de l’encadré"
                          onChange={(e) =>
                            patchBlock(block.id, (b) =>
                              b.k === "frame" ? { ...b, t: e.target.value } : b,
                            )
                          }
                          className="mb-1.5 w-full bg-transparent font-sans text-[13px] font-semibold text-accent-ink outline-none"
                        />
                        <textarea
                          rows={3}
                          value={block.v}
                          onChange={(e) =>
                            patchBlock(block.id, (b) =>
                              b.k === "frame" ? { ...b, v: e.target.value } : b,
                            )
                          }
                          placeholder="Contenu de l’encadré…"
                          className="w-full resize-y bg-transparent leading-[1.6] text-ink outline-none"
                        />
                      </div>
                    )}

                    {block.k === "check" && (
                      <div className="flex flex-col gap-1.5 font-sans text-[14px]">
                        {block.items.map(([label, checked], idx) => (
                          <div key={idx} className="flex items-center gap-2">
                            <button
                              type="button"
                              aria-label={checked ? `Décocher ${label}` : `Cocher ${label}`}
                              onClick={() =>
                                patchBlock(block.id, (b) => {
                                  if (b.k !== "check") return b;
                                  const next = b.items.map((it, i) =>
                                    i === idx ? ([it[0], !it[1]] as [string, boolean]) : it,
                                  );
                                  return { ...b, items: next };
                                })
                              }
                              className="text-accent"
                            >
                              {checked ? <CheckSquare size={16} /> : <Square size={16} />}
                            </button>
                            <input
                              value={label}
                              aria-label={`Texte de la tâche ${idx + 1}`}
                              onChange={(e) =>
                                patchBlock(block.id, (b) => {
                                  if (b.k !== "check") return b;
                                  const next = b.items.map((it, i) =>
                                    i === idx ? ([e.target.value, it[1]] as [string, boolean]) : it,
                                  );
                                  return { ...b, items: next };
                                })
                              }
                              className={cn(
                                "flex-1 bg-transparent outline-none",
                                checked && "text-muted line-through",
                              )}
                            />
                          </div>
                        ))}
                      </div>
                    )}

                    {block.k === "habit" && (
                      <section className="journal-habit-block" aria-label="Suivi d’habitudes">
                        <div className="journal-habit-heading">
                          <div>
                            <h3>Cette semaine</h3>
                            <p>Cochez les jours où votre habitude a eu sa place.</p>
                          </div>
                          <button
                            type="button"
                            onClick={() => patchBlock(block.id, (b) => b.k === "habit"
                              ? { ...b, items: [...b.items, ["Nouvelle habitude", Array(7).fill(0)]] }
                              : b)}
                            className="notion-btn journal-touch-target"
                          >
                            <Plus size={13} aria-hidden />
                            Ajouter
                          </button>
                        </div>
                        {block.items.length === 0 ? (
                          <p className="journal-habit-empty">Aucune habitude ici. Ajoutez-en une pour commencer.</p>
                        ) : block.items.map(([habit, days], habitIndex) => (
                          <div key={`${block.id}-${habitIndex}`} className="journal-habit-row">
                            <div className="journal-habit-row-head">
                              <input
                                value={habit}
                                aria-label={`Nom de l’habitude ${habitIndex + 1}`}
                                onChange={(e) => patchBlock(block.id, (b) => b.k === "habit"
                                  ? { ...b, items: b.items.map(([name, values], index) => index === habitIndex ? [e.target.value, values] : [name, values]) }
                                  : b)}
                                className="journal-habit-name"
                              />
                              <button
                                type="button"
                                className="journal-habit-remove journal-touch-target"
                                aria-label={`Supprimer l’habitude ${habit || habitIndex + 1}`}
                                onClick={() => patchBlock(block.id, (b) => b.k === "habit"
                                  ? { ...b, items: b.items.filter((_, index) => index !== habitIndex) }
                                  : b)}
                              >
                                <Trash2 size={15} aria-hidden />
                              </button>
                            </div>
                            <div className="journal-habit-days" role="group" aria-label={`Jours cochés pour ${habit || `habitude ${habitIndex + 1}`}`}>
                              {JOURNAL_WEEKDAYS.map((weekday, dayIndex) => {
                                const done = Boolean(days[dayIndex]);
                                return (
                                  <button
                                    key={weekday.name}
                                    type="button"
                                    aria-label={`${done ? "Retirer" : "Marquer"} ${weekday.name.toLocaleLowerCase("fr-FR")} : ${habit || "cette habitude"}`}
                                    aria-pressed={done}
                                    title={weekday.name}
                                    onClick={() => patchBlock(block.id, (b) => b.k === "habit"
                                      ? { ...b, items: b.items.map(([name, values], index) => {
                                        if (index !== habitIndex) return [name, values];
                                        const nextValues = [...values];
                                        nextValues[dayIndex] = done ? 0 : 1;
                                        return [name, nextValues];
                                      }) }
                                      : b)}
                                  >
                                    <span aria-hidden="true">{weekday.short}</span>
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        ))}
                      </section>
                    )}

                    {block.k === "sticky" && (
                      <div className="rounded-rect border border-line bg-highlight/25 p-3">
                        <textarea
                          rows={2}
                          value={block.v}
                          onChange={(e) =>
                            patchBlock(block.id, (b) =>
                              b.k === "sticky" ? { ...b, v: e.target.value } : b,
                            )
                          }
                          placeholder="Post-it rapide…"
                          className="field-grow w-full resize-none bg-transparent text-ink outline-none"
                        />
                      </div>
                    )}

                    {block.k === "music" && (
                      <div className="flex items-center gap-2 rounded-rect border border-line bg-bg/60 px-3 py-2 font-sans text-[13px]">
                        <Music size={15} className="text-accent" aria-hidden />
                        <input
                          value={block.v}
                          aria-label="Titre du morceau"
                          onChange={(e) =>
                            patchBlock(block.id, (b) =>
                              b.k === "music" ? { ...b, v: e.target.value } : b,
                            )
                          }
                          placeholder="Morceau écouté…"
                          className="flex-1 bg-transparent text-ink outline-none"
                        />
                        <input
                          value={block.by}
                          aria-label="Interprète ou album"
                          onChange={(e) =>
                            patchBlock(block.id, (b) =>
                              b.k === "music" ? { ...b, by: e.target.value } : b,
                            )
                          }
                          placeholder="Artiste"
                          className="w-28 bg-transparent text-right text-muted outline-none"
                        />
                      </div>
                    )}

                    {block.k === "meta" && (
                      <div className="flex items-center gap-2 font-sans text-[12.5px] text-muted">
                        <Heart size={13} className="text-accent" aria-hidden />
                        <input
                          value={block.v}
                          aria-label="Contexte de l’entrée"
                          onChange={(e) =>
                            patchBlock(block.id, (b) =>
                              b.k === "meta" ? { ...b, v: e.target.value } : b,
                            )
                          }
                          placeholder="Lieu ou contexte…"
                          className="flex-1 bg-transparent outline-none"
                        />
                      </div>
                    )}

                    {block.k === "rate" && (
                      <div className="flex items-center justify-between gap-2 rounded-rect border border-line bg-bg/50 px-3 py-2 font-sans text-[13px]">
                        <input
                          value={block.v}
                          aria-label="Élément évalué"
                          onChange={(e) =>
                            patchBlock(block.id, (b) =>
                              b.k === "rate" ? { ...b, v: e.target.value } : b,
                            )
                          }
                          className="flex-1 bg-transparent text-ink outline-none"
                        />
                        <div className="flex items-center gap-1">
                          {[1, 2, 3, 4, 5].map((n) => (
                            <button
                              key={n}
                              type="button"
                              aria-label={`${n} sur 5`}
                              onClick={() =>
                                patchBlock(block.id, (b) =>
                                  b.k === "rate" ? { ...b, n } : b,
                                )
                              }
                              className={n <= block.n ? "text-accent" : "text-line-strong"}
                            >
                              <Star size={14} fill={n <= block.n ? "currentColor" : "none"} />
                            </button>
                          ))}
                        </div>
                      </div>
                    )}

                    {block.k === "letter" && (
                      <div className="rounded-card border border-line bg-bg/65 p-3.5 font-sans">
                        <div className="mb-1.5 flex items-center justify-between text-[12px] text-muted">
                          <span className="flex items-center gap-1 font-medium text-ink">
                            <Lock size={13} aria-hidden />
                            Lettre scellée pour {block.d || "plus tard"}
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              patchBlock(block.id, (b) =>
                                b.k === "letter" ? { ...b, sealed: !b.sealed } : b,
                              )
                            }
                            className="text-accent-ink hover:underline"
                          >
                            {block.sealed ? "Ouvrir la lettre" : "Sceller"}
                          </button>
                        </div>
                        {block.sealed ? (
                          <p className="text-[12.5px] italic text-muted">
                            Capsule temporelle scellée — cliquez pour relire.
                          </p>
                        ) : (
                          <textarea
                            rows={3}
                            value={block.v}
                            onChange={(e) =>
                              patchBlock(block.id, (b) =>
                                b.k === "letter" ? { ...b, v: e.target.value } : b,
                              )
                            }
                            placeholder="Chère version future de moi…"
                            className="w-full resize-y bg-transparent text-[14px] text-ink outline-none"
                          />
                        )}
                      </div>
                    )}

                    {block.k === "photo" && (
                      <div className="rounded-card border border-line bg-bg/65 p-3 font-sans">
                        {block.src ? (
                          <img
                            src={block.src}
                            alt={block.v || "Souvenir"}
                            className="mb-2 max-h-[280px] w-full rounded-rect object-cover"
                          />
                        ) : (
                          <label className="flex cursor-pointer items-center justify-center gap-2 rounded-rect border border-dashed border-line py-6 text-[13px] text-muted hover:text-ink">
                            <ImageIcon size={16} aria-hidden />
                            <span>Importer une photo souvenir</span>
                            <input
                              type="file"
                              accept="image/*"
                              aria-label="Choisir une photo"
                              className="sr-only"
                              onChange={(e) => {
                                const file = e.target.files?.[0];
                                if (!file) return;
                                const reader = new FileReader();
                                reader.onload = () => {
                                  if (typeof reader.result === "string") {
                                    patchBlock(block.id, (b) =>
                                      b.k === "photo" ? { ...b, src: reader.result as string } : b,
                                    );
                                  }
                                };
                                reader.readAsDataURL(file);
                              }}
                            />
                          </label>
                        )}
                        <input
                          value={block.v}
                          aria-label="Légende de la photo"
                          onChange={(e) =>
                            patchBlock(block.id, (b) =>
                              b.k === "photo" ? { ...b, v: e.target.value } : b,
                            )
                          }
                          placeholder="Légende du souvenir…"
                          className="w-full bg-transparent text-[12.5px] text-muted outline-none"
                        />
                      </div>
                    )}

                    {existingDecoration && (
                      <div className="journal-decoration-sticker" data-card-style={cardStyle}>
                        <NoteIconPicker
                          icon={existingDecoration}
                          initialTab={existingDecoration.kind === "image" ? "image" : existingDecoration.kind === "lucide" || existingDecoration.kind === "phosphor" ? "lucide" : "emoji"}
                          open={decorationPickerOpen === block.id}
                          onOpenChange={(open) => setDecorationPickerOpen(open ? block.id : null)}
                          onChange={(nextIcon) => {
                            if (!nextIcon) {
                              removeBlock(block.id);
                              return;
                            }
                            patchBlock(block.id, (current) => {
                              if (current.k === "decoration") return { ...current, icon: nextIcon };
                              if (current.k === "ornament") {
                                return { id: current.id, k: "decoration", icon: nextIcon, label: current.label };
                              }
                              if (current.k === "icon") {
                                return { id: current.id, k: "decoration", icon: nextIcon, label: "" };
                              }
                              return current;
                            });
                          }}
                          trigger={
                            <button
                              type="button"
                              onClick={() => setDecorationPickerOpen(block.id)}
                              className="journal-decoration-picker-trigger"
                              aria-label="Changer l’emoji ou l’icône décorative"
                              title="Changer l’emoji ou l’icône"
                            >
                              <NoteIconView icon={existingDecoration} size={48} />
                              <span>Modifier</span>
                            </button>
                          }
                        />
                        <input
                          aria-label="Légende de la décoration"
                          value={decorationCaption}
                          onChange={(e) => patchBlock(block.id, (current) => {
                            if (current.k === "decoration" || current.k === "ornament") return { ...current, label: e.target.value };
                            if (current.k === "icon") return { id: current.id, k: "decoration", icon: { kind: "lucide", value: current.v }, label: e.target.value };
                            return current;
                          })}
                          placeholder="Ajouter une légende…"
                          className="journal-decoration-caption"
                        />
                        <JournalCardStyleSwitcher
                          value={cardStyle}
                          onChange={(style) => patchCardStyle(block.id, style)}
                        />
                      </div>
                    )}

                    {block.k === "sticker" && (
                      <div className="journal-decoration-sticker journal-sticker-card" data-card-style={cardStyle}>
                        <div className="journal-sticker-art-wrap">
                          <JournalSticker kind={block.sticker} className="journal-sticker-art" />
                          <span>{JOURNAL_STICKERS.find((item) => item.id === block.sticker)?.label}</span>
                        </div>
                        <input
                          aria-label="Légende du motif décoratif"
                          value={block.label}
                          onChange={(e) => patchBlock(block.id, (current) =>
                            current.k === "sticker" ? { ...current, label: e.target.value } : current,
                          )}
                          placeholder="Ajouter une légende…"
                          className="journal-decoration-caption"
                        />
                        <JournalCardStyleSwitcher
                          value={cardStyle}
                          onChange={(style) => patchCardStyle(block.id, style)}
                        />
                      </div>
                    )}
                    {block.k === "sep" && <hr className="my-2 border-line" />}
                  </div>
                  );
                })}
              </div>

              <details className="journal-disclosure journal-insert-disclosure mt-6">
                <summary className="journal-disclosure-summary">
                  <span className="journal-disclosure-title"><Plus size={15} aria-hidden /> Ajouter à la page</span>
                  <span className="journal-disclosure-detail">Texte, listes, photos et décor</span>
                  <ChevronDown size={16} aria-hidden className="journal-disclosure-chevron" />
                </summary>
                <div className="journal-insert-content flex flex-wrap items-center gap-2 font-sans">
                <button
                  type="button"
                  onClick={() => appendBlock({ id: makeBlockId(), k: "text", v: "" })}
                  className="notion-btn journal-touch-target text-[12px]"
                >
                  <Plus size={13} aria-hidden />
                  Paragraphe
                </button>
                <button
                  type="button"
                  onClick={() =>
                    appendBlock({ id: makeBlockId(), k: "quote", s: "guillemets", v: "", by: "" })
                  }
                  className="notion-btn journal-touch-target text-[12px]"
                >
                  <Quote size={13} aria-hidden />
                  Citation
                </button>
                <button
                  type="button"
                  onClick={() =>
                    appendBlock({
                      id: makeBlockId(),
                      k: "frame",
                      s: "ruban",
                      t: "Encadré",
                      v: "",
                    })
                  }
                  className="notion-btn journal-touch-target text-[12px]"
                >
                  Encadré
                </button>
                <button
                  type="button"
                  onClick={() =>
                    appendBlock({ id: makeBlockId(), k: "check", items: [["À faire", false]] })
                  }
                  className="notion-btn journal-touch-target text-[12px]"
                >
                  <CheckSquare size={13} aria-hidden />
                  Liste
                </button>
                <button
                  type="button"
                  onClick={() => appendBlock({ id: makeBlockId(), k: "habit", items: [] })}
                  className="notion-btn journal-touch-target text-[12px]"
                >
                  <Calendar size={13} aria-hidden />
                  Habitudes
                </button>
                <button
                  type="button"
                  onClick={() => appendBlock({ id: makeBlockId(), k: "sep" })}
                  className="notion-btn journal-touch-target text-[12px]"
                >
                  <Minus size={13} aria-hidden />
                  Séparateur
                </button>
                <div className="journal-decoration-tools" role="group" aria-label="Ajouter un autocollant">
                  <span className="journal-decoration-label">Autocollants</span>
                  <NoteIconPicker
                    initialTab="emoji"
                    open={decorationPickerOpen === "insert-emoji"}
                    onOpenChange={(open) => setDecorationPickerOpen(open ? "insert-emoji" : null)}
                    onChange={insertDecoration}
                    trigger={
                      <button
                        type="button"
                        onClick={() => setDecorationPickerOpen("insert-emoji")}
                        className="notion-btn journal-touch-target journal-decoration-button"
                      >
                        <Sparkles size={15} aria-hidden />
                        Emoji
                      </button>
                    }
                  />
                  <NoteIconPicker
                    initialTab="lucide"
                    open={decorationPickerOpen === "insert-icon"}
                    onOpenChange={(open) => setDecorationPickerOpen(open ? "insert-icon" : null)}
                    onChange={insertDecoration}
                    trigger={
                      <button
                        type="button"
                        onClick={() => setDecorationPickerOpen("insert-icon")}
                        className="notion-btn journal-touch-target journal-decoration-button"
                      >
                        <BookHeart size={15} aria-hidden />
                        Icône
                      </button>
                    }
                  />
                  <div className="journal-sticker-options" role="group" aria-label="Motifs illustrés à ajouter">
                    {JOURNAL_STICKERS.map((sticker) => (
                      <button
                        key={sticker.id}
                        type="button"
                        onClick={() => insertSticker(sticker.id)}
                        aria-label={`Ajouter ${sticker.label}`}
                        title={sticker.label}
                        className="journal-sticker-option"
                      >
                        <JournalSticker kind={sticker.id} aria-hidden="true" />
                        <span>{sticker.label}</span>
                      </button>
                    ))}
                  </div>
                  <span className="journal-decoration-hint">Émojis, icônes, photos et autocollants illustrés modifiables</span>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    appendBlock({ id: makeBlockId(), k: "sticky", v: "", c: 0 })
                  }
                  className="notion-btn journal-touch-target text-[12px]"
                >
                  <StickyNote size={13} aria-hidden />
                  Post-it
                </button>
                <button
                  type="button"
                  onClick={() =>
                    appendBlock({ id: makeBlockId(), k: "music", v: "", by: "" })
                  }
                  className="notion-btn journal-touch-target text-[12px]"
                >
                  <Music size={13} aria-hidden />
                  Musique
                </button>
                <button
                  type="button"
                  onClick={() =>
                    appendBlock({ id: makeBlockId(), k: "photo", src: "", v: "" })
                  }
                  className="notion-btn journal-touch-target text-[12px]"
                >
                  <ImageIcon size={13} aria-hidden />
                  Photo
                </button>
                <button
                  type="button"
                  onClick={() =>
                    appendBlock({
                      id: makeBlockId(),
                      k: "letter",
                      v: "",
                      d: "dans 1 an",
                      sealed: false,
                    })
                  }
                  className="notion-btn journal-touch-target text-[12px]"
                >
                  <Lock size={13} aria-hidden />
                  Lettre scellée
                </button>
                <select
                  aria-label="Insérer un modèle de page"
                  value=""
                  onChange={(e) => {
                    const val = e.target.value as "matin" | "soir" | "voyage" | "semaine" | "";
                    if (val) applyTemplate(val);
                  }}
                  className="field ml-auto h-8 px-2 text-[12px]"
                >
                  <option value="">Modèles de page…</option>
                  <option value="matin">Rituel du matin</option>
                  <option value="soir">Bilan du soir</option>
                  <option value="voyage">Carnet de voyage</option>
                  <option value="semaine">Bilan de la semaine</option>
                </select>
                </div>
              </details>
            </article>
          )}
        </div>
      </div>
    </Screen>
  );
}

export default function Journals() {
  const { id } = useParams();
  const journals = useJournalStore((s) => s.journals);
  if (!id) return <JournalsShelf />;
  const book = journals.find((j) => j.id === id);
  if (!book) return <JournalsShelf />;
  return <JournalBookView key={book.id} book={book} />;
}
