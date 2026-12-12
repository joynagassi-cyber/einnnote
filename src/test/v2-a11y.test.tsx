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
        expect(note?.icon).toEqual({ kind: "lucide", value: "brain" });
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
      const deleteBtn = within(aside).getByRole("button", {
        name: "Supprimer la question 1",
      });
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

      // Navigation clavier dans le panneau : F2 ouvre l’édition, Échap rend le focus au bouton Questions
      const firstRow = aside.querySelector<HTMLElement>("[data-q-row]")!;
      expect(firstRow).toBeTruthy();
      firstRow.focus();
      await user.keyboard("{F2}");
      expect(within(aside).getByLabelText("Modifier la question 1")).toBeTruthy();
      await user.keyboard("{Escape}");
      await waitFor(() => {
        expect(document.activeElement).toBe(aside.querySelector("[data-q-row]"));
      });
      await user.keyboard("{Escape}");
      await waitFor(() => {
        expect(aside.getAttribute("data-open")).toBe("false");
        expect(document.activeElement?.getAttribute("aria-controls")).toBe("questions-panel");
      });
    });
  });

  it("bascule le Mode test accessible (aria-hidden + inert + libellé « Réponse masquée ») et ouvre « Tous les outils »", async () => {
    await withDesktop(async () => {
      const user = userEvent.setup();
      // Ajoute un détail de niveau 3 à n-plan pour tester le masquage réel
      useContentStore.setState((state) => ({
        notes: state.notes.map((n) =>
          n.id === "n-plan"
            ? {
                ...n,
                blocks: [
                  { id: "lvl1", html: "Niveau 1", kind: "p", bullet: true, indent: 0 },
                  { id: "lvl2", html: "Niveau 2", kind: "p", bullet: true, indent: 1 },
                  { id: "lvl3", html: "Détail secret niveau 3", kind: "p", bullet: true, indent: 2 },
                ],
              }
            : n,
        ),
      }));
      open("/note/n-plan");

      const testBtn = await screen.findByRole("button", { name: /Mode test/ });
      await user.click(testBtn);
      expect(testBtn.getAttribute("aria-pressed")).toBe("true");
      expect(testBtn.textContent).toContain("Mode test · activé");

      await waitFor(() => {
        const maskedNode = document.querySelector<HTMLElement>('[data-test-masked="true"]');
        expect(maskedNode).toBeTruthy();
        expect(maskedNode?.getAttribute("aria-hidden")).toBe("true");
        expect(maskedNode?.inert).toBe(true);
      });
      expect(await screen.findByText("Réponse masquée")).toBeTruthy();
      const revealBtns = await screen.findAllByRole("button", {
        name: "Afficher la réponse",
      });
      expect(revealBtns.length).toBeGreaterThanOrEqual(1);
      await user.click(revealBtns[revealBtns.length - 1]);
      await waitFor(() => {
        const maskedNode = document.querySelector<HTMLElement>('[data-test-masked="true"]');
        expect(maskedNode?.getAttribute("aria-hidden")).toBeNull();
        expect(maskedNode?.inert).toBe(false);
      });

      const moreTools = await screen.findByRole("button", { name: "Tous les outils" });
      await user.click(moreTools);
      expect(await screen.findByText("Texte et mise en forme")).toBeTruthy();
      expect(screen.getByText("Blocs et structure")).toBeTruthy();
      expect(screen.getByText("Insertion")).toBeTruthy();
      expect(screen.getByText("Outils de la note")).toBeTruthy();
      expect(screen.getByRole("button", { name: /Bloc de code/ })).toBeTruthy();
      expect(screen.getByRole("button", { name: /Formule/ })).toBeTruthy();
      expect(screen.getByRole("button", { name: /Note de bas de page/ })).toBeTruthy();
      expect(screen.getByRole("button", { name: /Exporter la sélection/ })).toBeTruthy();
    });
  });

  it("navigue au clavier dans la grille Emoji (role='grid') avec libellés français et replie TopBar (>3 niveaux)", async () => {
    await withDesktop(async () => {
      const user = userEvent.setup();
      open("/note/n-superposition");

      // TopBar avec 4 niveaux (Espaces > Ordinateur quantique > Superposition > Note) -> bouton « … »
      const overflowBtn = await screen.findByRole("button", {
        name: "Afficher les niveaux intermédiaires du fil d’Ariane",
      });
      await user.click(overflowBtn);
      expect(await screen.findByRole("menu", { name: "Chemin parent" })).toBeTruthy();
      await user.keyboard("{Escape}");

      await user.click(await screen.findByRole("button", { name: "Ajouter une icône" }));
      const grid = await screen.findByRole("grid", { name: "Catalogue d’emojis" });
      const firstEmoji = within(grid).getByRole("button", { name: "Visage souriant" });
      firstEmoji.focus();
      await user.keyboard("{ArrowRight}");
      expect((document.activeElement as HTMLElement)?.getAttribute("aria-label")).toBe(
        "Visage souriant avec de grands yeux",
      );
    });
  });
});
