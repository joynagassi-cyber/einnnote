/**
 * Génère `src/lib/editor/domternal/lucideIconSet.ts` : le jeu d’icônes Domternal
 * redessiné avec les tracés de Lucide, au même trait (1,75) que le reste de
 * l’interface.
 *
 *   node scripts/domternal-icons.mjs
 *
 * Le rendu passe par `react-dom/server` ici, à l’occasion de la génération
 * seulement : rien de `react-dom/server` n’arrive dans le bundle client.
 * Une icône absente de la version installée de `lucide-react` arrête le script.
 */
import { writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import * as lucide from "lucide-react";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const target = join(root, "src/lib/editor/domternal/lucideIconSet.ts");

/** Clé Domternal → icône Lucide. */
const DOMTERNAL = {
  // Format en ligne
  textB: "Bold",
  textItalic: "Italic",
  textUnderline: "Underline",
  textStrikethrough: "Strikethrough",
  code: "Code",
  highlighterCircle: "Highlighter",
  textSubscript: "Subscript",
  textSuperscript: "Superscript",
  // Blocs
  paragraph: "Pilcrow",
  textH: "Heading",
  textHOne: "Heading1",
  textHTwo: "Heading2",
  textHThree: "Heading3",
  textHFour: "Heading4",
  quotes: "Quote",
  codeBlock: "SquareCode",
  minus: "Minus",
  list: "List",
  listBullets: "List",
  listNumbers: "ListOrdered",
  listChecks: "ListChecks",
  textAlignLeft: "AlignLeft",
  textAlignCenter: "AlignCenter",
  textAlignRight: "AlignRight",
  textAlignJustify: "AlignJustify",
  // Style du texte
  textAUnderline: "Baseline",
  palette: "Palette",
  textAa: "ALargeSmall",
  textSize: "AArrowUp",
  lineSpacing: "AlignVerticalSpaceAround",
  sigma: "Sigma",
  radical: "Radical",
  // Liens, menus, médias
  link: "Link",
  linkBreak: "Unlink",
  check: "Check",
  prohibit: "Ban",
  caretCircleRight: "ChevronRight",
  image: "Image",
  smiley: "Smile",
  // Général
  textIndent: "IndentIncrease",
  trash: "Trash2",
  textT: "Type",
  textTSlash: "RemoveFormatting",
  arrowCounterClockwise: "Undo2",
  arrowClockwise: "Redo2",
  table: "Table",
  gridNine: "Grid3x3",
  plus: "Plus",
  /* Une poignée de déplacement sans points : à côté des puces d’une liste,
     des points se lisaient comme une puce de plus. */
  dotsSixVertical: "Move",
  dotsThree: "Ellipsis",
  copy: "Copy",
  printer: "Printer",
};

/** Clés qui complètent le jeu Domternal (et non le remplacent). */
const EINNOTE = {
  sparkleIcon: "Sparkles",
  questionIcon: "MessageCircleQuestion",
  noteLinkIcon: "Link2",
  findIcon: "Search",
  indentIcon: "IndentIncrease",
  outdentIcon: "IndentDecrease",
};

const STROKE = 1.75;

/** Intérieur du `<svg>` d’une icône Lucide, balises vides refermées en `/>`. */
function bodyOf(name) {
  const Icon = lucide[name];
  if (!Icon) throw new Error(`Icône Lucide absente : ${name}`);
  const markup = renderToStaticMarkup(
    createElement(Icon, { strokeWidth: STROKE, absoluteStrokeWidth: true }),
  );
  const open = markup.match(/^<svg\b[^>]*>/);
  if (!open || !markup.endsWith("</svg>")) {
    throw new Error(`Rendu inattendu pour ${name}`);
  }
  return markup
    .slice(open[0].length, markup.length - "</svg>".length)
    .replace(/><\/([a-z]+)>/g, "/>");
}

const quote = (value) => `'${value.replaceAll("\\", "\\\\").replaceAll("'", "\\'")}'`;

function constant(constName, doc, specs) {
  const lines = Object.entries(specs).map(
    ([key, name]) => `  ${key}: ["${name}", ${quote(bodyOf(name))}],`,
  );
  return `/** ${doc} */\nconst ${constName} = {\n${lines.join("\n")}\n} satisfies Record<string, readonly [string, string]>;`;
}

const source = `/* --------------------------------------------------------------------------
 *  Fichier généré par \`node scripts/domternal-icons.mjs\` — ne pas éditer à la main.
 *
 *  Les icônes de Domternal, redessinées avec les tracés de Lucide (licence ISC)
 *  au trait ${STROKE}, comme le reste de l’interface. Chaque entrée donne le
 *  nom de l’icône Lucide d’origine, puis l’intérieur du <svg>.
 * -------------------------------------------------------------------------- */
import type { IconSet } from "@domternal/core";

const svg = (body: string): string =>
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${STROKE}" stroke-linecap="round" stroke-linejoin="round">' +
  body +
  "</svg>";

const toIconSet = (specs: Record<string, readonly [string, string]>): IconSet =>
  Object.fromEntries(
    Object.entries(specs).map(([key, [, body]]) => [key, svg(body)]),
  );

${constant("DOMTERNAL_ICONS", "Remplace le jeu par défaut de Domternal, clé pour clé.", DOMTERNAL)}

${constant("EINNOTE_ICONS", "Les gestes propres à Einnote (question, renvoi [[note]], recherche…).", EINNOTE)}

/** Jeu Domternal complet, au trait Lucide. */
export const LUCIDE_ICON_SET: IconSet = toIconSet(DOMTERNAL_ICONS);

/** Icônes des commandes ajoutées par Einnote. */
export const EINNOTE_ICON_SET: IconSet = toIconSet(EINNOTE_ICONS);
`;

writeFileSync(target, source);
console.log(
  `${Object.keys(DOMTERNAL).length} icônes Domternal, ${Object.keys(EINNOTE).length} icônes Einnote → ${target}`,
);
