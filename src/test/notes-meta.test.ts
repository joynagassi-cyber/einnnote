import { describe, expect, it } from "vitest";
import { migrateContentData, useContentStore } from "@/stores/useContentStore";
import { validateCoverUrl } from "@/lib/imageStore";

describe("Note icon & cover + migration", () => {
  it("crée, met à jour et retire icon et cover sur une note", () => {
    const store = useContentStore.getState();
    const note = store.createNote("outline", {
      title: "Test icône et couverture",
      icon: { kind: "emoji", value: "🌿" },
      cover: { kind: "wall", value: "foret-brume", y: 40 },
    });

    const created = useContentStore.getState().notes.find((n) => n.id === note.id);
    expect(created?.icon).toEqual({ kind: "emoji", value: "🌿" });
    expect(created?.cover).toEqual({ kind: "wall", value: "foret-brume", y: 40 });

    store.updateNote(note.id, {
      icon: { kind: "phosphor", value: "brain" },
      cover: { kind: "color", value: "accent-soft" },
    });
    const updated = useContentStore.getState().notes.find((n) => n.id === note.id);
    expect(updated?.icon).toEqual({ kind: "phosphor", value: "brain" });
    expect(updated?.cover).toEqual({ kind: "color", value: "accent-soft" });

    store.updateNote(note.id, { icon: undefined, cover: undefined });
    const cleared = useContentStore.getState().notes.find((n) => n.id === note.id);
    expect(cleared?.icon).toBeUndefined();
    expect(cleared?.cover).toBeUndefined();
  });

  it("migre une sauvegarde ancienne sans icon ni cover sans erreur", () => {
    const legacy = {
      notes: [
        {
          id: "n-legacy-1",
          method: "cornell",
          title: "Ancienne note",
          collection: "Histoire",
          blocks: [{ id: "b-1", html: "Contenu", kind: "p", bullet: false, indent: 0 }],
          status: "draft",
          createdAt: "2025-01-10T10:00:00.000Z",
          updatedAt: "2025-01-10T10:00:00.000Z",
        },
      ],
      vaults: [],
    };
    const migrated = migrateContentData(legacy, 1) as unknown as {
      notes: { id: string; projectId?: string; icon?: unknown; cover?: unknown }[];
    };
    expect(migrated.notes[0].id).toBe("n-legacy-1");
    expect(migrated.notes[0].projectId).toBeTruthy();
    expect(migrated.notes[0].icon).toBeUndefined();
    expect(migrated.notes[0].cover).toBeUndefined();
  });

  it("préserve icon et cover en aller-retour export / replaceAll", () => {
    const store = useContentStore.getState();
    const note = store.createNote("cornell", {
      title: "Note complète",
      icon: { kind: "phosphor", value: "sparkle" },
      cover: { kind: "url", value: "https://example.com/banner.webp", y: 65 },
    });
    const exported = useContentStore.getState().exportPayload();
    useContentStore.getState().replaceAll(exported);
    const restored = useContentStore.getState().notes.find((n) => n.id === note.id);
    expect(restored?.icon).toEqual({ kind: "phosphor", value: "sparkle" });
    expect(restored?.cover).toEqual({
      kind: "url",
      value: "https://example.com/banner.webp",
      y: 65,
    });
  });

  it("valide uniquement les liens https:// pour les couvertures externes", () => {
    expect(validateCoverUrl("https://images.example.org/cover.jpg").ok).toBe(true);
    expect(validateCoverUrl("http://images.example.org/cover.jpg").ok).toBe(false);
    expect(validateCoverUrl("javascript:alert(1)").ok).toBe(false);
    expect(validateCoverUrl("").ok).toBe(false);
  });
});
