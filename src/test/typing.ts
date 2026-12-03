import { act } from "@testing-library/react";
import { activeDomternalEditor, activeEditorHost } from "@/lib/editor/domternal/bridge";

/** Saisie programmatique via Domternal / ProseMirror (jsdom n’a pas d’édition contenteditable native). */
export function typeInNote(text: string): void {
  const editor = activeDomternalEditor();
  const host = activeEditorHost();
  if (!editor || !host) throw new Error("L’éditeur n’est pas monté.");
  act(() => {
    const { from, to } = editor.state.selection;
    if (from !== to) {
      editor.view.dispatch(editor.state.tr.delete(from, to));
    }
    host.insertText(text);
  });
}

export function caretAtEndOfNote(): void {
  const host = activeEditorHost();
  if (!host) throw new Error("L’éditeur n’est pas monté.");
  const end = host.text().length;
  act(() => host.selectRange(end, end));
}

export function selectInNote(from: number, to: number, _source: "api" | "user" = "api"): void {
  const host = activeEditorHost();
  if (!host) throw new Error("L’éditeur n’est pas monté.");
  const end = to > from ? to : from;
  act(() => host.selectRange(from, end));
}

export function indexOfInNote(needle: string): number {
  const host = activeEditorHost();
  if (!host) throw new Error("L’éditeur n’est pas monté.");
  const index = host.text().indexOf(needle);
  if (index < 0) throw new Error(`« ${needle} » n’est pas dans la note.`);
  return index;
}

export function noteLength(): number {
  const host = activeEditorHost();
  if (!host) throw new Error("L’éditeur n’est pas monté.");
  return host.text().length;
}
