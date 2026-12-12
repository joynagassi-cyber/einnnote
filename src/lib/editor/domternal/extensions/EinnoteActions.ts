import {
  Extension,
  indentBlockAsListChild,
  outdentBlockFromListItem,
  type IconSet,
} from "@domternal/core";
import { CALLOUT_ICON_SVG } from "@/lib/editor/domternal/extensions/Callout";
import { EINNOTE_ICON_SET } from "@/lib/editor/domternal/lucideIconSet";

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

/** Icônes des commandes propres à Einnote (le reste vient de Domternal). */
export const EINNOTE_TOOLBAR_ICONS: IconSet = {
  calloutBox: CALLOUT_ICON_SVG,
  ...EINNOTE_ICON_SET,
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
