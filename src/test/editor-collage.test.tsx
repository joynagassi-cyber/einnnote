import { beforeEach, describe, expect, it } from "vitest";
import { act, cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import App from "@/App";
import { demoContent } from "@/test/fixtures";
import { useContentStore } from "@/stores/useContentStore";
import { useAppStore, DEFAULT_SETTINGS } from "@/stores/useAppStore";
import { useLibraryFilters } from "@/stores/useLibraryFilters";
import { useDisplayStore } from "@/stores/useDisplayStore";
import { useSessionStore } from "@/stores/useSessionStore";
import { DEFAULT_FILTERS } from "@/lib/libraryFilters";
import { activeDomternalEditor } from "@/lib/editor/domternal/bridge";
import { indexOfInNote, selectInNote, typeInNote } from "@/test/typing";

/**
 * Coller plusieurs paragraphes dans un item de liste ou de tâche.
 *
 * L’éditeur les range alors dans le même item (le schéma autorise
 * `paragraph block*`). Or un bloc sauvegardé n’a qu’un paragraphe : la
 * sauvegarde ne retenait que le premier, et le reste du collage — parfois le
 * texte d’origine de la tâche — disparaissait à la réouverture.
 */

function open(path: string) {
  window.history.pushState({}, "", path);
  return render(<App />);
}

/** Ferme la note puis la rouvre : l’éditeur repart du HTML régénéré depuis le magasin. */
async function reopen(path: string) {
  cleanup();
  window.history.pushState({}, "", path);
  render(<App />);
  return (await screen.findByLabelText("Contenu de la note")) as HTMLElement;
}

const blocksOf = (noteId: string) =>
  useContentStore.getState().notes.find((note) => note.id === noteId)!.blocks;

const TEXTE = "Relire la synthèse";
const COLLÉ = ["alpha", "beta"];
const HTML_COLLÉ = "<p>alpha</p><p>beta</p>";

type User = ReturnType<typeof userEvent.setup>;

/* Les blocs de l’item créé et de ce qui y est collé (`n-plan` a déjà six puces). */
const items = () =>
  blocksOf("n-plan").filter(
    (block) => block.html.includes(TEXTE) || COLLÉ.some((mot) => block.html === mot),
  );

/** Un item unique, à part (après le premier titre), converti par la barre. */
async function créerUnItem(user: User, bouton: string) {
  open("/note/n-plan");
  const prose = await screen.findByLabelText("Contenu de la note");
  (prose as HTMLElement).focus();
  const titre = "3. Lire un article scientifique";
  selectInNote(indexOfInNote(titre) + titre.length, indexOfInNote(titre) + titre.length);
  typeInNote(`\n${TEXTE}`);
  await waitFor(() => {
    expect(items()).toHaveLength(1);
  });

  const barre = await screen.findByRole("toolbar", { name: "Mise en forme" });
  await user.click(within(barre).getByRole("button", { name: bouton }));
  await waitFor(() => {
    expect(items()[0]?.[bouton === "Case à cocher" ? "task" : "bullet"]).toBe(true);
  });
}

/* Curseur puis collage, comme un vrai collage dans l’éditeur. Sans événement,
   ProseMirror en fabrique un `ClipboardEvent` — que jsdom ne définit pas. */
function coller(à: "début" | "fin") {
  const début = indexOfInNote(TEXTE);
  const pos = à === "début" ? début : début + TEXTE.length;
  selectInNote(pos, pos);
  act(() => {
    activeDomternalEditor()!.view.pasteHTML(HTML_COLLÉ, new Event("paste") as unknown as ClipboardEvent);
  });
}

const textes = () => items().map((block) => block.html);

/** Le magasin a fini de suivre l’éditeur (350 ms de retard). */
async function attendre(attendu: string[]) {
  await waitFor(() => {
    expect(textes()).toEqual(attendu);
  });
}

function intègre() {
  const ids = blocksOf("n-plan").map((block) => block.id);
  for (const id of ids) expect(id.length).toBeGreaterThan(0);
  expect(new Set(ids).size).toBe(ids.length);
  expect(items()).toHaveLength(2);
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

describe("Collage dans un item de liste", () => {
  it("sauvegarde les deux paragraphes collés dans une tâche, et les rouvre", async () => {
    const user = userEvent.setup();
    await créerUnItem(user, "Case à cocher");
    coller("fin");
    await attendre([`${TEXTE}${COLLÉ[0]}`, COLLÉ[1]]);
    intègre();
    for (const block of items()) {
      expect(block.task).toBe(true);
      expect(block.checked).toBe(false);
    }
    const sauvegardés = items().map((block) => block.id);

    const prose = await reopen("/note/n-plan");
    const lignes = [...prose.querySelectorAll('li[data-type="taskItem"]')];
    expect(lignes.map((ligne) => ligne.textContent)).toEqual([`${TEXTE}${COLLÉ[0]}`, COLLÉ[1]]);
    expect(lignes.map((ligne) => ligne.getAttribute("data-block-id"))).toEqual(sauvegardés);
    await attendre([`${TEXTE}${COLLÉ[0]}`, COLLÉ[1]]);
    expect(items().map((block) => block.id)).toEqual(sauvegardés);
  });

  it("sauvegarde les deux paragraphes collés dans une puce, et les rouvre", async () => {
    const user = userEvent.setup();
    await créerUnItem(user, "Liste à puces");
    coller("fin");
    await attendre([`${TEXTE}${COLLÉ[0]}`, COLLÉ[1]]);
    intègre();
    for (const block of items()) {
      expect(block.bullet).toBe(true);
      expect(block.task).toBeFalsy();
    }

    /* Rouvertes, les deux puces rejoignent la liste qui les suit. */
    const prose = await reopen("/note/n-plan");
    const premières = [...prose.querySelectorAll(".ProseMirror > ul > li")].slice(0, 2);
    expect(premières.map((ligne) => ligne.textContent)).toEqual([`${TEXTE}${COLLÉ[0]}`, COLLÉ[1]]);
    await attendre([`${TEXTE}${COLLÉ[0]}`, COLLÉ[1]]);
  });

  it("ne perd pas le texte d’origine quand on colle au début d’une tâche", async () => {
    const user = userEvent.setup();
    await créerUnItem(user, "Case à cocher");
    coller("début");
    await attendre([COLLÉ[0], `${COLLÉ[1]}${TEXTE}`]);
    intègre();

    const prose = await reopen("/note/n-plan");
    const lignes = [...prose.querySelectorAll('li[data-type="taskItem"]')];
    expect(lignes.map((ligne) => ligne.textContent)).toEqual([COLLÉ[0], `${COLLÉ[1]}${TEXTE}`]);
    await attendre([COLLÉ[0], `${COLLÉ[1]}${TEXTE}`]);
  });

  it("laisse un collage ordinaire, hors liste, tel quel", async () => {
    open("/note/n-plan");
    const prose = await screen.findByLabelText("Contenu de la note");
    (prose as HTMLElement).focus();
    const titre = "3. Lire un article scientifique";
    selectInNote(indexOfInNote(titre) + titre.length, indexOfInNote(titre) + titre.length);
    typeInNote(`\n${TEXTE}`);
    await waitFor(() => {
      expect(items()).toHaveLength(1);
    });
    const avant = blocksOf("n-plan").length;

    coller("fin");
    /* Hors liste, l’éditeur crée un paragraphe à part : un bloc de plus, rien d’autre. */
    await attendre([`${TEXTE}${COLLÉ[0]}`, COLLÉ[1]]);
    expect(blocksOf("n-plan")).toHaveLength(avant + 1);
    for (const block of items()) {
      expect(block.kind).toBe("p");
      expect(block.bullet).toBe(false);
      expect(block.task).toBeFalsy();
    }
    const ids = blocksOf("n-plan").map((block) => block.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
});
