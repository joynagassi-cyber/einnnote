import { Extension, defaultIcons, type IconSet } from "@domternal/core";
import { CALLOUT_ICON_SVG } from "@/lib/editor/domternal/extensions/Callout";

const SPARKLE_SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256" fill="currentColor"><path d="M197.58,129.06l-51.61-19-19-51.65a15.92,15.92,0,0,0-29.88,0L78.07,110l-51.65,19a15.92,15.92,0,0,0,0,29.88L78,178l19,51.62a15.92,15.92,0,0,0,29.88,0l19-51.61,51.65-19a15.92,15.92,0,0,0,0-29.88ZM135.42,165a8,8,0,0,0-4.74,4.74L112,220.47,93.32,169.74A8,8,0,0,0,88.58,165L37.85,146.32,88.58,127.6a8,8,0,0,0,4.74-4.74L112,72.13l18.68,50.73a8,8,0,0,0,4.74,4.74l50.73,18.72ZM240,64a8,8,0,0,1-8,8H216V88a8,8,0,0,1-16,0V72H184a8,8,0,0,1,0-16h16V40a8,8,0,0,1,16,0V56h16A8,8,0,0,1,240,64Z"/></svg>';

const QUESTION_SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256" fill="currentColor"><path d="M140,180a12,12,0,1,1-12-12A12,12,0,0,1,140,180ZM128,72c-22.06,0-40,16.15-40,36v4a8,8,0,0,0,16,0v-4c0-11,10.77-20,24-20s24,9,24,20-10.77,20-24,20a8,8,0,0,0-8,8v8a8,8,0,0,0,16,0v-1.15c18.64-3.71,32-18.3,32-34.85C168,88.15,150.06,72,128,72Zm104,56A104,104,0,1,1,128,24,104.11,104.11,0,0,1,232,128Zm-16,0a88,88,0,1,0-88,88A88.1,88.1,0,0,0,216,128Z"/></svg>';

const NOTE_LINK_SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256" fill="currentColor"><path d="M168,32H88A16,16,0,0,0,72,48V208a16,16,0,0,0,16,16h80a16,16,0,0,0,16-16V48A16,16,0,0,0,168,32Zm0,176H88V48h80ZM144,104H112a8,8,0,0,1,0-16h32a8,8,0,0,1,0,16Zm0,32H112a8,8,0,0,1,0-16h32a8,8,0,0,1,0,16Z"/></svg>';

const FIND_SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256" fill="currentColor"><path d="M229.66,218.34l-50.07-50.06a88.11,88.11,0,1,0-11.31,11.31l50.06,50.07a8,8,0,0,0,11.32-11.32ZM40,112a72,72,0,1,1,72,72A72.08,72.08,0,0,1,40,112Z"/></svg>';

declare module "@domternal/core" {
  interface RawCommands {
    askQuestion: () => () => boolean;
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
};

/**
 * Pont entre les gestes propres à Einnote (question Cornell, renvoi [[note]],
 * recherche dans la note) et la barre d’outils / menu contextuel Domternal.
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
        tooltip: "Sélectionnez un passage pour créer une question",
        group: "utilities",
        priority: 120,
        toolbar: true,
        bubbleMenu: "text",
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
