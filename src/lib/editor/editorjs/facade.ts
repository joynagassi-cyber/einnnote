import type { Block } from "@/types";
import { EditorEngine } from "./engine";
import { EditorJsAdapter } from "./adapter";
export interface Delta { ops: Array<{ insert: string; attributes?: Record<string, unknown> }> }

export interface LegacyRange { index: number; length: number }
type EventName = "text-change" | "selection-change";

function unwrapMatching(range: Range, root: HTMLElement, selector: string): void {
  for (const node of Array.from(root.querySelectorAll<HTMLElement>(selector))) {
    if (!range.intersectsNode(node)) continue;
    node.replaceWith(...Array.from(node.childNodes));
  }
}

/**
 * Transitional surface for the note-specific behaviors (note links, tags,
 * slash palette). It deliberately implements only the small bridge surface
 * those behaviors use; the editing engine itself is Editor.js.
 */
export class EditorJsFacade {
  readonly root: HTMLElement;
  readonly engine: EditorEngine;
  readonly host: EditorJsAdapter;
  private handlers = new Map<EventName, Set<(...args: unknown[]) => void>>();
  private unsubscribe: () => void;
  private lastRange: LegacyRange | null = null;
  private readonly initialBlocks: Block[];
  private disposed = false;
  private inlineDecoration = false;
  private readonly onSelection = () => {
    const range = this.getSelection();
    if (range) this.lastRange = range;
    this.emit("selection-change", range, null, "user");
  };

  constructor(root: HTMLElement, blocks: Block[], readOnly = false) {
    this.root = root;
    this.initialBlocks = blocks.map((block) => ({ ...block }));
    this.engine = new EditorEngine({ holder: root, blocks, readOnly });
    this.host = new EditorJsAdapter(this.engine, root);
    this.unsubscribe = this.engine.onChange(() => {
      if (!this.inlineDecoration) this.emit("text-change", this.getContents(), null, "user");
    });
    void this.engine.whenReady().then(() => {
      if (this.disposed) return;
      this.emit("text-change", this.getContents(), null, "api");
    });
    document.addEventListener("selectionchange", this.onSelection);
    root.addEventListener("keyup", this.onSelection);
    root.addEventListener("mouseup", this.onSelection);
  }

  on(name: EventName, callback: (...args: unknown[]) => void): void {
    if (!this.handlers.has(name)) this.handlers.set(name, new Set());
    this.handlers.get(name)!.add(callback);
  }
  off(name: EventName, callback?: (...args: unknown[]) => void): void {
    if (callback) this.handlers.get(name)?.delete(callback);
    else this.handlers.delete(name);
  }
  private emit(name: EventName, ...args: unknown[]): void {
    for (const handler of this.handlers.get(name) ?? []) handler(...args);
  }

  getContents(): Delta {
    const source = this.engine.isReady ? this.engine.blocks() : this.initialBlocks;
    const ops = source.flatMap((block) => [
      { insert: blockText(block.html) },
      { insert: "\n", attributes: { blockId: block.id, ...(block.kind.startsWith("h") ? { header: Number(block.kind.slice(1)) } : {}), ...(block.kind === "quote" ? { blockquote: true } : {}), ...(block.bullet ? { list: "bullet" } : {}), ...(block.ordered ? { list: "ordered" } : {}), ...(block.task ? { list: "checked" } : {}), ...(block.indent ? { indent: block.indent } : {}), ...(block.marked ? { marked: true } : {}) } },
    ]);
    return { ops } as Delta;
  }
  setContents(_delta: Delta): void { /* Editor.js receives Block[] at construction. */ }
  getSelection(): LegacyRange | null {
    const range = this.engine.selectionOffsets();
    const current = window.getSelection();
    if (!current || current.rangeCount === 0 || !this.root.contains(current.getRangeAt(0).commonAncestorContainer)) return this.lastRange;
    return { index: range.from, length: Math.max(0, range.to - range.from) };
  }
  setSelection(index: number, length = 0, _source?: string): void { this.engine.selectRange(index, index + length); }
  getLength(): number { return this.engine.text().length; }
  getText(index = 0, length?: number): string { const text = this.engine.text(); return text.slice(index, length === undefined ? undefined : index + length); }
  deleteText(index: number, length: number, _source?: string): void { this.engine.replaceRange(index, index + length, ""); }
  insertText(index: number, text: string, _formats?: Record<string, unknown>, _source?: string): void { this.engine.selectRange(index, index); this.engine.insertText(text); }
  formatText(index: number, length: number, format: Record<string, unknown>, _source?: string): void {
    if (!this.engine.isReady || length <= 0) return;
    const isTag = Object.prototype.hasOwnProperty.call(format, "tag");
    const isNoteLink = Object.prototype.hasOwnProperty.call(format, "notelink");
    if (isTag || isNoteLink) {
      const range = this.engine.resolveTextRange(index, index + length);
      if (!range) return;
      this.inlineDecoration = true;
      if ((isTag && !format.tag) || (isNoteLink && !format.notelink)) {
        unwrapMatching(range, this.root, isTag ? "span.einnote-tag" : "a[data-note-link]");
        this.inlineDecoration = false;
        return;
      }
      unwrapMatching(range, this.root, isTag ? "span.einnote-tag" : "a[data-note-link]");
      const wrapper = document.createElement(isTag ? "span" : "a");
      if (isTag) {
        wrapper.className = "einnote-tag";
        wrapper.dataset.tag = "item";
      } else {
        wrapper.className = String(format.notelink) === "link" ? "note-link" : "note-link--broken";
        wrapper.setAttribute("data-note-link", String(format.notelink));
      }
      try {
        wrapper.append(range.extractContents());
        range.insertNode(wrapper);
      } catch {
        /* Refuser une plage DOM non contiguë plutôt que de casser le contenu. */
      } finally {
        this.inlineDecoration = false;
      }
      return;
    }
    const range = this.engine.resolveTextRange(index, index + length);
    if (range) {
      this.engine.restoreRange(range);
      this.host.format(Object.keys(format)[0], Object.values(format)[0]);
    }
  }
  getBounds(index: number): { top: number; left: number; height: number } {
    const value = this.host.getBounds(index);
    return value ?? { top: 0, left: 0, height: 20 };
  }
  enable(enabled: boolean): void {
    const value = enabled ? "true" : "false";
    this.root
      .querySelectorAll<HTMLElement>(
        "[contenteditable], .ce-paragraph, .ce-header, .cdx-quote__text, .outline-text, .tc-cell",
      )
      .forEach((el) => {
        el.contentEditable = value;
        el.setAttribute("contenteditable", value);
      });
  }
  destroy(): void {
    this.disposed = true;
    this.unsubscribe();
    this.root.removeEventListener("keyup", this.onSelection);
    this.root.removeEventListener("mouseup", this.onSelection);
    document.removeEventListener("selectionchange", this.onSelection);
    this.engine.destroy();
    this.handlers.clear();
  }
}

import { blockText } from "./inline";
