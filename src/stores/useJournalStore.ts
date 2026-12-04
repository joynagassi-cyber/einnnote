import { create } from "zustand";
import { persist } from "zustand/middleware";

export type JournalTintKey = "creme" | "rose" | "sauge" | "ciel" | "lavande" | "blanc";
export type JournalPaperKey = "uni" | "ligne" | "points" | "grille";
export type JournalFontKey = "serif" | "elegant" | "main" | "net";

export type JournalBlock =
  | { id: string; k: "text"; v: string }
  | { id: string; k: "quote"; s: "guillemets" | "centree" | "teintee"; v: string; by: string }
  | { id: string; k: "frame"; s: "filet" | "double" | "pointille" | "ruban" | "ombre"; t: string; v: string }
  | { id: string; k: "photo"; src: string; v: string }
  | { id: string; k: "sep" }
  | { id: string; k: "icon"; v: string }
  | { id: string; k: "check"; items: [string, boolean][] }
  | { id: string; k: "habit"; items: [string, number[]][] }
  | { id: string; k: "meta"; v: string; by: string }
  | { id: string; k: "music"; v: string; by: string }
  | { id: string; k: "sticky"; v: string; c: number }
  | { id: string; k: "rate"; v: string; n: number }
  | { id: string; k: "letter"; v: string; d: string; sealed?: boolean };

export interface JournalEntry {
  id: string;
  date: string;
  title: string;
  mood: number;
  fav: boolean;
  blocks: JournalBlock[];
}

export interface JournalBook {
  id: string;
  name: string;
  dom: number;
  icon: string;
  cover: number;
  tint: JournalTintKey;
  font: JournalFontKey;
  paper: JournalPaperKey;
  entries: JournalEntry[];
}

export interface JournalBinItem {
  journalId: string;
  entry: JournalEntry;
}

export const JOURNAL_TINTS: Record<JournalTintKey, { light: string; dark: string; label: string }> = {
  creme: { light: "#fbf3df", dark: "#17130a", label: "Crème" },
  rose: { light: "#fbe9ea", dark: "#180d0f", label: "Rose" },
  sauge: { light: "#e8f1e4", dark: "#0c140c", label: "Sauge" },
  ciel: { light: "#e6eff9", dark: "#0a1119", label: "Ciel" },
  lavande: { light: "#eee9f8", dark: "#120f19", label: "Lavande" },
  blanc: { light: "#fffefb", dark: "#000000", label: "Blanc" },
};

export const JOURNAL_COVERS = [
  "linear-gradient(145deg,#7a3b4e,#c98a8f)",
  "linear-gradient(145deg,#1f3a5f,#7fa7c9)",
  "linear-gradient(145deg,#3f5d45,#a9c39a)",
  "linear-gradient(145deg,#6b4b2a,#d8b27a)",
  "linear-gradient(145deg,#3b2f5c,#a995d1)",
  "linear-gradient(145deg,#26262a,#6d6a66)",
];

export const JOURNAL_FONTS: Record<JournalFontKey, { css: string; label: string; size: number }> = {
  serif: { css: "Literata, Georgia, serif", label: "Livre", size: 17 },
  elegant: { css: "'Cormorant Garamond', Georgia, serif", label: "Élégante", size: 20 },
  main: { css: "Caveat, cursive", label: "Manuscrite", size: 23 },
  net: { css: "Inter, ui-sans-serif, sans-serif", label: "Nette", size: 16 },
};

export const JOURNAL_PAPERS: Record<JournalPaperKey, string> = {
  uni: "Uni",
  ligne: "Ligné",
  points: "Pointillé",
  grille: "Quadrillé",
};

export const JOURNAL_DOMAINS: {
  name: string;
  icon: string;
  prompt: string;
  cover: number;
  tint: JournalTintKey;
}[] = [
  { name: "Intime", icon: "heart", prompt: "Qu’est-ce que vous n’avez dit à personne aujourd’hui ?", cover: 0, tint: "rose" },
  { name: "Gratitude", icon: "sprout", prompt: "Trois choses qui vous ont fait du bien.", cover: 2, tint: "sauge" },
  { name: "Voyages", icon: "map", prompt: "Quel détail voulez-vous ne jamais oublier ?", cover: 1, tint: "ciel" },
  { name: "Lectures", icon: "book-open", prompt: "Quelle phrase vous a arrêté ?", cover: 3, tint: "creme" },
  { name: "Rêves", icon: "moon", prompt: "Que reste-t-il de votre nuit ?", cover: 4, tint: "lavande" },
  { name: "Études", icon: "graduation-cap", prompt: "Qu’avez-vous enfin compris ?", cover: 1, tint: "blanc" },
  { name: "Santé", icon: "leaf", prompt: "Comment va votre corps aujourd’hui ?", cover: 2, tint: "sauge" },
  { name: "Projets", icon: "rocket", prompt: "Quel petit pas avez-vous fait ?", cover: 5, tint: "creme" },
];

export const JOURNAL_MOODS = [
  { icon: "sun", label: "Lumineux" },
  { icon: "smile", label: "Serein" },
  { icon: "cloud", label: "Voilé" },
  { icon: "cloud-rain", label: "Lourd" },
  { icon: "zap", label: "Plein d’élan" },
] as const;

