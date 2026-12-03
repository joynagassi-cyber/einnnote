import type { Editor } from "@domternal/core";
import type { EditorHost } from "@/lib/editor/host";

let currentEditor: Editor | null = null;
let currentHost: EditorHost | null = null;

export function registerActiveEditor(
  editor: Editor | null,
  host: EditorHost | null,
): void {
  currentEditor = editor;
  currentHost = host;
}

export function activeDomternalEditor(): Editor | null {
  return currentEditor;
}

export function activeEditorHost(): EditorHost | null {
  return currentHost;
}
