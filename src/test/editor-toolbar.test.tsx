import { beforeEach, describe, expect, it } from "vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import App from "@/App";
import { demoContent } from "@/test/fixtures";
import { useContentStore } from "@/stores/useContentStore";
import { useAppStore, DEFAULT_SETTINGS } from "@/stores/useAppStore";
import { useLibraryFilters } from "@/stores/useLibraryFilters";
import { useDisplayStore } from "@/stores/useDisplayStore";
import { useSessionStore } from "@/stores/useSessionStore";
import { caretAtEndOfNote, indexOfInNote, selectInNote, typeInNote } from "@/test/typing";
import { DEFAULT_FILTERS } from "@/lib/libraryFilters";
import { blocksToHtml } from "@/lib/editor/domternal/blocks";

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

async function withMobile<T>(run: () => Promise<T>): Promise<T> {
  const original = window.matchMedia;
  window.matchMedia = ((query: string) => ({
    matches:
      /max-width:\s*767(?:\.98)?px/.test(query) || query.includes("pointer: coarse"),
    media: query,
    onchange: null,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
    addListener: () => undefined,
    removeListener: () => undefined,
    dispatchEvent: () => false,
  })) as unknown as typeof window.matchMedia;
  try {
    return await run();
  } finally {
    window.matchMedia = original;
  }
}

/**
 * Écran de bureau, large : le panneau des questions s’ouvre d’emblée à côté de
 * la note, et les raccourcis de la page (`n`, `/`, Échap…) y sont actifs.
 */
async function withDesktop<T>(run: () => Promise<T>): Promise<T> {
  const original = window.matchMedia;
  window.matchMedia = ((query: string) => ({
    matches:
      /min-width:\s*(?:768|1024|1180|1280)px/.test(query) || query.includes("color-scheme"),
    media: query,
    onchange: null,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
    addListener: () => undefined,
    removeListener: () => undefined,
    dispatchEvent: () => false,
  })) as unknown as typeof window.matchMedia;
  try {
    return await run();
  } finally {
    window.matchMedia = original;
  }
}

const blocksOf = (noteId: string) =>
  useContentStore.getState().notes.find((note) => note.id === noteId)!.blocks;

/** Ferme la note puis la rouvre : l’éditeur repart du HTML régénéré depuis le magasin. */
async function reopen(path: string) {
  cleanup();
  window.history.pushState({}, "", path);
  render(<App />);
  return (await screen.findByLabelText("Contenu de la note")) as HTMLElement;
}

/**
 * Un bloc riche réenveloppé dans un paragraphe (`<p><div…`). L’éditeur
 * scinde ce paragraphe au chargement : une ligne vide de plus, et
 * l’identifiant de l’enveloppe passe dessus.
 */
const BLOC_ENVELOPPÉ = /<p\b[^>]*>\s*<(div|ul|ol|blockquote|pre|table|figure|details|h[1-6])\b/i;

const idsSontUniques = (noteId: string) => {
  const ids = blocksOf(noteId).map((block) => block.id);
  expect(new Set(ids).size).toBe(ids.length);
};

/**
 * Curseur à la fin du premier titre : « Entrée » y crée un paragraphe à part
 * (en fin de note, il prolongerait la liste `p7`, `p8`, que la barre convertit
 * alors tout entière).
 */
