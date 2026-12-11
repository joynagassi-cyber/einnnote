import { create } from "zustand";
import { persist } from "zustand/middleware";
import { nextTimestamp } from "@/lib/time";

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
  /** Optionnels pour lire les sauvegardes créées avant la synchronisation. */
  createdAt?: string;
  updatedAt?: string;
  /** Présent pendant le séjour dans la corbeille. */
  deletedAt?: string;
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
  createdAt?: string;
  updatedAt?: string;
  entries: JournalEntry[];
}

export interface JournalBinItem {
  journalId: string;
  entry: JournalEntry;
}

/** Forme aplatie utilisée par le cloud : chaque page se fusionne seule. */
export type CloudJournalBook = Omit<JournalBook, "entries">;
export type CloudJournalEntry = JournalEntry & { journalId: string };

interface JournalPayload {
  journals?: (CloudJournalBook & { entries?: JournalEntry[] })[];
  journalBin?: JournalBinItem[];
  journalEntries?: CloudJournalEntry[];
}

/**
 * Accepte la forme imbriquée des sauvegardes et la forme aplatie du cloud.
 * `null` signifie que le contenu ne contient aucune donnée de Journal : une
 * ancienne sauvegarde ne doit alors pas effacer les carnets présents.
 */
export function normalizeJournalPayload(payload: unknown): {
  journals: JournalBook[];
  bin: JournalBinItem[];
} | null {
  if (!payload || typeof payload !== "object") return null;
  const data = payload as JournalPayload;
  if (
    !Array.isArray(data.journals) &&
    !Array.isArray(data.journalBin) &&
    !Array.isArray(data.journalEntries)
  ) {
    return null;
  }

  const journals: JournalBook[] = (data.journals ?? []).map((book) => ({
    ...book,
    entries: Array.isArray(book.entries) ? [...book.entries] : [],
  }));
  const bin = [...(data.journalBin ?? [])];

  for (const cloudEntry of data.journalEntries ?? []) {
    const { journalId, ...entry } = cloudEntry;
    if (entry.deletedAt) {
      bin.push({ journalId, entry });
      continue;
    }
    let book = journals.find((candidate) => candidate.id === journalId);
    if (!book) {
      /* Une page active sans carnet reste une donnée de l’utilisateur. On la
         rend visible dans un carnet de récupération plutôt que de la perdre. */
      book = {
        id: journalId,
        name: "Journal restauré",
        dom: 0,
        icon: "book-open",
        cover: 0,
        tint: "blanc",
        font: "serif",
        paper: "uni",
        entries: [],
      };
      journals.push(book);
    }
    book.entries.push(entry);
  }

  for (const book of journals) {
    book.entries.sort((a, b) => b.date.localeCompare(a.date));
  }
  return { journals, bin };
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
        const now = new Date().toISOString();
        const book: JournalBook = {
          id: uid("journal"),
          name: customName?.trim() || `Journal ${d.name.toLowerCase()}`,
          dom,
          icon: d.icon,
          cover: d.cover,
          tint: d.tint,
          font: "serif",
          paper: "uni",
          createdAt: now,
          updatedAt: now,
          entries: [],
        };
        set((state) => ({ journals: [...state.journals, book] }));
        return book;
      },
      updateJournal: (journalId, patch) => {
        set((state) => ({
          journals: state.journals.map((journal) =>
            journal.id === journalId
              ? {
                  ...journal,
                  ...patch,
                  updatedAt: nextTimestamp(journal.updatedAt, journal.createdAt),
                }
              : journal,
          ),
        }));
      },
      addEntry: (journalId, date = new Date().toISOString().slice(0, 10)) => {
        const now = new Date().toISOString();
        const entry: JournalEntry = {
          id: uid("entry"),
          date,
          title: "",
          mood: 1,
          fav: false,
          blocks: [{ id: uid("blk"), k: "text", v: "" }],
          createdAt: now,
          updatedAt: now,
        };
        set((state) => ({
          journals: state.journals.map((journal) =>
            journal.id === journalId
              ? {
                  ...journal,
                  updatedAt: nextTimestamp(journal.updatedAt, journal.createdAt),
                  entries: [entry, ...journal.entries],
                }
              : journal,
          ),
        }));
        return entry;
      },
      updateEntry: (journalId, entryId, patch) => {
        set((state) => ({
          journals: state.journals.map((journal) => {
            if (journal.id !== journalId) return journal;
            if (!journal.entries.some((entry) => entry.id === entryId)) return journal;
            const updated = journal.entries.map((entry) =>
              entry.id === entryId
                ? {
                    ...entry,
                    ...patch,
                    updatedAt: nextTimestamp(entry.updatedAt, entry.createdAt),
                  }
                : entry,
            );
            if (patch.date) {
              updated.sort((a, b) => b.date.localeCompare(a.date));
            }
            return {
              ...journal,
              updatedAt: nextTimestamp(journal.updatedAt, journal.createdAt),
              entries: updated,
            };
          }),
        }));
      },
      trashEntry: (journalId, entryId) => {
        const book = get().journals.find((journal) => journal.id === journalId);
        const entry = book?.entries.find((candidate) => candidate.id === entryId);
        if (!entry) return;
        const deletedAt = nextTimestamp(entry.updatedAt, entry.createdAt);
        const trashed = { ...entry, deletedAt, updatedAt: deletedAt };
        set((state) => ({
          journals: state.journals.map((journal) =>
            journal.id === journalId
              ? {
                  ...journal,
                  updatedAt: nextTimestamp(journal.updatedAt, journal.createdAt),
                  entries: journal.entries.filter((candidate) => candidate.id !== entryId),
                }
              : journal,
          ),
          bin: [...state.bin, { journalId, entry: trashed }],
        }));
      },
      restoreEntry: (binIndex) => {
        const item = get().bin[binIndex];
        if (!item) return null;
        const restored = {
          ...item.entry,
          deletedAt: undefined,
          updatedAt: nextTimestamp(item.entry.updatedAt, item.entry.deletedAt),
        };
        set((state) => ({
          bin: state.bin.filter((_, index) => index !== binIndex),
          journals: state.journals.map((journal) =>
            journal.id === item.journalId
              ? {
                  ...journal,
                  updatedAt: nextTimestamp(journal.updatedAt, journal.createdAt),
                  entries: [...journal.entries, restored].sort((a, b) =>
                    b.date.localeCompare(a.date),
                  ),
                }
              : journal,
          ),
        }));
        return restored;
      },
    }),
    { name: "einnote.journals.v1" },
  ),
);
