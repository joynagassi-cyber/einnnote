import { act } from "@testing-library/react";
import { activeEditorFacade } from "@/lib/editor/editorjs/bridge";

/** Programmatic typing through the mounted Editor.js facade (jsdom has no native contenteditable input). */
export function typeInNote(text: string): void {
  const editor = activeEditorFacade();
  if (!editor) throw new Error("L’éditeur n’est pas monté.");
  const range = editor.getSelection() ?? { index: Math.max(0, editor.getLength()), length: 0 };
  act(() => {
    if (range.length) editor.deleteText(range.index, range.length, "api");
    editor.insertText(range.index, text, {}, "api");
    editor.setSelection(range.index + text.length, 0, "api");
  });
}

export function caretAtEndOfNote(): void {
  const editor = activeEditorFacade();
  if (!editor) throw new Error("L’éditeur n’est pas monté.");
  act(() => editor.setSelection(Math.max(0, editor.getLength() - 1), 0, "api"));
}

export function selectInNote(from: number, to: number, source: "api" | "user" = "api"): void {
  const editor = activeEditorFacade();
  if (!editor) throw new Error("L’éditeur n’est pas monté.");
  act(() => editor.setSelection(from, Math.max(0, to - from), source));
}

export function indexOfInNote(needle: string): number {
  const editor = activeEditorFacade();
  if (!editor) throw new Error("L’éditeur n’est pas monté.");
  const index = editor.getText().indexOf(needle);
  if (index < 0) throw new Error(`« ${needle} » n’est pas dans la note.`);
  return index;
}

export function noteLength(): number {
  const editor = activeEditorFacade();
  if (!editor) throw new Error("L’éditeur n’est pas monté.");
  return editor.getLength() - 1;
}
