import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useContentStore } from "@/stores/useContentStore";
import {
  normalizeJournalPayload,
  useJournalStore,
  type CloudJournalBook,
  type JournalBook,
  type JournalEntry,
} from "@/stores/useJournalStore";

const entry = (id: string, patch: Partial<JournalEntry> = {}): JournalEntry => ({
  id,
  date: "2026-05-01",
  title: `Page ${id}`,
  mood: 1,
  fav: false,
  blocks: [{ id: `block-${id}`, k: "text", v: `Texte ${id}` }],
  createdAt: "2026-05-01T09:00:00.000Z",
  updatedAt: "2026-05-01T09:00:00.000Z",
  ...patch,
});

const book = (patch: Partial<JournalBook> = {}): JournalBook => ({
  id: "journal-1",
  name: "Carnet",
  dom: 0,
  icon: "heart",
  cover: 0,
  tint: "rose",
  font: "serif",
  paper: "uni",
  createdAt: "2026-05-01T09:00:00.000Z",
  updatedAt: "2026-05-01T09:00:00.000Z",
  entries: [entry("entry-1")],
  ...patch,
});

const cloudBook = (journal: JournalBook): CloudJournalBook => {
  const value: Partial<JournalBook> = { ...journal };
  delete value.entries;
  return value as CloudJournalBook;
};

describe("sauvegarde des journaux", () => {
  beforeEach(() => {
    useContentStore.getState().replaceAll({ notes: [] });
    useJournalStore.setState({ journals: [], bin: [] });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("préserve carnets, pages et corbeille dans un aller-retour export / restauration", () => {
    const trashed = entry("entry-bin", {
      deletedAt: "2026-05-02T09:00:00.000Z",
      updatedAt: "2026-05-02T09:00:00.000Z",
    });
    useJournalStore.setState({
      journals: [book()],
      bin: [{ journalId: "journal-1", entry: trashed }],
    });

    const exported = useContentStore.getState().exportPayload() as {
      version: number;
      journals: JournalBook[];
      journalBin: { journalId: string; entry: JournalEntry }[];
    };
    expect(exported.version).toBe(4);
    expect(exported.journals[0].entries[0].id).toBe("entry-1");
    expect(exported.journalBin[0].entry.id).toBe("entry-bin");

    useJournalStore.setState({ journals: [], bin: [] });
    const report = useContentStore.getState().replaceAll(exported);
    const restored = useJournalStore.getState();

    expect(report.journals).toBe(1);
    expect(restored.journals[0].entries.map((item) => item.id)).toEqual(["entry-1"]);
    expect(restored.bin).toEqual([{ journalId: "journal-1", entry: trashed }]);
  });

  it("conserve les journaux actuels lorsqu’une ancienne sauvegarde n’en contient pas", () => {
    const current = book();
    useJournalStore.setState({ journals: [current], bin: [] });

    const report = useContentStore.getState().replaceAll({ notes: [], version: 3 });

    expect(report.journals).toBe(0);
    expect(useJournalStore.getState().journals).toEqual([current]);
  });

  it("reconstruit la forme locale depuis les carnets et pages aplaties du cloud", () => {
    const journal = book({ entries: [] });
    const normalized = normalizeJournalPayload({
      journals: [cloudBook(journal)],
      journalEntries: [
        { ...entry("entry-active"), journalId: journal.id },
        {
          ...entry("entry-deleted", {
            deletedAt: "2026-05-03T09:00:00.000Z",
            updatedAt: "2026-05-03T09:00:00.000Z",
          }),
          journalId: journal.id,
        },
      ],
    });

    expect(normalized?.journals[0].entries.map((item) => item.id)).toEqual([
      "entry-active",
    ]);
    expect(normalized?.journals[0].entries[0]).not.toHaveProperty("journalId");
    expect(normalized?.bin[0].entry.id).toBe("entry-deleted");
  });

  it("horodate modification, corbeille et restauration dans un ordre strict", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-05-01T09:00:00.000Z"));
    useJournalStore.setState({ journals: [book()], bin: [] });

    useJournalStore.getState().updateEntry("journal-1", "entry-1", { title: "Modifiée" });
    const modified = useJournalStore.getState().journals[0].entries[0];
    expect(Date.parse(modified.updatedAt!)).toBeGreaterThan(
      Date.parse("2026-05-01T09:00:00.000Z"),
    );

    useJournalStore.getState().trashEntry("journal-1", "entry-1");
    const trashed = useJournalStore.getState().bin[0].entry;
    expect(Date.parse(trashed.deletedAt!)).toBeGreaterThan(Date.parse(modified.updatedAt!));

    useJournalStore.getState().restoreEntry(0);
    const restored = useJournalStore.getState().journals[0].entries[0];
    expect(restored.deletedAt).toBeUndefined();
    expect(Date.parse(restored.updatedAt!)).toBeGreaterThan(Date.parse(trashed.updatedAt!));
  });
});
