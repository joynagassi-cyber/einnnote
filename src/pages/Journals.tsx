import { useMemo, useState } from "react";
import { useParams } from "react-router-dom";
import {
  BookHeart,
  Calendar,
  CheckSquare,
  Download,
  Heart,
  Hexagon,
  Image as ImageIcon,
  Lock,
  Music,
  Plus,
  Quote,
  RotateCcw,
  Search,
  Sparkles,
  Square,
  Star,
  StickyNote,
  Trash2,
} from "lucide-react";
import { Screen } from "@/components/Layout";
import { TopBar } from "@/components/TopBar";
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
  type JournalEntry,
  type JournalFontKey,
  type JournalPaperKey,
  type JournalTintKey,
} from "@/stores/useJournalStore";
import { useToast } from "@/stores/useToast";
import { cn } from "@/lib/utils";
import { submitsOnEnter } from "@/lib/keyboard";
import { useViewNavigate } from "@/lib/useViewNavigate";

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

function entrySnippet(entry: JournalEntry): string {
  for (const b of entry.blocks) {
    if ("v" in b && b.v?.trim()) return b.v.trim();
    if (b.k === "ornament" && b.label.trim()) return b.label.trim();
  }
  return "Page blanche…";
}

const JOURNAL_TONE_LABELS = {
  gold: "dorée",
  rose: "rose",
  violet: "violette",
  sky: "bleue",
  mint: "verte",
} as const;

