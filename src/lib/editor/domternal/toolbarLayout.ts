import type { ToolbarLayoutEntry } from "@domternal/core";

/**
 * Composition de la barre d’outils, déclarée rangée par rangée.
 *
 * `DomternalToolbar` n’accepte qu’une liste à plat dont les `"|"` tracent un
 * filet entre deux groupes. En gardant ici la connaissance des rangées, la
 * feuille de style peut forcer le retour à la ligne au bon endroit et chaque
 * groupe reçoit un nom accessible — Domternal les appelle sinon `layout-0`,
 * `layout-1`…
 */

/** Un groupe de commandes : un filet le sépare du groupe suivant. */
export interface ToolbarGroupSpec {
  /** Nom accessible du groupe (`role="group"`). */
  label: string;
  items: ToolbarLayoutEntry[];
}

/** Une rangée de la barre. */
export type ToolbarRow = ToolbarGroupSpec[];

const BLOCK_STYLE: ToolbarLayoutEntry = {
  dropdown: "Style du texte",
  icon: "textAa",
  items: ["bold", "italic", "underline", "strike", "code", "clearFormatting"],
};

const LISTS: ToolbarLayoutEntry = {
  dropdown: "Listes",
  icon: "listBullets",
  items: ["bulletList", "orderedList", "taskList"],
};

const INSERT: ToolbarLayoutEntry = {
  dropdown: "Insérer",
  icon: "plus",
  items: ["link", "image", "table"],
};

const ALIGNMENT: ToolbarLayoutEntry = {
  dropdown: "Alignement",
  icon: "textAlignLeft",
  items: ["alignLeft", "alignCenter", "alignRight", "justify"],
  dynamicIcon: true,
};

/**
 * Bureau : deux rangées courtes, de même longueur, plutôt qu’une longue
 * rangée qui se replie au hasard de la largeur.
 *
 *   Question │ Type de bloc · gras · italique · souligné │ couleur · surligner
 *   Listes   │ alignement                              │ insérer · historique
 *
 * Les retraits et les actions plus rares restent dans « Tous les outils ».
 */
export const EINNOTE_TOOLBAR_ROWS: ToolbarRow[] = [
  [
    { label: "Question", items: ["askQuestion"] },
    { label: "Style de texte", items: ["heading", "bold", "italic", "underline"] },
    { label: "Couleur et surlignage", items: ["textColor", "highlight"] },
  ],
  [
    { label: "Listes", items: ["bulletList", "orderedList", "taskList"] },
    { label: "Alignement", items: [ALIGNMENT] },
    { label: "Insertion", items: ["link", "image", "table"] },
    { label: "Historique", items: ["undo", "redo"] },
  ],
];

/**
 * Téléphone : une seule rangée de six points d’entrée, chacun ouvrant toute
 * sa famille de commandes. « Créer une question » n’y figure pas : le bouton
 * est inutilisable sans sélection, et la sélection ouvre déjà le menu bulle.
 */
export const EINNOTE_COMPACT_TOOLBAR_ROWS: ToolbarRow[] = [
  [
    { label: "Type de bloc", items: ["heading"] },
    { label: "Mise en forme", items: [BLOCK_STYLE, "highlight", LISTS, INSERT] },
  ],
];

/** Aplatit les rangées en la disposition qu’attend `DomternalToolbar`. */
export function toolbarLayoutOf(rows: ToolbarRow[]): ToolbarLayoutEntry[] {
  return rows.flat().flatMap((group, index) =>
    index === 0 ? group.items : ["|", ...group.items],
  );
}

/** Indices du premier groupe de chaque rangée, dans la liste aplatie. */
function rowStarts(rows: ToolbarRow[]): Set<number> {
  const starts = new Set<number>();
  let index = 0;
  for (const row of rows) {
    starts.add(index);
    index += row.length;
  }
  return starts;
}

/**
 * Nomme les groupes de la barre et marque les filets qui séparent deux
 * rangées : la feuille les étire sur toute la largeur, ce qui force le retour
 * à la ligne à l’endroit voulu.
 *
 * Sans effet si la barre rendue ne correspond pas, groupe pour groupe, à la
 * disposition déclarée : un nom faux vaut moins qu’un nom générique.
 */
export function structureToolbar(bar: HTMLElement, rows: ToolbarRow[]): void {
  const toolbar = bar.querySelector<HTMLElement>(".dm-toolbar");
  if (!toolbar) return;
  const children = Array.from(toolbar.children);
  const separators = children.filter((element) =>
    element.classList.contains("dm-toolbar-separator"),
  );
  /* Toute marque d’une disposition précédente disparaît d’abord : une
     rupture qui ne serait plus la bonne forcerait une ligne vide. */
  for (const separator of separators) separator.removeAttribute("data-einnote-break");

  const groups = children.filter(
    (element): element is HTMLElement => element.classList.contains("dm-toolbar-group"),
  );
  const specs = rows.flat();
  const matches =
    groups.length === specs.length &&
    specs.every((spec, index) => groups[index].children.length === spec.items.length);
  if (!matches) return;

  const starts = rowStarts(rows);
  specs.forEach((spec, index) => {
    const group = groups[index];
    group.setAttribute("aria-label", spec.label);
    group.setAttribute("lang", "fr");
    const previous = group.previousElementSibling;
    if (index > 0 && starts.has(index) && previous?.classList.contains("dm-toolbar-separator")) {
      previous.setAttribute("data-einnote-break", "");
    }
  });
}
