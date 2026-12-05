import { describe, expect, it } from "vitest";
import { createDemoContent } from "@/data/demo";
import { useJournalStore } from "@/stores/useJournalStore";

describe("jeu de données de démonstration", () => {
  it("fournit au moins 8 éléments pour chaque page et fonctionnalité", () => {
    const demo = createDemoContent();

    expect(demo.projects.length).toBeGreaterThanOrEqual(8);
    expect(demo.notes.filter((n) => !n.deletedAt).length).toBeGreaterThanOrEqual(8);
    expect(demo.notes.filter((n) => Boolean(n.deletedAt)).length).toBeGreaterThanOrEqual(8);
    expect(demo.questions.length).toBeGreaterThanOrEqual(8);
    expect(demo.links.length).toBeGreaterThanOrEqual(8);
    expect(demo.cards.length).toBeGreaterThanOrEqual(8);
    expect(demo.cards.filter((c) => new Date(c.due).getTime() <= Date.now()).length).toBeGreaterThanOrEqual(8);
    expect(demo.logs.length).toBeGreaterThanOrEqual(8);
    expect(demo.vaults.length).toBeGreaterThanOrEqual(8);
    expect(demo.zettel.length).toBeGreaterThanOrEqual(8);
    expect(demo.mindmaps.length).toBeGreaterThanOrEqual(8);
    for (const mm of demo.mindmaps) {
      expect(mm.nodes.length).toBeGreaterThanOrEqual(8);
    }
    expect(demo.tags.length).toBeGreaterThanOrEqual(8);
    expect(demo.progress.length).toBeGreaterThanOrEqual(8);

    const whiteboards = demo.notes.filter((n) => !n.deletedAt && n.method === "whiteboard");
    expect(whiteboards.length).toBeGreaterThanOrEqual(2);
    for (const wb of whiteboards) {
      expect(wb.whiteboard?.length ?? 0).toBeGreaterThanOrEqual(8);
    }
  });

  it("fournit 8 carnets de journal et au moins 8 entrées initiales", () => {
    const journals = useJournalStore.getState().journals;
    expect(journals.length).toBeGreaterThanOrEqual(8);
    const totalEntries = journals.reduce((sum, j) => sum + j.entries.length, 0);
    expect(totalEntries).toBeGreaterThanOrEqual(8);
  });
});