const JOURNAL_DECORATIONS = [
  { shape: "sparkles", label: "Paillettes", icon: Sparkles, tone: "gold" },
  { shape: "star", label: "Étoile", icon: Star, tone: "gold" },
  { shape: "heart", label: "Cœur", icon: Heart, tone: "rose" },
  { shape: "hexagon", label: "Hexagone", icon: Hexagon, tone: "violet" },
] as const;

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
      if (b.k === "ornament") {
        const symbols = { sparkles: "✧", star: "★", heart: "♥", hexagon: "⬡" };
        lines.push("", `${symbols[b.shape]} ${b.label || JOURNAL_DECORATIONS.find((item) => item.shape === b.shape)?.label || "Décor"}`);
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
          <button
            type="button"
            onClick={() => setCreating((v) => !v)}
            className="notion-btn-primary"
          >
            <Plus size={14} aria-hidden />
            Nouveau journal
          </button>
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

        {creating && (
          <section
            aria-label="Créer un nouveau journal"
            className="mb-6 rounded-card border border-line bg-surface p-4"
          >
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
            <div className="flex flex-wrap items-center gap-2">
              <input
                value={customTitle}
                onChange={(e) => setCustomTitle(e.target.value)}
                onKeyDown={(e) => {
                  if (submitsOnEnter(e)) handleCreate();
                }}
                placeholder={`Nom du carnet (ex. Journal ${JOURNAL_DOMAINS[newDom].name.toLowerCase()})`}
                aria-label="Nom du nouveau journal"
                className="field h-9 min-w-[220px] flex-1 px-3 text-[13.5px]"
              />
              <button type="button" onClick={handleCreate} className="notion-btn-primary">
                Créer le carnet
              </button>
              <button
                type="button"
                onClick={() => setCreating(false)}
                className="notion-btn"
              >
                Annuler
              </button>
            </div>
          </section>
        )}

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
                    <span className="rounded-full bg-black/20 px-2 py-0.5 text-[11px] font-medium">
                      {book.entries.length} {book.entries.length > 1 ? "pages" : "page"}
                    </span>
                  </div>
                  <div className="pl-2">
                    <div className="font-note text-[19px] font-semibold leading-snug">
                      {book.name}
                    </div>
                    <div className="mt-1 text-[11.5px] opacity-85">{dom.name}</div>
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
  const [query, setQuery] = useState("");
  const [favOnly, setFavOnly] = useState(false);
  const [showBin, setShowBin] = useState(false);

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
      return (
        e.title.toLowerCase().includes(q) ||
        e.date.includes(q) ||
        entrySnippet(e).toLowerCase().includes(q)
      );
    });
  }, [book.entries, favOnly, query]);

  const memoryMatches = useMemo(() => {
    const mmdd = new Date().toISOString().slice(5, 10);
    const yyyy = new Date().toISOString().slice(0, 4);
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

      <div className="journal-layout mx-auto flex w-full max-w-[1240px] flex-1 flex-col gap-5 px-4 py-5 lg:flex-row lg:gap-6 lg:px-8 lg:py-6">
        {/* Rail des pages : vertical sur bureau, horizontal et défilant sur mobile. */}
        <aside className="journal-rail w-full shrink-0 lg:w-[270px]" aria-label="Pages du journal">
          <div className="journal-rail-heading">
            <div className="journal-rail-book-icon" aria-hidden="true"><BookIcon size={18} /></div>
            <div className="min-w-0 flex-1">
              <h2 className="truncate text-[13px] font-semibold text-ink">Pages</h2>
              <p className="text-[11.5px] text-muted">{book.entries.length} {book.entries.length === 1 ? "page" : "pages"} dans {book.name}</p>
            </div>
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
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Rechercher…"
                aria-label="Rechercher dans ce journal"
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
              <p className="py-4 text-[13px] text-muted">
                Aucune page pour le moment. Cliquez sur « Nouvelle page » pour commencer.
              </p>
            ) : (
              filteredEntries.map((entry) => {
                const active = activeEntry?.id === entry.id;
                const moodMeta = JOURNAL_MOODS[entry.mood] ?? JOURNAL_MOODS[1];
                const MoodIcon = getEinnoteIcon(moodMeta.icon).component;
                return (
                  <button
                    key={entry.id}
                    type="button"
                    onClick={() => setSelectedEntryId(entry.id)}
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      "journal-page-link flex flex-col gap-0.5 rounded-rect border px-3 py-2 text-left transition-colors",
                      active
                        ? "border-accent bg-surface"
                        : "border-transparent hover:bg-surface-2",
                    )}
                  >
                    <div className="flex items-center justify-between gap-2 text-[11.5px] text-muted">
                      <span className="flex items-center gap-1">
                        <MoodIcon size={12} aria-hidden />
                        {entry.date}
                      </span>
                      {entry.fav && <Star size={12} className="text-accent" aria-hidden />}
                    </div>
                    <div className="truncate text-[13.5px] font-medium text-ink">
                      {entry.title || "Page sans titre"}
                    </div>
                    <div className="truncate text-[12px] text-muted">
                      {entrySnippet(entry)}
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </aside>

        {/* Feuille de journal personnalisable */}
        <div className="min-w-0 flex-1">
          {/* Barre de personnalisation du papier */}
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-card border border-line bg-surface px-3 py-2 text-[12px]">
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
                <div className="flex items-center gap-2">
                  <Calendar size={13} aria-hidden />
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

              <input
                value={activeEntry.title}
                onChange={(e) =>
                  updateEntry(book.id, activeEntry.id, { title: e.target.value })
                }
                placeholder="Titre de la page…"
                aria-label="Titre de la page de journal"
                className="mb-2 w-full bg-transparent text-[28px] font-bold leading-tight text-ink outline-none placeholder:text-muted"
              />
              <p className="mb-5 font-sans text-[12.5px] italic text-muted">{dom.prompt}</p>

              {/* Blocs du journal */}
              <div className="flex flex-col gap-4">
                {activeEntry.blocks.map((block) => {
                  const decoration = block.k === "ornament"
                    ? JOURNAL_DECORATIONS.find((item) => item.shape === block.shape)
                    : undefined;
                  const DecorationIcon = decoration?.icon;
                  return (
                  <div key={block.id} className="group/blk relative">
                    <button
                      type="button"
                      onClick={() => removeBlock(block.id)}
                      aria-label="Supprimer ce bloc"
                      className="absolute -right-2 -top-2 hidden h-6 w-6 items-center justify-center rounded-full border border-line bg-bg font-sans text-[11px] text-muted hover:text-danger group-hover/blk:flex"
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
                              aria-label={checked ? "Décocher" : "Cocher"}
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

                    {block.k === "sticky" && (
                      <div className="rounded-rect border border-amber-400/40 bg-amber-100/50 p-3 dark:bg-amber-950/30">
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

                    {block.k === "ornament" && DecorationIcon && (
                      <div className="journal-ornament" data-tone={block.tone}>
                        <DecorationIcon
                          size={24}
                          strokeWidth={1.8}
                          fill={block.shape === "heart" || block.shape === "star" ? "currentColor" : "none"}
                          aria-hidden
                          className="journal-ornament-icon"
                        />
                        <input
                          value={block.label}
                          onChange={(e) => patchBlock(block.id, (b) => b.k === "ornament" ? { ...b, label: e.target.value } : b)}
                          placeholder={`${decoration.label} à votre goût…`}
                          aria-label="Légende de la décoration"
                          className="journal-ornament-caption"
                        />
                        <label className="sr-only" htmlFor={`journal-shape-${block.id}`}>Forme décorative</label>
                        <select
                          id={`journal-shape-${block.id}`}
                          aria-label="Forme décorative"
                          value={block.shape}
                          onChange={(e) => patchBlock(block.id, (b) => b.k === "ornament" ? { ...b, shape: e.target.value as typeof block.shape } : b)}
                          className="field h-7 px-2 text-[11px]"
                        >
                          {JOURNAL_DECORATIONS.map((item) => <option key={item.shape} value={item.shape}>{item.label}</option>)}
                        </select>
                        <div className="journal-ornament-tones" role="group" aria-label="Couleur de la décoration">
                          {(["gold", "rose", "violet", "sky", "mint"] as const).map((tone) => (
                            <button
                              key={tone}
                              type="button"
                              data-tone={tone}
                              aria-label={`Couleur ${JOURNAL_TONE_LABELS[tone]}`}
                              aria-pressed={block.tone === tone}
                              onClick={() => patchBlock(block.id, (b) => b.k === "ornament" ? { ...b, tone } : b)}
                            />
                          ))}
                        </div>
                      </div>
                    )}

                    {block.k === "sep" && <hr className="my-2 border-line" />}
                  </div>
                  );
                })}
              </div>

              {/* Barre d’ajout de blocs & modèles */}
              <div className="mt-6 flex flex-wrap items-center gap-1.5 border-t border-line pt-4 font-sans">
                <button
                  type="button"
                  onClick={() => appendBlock({ id: makeBlockId(), k: "text", v: "" })}
                  className="notion-btn text-[12px]"
                >
                  <Plus size={13} aria-hidden />
                  Paragraphe
                </button>
                <button
                  type="button"
                  onClick={() =>
                    appendBlock({ id: makeBlockId(), k: "quote", s: "guillemets", v: "", by: "" })
                  }
                  className="notion-btn text-[12px]"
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
                  className="notion-btn text-[12px]"
                >
                  Encadré
                </button>
                <button
                  type="button"
                  onClick={() =>
                    appendBlock({ id: makeBlockId(), k: "check", items: [["À faire", false]] })
                  }
                  className="notion-btn text-[12px]"
                >
                  <CheckSquare size={13} aria-hidden />
                  Liste
                </button>
                <button
                  type="button"
                  onClick={() =>
                    appendBlock({ id: makeBlockId(), k: "sticky", v: "", c: 0 })
                  }
                  className="notion-btn text-[12px]"
                >
                  <StickyNote size={13} aria-hidden />
                  Post-it
                </button>
                <button
                  type="button"
                  onClick={() =>
                    appendBlock({ id: makeBlockId(), k: "music", v: "", by: "" })
                  }
                  className="notion-btn text-[12px]"
                >
                  <Music size={13} aria-hidden />
                  Musique
                </button>
                <button
                  type="button"
                  onClick={() =>
                    appendBlock({ id: makeBlockId(), k: "photo", src: "", v: "" })
                  }
                  className="notion-btn text-[12px]"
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
                  className="notion-btn text-[12px]"
                >
                  <Lock size={13} aria-hidden />
                  Lettre scellée
                </button>
                <div className="journal-decoration-tools" role="group" aria-label="Ajouter une décoration">
                  <span className="journal-decoration-label">Décorer</span>
                  {JOURNAL_DECORATIONS.map((item) => {
                    const Decoration = item.icon;
                    return (
                      <button
                        key={item.shape}
                        type="button"
                        onClick={() => appendBlock({
                          id: makeBlockId(),
                          k: "ornament",
                          shape: item.shape,
                          tone: item.tone,
                          label: "",
                        })}
                        className="notion-btn journal-decoration-button text-[12px]"
                      >
                        <Decoration size={13} aria-hidden />
                        {item.label}
                      </button>
                    );
                  })}
                </div>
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
