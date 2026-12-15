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

describe("Maquette v10 — Journaux, Tableau blanc & Questions en ligne", () => {
  it("affiche l’étagère des journaux, crée un carnet et édite une entrée", async () => {
    await withDesktop(async () => {
      const user = userEvent.setup();
      open("/journals");

      expect(await screen.findByRole("heading", { name: "Journaux" })).toBeTruthy();
      expect(within(screen.getByRole("main")).getByText("Mon jardin secret")).toBeTruthy();

      await user.click(screen.getByRole("button", { name: "Nouveau journal" }));
      await user.type(
        screen.getByRole("textbox", { name: "Nom du nouveau journal" }),
        "Notes d’automne",
      );
      await user.click(screen.getByRole("button", { name: "Créer le carnet" }));

      expect(await screen.findByRole("button", { name: "Nouvelle page" })).toBeTruthy();
      await user.click(screen.getByRole("button", { name: "Nouvelle page" }));

      const titleInput = await screen.findByRole("textbox", {
        name: "Titre de la page de journal",
      });
      await user.type(titleInput, "Première matinée");
      expect((titleInput as HTMLInputElement).value).toBe("Première matinée");
      expect(screen.getByRole("navigation", { name: "Fil d’Ariane" }).textContent).toContain("Première matinée");
      expect(screen.getByRole("complementary", { name: "Pages du journal" })).toBeTruthy();

      await user.click(screen.getByRole("button", { name: "Cœur" }));
      expect(screen.getByRole("combobox", { name: "Forme décorative" })).toBeTruthy();
      await user.selectOptions(screen.getByRole("combobox", { name: "Forme décorative" }), "hexagon");
      expect((screen.getByRole("combobox", { name: "Forme décorative" }) as HTMLSelectElement).value).toBe("hexagon");
      await user.click(screen.getByRole("button", { name: "Couleur violette" }));
      expect(screen.getByRole("button", { name: "Couleur violette" }).getAttribute("aria-pressed")).toBe("true");
      await user.type(screen.getByRole("textbox", { name: "Légende de la décoration" }), "Un souvenir précieux");
      expect(screen.getByRole("textbox", { name: "Légende de la décoration" })).toHaveProperty("value", "Un souvenir précieux");
    });
  });

  it("affiche la barre d’outils du tableau blanc (.wbx) sur les notes whiteboard", async () => {
    await withDesktop(async () => {
      const user = userEvent.setup();
      const note = useContentStore.getState().createNote("whiteboard", {
        title: "Schéma système",
      });
      open(`/note/${note.id}`);

      const toggle = await screen.findByRole("group", { name: "Vue du tableau blanc" });
      await user.click(toggle.querySelector("button:nth-child(2)")!);

      const toolbar = await screen.findByRole("toolbar", { name: "Outils de dessin" });
      expect(toolbar).toBeTruthy();
      expect(screen.getByRole("button", { name: "Rectangle" })).toBeTruthy();
      expect(screen.getByRole("button", { name: "Losange" })).toBeTruthy();
      expect(screen.getByRole("button", { name: "Crayon" })).toBeTruthy();
      expect(screen.getByRole("button", { name: "Flèche" })).toBeTruthy();
    });
  });

  it("permet de répondre de mémoire et de comparer dans le panneau des questions", async () => {
    await withDesktop(async () => {
      const user = userEvent.setup();
      open("/note/n-contrats");

      const answerBtn = await screen.findByRole("button", {
        name: "Tester de mémoire la question 1",
      });
      await user.click(answerBtn);

      const input = await screen.findByLabelText("Votre réponse de mémoire");
      await user.type(input, "Accord de volontés");
      await user.click(screen.getByRole("button", { name: "Comparer" }));

      await waitFor(() =>
        expect(screen.getByText("Passage de référence")).toBeTruthy(),
      );
    });
  });
});
