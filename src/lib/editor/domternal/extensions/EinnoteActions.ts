import {
  Extension,
  defaultIcons,
  indentBlockAsListChild,
  outdentBlockFromListItem,
  type IconSet,
} from "@domternal/core";
import { CALLOUT_ICON_SVG } from "@/lib/editor/domternal/extensions/Callout";

const SPARKLE_SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="M11.017 2.814a1 1 0 0 1 1.966 0l1.051 5.558a2 2 0 0 0 1.594 1.594l5.558 1.051a1 1 0 0 1 0 1.966l-5.558 1.051a2 2 0 0 0-1.594 1.594l-1.051 5.558a1 1 0 0 1-1.966 0l-1.051-5.558a2 2 0 0 0-1.594-1.594l-5.558-1.051a1 1 0 0 1 0-1.966l5.558-1.051a2 2 0 0 0 1.594-1.594z"/><path d="M20 2v4"/><path d="M22 4h-4"/><circle cx="4" cy="20" r="2"/></svg>';

const QUESTION_SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14"/><path d="M12 5v14"/></svg>';

const NOTE_LINK_SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/></svg>';

const FIND_SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="m21 21-4.34-4.34"/><circle cx="11" cy="11" r="8"/></svg>';

const INDENT_SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="M21 5H11"/><path d="M21 12H11"/><path d="M21 19H11"/><path d="m3 8 4 4-4 4"/></svg>';

const OUTDENT_SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="M21 5H11"/><path d="M21 12H11"/><path d="M21 19H11"/><path d="m7 8-4 4 4 4"/></svg>';

declare module "@domternal/core" {
  interface RawCommands {
    askQuestion: () => () => boolean;
    indentBlock: () => () => boolean;
    outdentBlock: () => () => boolean;
  }
  interface EditorEvents {
    openNoteLink: Record<string, never>;
    askQuestion: Record<string, never>;
    openFind: Record<string, never>;
    openIconPicker: Record<string, never>;
    insertImage: Record<string, never>;
    editImage: Record<string, never>;
  }
}

export const EINNOTE_TOOLBAR_ICONS: IconSet = {
  ...defaultIcons,
  calloutBox: CALLOUT_ICON_SVG,
  sparkleIcon: SPARKLE_SVG,
  questionIcon: QUESTION_SVG,
  noteLinkIcon: NOTE_LINK_SVG,
  findIcon: FIND_SVG,
  indentIcon: INDENT_SVG,
  outdentIcon: OUTDENT_SVG,
};

/**
 * Pont entre les gestes propres à Einnote (question Cornell, renvoi [[note]],
 * indentation, recherche dans la note) et la barre d’outils / menu contextuel Domternal.
 */
export const EinnoteActions = Extension.create({
  name: "einnoteActions",

  addCommands() {
    return {
      askQuestion:
        () =>
        ({ state, dispatch }) => {
          if (state.selection.empty) return false;
          if (dispatch) {
            this.editor.emit("askQuestion", {});
          }
          return true;
        },
      indentBlock:
        () =>
        ({ state, dispatch }) =>
          indentBlockAsListChild(state, dispatch),
      outdentBlock:
        () =>
        ({ state, dispatch }) =>
          outdentBlockFromListItem(state, dispatch),
    };
  },

  addToolbarItems() {
    return [
      {
        type: "button",
        name: "noteLink",
        command: "focus",
        icon: "noteLinkIcon",
        label: "Lier une note",
        tooltip: "Lier une note ([[Titre]])",
        group: "insert",
        priority: 125,
        emitEvent: "openNoteLink",
      },
      {
        type: "button",
        name: "askQuestion",
        command: "askQuestion",
        icon: "questionIcon",
        label: "Créer une question",
        tooltip: "Créer une question à partir de la sélection (Alt+Q)",
        group: "utilities",
        priority: 120,
        toolbar: true,
        bubbleMenu: "text",
      },
      {
        type: "button",
        name: "outdentBlock",
        command: "outdentBlock",
        icon: "outdentIcon",
        label: "Désindenter",
        tooltip: "Désindenter (Maj+Tab)",
        group: "lists",
        priority: 118,
      },
      {
        type: "button",
        name: "indentBlock",
        command: "indentBlock",
        icon: "indentIcon",
        label: "Indenter",
        tooltip: "Indenter (Tab)",
        group: "lists",
        priority: 117,
      },
      {
        type: "button",
        name: "findReplace",
        command: "focus",
        icon: "findIcon",
        label: "Chercher dans la note",
        tooltip: "Chercher et remplacer (Ctrl+F)",
        group: "utilities",
        priority: 110,
        emitEvent: "openFind",
      },
    ];
  },

  addFloatingMenuItems() {
    return [
      {
        name: "noteLink",
        label: "Lien vers une note",
        description: "Insérer un renvoi [[Titre]] vers une autre note",
        icon: "noteLinkIcon",
        group: "Media",
        groupLabel: "Médias et extras",
        priority: 175,
        keywords: ["lien", "note", "renvoi", "wiki", "[["],
        command: (editor) => {
          editor.emit("openNoteLink", {});
        },
      },
    ];
  },
});