function caretAfterFirstHeading(): void {
  const titre = "3. Lire un article scientifique";
  selectInNote(indexOfInNote(titre) + titre.length, indexOfInNote(titre) + titre.length);
}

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
  it("Tab et Maj+Tab changent le niveau d’une puce dans l’outline", async () => {
    open("/note/n-plan");
    const prose = await screen.findByLabelText("Contenu de la note");
    (prose as HTMLElement).focus();
    const start = indexOfInNote("Introduction : ce que les auteurs veulent démontrer.");
    selectInNote(start, start);

    fireEvent.keyDown(prose, { key: "Tab" });
    await waitFor(() => {
      expect(blocksOf("n-plan").find((block) => block.id === "p3")?.indent).toBe(1);
    });

    fireEvent.keyDown(prose, { key: "Tab", shiftKey: true });
    await waitFor(() => {
      expect(blocksOf("n-plan").find((block) => block.id === "p3")?.indent).toBe(0);
    });
  });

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

    await user.click(await screen.findByRole("button", { name: "Tous les outils" }));
    const moreMenu = await screen.findByRole("dialog", { name: "Tous les outils" });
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
    await user.click(screen.getByRole("button", { name: "Tous les outils" }));

    await user.click(within(barre).getByRole("button", { name: /Type de bloc/ }));
    const menu = await within(barre).findByRole("menu");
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
    const menu = await within(barre).findByRole("menu");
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
    await user.click(await screen.findByRole("button", { name: "Tous les outils" }));
    const moreMenu = await screen.findByRole("dialog", { name: "Tous les outils" });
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

  it("rouvre un encadré tel quel : ni ligne vide au-dessus, ni identifiant neuf", async () => {
    const user = userEvent.setup();
    open("/note/n-plan");
    caretAtEndOfNote();
    typeInNote("\nUne idée importante à encadrer.");

    await user.click(await screen.findByRole("button", { name: "Tous les outils" }));
    const moreMenu = await screen.findByRole("dialog", { name: "Tous les outils" });
    await user.click(within(moreMenu).getByRole("button", { name: "Encadré" }));

    await waitFor(() => {
      expect(
        blocksOf("n-plan").some((block) => block.html.includes('data-type="callout"')),
      ).toBe(true);
    });
    const avant = blocksOf("n-plan");
    const encadré = avant.find((block) => block.html.includes('data-type="callout"'))!;
    /* La sérialisation de Domterminal écrit `data-tone` avant `data-type`. */
    expect(encadré.html).toMatch(/^<div\s+data-tone="info"/);
    expect(BLOC_ENVELOPPÉ.test(blocksToHtml(avant))).toBe(false);

    const prose = await reopen("/note/n-plan");
    const rouvert = prose.querySelector('[data-type="callout"]');
    expect(rouvert?.getAttribute("data-block-id")).toBe(encadré.id);
    expect(prose.querySelectorAll(`[data-block-id="${encadré.id}"]`)).toHaveLength(1);

    /* Une réécriture du magasin depuis l’éditeur rouvert ne change rien :
       ni bloc de plus, ni identifiant déplacé. */
    await user.click(prose);
    caretAtEndOfNote();
    typeInNote("Fin de la note");
    await waitFor(() => {
      expect(blocksOf("n-plan").some((block) => block.html.includes("Fin de la note"))).toBe(true);
    });
    expect(blocksOf("n-plan").map((block) => block.id)).toEqual(avant.map((block) => block.id));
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
    await user.click(await screen.findByRole("button", { name: "Tous les outils" }));
    const moreMenu = await screen.findByRole("dialog", { name: "Tous les outils" });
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

  it("pose l’identifiant du bloc sur la ligne de tâche, y compris après réouverture", async () => {
    const user = userEvent.setup();
    open("/note/n-plan");
    caretAfterFirstHeading();
    typeInNote("\nRelire la synthèse");

    await waitFor(() => {
      expect(
        blocksOf("n-plan").some((block) => block.html.includes("Relire la synthèse")),
      ).toBe(true);
    });
    const original = blocksOf("n-plan").find((block) =>
      block.html.includes("Relire la synthèse"),
    )!;
    expect(original.bullet).toBe(false);

    const barre = await screen.findByRole("toolbar", { name: "Mise en forme" });
    await user.click(await within(barre).findByRole("button", { name: "Case à cocher" }));
    await waitFor(() => {
      expect(blocksOf("n-plan").some((block) => block.task)).toBe(true);
    });
    const tâche = blocksOf("n-plan").find((block) => block.task)!;
    /* Devenir une tâche enveloppe le paragraphe : c’est l’enveloppe qui prend
       l’identifiant connu, le paragraphe interne en reçoit un neuf. */
    expect(tâche.id).toBe(original.id);

    const ligne = document.querySelector('.ProseMirror li[data-type="taskItem"]');
    expect(ligne?.getAttribute("data-block-id")).toBe(tâche.id);
    expect(ligne?.querySelector('input[type="checkbox"]')?.getAttribute("aria-label")).toBe(
      "Tâche effectuée",
    );

    const prose = await reopen("/note/n-plan");
    expect(prose.querySelector('li[data-type="taskItem"]')?.getAttribute("data-block-id")).toBe(
      tâche.id,
    );
    expect(blocksOf("n-plan").find((block) => block.task)?.id).toBe(tâche.id);
  });

  it("garde l’identifiant d’un bloc devenu puce, tâche ou citation — et au retour", async () => {
    const user = userEvent.setup();
    open("/note/n-plan");
    const prose = await screen.findByLabelText("Contenu de la note");
    (prose as HTMLElement).focus();
    caretAfterFirstHeading();
    typeInNote("\nUne ligne à transformer");

    await waitFor(() => {
      expect(
        blocksOf("n-plan").some((block) => block.html.includes("Une ligne à transformer")),
      ).toBe(true);
    });
    const leBloc = () =>
      blocksOf("n-plan").find((block) => block.html.includes("Une ligne à transformer"))!;
    const original = leBloc();
    expect(original.kind).toBe("p");

    const barre = await screen.findByRole("toolbar", { name: "Mise en forme" });
    const bouton = (label: string) => within(barre).getByRole("button", { name: label });
    const catalogue = async (label: string) => {
      await user.click(await screen.findByRole("button", { name: "Tous les outils" }));
      const moreMenu = await screen.findByRole("dialog", { name: "Tous les outils" });
      await user.click(within(moreMenu).getByRole("button", { name: label }));
    };

    await user.click(bouton("Liste à puces"));
    await waitFor(() => expect(leBloc().bullet).toBe(true));
    expect(leBloc().id).toBe(original.id);
    idsSontUniques("n-plan");

    /* Annuler la transformation annule l’échange d’identifiants avec elle. */
    await user.click(screen.getByText("Une ligne à transformer"));
    await user.keyboard("{Control>}z{/Control}");
    await waitFor(() => expect(leBloc().bullet).toBe(false));
    expect(leBloc().kind).toBe("p");
    expect(leBloc().id).toBe(original.id);
    idsSontUniques("n-plan");

    await user.click(bouton("Case à cocher"));
    await waitFor(() => expect(leBloc().task).toBe(true));
    expect(leBloc().id).toBe(original.id);
    idsSontUniques("n-plan");

    await user.click(bouton("Case à cocher"));
    await waitFor(() => expect(leBloc().task).toBeFalsy());
    expect(leBloc().kind).toBe("p");
    expect(leBloc().id).toBe(original.id);
    idsSontUniques("n-plan");

    await catalogue("Citation");
    await waitFor(() => expect(leBloc().kind).toBe("quote"));
    expect(leBloc().id).toBe(original.id);
    idsSontUniques("n-plan");

    await catalogue("Citation");
    await waitFor(() => expect(leBloc().kind).toBe("p"));
    expect(leBloc().id).toBe(original.id);
    idsSontUniques("n-plan");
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
    await user.click(await screen.findByRole("button", { name: "Tous les outils" }));
    const moreMenu = await screen.findByRole("dialog", { name: "Tous les outils" });
    await user.click(within(moreMenu).getByRole("button", { name: "Aligner à droite" }));

    await waitFor(() => {
      expect(blocksOf("n-plan").some((block) => block.align === "right")).toBe(true);
    });
  });

  it("monte les contrôles Domternal dans une gouttière dédiée", async () => {
    open("/note/n-plan");
    await screen.findByRole("toolbar", { name: "Mise en forme" });

    await waitFor(() => {
      expect(document.querySelector(".dm-editor--has-block-handle")).not.toBeNull();
    });
    const handle = document.querySelector<HTMLElement>(".dm-block-handle");
    expect(handle).not.toBeNull();
    expect(within(handle!).getByRole("button", { name: "Ajouter un bloc" })).toBeTruthy();
    expect(
      within(handle!).getByRole("button", {
        name: "Glisser pour déplacer · Cliquer pour options",
      }),
    ).toBeTruthy();
    expect(document.querySelector(".dm-editor")?.contains(handle!)).toBe(true);
    expect(document.querySelector(".ProseMirror")?.contains(handle!)).toBe(false);
  });

  it("organise la barre du bureau en deux rangées nommées, avec l’historique et l’alignement", async () => {
    open("/note/n-plan");
    const barre = await screen.findByRole("toolbar", { name: "Mise en forme" });
    await within(barre).findByRole("button", { name: "Gras" });

    /* Chaque groupe dit ce qu’il contient, au lieu de `layout-0`, `layout-1`… */
    const groupes = within(barre).getAllByRole("group");
    expect(groupes.map((group) => group.getAttribute("aria-label"))).toEqual([
      "Question",
      "Style de texte",
      "Couleur et surlignage",
      "Listes",
      "Alignement",
      "Insertion",
      "Historique",
    ]);

    for (const label of [
      "Gras",
      "Italique",
      "Souligné",
      "Couleur du texte",
      "Surligner",
      "Liste à puces",
      "Liste numérotée",
      "Case à cocher",
      "Alignement",
      "Lien web",
      "Insérer une image",
      "Tableau",
      "Annuler",
      "Rétablir",
      "Créer une question",
    ]) {
      expect(within(barre).getByRole("button", { name: new RegExp(`^${label}`) })).toBeTruthy();
    }

    /* Une seule rupture de rangée : le filet juste avant « Listes », qui
       ouvre la seconde. Aucun groupe ne porte une marque périmée. */
    const ruptures = Array.from(barre.querySelectorAll("[data-einnote-break]"));
    expect(ruptures).toHaveLength(1);
    expect(ruptures[0].classList.contains("dm-toolbar-separator")).toBe(true);
    expect(ruptures[0].nextElementSibling?.getAttribute("aria-label")).toBe("Listes");
  });

  it("garde le même nom visible et accessible pour « Tous les outils »", async () => {
    open("/note/n-plan");
    const declencheur = await screen.findByRole("button", { name: "Tous les outils" });
    expect(declencheur.getAttribute("aria-label")).toBe("Tous les outils");
    expect(declencheur.textContent).toContain("Tous les outils");
  });

  it("déplace réellement un item de liste depuis Tous les outils", async () => {
    const user = userEvent.setup();
    open("/note/n-plan");
    caretAtEndOfNote();
    await screen.findByRole("toolbar", { name: "Mise en forme" });

    await user.click(await screen.findByRole("button", { name: "Tous les outils" }));
    const moreMenu = await screen.findByRole("dialog", { name: "Tous les outils" });
    await user.click(
      within(moreMenu).getByRole("button", { name: /Déplacer le bloc vers le haut/ }),
    );

    await waitFor(() => {
      const ids = blocksOf("n-plan").map((block) => block.id);
      expect(ids.slice(-2)).toEqual(["p8", "p7"]);
    });
  });

  it("offre le même déplacement d’item au clavier", async () => {
    const user = userEvent.setup();
    open("/note/n-plan");
    const prose = await screen.findByLabelText("Contenu de la note");
    (prose as HTMLElement).focus();
    caretAtEndOfNote();

    await user.keyboard("{Control>}{Shift>}{ArrowUp}{/Shift}{/Control}");

    await waitFor(() => {
      const ids = blocksOf("n-plan").map((block) => block.id);
      expect(ids.slice(-2)).toEqual(["p8", "p7"]);
    });
  });

  it("regroupe les outils sur mobile sans perdre les commandes", async () => {
    await withMobile(async () => {
      const user = userEvent.setup();
      open("/note/n-plan");
      caretAtEndOfNote();
      const barre = await screen.findByRole("toolbar", { name: "Mise en forme" });
      await within(barre).findByRole("button", { name: "Style du texte" });

      /* Une rangée de cinq déclencheurs, dans deux groupes nommés — et aucune
         rupture de rangée : la rangée du bureau ne s’applique pas ici. */
      for (const label of ["Type de bloc", "Style du texte", "Surligner", "Listes", "Insérer"]) {
        expect(within(barre).getByRole("button", { name: label })).toBeTruthy();
      }
      expect(
        within(barre).getAllByRole("group").map((group) => group.getAttribute("aria-label")),
      ).toEqual(["Type de bloc", "Mise en forme"]);
      expect(barre.querySelectorAll("[data-einnote-break]")).toHaveLength(0);
      expect(within(barre).queryByRole("button", { name: "Gras" })).toBeNull();
      expect(within(barre).queryByRole("button", { name: "Lien web" })).toBeNull();
      /* « Créer une question » n’a pas sa place sans sélection sur téléphone :
         il reste au catalogue. */
      expect(within(barre).queryByRole("button", { name: "Créer une question" })).toBeNull();

      await user.click(within(barre).getByRole("button", { name: "Style du texte" }));
      const menu = await within(barre).findByRole("menu");
      for (const label of ["Gras", "Italique", "Souligné", "Barré", "Code en ligne"]) {
        expect(within(menu).getByRole("menuitem", { name: label })).toBeTruthy();
      }

      await user.click(within(barre).getByRole("button", { name: "Listes" }));
      for (const label of ["Liste à puces", "Liste numérotée", "Case à cocher"]) {
        expect(await within(barre).findByRole("menuitem", { name: label })).toBeTruthy();
      }

      await user.click(within(barre).getByRole("button", { name: "Insérer" }));
      for (const label of ["Lien web", "Insérer une image", "Tableau"]) {
        expect(await within(barre).findByRole("menuitem", { name: label })).toBeTruthy();
      }

      await user.click(screen.getByRole("button", { name: "Tous les outils" }));
      const catalogue = await screen.findByRole("dialog", { name: "Tous les outils" });
      expect(within(catalogue).getByText("Texte et mise en forme")).toBeTruthy();
      expect(within(catalogue).getByText("Blocs et structure")).toBeTruthy();
      expect(within(catalogue).getByText("Insertion")).toBeTruthy();
      expect(within(catalogue).getByText("Outils de la note")).toBeTruthy();

      await user.type(within(catalogue).getByLabelText("Filtrer les outils"), "formule");
      expect(within(catalogue).getByRole("button", { name: "Formule" })).toBeTruthy();
      expect(within(catalogue).queryByRole("button", { name: "Gras" })).toBeNull();
    });
  });

  it("rend le focus à la note après un geste du catalogue, sans rien faire cliquer d’autre", async () => {
    const user = userEvent.setup();
    open("/note/n-plan");
    const prose = await screen.findByLabelText("Contenu de la note");
    await user.click(prose);
    caretAtEndOfNote();
    typeInNote("\nUn bloc à déplacer vers le haut");
    /* Le magasin suit l’éditeur de près, mais pas dans le même instant. */
    await waitFor(() => {
      expect(blocksOf("n-plan").at(-1)?.id).not.toBe("p8");
    });
    const nouveau = blocksOf("n-plan").at(-1)!.id;

    await user.click(await screen.findByRole("button", { name: "Tous les outils" }));
    const catalogue = await screen.findByRole("dialog", { name: "Tous les outils" });
    await user.click(
      within(catalogue).getByRole("button", { name: "Déplacer le bloc vers le haut" }),
    );

    await waitFor(() => {
      expect(screen.queryByRole("dialog", { name: "Tous les outils" })).toBeNull();
    });
    /* Le bouton du catalogue a disparu avec son panneau : le focus ne doit
       tomber ni au vide, ni sur le déclencheur, mais dans la note. */
    await waitFor(() => expect(document.activeElement).toBe(prose));
    await waitFor(() => {
      const ids = blocksOf("n-plan").map((block) => block.id);
      expect(ids.slice(-2)).toEqual([nouveau, "p8"]);
    });

    /* La saisie reprend sans avoir à recliquer dans la note, dans le bloc qui
       vient d’être déplacé. */
    await user.keyboard(" et le voilà déplacé");
    await waitFor(() => {
      expect(
        blocksOf("n-plan").find((block) => block.id === nouveau)?.html,
      ).toContain("et le voilà déplacé");
    });
  });

  it("laisse le focus à la surface qu’un outil ouvre (icône), puis dans la note après le choix", async () => {
    const user = userEvent.setup();
    open("/note/n-plan");
    const prose = await screen.findByLabelText("Contenu de la note");
    await user.click(prose);
    caretAtEndOfNote();

    await user.click(await screen.findByRole("button", { name: "Tous les outils" }));
    await user.click(
      within(await screen.findByRole("dialog", { name: "Tous les outils" })).getByRole("button", {
        name: "Icône",
      }),
    );

    const dialogue = await screen.findByRole("dialog", { name: "Sélecteur d’icône" });
    await waitFor(() => {
      expect(screen.queryByRole("dialog", { name: "Tous les outils" })).toBeNull();
    });
    /* Le déclencheur ne reprend pas le focus à l’insu du sélecteur. */
    expect(dialogue.contains(document.activeElement)).toBe(true);
    expect(document.activeElement).not.toBe(
      screen.getByRole("button", { name: "Tous les outils" }),
    );
  });

  it("ouvre le popover de lien de l’éditeur depuis « Lien web » et lie la sélection", async () => {
    const user = userEvent.setup();
    open("/note/n-plan");
    const prose = await screen.findByLabelText("Contenu de la note");

    const from = indexOfInNote("article");
    selectInNote(from, from + "article".length, "user");

    await user.click(await screen.findByRole("button", { name: "Tous les outils" }));
    await user.click(
      within(await screen.findByRole("dialog", { name: "Tous les outils" })).getByRole("button", {
        name: "Lien web",
      }),
    );

    const adresse = await screen.findByLabelText("Adresse web");
    expect(document.activeElement).toBe(adresse);
    await user.type(adresse, "https://exemple.com/lire{Enter}");

    await waitFor(() => {
      expect(
        document.querySelector('.ProseMirror a[href="https://exemple.com/lire"]')?.textContent,
      ).toBe("article");
    });
    expect(prose.textContent).toContain("article");
  });

  it("propose la palette de couleurs dans le catalogue, à la souris comme au clavier", async () => {
    const user = userEvent.setup();
    open("/note/n-plan");

    const from = indexOfInNote("article");
    selectInNote(from, from + "article".length, "user");

    await user.click(await screen.findByRole("button", { name: "Tous les outils" }));
    await user.click(
      within(await screen.findByRole("dialog", { name: "Tous les outils" })).getByRole("button", {
        name: "Couleur du texte",
      }),
    );

    const dialogue = await screen.findByRole("dialog", { name: "Couleur du texte" });
    expect(within(dialogue).getByRole("button", { name: "Couleur du thème" })).toBeTruthy();
    const palette = within(dialogue).getByRole("group", { name: "Palette de couleurs" });
    expect(within(palette).getAllByRole("button")).toHaveLength(25);
    for (const name of ["Noir", "Gris clair", "Rose pâle", "Rouge", "Corail", "Bleu foncé", "Violet foncé"]) {
      expect(within(palette).getByRole("button", { name })).toBeTruthy();
    }

    /* Le focus entre sur la couleur courante ; les flèches le déplacent. */
    const focus = () => document.activeElement?.getAttribute("aria-label");
    await waitFor(() => expect(focus()).toBe("Couleur du thème"));
    await user.keyboard("{ArrowDown}");
    expect(focus()).toBe("Noir");
    await user.keyboard("{ArrowRight}");
    expect(focus()).toBe("Gris foncé");
    await user.keyboard("{End}");
    expect(focus()).toBe("Violet foncé");

    /* Échap ramène d’abord à la liste des outils. */
    await user.keyboard("{Escape}");
    expect(await screen.findByRole("dialog", { name: "Tous les outils" })).toBeTruthy();

    await user.click(within(screen.getByRole("dialog", { name: "Tous les outils" })).getByRole("button", { name: "Couleur du texte" }));
    await user.click(within(screen.getByRole("dialog", { name: "Couleur du texte" })).getByRole("button", { name: "Rouge" }));

    await waitFor(() => {
      expect(screen.queryByRole("dialog")).toBeNull();
    });
    await waitFor(() => {
      expect(blocksOf("n-plan").some((block) => /color:/i.test(block.html))).toBe(true);
    });

    /* La couleur choisie se retrouve marquée active, puis la couleur du thème
       la retire. */
    await user.click(screen.getByRole("button", { name: "Tous les outils" }));
    await user.click(
      within(await screen.findByRole("dialog", { name: "Tous les outils" })).getByRole("button", {
        name: "Couleur du texte",
      }),
    );
    const rouge = within(await screen.findByRole("dialog", { name: "Couleur du texte" })).getByRole("button", { name: "Rouge" });
    expect(rouge.getAttribute("aria-pressed")).toBe("true");
    await user.click(
      within(screen.getByRole("dialog", { name: "Couleur du texte" })).getByRole("button", {
        name: "Couleur du thème",
      }),
    );
    await waitFor(() => {
      expect(blocksOf("n-plan").some((block) => /color:/i.test(block.html))).toBe(false);
    });
  });

  it("insère une formule depuis un vrai dialogue, puis laisse le focus dans la note", async () => {
    const user = userEvent.setup();
    open("/note/n-plan");
    const prose = await screen.findByLabelText("Contenu de la note");
    await user.click(prose);
    caretAtEndOfNote();

    await user.click(await screen.findByRole("button", { name: "Tous les outils" }));
    await user.click(
      within(await screen.findByRole("dialog", { name: "Tous les outils" })).getByRole("button", {
        name: "Formule",
      }),
    );

    const dialogue = await screen.findByRole("dialog", { name: "Insérer une formule" });
    const champ = within(dialogue).getByLabelText("Formule (syntaxe LaTeX)") as HTMLInputElement;
    /* La valeur d’exemple est sélectionnée : taper la remplace, Entrée la garde. */
    expect(champ.value).toBe("E = mc^2");
    expect(champ.selectionStart).toBe(0);
    expect(champ.selectionEnd).toBe("E = mc^2".length);
    expect(document.activeElement).toBe(champ);
    const inserer = within(dialogue).getByRole("button", { name: "Insérer la formule" });

    /* Le dialogue est modal : Tab y reste. */
    await user.tab();
    expect(dialogue.contains(document.activeElement)).toBe(true);

    await user.clear(champ);
    expect(inserer).toHaveProperty("disabled", true);
    await user.type(champ, "a^2 + b^2 = c^2");
    expect(inserer).toHaveProperty("disabled", false);
    await user.click(inserer);

    await waitFor(() => {
      expect(screen.queryByRole("dialog", { name: "Insérer une formule" })).toBeNull();
    });
    /* En texte brut, au curseur — ici en fin de note. */
    expect(document.querySelector(".ProseMirror")?.textContent?.endsWith("$$a^2 + b^2 = c^2$$")).toBe(true);
    await waitFor(() => expect(document.activeElement).toBe(prose));
  });

  it("annule le dialogue avec Échap et rend le focus au déclencheur « Tous les outils »", async () => {
    const user = userEvent.setup();
    open("/note/n-plan");
    caretAtEndOfNote();
    const declencheur = await screen.findByRole("button", { name: "Tous les outils" });

    await user.click(declencheur);
    await user.click(
      within(await screen.findByRole("dialog", { name: "Tous les outils" })).getByRole("button", {
        name: "Note de bas de page",
      }),
    );
    const dialogue = await screen.findByRole("dialog", { name: "Insérer une note de bas de page" });
    expect(
      (within(dialogue).getByLabelText("Note de bas de page") as HTMLInputElement).value,
    ).toBe("Source ou précision");
    await user.keyboard("{Escape}");

    await waitFor(() => {
      expect(screen.queryByRole("dialog", { name: "Insérer une note de bas de page" })).toBeNull();
    });
    expect(document.activeElement).toBe(declencheur);
  });

  it("insère le renvoi d’une note de bas de page après la sélection, sans effacer le texte", async () => {
    const user = userEvent.setup();
    open("/note/n-plan");

    const from = indexOfInNote("article");
    selectInNote(from, from + "article".length, "user");

    await user.click(await screen.findByRole("button", { name: "Tous les outils" }));
    await user.click(
      within(await screen.findByRole("dialog", { name: "Tous les outils" })).getByRole("button", {
        name: "Note de bas de page",
      }),
    );
    const dialogue = await screen.findByRole("dialog", { name: "Insérer une note de bas de page" });
    const champ = within(dialogue).getByLabelText("Note de bas de page");
    await user.clear(champ);
    /* Saisi tel quel : ni balise ni entité interprétée. */
    await user.type(champ, "Smith et al., 2019 <à vérifier> & relu");
    await user.click(within(dialogue).getByRole("button", { name: "Insérer la note" }));

    await waitFor(() => {
      expect(
        document.querySelector(".ProseMirror")?.textContent,
      ).toContain("article [^Smith et al., 2019 <à vérifier> & relu]");
    });
  });
});

