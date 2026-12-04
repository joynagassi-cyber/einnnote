import { beforeEach, describe, expect, it } from "vitest";
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import App from "@/App";
import { demoContent } from "@/test/fixtures";
import { DEFAULT_SETTINGS, useAppStore } from "@/stores/useAppStore";
import { useContentStore } from "@/stores/useContentStore";
import { useDisplayStore } from "@/stores/useDisplayStore";
import { useNavStore } from "@/stores/useNavStore";

function open(path: string) {
  window.history.pushState({}, "", path);
  return render(<App />);
}

function withDesktop<T>(run: () => Promise<T> | T): Promise<T> {
  const original = window.matchMedia;
  window.matchMedia = ((query: string) => ({
    matches:
      query.includes("min-width: 1280px") ||
      query.includes("min-width: 1180px") ||
      query.includes("min-width: 1024px") ||
      query.includes("min-width: 768px") ||
      query.includes("color-scheme"),
    media: query,
    onchange: null,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
    addListener: () => undefined,
    removeListener: () => undefined,
    dispatchEvent: () => false,
  })) as unknown as typeof window.matchMedia;
  return Promise.resolve(run()).finally(() => {
    window.matchMedia = original;
  });
}

beforeEach(() => {
  cleanup();
  localStorage.clear();
  useAppStore.setState({ settings: DEFAULT_SETTINGS });
  useDisplayStore.getState().resetAll();
  useNavStore.getState().resetAll();
  useContentStore.setState({ ...demoContent });
});

describe("Einnote v2 — Barre latérale à arbre & Sombre OLED", () => {
  it("bascule vers Sombre OLED (#000000 / #0D0D0E) depuis le pied de barre", async () => {
    await withDesktop(async () => {
      const user = userEvent.setup();
      open("/");
      const rail = await screen.findByRole("complementary", { name: "Barre latérale" });
      const themeBtn = within(rail).getByRole("button", {
        name: /Passer au thème sombre OLED/,
      });
      await user.click(themeBtn);

      await waitFor(() => {
        expect(document.documentElement.dataset.theme).toBe("dark");
        expect(document.documentElement.dataset.palette).toBe("noir-oled");
        expect(document.documentElement.style.getPropertyValue("--bg")).toBe("#000000");
        expect(document.documentElement.style.getPropertyValue("--surface")).toBe("#0D0D0E");
      });
    });
  });

  it("navigue dans l’arbre Espaces au clavier (role='tree')", async () => {
    await withDesktop(async () => {
      const user = userEvent.setup();
      open("/");
      const tree = await screen.findByRole("tree", {
        name: "Arborescence des espaces et notes",
      });
      const firstNode = tree.querySelector<HTMLElement>('[tabindex="0"]')!;
      expect(firstNode).toBeTruthy();
      firstNode.focus();

      await user.keyboard("{ArrowRight}");
      await user.keyboard("{ArrowDown}");
      const focused = document.activeElement as HTMLElement | null;
      expect(focused?.dataset.treeKey).toBeTruthy();
    });
  });
});

describe("Einnote v2 — En-tête de note, icône, couverture & Synthèse Cornell", () => {
  it("choisit une icône Phosphor et un fond Einnote local sans réseau externe", async () => {
    await withDesktop(async () => {
      const user = userEvent.setup();
      open("/note/n-plan");

      await user.click(await screen.findByRole("button", { name: "Ajouter une icône" }));
      await user.click(await screen.findByRole("tab", { name: "Icônes" }));
      await user.click(await screen.findByRole("button", { name: /Concept/ }));

      await waitFor(() => {
        const note = useContentStore.getState().notes.find((n) => n.id === "n-plan");
        expect(note?.icon).toEqual({ kind: "phosphor", value: "brain" });
      });

      await user.click(await screen.findByRole("button", { name: "Ajouter une couverture" }));
      await user.click(await screen.findByRole("tab", { name: "Fonds" }));
      await user.click(await screen.findByRole("button", { name: "Fond Forêt de brume" }));

      await waitFor(() => {
        const note = useContentStore.getState().notes.find((n) => n.id === "n-plan");
        expect(note?.cover?.kind).toBe("wall");
        expect(note?.cover?.value).toBe("foret-brume");
      });
    });
  });

  it("déplie les Propriétés et enregistre la Synthèse Cornell", async () => {
    await withDesktop(async () => {
      const user = userEvent.setup();
      open("/note/n-contrats");

      await user.click(await screen.findByRole("button", { name: "Propriétés" }));
      expect(
        await screen.findByRole("region", { name: "Propriétés de la note" }),
      ).toBeTruthy();

      const summary = await screen.findByLabelText("Synthèse");
      await user.type(summary, "La répétition espacée consolide la mémoire.");
      await waitFor(() => {
        const note = useContentStore.getState().notes.find((n) => n.id === "n-contrats");
        expect(note?.summary).toContain("répétition espacée");
      });
    });
  });
});

describe("Einnote v2 — Panneau des questions inclusif & Mode test & Barre 3 niveaux", () => {
  it("place le panneau des questions après <main>, filtre et restaure après suppression", async () => {
    await withDesktop(async () => {
      const user = userEvent.setup();
      open("/note/n-contrats");

      const main = document.querySelector("main")!;
      const aside = await screen.findByRole("complementary", {
        name: "Questions de la note",
      });
      expect(
        main.compareDocumentPosition(aside) & Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBeTruthy();
      expect(document.querySelector("a.skip-to-questions")).toBeTruthy();

      // Filtre par état
      const todoFilter = within(aside).getByRole("button", { name: /À répondre/ });
      await user.click(todoFilter);
      expect(todoFilter.getAttribute("aria-pressed")).toBe("true");
      await user.click(within(aside).getByRole("button", { name: /Toutes/ }));

      // Suppression + Annuler (toast d’annulation)
      const countBefore = useContentStore
        .getState()
        .questions.filter((q) => q.noteId === "n-contrats").length;
      const deleteBtn = within(aside).getByRole("button", { name: "Supprimer Q1" });
      await user.click(deleteBtn);

      await waitFor(() => {
        const afterDelete = useContentStore
          .getState()
          .questions.filter((q) => q.noteId === "n-contrats").length;
        expect(afterDelete).toBe(countBefore - 1);
      });

      const toastEl = await waitFor(() => {
        const el = document.querySelector<HTMLElement>(".toast");
        expect(el).toBeTruthy();
        return el!;
      });
      await user.click(within(toastEl).getByRole("button", { name: "Annuler" }));
      await waitFor(() => {
        const afterUndo = useContentStore
          .getState()
          .questions.filter((q) => q.noteId === "n-contrats").length;
        expect(afterUndo).toBe(countBefore);
      });
    });
  });

  it("bascule le Mode test accessible et ouvre « Plus d’outils » avec 3 niveaux", async () => {
    await withDesktop(async () => {
      const user = userEvent.setup();
      open("/note/n-plan");

      const testBtn = await screen.findByRole("button", { name: /Mode test/ });
      await user.click(testBtn);
      expect(testBtn.getAttribute("aria-pressed")).toBe("true");
      expect(
        await screen.findByRole("button", { name: "Afficher la réponse" }),
      ).toBeTruthy();

      const moreTools = await screen.findByRole("button", { name: "Plus d’outils" });
      await user.click(moreTools);
      expect(await screen.findByText("Essentiels — à chaque note")).toBeTruthy();
      expect(screen.getByText("Courants — selon le contenu")).toBeTruthy();
      expect(screen.getByText("Avancés — plus rarement")).toBeTruthy();
    });
  });
});
