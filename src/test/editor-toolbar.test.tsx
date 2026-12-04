import { beforeEach, describe, expect, it } from "vitest";
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import App from "@/App";
import { demoContent } from "@/test/fixtures";
import { useContentStore } from "@/stores/useContentStore";
import { useAppStore, DEFAULT_SETTINGS } from "@/stores/useAppStore";
import { useLibraryFilters } from "@/stores/useLibraryFilters";
import { useDisplayStore } from "@/stores/useDisplayStore";
import { useSessionStore } from "@/stores/useSessionStore";
import { caretAtEndOfNote, typeInNote } from "@/test/typing";
import { DEFAULT_FILTERS } from "@/lib/libraryFilters";

/**
 * La barre de mise en forme Domternal, vue depuis l’interface.
 *
 * Vérifie la présence des outils demandés (titres, marques, listes,
 * citations, encadrés/callouts, images, émojis, icônes, tableaux, recherche),
 * la préservation des identifiants de blocs et l’absence de dérive.
 */

function open(path: string) {
  window.history.pushState({}, "", path);
  return render(<App />);
}

const blocksOf = (noteId: string) =>
  useContentStore.getState().notes.find((note) => note.id === noteId)!.blocks;

beforeEach(() => {
  cleanup();
  localStorage.clear();
  useAppStore.setState({ settings: DEFAULT_SETTINGS });
  useLibraryFilters.setState({ filters: DEFAULT_FILTERS });
  useContentStore.persist.clearStorage();
  useAppStore.setState({ activeProjectId: null });
  useDisplayStore.getState().resetAll();
  useSessionStore.getState().resetSession();
  useContentStore.setState({ ...demoContent });
});

