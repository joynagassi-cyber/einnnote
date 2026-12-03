import type { EditorJsFacade } from "./facade";

/** Test-only access to the mounted Editor.js facade. */
let activeEditor: EditorJsFacade | null = null;

export function registerActiveEditor(editor: EditorJsFacade | null): void {
  activeEditor = editor;
}

export function activeEditorFacade(): EditorJsFacade | null {
  return activeEditor;
}