describe("Les touches restent à la surface ouverte", () => {
  const panneauOuvert = () =>
    document.getElementById("questions-panel")?.getAttribute("data-open");

  /**
   * Ce que la page entend : un auditeur sur `document`, là où elle écoute ses
   * raccourcis (`n`, `/`, Échap…). Ce qu’une surface ouverte retient ne doit
   * pas y arriver — c’est ce qui rend le comportement certain, sans dépendre
   * de ce qu’il reste de cette surface dans le DOM au bon moment.
   */
  function écouteDeLaPage() {
    const entendues: string[] = [];
    const auditeur = (event: KeyboardEvent) => entendues.push(event.key);
    document.addEventListener("keydown", auditeur);
    return {
      entendues,
      fermer: () => document.removeEventListener("keydown", auditeur),
    };
  }

  it("catalogue : une touche nue ne quitte pas la note, et Échap ne referme que le catalogue", async () => {
    const user = userEvent.setup();
    await withDesktop(async () => {
      open("/note/n-plan");
      await waitFor(() => expect(panneauOuvert()).toBe("true"));

      const declencheur = await screen.findByRole("button", { name: "Tous les outils" });
      await user.click(declencheur);
      const catalogue = await screen.findByRole("dialog", { name: "Tous les outils" });
      await waitFor(() =>
        expect(document.activeElement).toBe(
          within(catalogue).getByLabelText("Filtrer les outils"),
        ),
      );
      /* Le focus passe de la recherche au premier outil. */
      await user.tab();
      expect(catalogue.contains(document.activeElement)).toBe(true);
      expect(document.activeElement?.tagName).toBe("BUTTON");

      const page = écouteDeLaPage();
      try {
        /* « n » sur un outil : pas de note neuve, on choisit toujours un outil. */
        await user.keyboard("n");
        expect(window.location.pathname).toBe("/note/n-plan");
        expect(screen.getByRole("dialog", { name: "Tous les outils" })).toBeTruthy();

        /* « / » sur un échantillon de la palette : la recherche ne s’ouvre pas. */
        await user.click(within(catalogue).getByRole("button", { name: "Couleur du texte" }));
        const palette = await screen.findByRole("dialog", { name: "Couleur du texte" });
        await waitFor(() =>
          expect(document.activeElement?.getAttribute("aria-label")).toBe("Couleur du thème"),
        );
        await user.keyboard("/");
        expect(window.location.pathname).toBe("/note/n-plan");
        expect(screen.getByRole("dialog", { name: "Couleur du texte" })).toBeTruthy();

        /* Échap, dans la palette : retour à la liste, le panneau reste ouvert. */
        await user.keyboard("{Escape}");
        expect(await screen.findByRole("dialog", { name: "Tous les outils" })).toBeTruthy();
        expect(panneauOuvert()).toBe("true");

        /* Échap, dans la liste : le catalogue se referme, le panneau reste ouvert. */
        await user.keyboard("{Escape}");
        await waitFor(() => {
          expect(screen.queryByRole("dialog", { name: "Tous les outils" })).toBeNull();
        });
        expect(panneauOuvert()).toBe("true");
        await waitFor(() => expect(document.activeElement).toBe(declencheur));
        expect(page.entendues).toEqual([]);

        /* Témoin : hors catalogue, les mêmes touches agissent — Échap replie
           le panneau des questions, « n » crée une note — et la page les
           entend. C’est donc bien le catalogue qui les retenait. */
        await user.keyboard("{Escape}");
        await waitFor(() => expect(panneauOuvert()).toBe("false"));
        await user.keyboard("n");
        await waitFor(() => expect(window.location.pathname).toBe("/new"));
        expect(page.entendues).toEqual(["Escape", "n"]);
      } finally {
        page.fermer();
      }
    });
  });

  it("catalogue : la recherche reçoit ses touches, et les raccourcis avec modificateur restent globaux", async () => {
    const user = userEvent.setup();
    await withDesktop(async () => {
      open("/note/n-plan");
      await user.click(await screen.findByRole("button", { name: "Tous les outils" }));
      const catalogue = await screen.findByRole("dialog", { name: "Tous les outils" });
      const recherche = within(catalogue).getByLabelText("Filtrer les outils");
      await waitFor(() => expect(document.activeElement).toBe(recherche));

      /* Dans le champ, les lettres filtrent : elles ne créent pas de note. */
      await user.type(recherche, "cita");
      expect(window.location.pathname).toBe("/note/n-plan");
      expect(within(catalogue).getByRole("button", { name: "Citation" })).toBeTruthy();
      expect(within(catalogue).queryByRole("button", { name: "Formule" })).toBeNull();
      await user.clear(recherche);

      /* Depuis un outil, Ctrl+K ouvre toujours la palette de commandes. */
      await user.tab();
      expect(catalogue.contains(document.activeElement)).toBe(true);
      await user.keyboard("{Control>}k{/Control}");
      expect(
        await screen.findByRole("dialog", { name: "Palette de commandes" }),
      ).toBeTruthy();
    });
  });

  it("dialogue « Formule » : ses touches restent au dialogue, et Échap ne replie pas le panneau des questions", async () => {
    const user = userEvent.setup();
    await withDesktop(async () => {
      open("/note/n-plan");
      const declencheur = await screen.findByRole("button", { name: "Tous les outils" });
      await user.click(declencheur);
      await user.click(
        within(await screen.findByRole("dialog", { name: "Tous les outils" })).getByRole("button", {
          name: "Formule",
        }),
      );
      const dialogue = await screen.findByRole("dialog", { name: "Insérer une formule" });
      expect(panneauOuvert()).toBe("true");

      const page = écouteDeLaPage();
      try {
        /* Le focus sur un bouton du dialogue : « n » ne crée pas de note. */
        await user.tab();
        expect(document.activeElement).toBe(
          within(dialogue).getByRole("button", { name: "Annuler" }),
        );
        await user.keyboard("n");
        expect(window.location.pathname).toBe("/note/n-plan");
        expect(screen.getByRole("dialog", { name: "Insérer une formule" })).toBeTruthy();

        /* Échap referme le dialogue, lui seul. */
        await user.keyboard("{Escape}");
        await waitFor(() => {
          expect(screen.queryByRole("dialog", { name: "Insérer une formule" })).toBeNull();
        });
        expect(panneauOuvert()).toBe("true");
        await waitFor(() => expect(document.activeElement).toBe(declencheur));

        /* Ni la touche nue, ni Échap, ni même Tab : la page n’a rien entendu. */
        expect(page.entendues).toEqual([]);
      } finally {
        page.fermer();
      }
    });
  });

  /** Tab tourne dans la surface : le focus n’en sort jamais. */
  const tabTourne = async (
    user: ReturnType<typeof userEvent.setup>,
    surface: HTMLElement,
    fois: number,
  ) => {
    for (let i = 0; i < fois; i += 1) {
      await user.tab();
      expect(surface.contains(document.activeElement)).toBe(true);
    }
  };

  it("palette de commandes : Échap la referme sans replier le panneau, et rend le focus à la note", async () => {
    const user = userEvent.setup();
    await withDesktop(async () => {
      open("/note/n-plan");
      await waitFor(() => expect(panneauOuvert()).toBe("true"));
      const prose = await screen.findByLabelText("Contenu de la note");
      await user.click(prose);

      await user.keyboard("{Control>}k{/Control}");
      const palette = await screen.findByRole("dialog", { name: "Palette de commandes" });
      await waitFor(() =>
        expect(document.activeElement).toBe(
          within(palette).getByRole("textbox", { name: "Chercher une commande" }),
        ),
      );

      /* Plus d’un tour complet : le focus ne passe jamais derrière le voile. */
      await tabTourne(user, palette, 90);

      const page = écouteDeLaPage();
      try {
        /* Sur « Fermer », un bouton : « n » est un raccourci de la page — il
           ne crée pas de note pendant qu’on choisit une commande. */
        within(palette).getByRole("button", { name: "Fermer" }).focus();
        await user.keyboard("n");
        expect(window.location.pathname).toBe("/note/n-plan");
        expect(screen.getByRole("dialog", { name: "Palette de commandes" })).toBeTruthy();

        /* Échap referme la palette, lui seul : ni le panneau, ni le focus du
           bouton « Questions ». On revient à la note, où l’on écrit. */
        await user.keyboard("{Escape}");
        await waitFor(() =>
          expect(screen.queryByRole("dialog", { name: "Palette de commandes" })).toBeNull(),
        );
        expect(panneauOuvert()).toBe("true");
        expect(page.entendues).toEqual([]);
        await waitFor(() => expect(prose.contains(document.activeElement)).toBe(true));
      } finally {
        page.fermer();
      }
    });
  });

  it("barre de recherche : Échap la referme sans replier le panneau, et rend le focus à la note", async () => {
    const user = userEvent.setup();
    await withDesktop(async () => {
      open("/note/n-plan");
      await waitFor(() => expect(panneauOuvert()).toBe("true"));
      const prose = await screen.findByLabelText("Contenu de la note");
      await user.click(prose);

      await user.keyboard("{Control>}f{/Control}");
      const barre = await screen.findByRole("search", { name: "Rechercher dans la note" });
      const champ = within(barre).getByLabelText("Texte à chercher");
      await waitFor(() => expect(document.activeElement).toBe(champ));

      const page = écouteDeLaPage();
      try {
        /* Dans le champ, on écrit : la page entend les lettres et les ignore. */
        await user.type(champ, "article");
        expect(page.entendues).toEqual(["a", "r", "t", "i", "c", "l", "e"]);
        page.entendues.length = 0;

        /* Sur « Fermer la recherche », un bouton : « n » ne crée pas de note. */
        within(barre).getByRole("button", { name: "Fermer la recherche" }).focus();
        await user.keyboard("n");
        expect(window.location.pathname).toBe("/note/n-plan");
        expect(screen.getByRole("search", { name: "Rechercher dans la note" })).toBeTruthy();

        /* Échap referme la barre, depuis un bouton comme depuis un champ. */
        await user.keyboard("{Escape}");
        await waitFor(() =>
          expect(screen.queryByRole("search", { name: "Rechercher dans la note" })).toBeNull(),
        );
        expect(panneauOuvert()).toBe("true");
        expect(page.entendues).toEqual([]);
        await waitFor(() => expect(prose.contains(document.activeElement)).toBe(true));
      } finally {
        page.fermer();
      }
    });
  });

  it("sélecteur d’icône : Échap le referme et rend le focus au déclencheur ; ses touches restent dedans", async () => {
    const user = userEvent.setup();
    await withDesktop(async () => {
      open("/note/n-plan");
      await waitFor(() => expect(panneauOuvert()).toBe("true"));
      const declencheur = await screen.findByRole("button", { name: "Tous les outils" });
      await user.click(declencheur);
      await user.click(
        within(await screen.findByRole("dialog", { name: "Tous les outils" })).getByRole("button", {
          name: "Icône",
        }),
      );
      const sélecteur = await screen.findByRole("dialog", { name: "Sélecteur d’icône" });
      await waitFor(() =>
        expect(screen.queryByRole("dialog", { name: "Tous les outils" })).toBeNull(),
      );

      await tabTourne(user, sélecteur, 14);

      const page = écouteDeLaPage();
      try {
        /* Sur un bouton du sélecteur : « n » ne crée pas de note. */
        within(sélecteur).getByRole("button", { name: "Encadré avec icône" }).focus();
        await user.keyboard("n");
        expect(window.location.pathname).toBe("/note/n-plan");
        expect(screen.getByRole("dialog", { name: "Sélecteur d’icône" })).toBeTruthy();

        /* Échap referme le sélecteur — il ne restait jusqu’ici que la croix —,
           lui seul, et le focus revient au bouton qui a ouvert le catalogue. */
        await user.keyboard("{Escape}");
        await waitFor(() =>
          expect(screen.queryByRole("dialog", { name: "Sélecteur d’icône" })).toBeNull(),
        );
        expect(panneauOuvert()).toBe("true");
        expect(page.entendues).toEqual([]);
        await waitFor(() => expect(document.activeElement).toBe(declencheur));
      } finally {
        page.fermer();
      }
    });
  });

  it("une composition en cours (saisie avec IME) : Échap l’annule, il ne referme pas la surface", async () => {
    const user = userEvent.setup();
    await withDesktop(async () => {
      open("/note/n-plan");
      const prose = await screen.findByLabelText("Contenu de la note");
      const declencheur = await screen.findByRole("button", { name: "Tous les outils" });
      await user.click(declencheur);
      const catalogue = await screen.findByRole("dialog", { name: "Tous les outils" });

      const page = écouteDeLaPage();
      try {
        fireEvent.keyDown(within(catalogue).getByLabelText("Filtrer les outils"), {
          key: "Escape",
          isComposing: true,
        });
        expect(screen.getByRole("dialog", { name: "Tous les outils" })).toBeTruthy();

        await user.click(within(catalogue).getByRole("button", { name: "Formule" }));
        const dialogue = await screen.findByRole("dialog", { name: "Insérer une formule" });
        fireEvent.keyDown(within(dialogue).getByLabelText("Formule (syntaxe LaTeX)"), {
          key: "Escape",
          isComposing: true,
        });
        expect(screen.getByRole("dialog", { name: "Insérer une formule" })).toBeTruthy();
        await user.keyboard("{Escape}");
        await waitFor(() =>
          expect(screen.queryByRole("dialog", { name: "Insérer une formule" })).toBeNull(),
        );
        page.entendues.length = 0;

        await user.keyboard("{Control>}k{/Control}");
        const palette = await screen.findByRole("dialog", { name: "Palette de commandes" });
        fireEvent.keyDown(within(palette).getByRole("textbox", { name: "Chercher une commande" }), {
          key: "Escape",
          isComposing: true,
        });
        expect(screen.getByRole("dialog", { name: "Palette de commandes" })).toBeTruthy();
        await user.keyboard("{Escape}");
        await waitFor(() =>
          expect(screen.queryByRole("dialog", { name: "Palette de commandes" })).toBeNull(),
        );
        page.entendues.length = 0;

        (prose as HTMLElement).focus();
        await user.keyboard("{Control>}f{/Control}");
        const barre = await screen.findByRole("search", { name: "Rechercher dans la note" });
        /* Ctrl+F, pressé depuis la note, est à la page : le témoin repart de
           zéro une fois la barre ouverte. */
        page.entendues.length = 0;
        fireEvent.keyDown(within(barre).getByLabelText("Texte à chercher"), {
          key: "Escape",
          isComposing: true,
        });
        expect(screen.getByRole("search", { name: "Rechercher dans la note" })).toBeTruthy();

        /* Les quatre Échap d’une composition sont restés à leur surface. */
        expect(page.entendues).toEqual([]);
        expect(panneauOuvert()).toBe("true");
      } finally {
        page.fermer();
      }
    });
  });
});
