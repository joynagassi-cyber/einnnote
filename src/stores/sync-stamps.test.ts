import { describe, expect, it, vi } from "vitest";
import { stampOf } from "@/lib/cloud/merge";
import { useContentStore } from "@/stores/useContentStore";

const INITIAL = "2026-06-01T00:00:00.000Z";

describe("estampilles des mutations synchronisables", () => {
  it("avance strictement même quand toutes les actions ont lieu dans la même milliseconde", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(INITIAL));
    try {
      useContentStore.setState({
        projects: [{ id: "p1", name: "Projet", createdAt: INITIAL }],
        notes: [
          {
            id: "n1",
            projectId: "p1",
            method: "cornell",
            title: "Note",
            collection: "Test",
            blocks: [{ id: "b1", html: "", kind: "p", bullet: false, indent: 0 }],
            status: "draft",
            createdAt: INITIAL,
            updatedAt: INITIAL,
          },
        ],
        questions: [
          { id: "q1", noteId: "n1", text: "Question", createdAt: INITIAL },
        ],
        vaults: [{ id: "v1", name: "Vault", createdAt: INITIAL }],
        progress: [{ lessonId: "lesson-1", step: 0 }],
        links: [],
        cards: [],
        logs: [],
        zettel: [],
        mindmaps: [],
        tags: [],
      });
      const store = useContentStore.getState();

      store.renameProject("p1", "Renommé");
      store.renameVault("v1", { name: "Renommé" });
      store.updateQuestion("q1", "Question modifiée");
      store.setBlockMarked("n1", "b1", true);
      const markedAt = useContentStore.getState().notes[0].updatedAt;
      store.trashNote("n1");
      const trashed = useContentStore.getState().notes[0];
      store.restoreNote("n1");
      const restored = useContentStore.getState().notes[0];
      store.setLessonStep("lesson-1", 1);

      const state = useContentStore.getState();
      expect(Date.parse(state.projects[0].updatedAt!)).toBeGreaterThan(Date.parse(INITIAL));
      expect(Date.parse(state.vaults[0].updatedAt!)).toBeGreaterThan(Date.parse(INITIAL));
      expect(Date.parse(state.questions[0].updatedAt!)).toBeGreaterThan(Date.parse(INITIAL));
      expect(Date.parse(markedAt)).toBeGreaterThan(Date.parse(INITIAL));
      expect(Date.parse(trashed.updatedAt)).toBeGreaterThan(Date.parse(markedAt));
      expect(trashed.deletedAt).toBe(trashed.updatedAt);
      expect(Date.parse(restored.updatedAt)).toBeGreaterThan(Date.parse(trashed.updatedAt));
      expect(restored.deletedAt).toBeUndefined();
      expect(stampOf("progress", state.progress[0])).toBeGreaterThan(0);
    } finally {
      vi.useRealTimers();
    }
  });
});
