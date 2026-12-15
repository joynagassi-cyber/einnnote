import { beforeEach, describe, expect, it } from "vitest";
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import App from "@/App";
import { demoContent } from "@/test/fixtures";
import { DEFAULT_SETTINGS, useAppStore } from "@/stores/useAppStore";
import { useContentStore } from "@/stores/useContentStore";
import { useDisplayStore } from "@/stores/useDisplayStore";
import { useJournalStore } from "@/stores/useJournalStore";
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

      await user.click(screen.getByText("Ajouter à la page"));
      await user.click(screen.getByRole("button", { name: "Emoji" }));
      const emojiSearch = await screen.findByRole("textbox", { name: "Rechercher une icône ou un emoji" });
      await user.type(emojiSearch, "confetti");
      await user.click(await screen.findByRole("button", { name: "Boule de confettis" }));
      let journal = useJournalStore.getState().journals.find((item) => item.name === "Notes d’automne");
      expect(journal?.entries[0].blocks.some((block) => block.k === "decoration" && block.icon.kind === "emoji" && block.icon.value === "🎊")).toBe(true);

      await user.click(screen.getByRole("button", { name: "Icône" }));
      const iconSearch = await screen.findByRole("textbox", { name: "Rechercher une icône ou un emoji" });
      await user.type(iconSearch, "plume");
      await user.click(await screen.findByRole("button", { name: "Plume / Écriture" }));
      journal = useJournalStore.getState().journals.find((item) => item.name === "Notes d’automne");
      expect(journal?.entries[0].blocks.some((block) => block.k === "decoration" && block.icon.kind === "lucide" && block.icon.value === "feather")).toBe(true);
      const captions = screen.getAllByRole("textbox", { name: "Légende de la décoration" });
      await user.type(captions[0], "Un souvenir précieux");
      expect(captions[0]).toHaveProperty("value", "Un souvenir précieux");
    });
  });

  it("ouvre l’index mobile à trois points et permet d’accéder directement aux autres pages", async () => {
    await withDesktop(async () => {
      const user = userEvent.setup();
      open("/journals/j-0-mon-jardin-secret");
      await screen.findByRole("textbox", { name: "Rechercher dans ce journal" });

      await user.click(screen.getByRole("button", { name: /Parcourir les pages/ }));
      expect(screen.getByText(/Index des pages/)).toBeTruthy();
      const extraPage = await screen.findByRole("button", { name: /^Accéder à Soirée de lecture/ });
      await user.click(extraPage);

      const activePage = screen.getByRole("complementary", { name: "Pages du journal" })
        .querySelector(".journal-page-title[aria-current='page']");
      expect(activePage?.textContent).toContain("Soirée de lecture");
      expect(screen.queryByText(/Index des pages/)).toBeNull();
    });
  });

  it("ajoute des autocollants SVG colorés et replie/déplie les aperçus des pages", async () => {
    await withDesktop(async () => {
      const user = userEvent.setup();
      open("/journals/j-0-mon-jardin-secret");
      await screen.findByRole("textbox", { name: "Rechercher dans ce journal" });

      const previewToggle = screen.getByRole("button", { name: "Ouvrir l’aperçu de Un matin calme" });
      expect(previewToggle.getAttribute("aria-expanded")).toBe("false");
      await user.click(previewToggle);
      expect(screen.getByText(/La lumière est entrée avant le réveil/, { selector: "p" })).toBeTruthy();
      await user.click(screen.getByRole("button", { name: "Fermer l’aperçu de Un matin calme" }));
      expect(screen.queryByText(/La lumière est entrée avant le réveil/, { selector: "p" })).toBeNull();

      await user.click(screen.getByText("Ajouter à la page"));
      await user.click(screen.getByRole("button", { name: "Ajouter Confettis" }));
      expect(useJournalStore.getState().journals[0].entries[0].blocks.some(
        (block) => block.k === "sticker" && block.sticker === "confetti",
      )).toBe(true);
      expect(screen.getByRole("img", { name: "Confettis" })).toBeTruthy();

      const styleSwitcher = screen.getAllByRole("button", { name: /Changer le style de la carte/ })
        .find((button) => button.closest(".journal-sticker-card"));
      expect(styleSwitcher).toBeTruthy();
      expect(styleSwitcher?.getAttribute("aria-label")).toContain("Papier avec contour");

      await user.click(styleSwitcher!);
      expect(useJournalStore.getState().journals[0].entries[0].blocks.find(
        (block) => block.k === "sticker" && block.sticker === "confetti",
      )).toMatchObject({ cardStyle: "translucent" });
      expect(styleSwitcher?.closest(".journal-decoration-sticker")?.getAttribute("data-card-style")).toBe("translucent");

      await user.click(styleSwitcher!);
      expect(useJournalStore.getState().journals[0].entries[0].blocks.find(
        (block) => block.k === "sticker" && block.sticker === "confetti",
      )).toMatchObject({ cardStyle: "outlined" });

      await user.click(styleSwitcher!);
      expect(useJournalStore.getState().journals[0].entries[0].blocks.find(
        (block) => block.k === "sticker" && block.sticker === "confetti",
      )).toMatchObject({ cardStyle: "paper" });

      await user.click(screen.getByRole("button", { name: "Ajouter Chat à lunettes" }));
      expect(useJournalStore.getState().journals[0].entries[0].blocks.some(
        (block) => block.k === "sticker" && block.sticker === "trazo-cat",
      )).toBe(true);
      expect(screen.getByRole("img", { name: "Chat à lunettes" })).toBeTruthy();
    });
  });

  it("recherche dans le contenu complet et permet d’ajouter un bloc d’habitudes accessible", async () => {
    await withDesktop(async () => {
      const user = userEvent.setup();
      open("/journals/j-0-mon-jardin-secret");

      const search = await screen.findByRole("textbox", { name: "Rechercher dans ce journal" });
      await user.type(search, "lenteur");
      expect(screen.getAllByText("Un matin calme", { exact: true }).length).toBeGreaterThan(0);
      expect(screen.queryAllByText("Soirée de lecture", { exact: true })).toHaveLength(0);

      await user.clear(search);
      await user.click(screen.getByText("Ajouter à la page"));
      await user.click(screen.getByRole("button", { name: "Habitudes" }));
      await user.click(screen.getByRole("button", { name: "Ajouter", exact: true }));
      expect(screen.getByRole("textbox", { name: "Nom de l’habitude 1" })).toBeTruthy();
      const monday = screen.getByRole("button", { name: /Marquer lundi/ });
      await user.click(monday);
      expect(monday.getAttribute("aria-pressed")).toBe("true");
    });
  });

  it("ouvre le sélecteur d’emojis en feuille mobile", async () => {
    await withDesktop(async () => {
      const user = userEvent.setup();
      open("/journals/j-0-mon-jardin-secret?mobile=1");
      await screen.findByRole("textbox", { name: "Rechercher dans ce journal" });
      await user.click(screen.getByText("Ajouter à la page"));
      await user.click(screen.getByRole("button", { name: "Emoji" }));
      expect(await screen.findByRole("dialog", { name: "Icône de la note" })).toBeTruthy();
      expect(screen.getByRole("grid", { name: "Catalogue d’emojis" })).toBeTruthy();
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
