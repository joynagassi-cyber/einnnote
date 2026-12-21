import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { NoteTemplateGallery } from "@/components/TemplateGallery";
import { noteTemplatesFor } from "@/lib/templates/notes";
import { DEFAULT_SETTINGS, migrateSettings } from "@/stores/useAppStore";

describe("Typographie Outline et Cornell", () => {
  it("choisit une police Inter à 14 px comme défaut, sans perdre l’échelle réglable", () => {
    expect(DEFAULT_SETTINGS.font).toBe("inter");
    expect(DEFAULT_SETTINGS.fontSize).toBe(14);
  });

  it("migre uniquement l’ancien couple par défaut et préserve les réglages choisis", () => {
    expect(migrateSettings({ settings: { font: "literata", fontSize: 17 } }).settings)
      .toMatchObject({ font: "inter", fontSize: 14 });
    expect(migrateSettings({ settings: { font: "literata", fontSize: 19 } }).settings)
      .toMatchObject({ font: "literata", fontSize: 19 });
    expect(migrateSettings({ settings: { font: "inter", fontSize: 17 } }).settings)
      .toMatchObject({ font: "inter", fontSize: 17 });
  });

  it("montre une hiérarchie de titres et de blocs dans l’aperçu de chaque modèle", () => {
    for (const method of ["outline", "cornell"] as const) {
      const templates = noteTemplatesFor(method);
      const { unmount } = render(
        <NoteTemplateGallery templates={templates} onPick={() => {}} />,
      );
      const cards = screen.getAllByRole("button");
      expect(cards).toHaveLength(6);
      for (const card of cards) {
        const preview = card.querySelector(".note-template-preview");
        expect(preview).toBeTruthy();
        expect(preview?.querySelector('[data-level="1"]')).toBeTruthy();
        expect(preview?.querySelector(".note-template-preview__line")).toBeTruthy();
      }
      expect(within(cards[0]).getByText(templates[0].name)).toBeTruthy();
      unmount();
    }
  });
});
