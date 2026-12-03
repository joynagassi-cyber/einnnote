import type { EditorConfig } from "@editorjs/editorjs";
import Marker from "@editorjs/marker";
import InlineCode from "@editorjs/inline-code";
import Underline from "@editorjs/underline";
import { ParagraphTool, HeaderTool, QuoteTool, DelimiterTool } from "./text";
import { OutlineItemTool } from "./outline";
import { TableTool } from "./table";

/** Les outils retenus après revue d’`awesome-editorjs`. */
export const editorTools = {
  paragraph: { class: ParagraphTool, inlineToolbar: true },
  header: {
    class: HeaderTool,
    inlineToolbar: true,
    config: { levels: [1, 2, 3], defaultLevel: 2, placeholder: "Titre" },
  },
  quote: {
    class: QuoteTool,
    inlineToolbar: true,
    config: {
      quotePlaceholder: "Citation",
      captionPlaceholder: "Auteur (facultatif)",
      defaultAlignment: "left",
    },
  },
  delimiter: { class: DelimiterTool },
  outline_item: { class: OutlineItemTool, inlineToolbar: true },
  table: {
    class: TableTool,
    inlineToolbar: true,
    config: { rows: 2, cols: 2, withHeadings: false },
  },
  marker: { class: Marker },
  inlineCode: { class: InlineCode },
  underline: { class: Underline },
} as unknown as EditorConfig["tools"];

export const inlineToolbar = [
  "bold",
  "italic",
  "underline",
  "marker",
  "inlineCode",
  "link",
];

/** Les noms affichés dans le `+` et le menu de conversion. */
export const i18n = {
  messages: {
    toolNames: {
      Text: "Texte",
      Heading: "Titre",
      Quote: "Citation",
      Delimiter: "Filet",
      Table: "Tableau",
      Marker: "Surligner",
      "Inline Code": "Code en ligne",
      Underline: "Souligner",
      Bold: "Gras",
      Italic: "Italique",
      Link: "Lien",
      "Convert to": "Convertir en",
    },
    tools: {
      paragraph: { Placeholder: "Écrivez…" },
      header: { "Heading 1": "Titre 1", "Heading 2": "Titre 2", "Heading 3": "Titre 3" },
      quote: { "Enter a quote": "Citation", "Enter a caption": "Auteur (facultatif)" },
      table: {
        "Add row above": "Insérer une ligne au-dessus",
        "Add row below": "Insérer une ligne en dessous",
        "Add column to left": "Insérer une colonne à gauche",
        "Add column to right": "Insérer une colonne à droite",
        "Delete row": "Supprimer la ligne",
        "Delete column": "Supprimer la colonne",
        "With headings": "Avec en-têtes",
        "Without headings": "Sans en-têtes",
      },
    },
    blockTunes: {
      delete: { Delete: "Supprimer", "Click to delete": "Confirmer la suppression" },
      moveUp: { "Move up": "Monter" },
      moveDown: { "Move down": "Descendre" },
    },
  },
};

export { ParagraphTool, HeaderTool, QuoteTool, DelimiterTool, OutlineItemTool, TableTool };