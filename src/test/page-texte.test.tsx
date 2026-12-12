import { readFileSync } from "node:fs";
import { join } from "node:path";
import { beforeEach, describe, expect, it } from "vitest";
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import App from "@/App";
import { demoContent } from "@/test/fixtures";
import { useAppStore, DEFAULT_SETTINGS } from "@/stores/useAppStore";
import { useContentStore } from "@/stores/useContentStore";
import { useDisplayStore } from "@/stores/useDisplayStore";
import { useLibraryFilters } from "@/stores/useLibraryFilters";
import { useSessionStore } from "@/stores/useSessionStore";
import { DEFAULT_FILTERS } from "@/lib/libraryFilters";
import { caretAtEndOfNote, indexOfInNote, selectInNote } from "@/test/typing";
import { EINNOTE_COMPACT_TOOLBAR_ROWS } from "@/lib/editor/domternal/toolbarLayout";

const css = ["index.css", "lib/editor/domternal/domternal.css"]
  .map((file) => readFileSync(join(process.cwd(), "src", file), "utf8"))
  .join("\n");

function rule(selector: string): string {
  const source = css.replace(/\/\*[\s\S]*?\*\//g, "");
  const bodies: string[] = [];
  const pattern = /\{([^{}]*)\}/g;
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(source)) !== null) {
    const before = source.slice(0, match.index);
    const cut = Math.max(
      before.lastIndexOf("}"),
      before.lastIndexOf("{"),
      before.lastIndexOf(";"),
    );
    const selectors = before
      .slice(cut + 1)
      .split(",")
      .map((item) => item.trim());
    if (selectors.includes(selector)) bodies.push(match[1]);
  }
  return bodies.join("\n");
}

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