describe("Barre de mise en forme Domternal", () => {
  it("expose les gestes de base et les nouveaux outils riches", async () => {
    const user = userEvent.setup();
    open("/note/n-plan");

    const barre = await screen.findByRole("toolbar", { name: "Mise en forme" });
    await within(barre).findByRole("button", { name: "Gras" });

    for (const label of [
      "Gras",
      "Italique",
      "Souligné",
      "Couleur du texte",
      "Surligner",
      "Liste à puces",
      "Case à cocher",
      "Lien web",
      "Insérer une image",
      "Tableau",
      "Créer une question",
    ]) {
      expect(within(barre).getByRole("button", { name: label })).toBeTruthy();
    }

    await user.click(await screen.findByRole("button", { name: "Plus d’outils" }));
    const moreMenu = await screen.findByRole("dialog", { name: "Plus d’outils" });
    for (const label of [
      "Barré",
      "Code en ligne",
      "Liste numérotée",
      "Citation",
      "Encadré",
      "Accordéon",
      "Icône",
    ]) {
      expect(within(moreMenu).getByRole("button", { name: label })).toBeTruthy();
    }
    await user.click(screen.getByRole("button", { name: "Plus d’outils" }));

    await user.click(within(barre).getByRole("button", { name: /Type de bloc/ }));
    const menu = await screen.findByRole("menu");
    for (const label of ["Texte", "Titre 1", "Titre 2", "Titre 3", "Titre 4"]) {
      expect(
        within(menu).getByRole("menuitem", { name: new RegExp(`^${label}`) }),
      ).toBeTruthy();
    }
  });

  it("transforme un paragraphe en titre 3 sans changer son identifiant", async () => {
    const user = userEvent.setup();
    open("/note/n-plan");
    await user.click(screen.getByLabelText("Contenu de la note"));
    caretAtEndOfNote();

    const barre = await screen.findByRole("toolbar", { name: "Mise en forme" });
    await user.click(await within(barre).findByRole("button", { name: /Type de bloc/ }));
    const menu = await screen.findByRole("menu");
    await user.click(within(menu).getByRole("menuitem", { name: /^Titre 3/ }));

    await waitFor(() => {
      const blocks = blocksOf("n-plan");
      expect(blocks.some((block) => block.kind === "h3")).toBe(true);
    });
    const blocks = blocksOf("n-plan");
    const ids = blocks.map((block) => block.id);
    expect(ids).toContain("p2");
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("insère un encadré (callout) persisté", async () => {
    const user = userEvent.setup();
    open("/note/n-plan");
    caretAtEndOfNote();
    typeInNote("\nUne idée importante à encadrer.");

    await screen.findByRole("toolbar", { name: "Mise en forme" });
    await user.click(await screen.findByRole("button", { name: "Plus d’outils" }));
    const moreMenu = await screen.findByRole("dialog", { name: "Plus d’outils" });
    await user.click(within(moreMenu).getByRole("button", { name: "Encadré" }));

    await waitFor(() => {
      expect(document.querySelector('.ProseMirror [data-type="callout"]')).not.toBeNull();
    });
    await waitFor(() => {
      expect(
        blocksOf("n-plan").some((block) => block.html.includes('data-type="callout"')),
      ).toBe(true);
    });
  });

  it("ouvre le sélecteur d’image et insère une image par URL", async () => {
    const user = userEvent.setup();
    open("/note/n-plan");
    caretAtEndOfNote();

    const barre = await screen.findByRole("toolbar", { name: "Mise en forme" });
    await user.click(await within(barre).findByRole("button", { name: "Insérer une image" }));

    const urlInput = await screen.findByLabelText("Adresse de l’image");
    await user.type(urlInput, "https://exemple.com/schema.png{Enter}");

    await waitFor(() => {
      const img = document.querySelector(".ProseMirror img") as HTMLImageElement | null;
      expect(img).not.toBeNull();
      expect(img?.getAttribute("src")).toBe("https://exemple.com/schema.png");
    });
  });

  it("ouvre le sélecteur d’icône et insère une icône en ligne", async () => {
    const user = userEvent.setup();
    open("/note/n-plan");
    caretAtEndOfNote();

    await screen.findByRole("toolbar", { name: "Mise en forme" });
    await user.click(await screen.findByRole("button", { name: "Plus d’outils" }));
    const moreMenu = await screen.findByRole("dialog", { name: "Plus d’outils" });
    await user.click(within(moreMenu).getByRole("button", { name: "Icône" }));

    const dialog = await screen.findByRole("dialog", { name: "Sélecteur d’icône" });
    await user.click(within(dialog).getByRole("button", { name: /Idée/i }));

    await waitFor(() => {
      expect(document.querySelector(".ProseMirror .einnote-inline-icon")).not.toBeNull();
    });
  });

  it("coche une case depuis le bloc lui-même", async () => {
    const user = userEvent.setup();
    open("/note/n-plan");
    caretAtEndOfNote();
    typeInNote("\nRelire la synthèse");

    const barre = await screen.findByRole("toolbar", { name: "Mise en forme" });
    await user.click(await within(barre).findByRole("button", { name: "Case à cocher" }));
    await waitFor(() => {
      expect(blocksOf("n-plan").some((block) => block.task)).toBe(true);
    });

    const checkbox = document.querySelector(
      '.ProseMirror li[data-type="taskItem"] input[type="checkbox"]',
    ) as HTMLElement | null;
    expect(checkbox).not.toBeNull();
    await user.click(checkbox!);

    await waitFor(() => {
      const checked = blocksOf("n-plan").find((block) => block.task);
      expect(checked?.checked).toBe(true);
    });
  });

  it("cherche dans la note avec Ctrl+F, sans écrire dedans", async () => {
    const user = userEvent.setup();
    open("/note/n-plan");
    const prose = screen.getByLabelText("Contenu de la note");
    (prose as HTMLElement).focus();

    await user.keyboard("{Control>}f{/Control}");
    const barre = await screen.findByRole("search", {
      name: "Rechercher dans la note",
    });
    expect(barre).toBeTruthy();

    await user.type(within(barre).getByLabelText("Texte à chercher"), "article");
    await waitFor(() => {
      expect(within(barre).getByText(/\d+ \/ \d+/)).toBeTruthy();
    });

    await user.keyboard("{Enter}");
    await waitFor(() => {
      expect(prose.textContent).toContain("article");
    });

    await user.click(within(barre).getByLabelText("Fermer la recherche"));
    await waitFor(() => {
      expect(screen.queryByRole("search", { name: "Rechercher dans la note" })).toBeNull();
    });
    expect(prose.textContent).toBeTruthy();
  });

  it("aligne un bloc à droite par attribut", async () => {
    const user = userEvent.setup();
    open("/note/n-plan");
    caretAtEndOfNote();

    await screen.findByRole("toolbar", { name: "Mise en forme" });
    await user.click(await screen.findByRole("button", { name: "Plus d’outils" }));
    const moreMenu = await screen.findByRole("dialog", { name: "Plus d’outils" });
    await user.click(within(moreMenu).getByRole("button", { name: "Aligner à droite" }));

    await waitFor(() => {
      expect(blocksOf("n-plan").some((block) => block.align === "right")).toBe(true);
    });
  });
});