let jUid = 1;
const uid = (prefix = "jb") => `${prefix}-${Date.now().toString(36)}-${(jUid++).toString(36)}`;

function createSeedJournals(): JournalBook[] {
  const mkBook = (dom: number, name: string, paper: JournalPaperKey = "uni", entries: JournalEntry[] = []): JournalBook => ({
    id: `j-${dom}-${name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`,
    name,
    dom,
    icon: JOURNAL_DOMAINS[dom].icon,
    cover: JOURNAL_DOMAINS[dom].cover,
    tint: JOURNAL_DOMAINS[dom].tint,
    font: "serif",
    paper,
    entries,
  });

  return [
    mkBook(0, "Mon jardin secret", "ligne", [
      {
        id: "je-1",
        date: "2026-12-04",
        title: "Un matin calme",
        mood: 1,
        fav: false,
        blocks: [
          { id: "jb-1", k: "text", v: "La lumière est entrée avant le réveil. J’ai pris le temps de ne rien faire pendant dix minutes." },
          { id: "jb-2", k: "quote", s: "guillemets", v: "Ce que je veux garder : la lenteur n’est pas du temps perdu.", by: "moi" },
          { id: "jb-3", k: "frame", s: "ruban", t: "Trois gratitudes", v: "Le café chaud\nUn message inattendu\nLa pluie du soir" },
        ],
      },
      {
        id: "je-2",
        date: "2025-12-04",
        title: "Il y a un an",
        mood: 1,
        fav: false,
        blocks: [
          { id: "jb-4", k: "text", v: "Je me demandais si j’arriverais à tenir ce carnet." },
        ],
      },
    ]),
    mkBook(2, "Carnet de voyages"),
    mkBook(1, "Petites joies"),
    mkBook(3, "Phrases à garder"),
  ];
}

interface JournalState {
  journals: JournalBook[];
  bin: JournalBinItem[];
  createJournal: (dom: number, customName?: string) => JournalBook;
  updateJournal: (journalId: string, patch: Partial<Omit<JournalBook, "id" | "entries">>) => void;
  addEntry: (journalId: string, date?: string) => JournalEntry;
  updateEntry: (journalId: string, entryId: string, patch: Partial<JournalEntry>) => void;
  trashEntry: (journalId: string, entryId: string) => void;
  restoreEntry: (binIndex: number) => JournalEntry | null;
}

export const useJournalStore = create<JournalState>()(
  persist(
    (set, get) => ({
      journals: createSeedJournals(),
      bin: [],
      createJournal: (dom, customName) => {
        const d = JOURNAL_DOMAINS[dom] ?? JOURNAL_DOMAINS[0];
        const book: JournalBook = {
          id: uid("journal"),
          name: customName?.trim() || `Journal ${d.name.toLowerCase()}`,
          dom,
          icon: d.icon,
          cover: d.cover,
          tint: d.tint,
          font: "serif",
          paper: "uni",
          entries: [],
        };
        set((state) => ({ journals: [...state.journals, book] }));
        return book;
      },
      updateJournal: (journalId, patch) => {
        set((state) => ({
          journals: state.journals.map((j) => (j.id === journalId ? { ...j, ...patch } : j)),
        }));
      },
      addEntry: (journalId, date = new Date().toISOString().slice(0, 10)) => {
        const entry: JournalEntry = {
          id: uid("entry"),
          date,
          title: "",
          mood: 1,
          fav: false,
          blocks: [{ id: uid("blk"), k: "text", v: "" }],
        };
        set((state) => ({
          journals: state.journals.map((j) =>
            j.id === journalId ? { ...j, entries: [entry, ...j.entries] } : j,
          ),
        }));
        return entry;
      },
      updateEntry: (journalId, entryId, patch) => {
        set((state) => ({
          journals: state.journals.map((j) => {
            if (j.id !== journalId) return j;
            const updated = j.entries.map((e) => (e.id === entryId ? { ...e, ...patch } : e));
            if (patch.date) {
              updated.sort((a, b) => b.date.localeCompare(a.date));
            }
            return { ...j, entries: updated };
          }),
        }));
      },
      trashEntry: (journalId, entryId) => {
        const book = get().journals.find((j) => j.id === journalId);
        const entry = book?.entries.find((e) => e.id === entryId);
        if (!entry) return;
        set((state) => ({
          journals: state.journals.map((j) =>
            j.id === journalId
              ? { ...j, entries: j.entries.filter((e) => e.id !== entryId) }
              : j,
          ),
          bin: [...state.bin, { journalId, entry }],
        }));
      },
      restoreEntry: (binIndex) => {
        const item = get().bin[binIndex];
        if (!item) return null;
        set((state) => ({
          bin: state.bin.filter((_, idx) => idx !== binIndex),
          journals: state.journals.map((j) =>
            j.id === item.journalId
              ? {
                  ...j,
                  entries: [...j.entries, item.entry].sort((a, b) =>
                    b.date.localeCompare(a.date),
                  ),
                }
              : j,
          ),
        }));
        return item.entry;
      },
    }),
    { name: "einnote.journals.v1" },
  ),
);