describe("La page de texte Domternal", () => {
  it("n’enferme plus le texte dans un cadre", () => {
    expect(rule(".einnote-editor-shell .dm-editor")).toMatch(/border:\s*0/);
    expect(rule(".einnote-editor-shell .dm-editor .ProseMirror")).toMatch(
      /overflow:\s*visible/,
    );
  });

  it("répartit la barre sans comprimer ni masquer ses commandes", () => {
    expect(rule(".editor-bar.einnote-toolbar-sticky")).toMatch(/overflow:\s*visible/);
    expect(rule(".editor-bar.einnote-toolbar-sticky .dm-toolbar")).toMatch(
      /flex-wrap:\s*wrap/,
    );
    expect(rule(".editor-bar.einnote-toolbar-sticky .dm-toolbar-button")).toMatch(
      /flex-shrink:\s*0/,
    );
    expect(css).not.toMatch(
      /einnote-toolbar-sticky \[aria-label="(?:Tableau|Insérer une image|Lien web|Type de bloc|Case à cocher|Annuler|Rétablir)"\][^{]*\{\s*display:\s*none/,
    );
  });

  it("réserve une gouttière distincte pour les contrôles et les marqueurs", () => {
    expect(rule(".einnote-editor-shell .dm-editor .ProseMirror")).toMatch(
      /padding:\s*4px 0 18px var\(--dm-block-handle-gutter\)/,
    );
    /* La gouttière se déclare là où le thème pose la sienne (`.dm-editor`) :
       héritée de la coquille, elle était écrasée et ne s’appliquait jamais. */
    expect(rule(".einnote-editor-shell .dm-editor")).toMatch(
      /--dm-block-handle-gutter:\s*3\.75rem/,
    );
    expect(rule(".einnote-editor-shell .dm-editor .ProseMirror ul")).toMatch(
      /padding-left:\s*2\.25rem/,
    );
    expect(rule(".einnote-editor-shell .dm-editor .ProseMirror ol")).toMatch(
      /padding-left:\s*2\.25rem/,
    );
    /* « 10. » doit tenir entre la poignée et le texte ; la poignée, elle,
       reste un contrôle : fond et contour, jamais une puce. */
    expect(rule(".einnote-editor-shell .dm-block-handle")).toMatch(/background:\s*var\(--surface\)/);
    expect(rule(".einnote-editor-shell .dm-block-handle")).toMatch(/gap:\s*0/);
    /* « + » et la prise de déplacement sont des cibles d’au moins 24 × 24 px,
       dans toutes les déclarations (bureau, téléphone). */
    const boutons = rule(".einnote-editor-shell .dm-block-handle-btn");
    const dimensions = boutons.match(/(?:width|height):\s*[\d.]+rem/g) ?? [];
    expect(dimensions.length).toBeGreaterThanOrEqual(3);
    for (const declaration of dimensions) {
      expect(Number(/([\d.]+)rem/.exec(declaration)![1])).toBeGreaterThanOrEqual(1.5);
    }
  });

  it("laisse au thème le type des marqueurs, pour varier selon le niveau", () => {
    const listes = rule(".einnote-editor-shell .dm-editor .ProseMirror ul");
    const numeros = rule(".einnote-editor-shell .dm-editor .ProseMirror ol");
    expect(listes).not.toMatch(/list-style-type/);
    expect(numeros).not.toMatch(/list-style-type/);
  });

  it("tire la taille des contrôles d’une seule variable, par la largeur réelle de la colonne", () => {
    /* Une seule source : la barre. La barre Domternal et « Tous les outils »
       en dérivent, au bureau comme au téléphone. */
    expect(rule(".editor-bar.einnote-toolbar-sticky")).toMatch(/--einnote-control:\s*32px/);
    expect(rule(".editor-bar.einnote-toolbar-sticky .dm-toolbar")).toMatch(
      /--dm-button-size:\s*var\(--einnote-control\)/,
    );
    expect(rule(".editor-bar.einnote-toolbar-sticky .einnote-more-tools-trigger")).toMatch(
      /height:\s*var\(--einnote-control\)/,
    );
    /* Un déclencheur vaut un contrôle et demi : pas de nombre isolé. */
    expect(rule(".editor-bar.einnote-toolbar-sticky")).toMatch(
      /--einnote-trigger:\s*calc\(var\(--einnote-control\) \* 1\.5\)/,
    );
    expect(rule(".editor-bar.einnote-toolbar-sticky .einnote-more-tools-trigger")).toMatch(
      /min-width:\s*var\(--einnote-control\)/,
    );
    /* Aucune règle ne fixe plus la taille par un raccourci isolé. */
    expect(css).not.toMatch(/\.editor-bar\.einnote-toolbar-sticky \.dm-toolbar\s*\{[^}]*--dm-button-size:\s*\d+px/);

    /* Base → `@media` → `@container` : à sélecteur égal, la dernière écrite
       l’emporte. Les seuils suivent le conteneur `einnote-editor`. */
    const media = css.indexOf("@media (max-width: 767px) {\n  .editor-bar.einnote-toolbar-sticky");
    const conteneur = css.indexOf("@container einnote-editor (max-width: 33rem)");
    expect(media).toBeGreaterThan(-1);
    expect(conteneur).toBeGreaterThan(media);
    expect(css.slice(media)).toMatch(/--einnote-control:\s*38px/);
    /* Seuls les libellés visibles s’effacent : jamais une commande. Sans le
       sien, « Tous les outils » prend la largeur d’un déclencheur. */
    expect(css).toMatch(
      /@container einnote-editor \(max-width: 33rem\) \{[^@]*\.editor-bar\.einnote-toolbar-sticky \.einnote-more-tools-label \{\s*display:\s*none/,
    );
    expect(css).toMatch(
      /@container einnote-editor \(max-width: 33rem\) \{[^@]*\.editor-bar\.einnote-toolbar-sticky \.einnote-more-tools-trigger \{\s*width:\s*var\(--einnote-trigger\)/,
    );
    /* Le chevron reste : il tient dès le plancher d’un contrôle. */
    expect(css).not.toMatch(/\.einnote-more-tools-chevron\s*\{/);
  });

  it("aligne chaque rangée de la barre au pixel, sans interligne sous la dernière", () => {
    const rang = rule(".editor-bar.einnote-toolbar-sticky .dm-toolbar");
    /* Chaque groupe commence en haut de sa rangée : un centrage décalait de
       deux pixels ceux dont la boîte portait l’interligne. */
    expect(rang).toMatch(/align-items:\s*flex-start/);
    /* L’interligne suit chaque groupe, le dernier compris — des boîtes de même
       hauteur dans une rangée — et le rang reprend celui du tout dernier, qui
       ne sépare rien. */
    expect(rule(".editor-bar.einnote-toolbar-sticky .dm-toolbar-group")).toMatch(
      /margin-block-end:\s*var\(--einnote-row-gap\)/,
    );
    expect(css).not.toMatch(/\.dm-toolbar-group:not\(:last-child\)/);
    expect(rang).toMatch(/margin-block-end:\s*calc\(-1 \* var\(--einnote-row-gap\)\)/);
    /* Le filet entre deux groupes se centre sur le contrôle, pas sur la
       rangée, qui porte cet interligne. */
    expect(
      rule(".editor-bar.einnote-toolbar-sticky .dm-toolbar-separator:not([data-einnote-break])"),
    ).toMatch(/margin-block-start:\s*calc\(\(var\(--dm-button-size\) - var\(--einnote-rule\)\) \/ 2\)/);
  });

  it("tient la rangée du téléphone, « Tous les outils » compris, dès 320 px", () => {
    /* La largeur d’une cible du téléphone suit une seule formule : un plancher
       (la taille d’un contrôle), la colonne partagée entre les cibles, et un
       plafond (un contrôle et demi). */
    const formules = [
      ...rule(".editor-bar.einnote-toolbar-sticky").matchAll(
        /--einnote-trigger:\s*clamp\(\s*var\(--einnote-control\)\s*,\s*calc\(\(100cqw\s*-\s*(\d+)px\)\s*\/\s*(\d+)\)\s*,\s*calc\(var\(--einnote-control\)\s*\*\s*([\d.]+)\)\s*\)/g,
      ),
    ];
    expect(formules).toHaveLength(1);
    const [, réservé, cibles, ratio] = formules[0].map(Number);

    /* Les cinq déclencheurs de la disposition compacte, et « Tous les outils ». */
    const commandes = EINNOTE_COMPACT_TOOLBAR_ROWS.flat().reduce(
      (total, group) => total + group.items.length,
      0,
    );
    expect(cibles).toBe(commandes + 1);

    /* `--einnote-control` du téléphone (lu dans le test précédent). */
    const contrôle = 38;
    /* Ce que prend le reste de la rangée, hors cibles : l’écart de la barre
       (6), le filet entre les deux groupes (1 + 2 × 4), deux écarts de la barre
       Domternal (2 × 3) et les trois écarts entre les quatre déclencheurs de
       « Mise en forme » (3 × 3). */
    const reste = 30;
    const cible = (colonne: number) =>
      Math.min(Math.max(contrôle, (colonne - réservé) / cibles), contrôle * ratio);

    /* Jusqu’au plafond, la rangée est pleine sans déborder — donc sur une
       seule ligne, de 276 px (une fenêtre de 320 px, la plus petite prise en
       charge) à la colonne la plus large du téléphone. */
    for (let colonne = 276; colonne <= 400; colonne += 1) {
      expect(cible(colonne) * cibles + reste).toBeLessThanOrEqual(colonne);
    }
    expect(cible(276)).toBeCloseTo(40.3, 1);
    expect(cible(346)).toBeCloseTo(52, 5);
    expect(cible(396)).toBe(contrôle * ratio);
  });

  it("garde le panneau de questions hors du flux sur téléphone et tablette", () => {
    expect(css).toMatch(
      /@media \(max-width: 1023\.98px\)\s*\{\s*\.editor-aside\s*\{[^}]*position:\s*fixed/,
    );
  });

  it("ne met le côté des questions dans la colonne qu’à partir de 1180 px", () => {
    expect(css).not.toMatch(/@media \(min-width: 768px\) \{\s*\.editor-aside/);
    expect(css).toMatch(/@media \(min-width: 1180px\) \{\s*\.editor-aside/);
  });

  it("dessine un tableau avec les filets de la page", () => {
    expect(rule(".einnote-editor-shell .dm-editor .ProseMirror td")).toMatch(
      /border:\s*1px solid var\(--line\)/,
    );
    expect(rule(".einnote-editor-shell .dm-editor .ProseMirror table")).toMatch(
      /width:\s*100%/,
    );
  });
});

describe("La couleur du texte", () => {
  it("colore le passage sélectionné et le garde en mémoire", async () => {
    const user = userEvent.setup();
    open("/note/n-plan");

    const from = indexOfInNote("article");
    selectInNote(from, from + "article".length, "user");

    const barre = await screen.findByRole("toolbar", { name: "Mise en forme" });
    await user.click(await within(barre).findByRole("button", { name: "Couleur du texte" }));
    const menu = await within(barre).findByRole("menu");
    const swatches = within(menu).getAllByRole("menuitem");
    const redSwatch =
      swatches.find(
        (btn) => btn.classList.contains("dm-color-swatch") && btn.textContent?.includes("red"),
      ) ?? swatches[1];
    await user.click(redSwatch);

    await waitFor(() => {
      const blocks = blocksOf("n-plan");
      expect(blocks.some((block) => /color:/i.test(block.html))).toBe(true);
    });
  });

  it("revient à la couleur du thème", async () => {
    const user = userEvent.setup();
    open("/note/n-plan");

    const from = indexOfInNote("article");
    selectInNote(from, from + "article".length, "user");
    const barre = await screen.findByRole("toolbar", { name: "Mise en forme" });
    await user.click(await within(barre).findByRole("button", { name: "Couleur du texte" }));
    let menu = await within(barre).findByRole("menu");
    const swatches = within(menu).getAllByRole("menuitem");
    await user.click(swatches[1]);
    await waitFor(() =>
      expect(blocksOf("n-plan").some((block) => /color:/i.test(block.html))).toBe(true),
    );

    selectInNote(from, from + "article".length, "user");
    await user.click(await within(barre).findByRole("button", { name: "Couleur du texte" }));
    menu = await within(barre).findByRole("menu");
    await user.click(within(menu).getByRole("menuitem", { name: "Couleur du thème" }));

    await waitFor(() =>
      expect(blocksOf("n-plan").some((block) => /color:/i.test(block.html))).toBe(false),
    );
  });
});

describe("Les tableaux", () => {
  it("insère un tableau et le garde dans la note", async () => {
    const user = userEvent.setup();
    open("/note/n-plan");
    caretAtEndOfNote();

    await user.click(await screen.findByRole("button", { name: "Tableau" }));

    await waitFor(() => {
      expect(document.querySelector(".ProseMirror table")).not.toBeNull();
    });
    expect(document.querySelectorAll(".ProseMirror table tr").length).toBeGreaterThanOrEqual(2);
    expect(
      document.querySelectorAll(".ProseMirror table td, .ProseMirror table th").length,
    ).toBeGreaterThanOrEqual(4);

    await waitFor(() => {
      expect(blocksOf("n-plan").some((block) => block.table !== undefined)).toBe(true);
    });
    const ids = blocksOf("n-plan").map((block) => block.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("monte les contrôles de bloc (.dm-editor + .dm-block-handle) sans cadre vert de focus", async () => {
    open("/note/n-plan");

    await waitFor(() => {
      const dmEditor = document.querySelector(".einnote-editor-shell .dm-editor");
      expect(dmEditor).not.toBeNull();
      expect(dmEditor?.querySelector(".ProseMirror")).not.toBeNull();
      expect(dmEditor?.querySelector(".dm-block-handle")).not.toBeNull();
    });

    expect(css).toContain(":focus-visible:not(.ProseMirror)");
    /* Le type des marqueurs reste celui du thème (voir « laisse au thème le
       type des marqueurs ») : ici, seule compte la position, hors du flux. */
    expect(rule(".einnote-editor-shell .dm-editor .ProseMirror ul")).toMatch(
      /list-style-position:\s*outside/,
    );
  });
});
