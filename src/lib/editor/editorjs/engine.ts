import EditorJS from "@editorjs/editorjs";
import type { BlockAPI, OutputBlockData, OutputData } from "@editorjs/editorjs";
import Undo from "editorjs-undo";
import DragDrop from "editorjs-drag-drop";
import type { Block } from "@/types";
import { blockText } from "./inline";
import {
  blocksToEditorData,
  editorDataToBlocks,
  tableCellIds,
  tableContent,
  tableRowId,
} from "./data";
import { toolFor, clearToolRegistry } from "./registry";
import { makeId } from "./tools/meta";
import { editorTools, i18n, inlineToolbar } from "./tools";

/**
 * Le moteur Editor.js, vu par Einnnote.
 *
 * Il expose deux choses :
 *
 * - le document, **synchroniquement**, en `Block[]` — le contrat historique
 *   du produit, donc la barre, la palette et les commandes n’ont pas changé ;
 * - la sélection, en décalages de texte absolus — ce que la recherche, les
 *   étiquettes et les questions attendent.
 *
 * Les outils sont enregistrés dans `registry.ts` : leur `saveSync()` évite
 * l’aller-retour asynchrone d’`editor.save()` pour les lectures. Les écritures
 * passent par les API publiques d’Editor.js.
 */

export interface EngineOptions {
  holder: HTMLElement;
  blocks: Block[];
  readOnly?: boolean;
  onReady?: () => void;
}

export interface Segment {
  /** Identité du bloc du carnet (cellule comprise). */
  blockId: string;
  /** Identité du bloc Editor.js qui le contient. */
  editorBlockId: string;
  element: HTMLElement;
  start: number;
  text: string;
}

export interface BlockInfo {
  id: string;
  name: string;
  index: number;
  data: Record<string, unknown>;
}

export interface CellInfo {
  tableId: string;
  row: number;
  col: number;
  cellId: string;
  element: HTMLElement;
}

function closestCell(node: Node | null, root: HTMLElement): HTMLElement | null {
  const element = node && (node.nodeType === Node.ELEMENT_NODE ? (node as HTMLElement) : node.parentElement);
  const cell = element?.closest(".tc-cell");
  return cell && root.contains(cell) ? (cell as HTMLElement) : null;
}

function closestBlockElement(node: Node | null, root: HTMLElement): HTMLElement | null {
  const element = node && (node.nodeType === Node.ELEMENT_NODE ? (node as HTMLElement) : node.parentElement);
  const block = element?.closest(".ce-block");
  return block && root.contains(block) ? (block as HTMLElement) : null;
}

export class EditorEngine {
  readonly editor: EditorJS;
  readonly holder: HTMLElement;
  private undo: Undo | null = null;
  private dragDrop: DragDrop | null = null;
  private listeners = new Set<() => void>();
  private ready = false;
  private destroyed = false;
  private lastRange: Range | null = null;
  private lastBlockId: string | null = null;
  private lastCell: HTMLElement | null = null;
  private fallbackData = new Map<string, Record<string, unknown>>();
  private readonly initialData: OutputData;
  private initialBlocks: Block[];
  private pendingOps: Array<
    | { type: "select"; from: number; to: number }
    | { type: "insert"; text: string }
  > = [];

  constructor(options: EngineOptions) {
    this.holder = options.holder;
    this.initialBlocks = options.blocks.map((block) => ({ ...block }));
    this.initialData = blocksToEditorData(options.blocks);

    this.editor = new EditorJS({
      holder: options.holder,
      data: this.initialData,
      readOnly: options.readOnly === true,
      autofocus: false,
      defaultBlock: "paragraph",
      placeholder: "Écrivez… tapez / pour un titre, une liste, une citation",
      tools: editorTools,
      inlineToolbar,
      i18n,
      onReady: () => {
        if (this.destroyed) return;
        this.undo = new Undo({
          editor: this.editor,
          config: {
            debounceTimer: 120,
            onUpdate: () => this.emitChange(),
          },
        });
        this.undo.initialize(this.initialData);
        this.dragDrop = new DragDrop(this.editor);
        this.ready = true;
        this.refreshAll();
        for (const op of this.pendingOps.splice(0)) {
          if (op.type === "select") this.selectRange(op.from, op.to);
          else this.insertText(op.text);
        }
        options.onReady?.();
      },
      onChange: () => {
        if (!this.ready || this.destroyed || !this.editor.blocks) return;
        this.refreshAll();
        this.emitChange();
      },
    });

    this.installSelectionTracking();
  }

  /* ------------------------------ CYCLE -------------------------------- */

  get isReady(): boolean {
    return this.ready;
  }

  whenReady(): Promise<void> {
    return this.editor.isReady;
  }

  onChange(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private emitChange(): void {
    for (const listener of this.listeners) listener();
  }

  destroy(): void {
    this.destroyed = true;
    this.listeners.clear();
    document.removeEventListener("selectionchange", this.onSelectionChange);
    this.holder.removeEventListener("keyup", this.onSelectionChange);
    this.holder.removeEventListener("mouseup", this.onSelectionChange);
    this.holder.removeEventListener("mousedown", this.onPointerDown);
    try {
      this.editor.destroy();
    } catch {
      /* déjà détruit */
    }
    clearToolRegistry();
  }

  /* ------------------------------ LECTURE ------------------------------- */

  private internalData(): OutputData {
    const blocks: OutputBlockData[] = [];
    const count = this.editor.blocks.getBlocksCount();
    for (let index = 0; index < count; index += 1) {
      const api = this.editor.blocks.getBlockByIndex(index);
      if (!api) continue;
      const tool = toolFor(api.id);
      let data: Record<string, unknown>;
      if (tool) {
        data = tool.saveSync();
      } else {
        data = this.fallbackData.get(api.id) ?? {};
        void api.save().then((saved) => {
          if (saved && saved.data) this.fallbackData.set(api.id, saved.data as Record<string, unknown>);
        });
      }
      blocks.push({ id: api.id, type: api.name, data });
    }
    return { blocks };
  }

  blocks(): Block[] {
    return this.ready ? editorDataToBlocks(this.internalData()) : this.initialBlocks.map((block) => ({ ...block }));
  }

  data(): OutputData {
    return this.internalData();
  }

  blockData(id: string): Record<string, unknown> {
    return toolFor(id)?.saveSync() ?? this.fallbackData.get(id) ?? {};
  }

  blockInfo(id: string): BlockInfo | null {
    if (!this.editor.blocks) return null;
    const index = this.editor.blocks.getBlockIndex(id);
    if (index < 0) return null;
    const api = this.editor.blocks.getBlockByIndex(index);
    if (!api) return null;
    return { id: api.id, name: api.name, index, data: this.blockData(id) };
  }

  blockIndex(id: string): number {
    return this.editor.blocks.getBlockIndex(id);
  }

  currentBlockId(): string | null {
    const range = this.currentRange();
    if (range) {
      const block = closestBlockElement(range.startContainer, this.holder);
      const id = block?.dataset.blockId;
      if (id) return id;
    }
    if (this.lastBlockId) return this.lastBlockId;
    const count = this.editor.blocks?.getBlocksCount?.() ?? 0;
    return count > 0 ? this.editor.blocks.getBlockByIndex(count - 1)?.id ?? null : this.initialBlocks.at(-1)?.id ?? null;
  }

  currentBlockInfo(): BlockInfo | null {
    const id = this.currentBlockId();
    return id ? this.blockInfo(id) : null;
  }

  /* ------------------------------ SELECTION ---------------------------- */

  private onSelectionChange = () => {
    const selection = window.getSelection();
    if (!selection || selection.rangeCount === 0) return;
    const range = selection.getRangeAt(0);
    if (!this.holder.contains(range.commonAncestorContainer)) return;
    const focusInsideEditor = this.holder.contains(document.activeElement);
    if (range.collapsed && this.lastRange && !this.lastRange.collapsed && !focusInsideEditor) return;
    this.lastRange = range.cloneRange();
    const block = closestBlockElement(range.startContainer, this.holder);
    if (block?.dataset.blockId) this.lastBlockId = block.dataset.blockId;
    this.lastCell = closestCell(range.startContainer, this.holder);
  };

  private onPointerDown = (event: MouseEvent) => {
    const target = event.target;
    if (target instanceof Element) {
      const cell = target.closest<HTMLElement>(".tc-cell");
      if (cell && this.holder.contains(cell)) this.lastCell = cell;
    }
  };

  private installSelectionTracking(): void {
    document.addEventListener("selectionchange", this.onSelectionChange);
    this.holder.addEventListener("keyup", this.onSelectionChange);
    this.holder.addEventListener("mouseup", this.onSelectionChange);
    this.holder.addEventListener("mousedown", this.onPointerDown);
  }

  currentRange(): Range | null {
    const selection = window.getSelection();
    if (selection && selection.rangeCount > 0) {
      const range = selection.getRangeAt(0);
      if (this.holder.contains(range.commonAncestorContainer)) return range;
    }
    if (this.lastRange && this.holder.contains(this.lastRange.commonAncestorContainer)) {
      return this.lastRange.cloneRange();
    }
    return null;
  }

  restoreRange(range: Range): void {
    const selection = window.getSelection();
    if (!selection) return;
    selection.removeAllRanges();
    selection.addRange(range);
    this.lastRange = range.cloneRange();
  }

  segments(): Segment[] {
    if (!this.ready) {
      let start = 0;
      return this.initialBlocks.map((block) => {
        const text = blockText(block.html);
        const segment: Segment = { blockId: block.id, editorBlockId: block.id, element: this.holder, start, text };
        start += text.length + 1;
        return segment;
      });
    }
    const segments: Segment[] = [];
    let offset = 0;
    const count = this.editor.blocks.getBlocksCount();
    for (let index = 0; index < count; index += 1) {
      const api = this.editor.blocks.getBlockByIndex(index);
      if (!api) continue;
      if (api.name === "table") {
        const data = this.blockData(api.id);
        const content = tableContent(data);
        const ids = tableCellIds(data, api.id);
        const cells = Array.from(api.holder.querySelectorAll<HTMLTableCellElement>(".tc-cell"));
        let at = 0;
        content.forEach((row, r) => {
          row.forEach((_, c) => {
            const element = cells[at] ?? api.holder;
            at += 1;
            const text = blockText(row[c] ?? "");
            segments.push({
              blockId: ids[r]?.[c] ?? `${api.id}#r${r}c${c}`,
              editorBlockId: api.id,
              element,
              start: offset,
              text,
            });
            offset += text.length + 1;
          });
        });
        if (content.length === 0) {
          segments.push({
            blockId: api.id,
            editorBlockId: api.id,
            element: api.holder,
            start: offset,
            text: "",
          });
          offset += 1;
        }
        continue;
      }
      const element =
        api.holder.querySelector<HTMLElement>(".outline-text, .ce-block__content") ?? api.holder;
      const data = this.blockData(api.id);
      const text = blockText(String(data.text ?? ""));
      segments.push({
        blockId: api.id,
        editorBlockId: api.id,
        element,
        start: offset,
        text,
      });
      offset += text.length + 1;
    }
    return segments;
  }

  text(): string {
    const segments = this.segments();
    if (segments.length === 0) return "\n";
    return `${segments.map((segment) => segment.text).join("\n")}\n`;
  }

  private segmentAtNode(node: Node): Segment | undefined {
    return this.segments().find(
      (segment) => segment.element === node || segment.element.contains(node),
    );
  }

  private localOffset(segment: Segment, node: Node, offset: number): number {
    const range = document.createRange();
    range.selectNodeContents(segment.element);
    try {
      range.setEnd(node, offset);
    } catch {
      return segment.text.length;
    }
    return range.toString().length;
  }

  selectionOffsets(): { from: number; to: number } {
    const range = this.currentRange();
    if (!range) return { from: 0, to: 0 };
    const start = this.segmentAtNode(range.startContainer);
    const end = this.segmentAtNode(range.endContainer);
    if (!start || !end) return { from: 0, to: 0 };
    return {
      from: start.start + this.localOffset(start, range.startContainer, range.startOffset),
      to: end.start + this.localOffset(end, range.endContainer, range.endOffset),
    };
  }

  private resolveOffset(offset: number): { segment: Segment; local: number } | null {
    const segments = this.segments();
    if (segments.length === 0) return null;
    let remaining = Math.max(0, offset);
    for (const segment of segments) {
      if (remaining <= segment.text.length) return { segment, local: remaining };
      remaining -= segment.text.length + 1;
    }
    const last = segments[segments.length - 1];
    return { segment: last, local: last.text.length };
  }

  private setRangePosition(range: Range, element: HTMLElement, offset: number, start: boolean): void {
    const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
    let remaining = offset;
    let node = walker.nextNode() as Text | null;
    let last: Text | null = null;
    while (node) {
      const length = node.textContent?.length ?? 0;
      if (remaining <= length) {
        if (start) range.setStart(node, remaining);
        else range.setEnd(node, remaining);
        return;
      }
      remaining -= length;
      last = node;
      node = walker.nextNode() as Text | null;
    }
    if (last) {
      if (start) range.setStart(last, last.textContent?.length ?? 0);
      else range.setEnd(last, last.textContent?.length ?? 0);
      return;
    }
    if (start) range.setStart(element, 0);
    else range.setEnd(element, 0);
  }

  resolveTextRange(from: number, to: number): Range | null {
    const start = this.resolveOffset(from);
    const end = this.resolveOffset(to);
    if (
      !start ||
      !end ||
      start.segment.editorBlockId !== end.segment.editorBlockId ||
      start.segment.blockId !== end.segment.blockId
    ) return null;
    const range = document.createRange();
    this.setRangePosition(range, start.segment.element, start.local, true);
    this.setRangePosition(range, end.segment.element, end.local, false);
    return range;
  }

  selectRange(from: number, to: number): boolean {
    if (!this.ready) {
      this.pendingOps.push({ type: "select", from, to });
      return true;
    }
    const start = this.resolveOffset(from);
    const end = this.resolveOffset(to);
    if (!start || !end) return false;
    const range = document.createRange();
    this.setRangePosition(range, start.segment.element, start.local, true);
    this.setRangePosition(range, end.segment.element, end.local, false);
    const editable = start.segment.element.closest(
      '[contenteditable="true"]',
    ) as HTMLElement | null;
    editable?.focus();
    this.restoreRange(range);
    return true;
  }

  caretRect(): DOMRect | null {
    const range = this.currentRange();
    if (range) {
      const rect = range.getBoundingClientRect();
      if (rect && (rect.width > 0 || rect.height > 0)) return rect;
      const node = range.startContainer;
      const element = node.nodeType === Node.ELEMENT_NODE ? (node as HTMLElement) : node.parentElement;
      const fallback = element?.getBoundingClientRect();
      if (fallback) return fallback;
    }
    return null;
  }

  currentSegment(): Segment | null {
    const range = this.currentRange();
    if (!range) return null;
    return this.segmentAtNode(range.startContainer) ?? null;
  }

  currentBlockText(): string {
    return this.currentSegment()?.text ?? "";
  }

  caretLocalOffset(): number {
    const range = this.currentRange();
    const segment = this.currentSegment();
    if (!range || !segment) return 0;
    return this.localOffset(segment, range.startContainer, range.startOffset);
  }

  blockStartOffset(blockId: string): number {
    return this.segments().find((segment) => segment.blockId === blockId)?.start ?? 0;
  }

  /* ------------------------------ ECRITURE ----------------------------- */

  focus(): void {
    const range = this.currentRange();
    if (range) {
      this.restoreRange(range);
      return;
    }
    this.editor.focus();
  }

  focusAt(where: "start" | "end"): void {
    if (where === "start") this.editor.caret.setToFirstBlock("start");
    else this.editor.caret.setToLastBlock("end");
  }

  insertText(value: string): void {
    const text = value.replace(/\r/g, "");
    if (!this.ready) {
      this.pendingOps.push({ type: "insert", text });
      return;
    }
    if (text.includes("\n")) {
      this.insertMultiline(text);
      return;
    }
    const range = this.currentRange() ?? this.rangeAtEnd();
    if (!range) return;
    range.deleteContents();
    const node = document.createTextNode(text);
    range.insertNode(node);
    range.setStartAfter(node);
    range.collapse(true);
    this.restoreRange(range);
    this.afterDomWrite();
  }

  private rangeAtEnd(): Range | null {
    const segments = this.segments();
    const last = segments[segments.length - 1];
    if (!last) return null;
    const range = document.createRange();
    this.setRangePosition(range, last.element, last.text.length, true);
    range.collapse(true);
    return range;
  }

  private insertMultiline(value: string): void {
    const lines = value.split("\n");
    let info = this.currentBlockInfo();
    if (!info) {
      const range = this.rangeAtEnd();
      if (!range) return;
      this.restoreRange(range);
      info = this.currentBlockInfo();
      if (!info) {
        this.insertText(lines.join(" "));
        return;
      }
    }

    const segment = this.currentSegment();
    const local = this.caretLocalOffset();
    const currentText = segment?.text ?? blockText(String(info.data.text ?? ""));
    const before = currentText.slice(0, local);
    const after = currentText.slice(local);

    const first = lines[0];
    const rest = lines.slice(1);
    const lastLine = rest.length > 0 ? rest[rest.length - 1] : first;

    /* La première ligne reste dans le bloc courant. */
    this.setBlockText(info.id, before + first);

    const newIds: string[] = [];
    const insertAt = info.index + 1;
    const baseData = this.newBlockData(info, "");

    rest.forEach((line, index) => {
      const id = makeId();
      const isLast = index === rest.length - 1;
      const data = this.newBlockData(info, line + (isLast ? after : ""));
      this.editor.blocks.insert(info.name, { ...baseData, ...data }, undefined, insertAt + index, false, false, id);
      newIds.push(id);
    });

    const focusId = newIds[newIds.length - 1] ?? info.id;
    const focusOffset = newIds.length > 0 ? lastLine.length : (before + first).length;
    this.focusBlockOffset(focusId, focusOffset);
    this.afterDomWrite();
  }

  private newBlockData(info: BlockInfo, text: string): Record<string, unknown> {
    if (info.name === "outline_item") {
      return {
        text,
        style: (info.data.style as string) ?? "bullet",
        checked: false,
        indent: Number(info.data.indent ?? 0) || 0,
      };
    }
    if (info.name === "header") {
      return { text, level: Number(info.data.level ?? 2) };
    }
    if (info.name === "quote") {
      return { text, caption: "", alignment: "left" };
    }
    if (info.name === "table") {
      return { text };
    }
    return { text };
  }

  private focusBlockOffset(blockId: string, offset: number): void {
    const index = this.editor.blocks.getBlockIndex(blockId);
    if (index < 0) return;
    const api = this.editor.blocks.getBlockByIndex(index);
    if (!api) return;
    const segment = this.segments().find((item) => item.blockId === blockId);
    if (!segment) {
      this.editor.caret.setToBlock(index, "end");
      return;
    }
    const range = document.createRange();
    this.setRangePosition(range, segment.element, Math.min(offset, segment.text.length), true);
    range.collapse(true);
    this.restoreRange(range);
    const editable = segment.element.closest('[contenteditable="true"]') as HTMLElement | null;
    editable?.focus();
  }

  setBlockText(id: string, text: string): void {
    const tool = toolFor(id);
    if (tool?.setText) {
      tool.setText(text);
      return;
    }
    const index = this.editor.blocks.getBlockIndex(id);
    if (index < 0) return;
    const api = this.editor.blocks.getBlockByIndex(index);
    if (!api) return;
    this.editor.blocks.insert(api.name, { text }, undefined, index, false, true, id);
  }

  afterDomWrite(): void {
    const id = this.currentBlockId();
    const index = id ? this.editor.blocks.getBlockIndex(id) : -1;
    if (index >= 0) this.editor.blocks.getBlockByIndex(index)?.dispatchChange();
    this.refreshAll();
    this.emitChange();
  }

  replaceRange(from: number, to: number, value: string): void {
    const start = this.resolveOffset(from);
    const end = this.resolveOffset(to);
    if (!start || !end) return;
    const range = document.createRange();
    this.setRangePosition(range, start.segment.element, start.local, true);
    this.setRangePosition(range, end.segment.element, end.local, false);
    range.deleteContents();
    const node = document.createTextNode(value);
    range.insertNode(node);
    range.setStartAfter(node);
    range.collapse(true);
    this.restoreRange(range);
    this.afterDomWrite();
  }

  /* ------------------------------ BLOCS -------------------------------- */

  insertBlockAfter(
    id: string,
    type: string,
    data: Record<string, unknown>,
    focus = true,
  ): string {
    const index = this.editor.blocks.getBlockIndex(id);
    const newId = makeId();
    this.editor.blocks.insert(type, data, undefined, index + 1, focus, false, newId);
    if (focus && type === "table") {
      const firstCell = this.editor.blocks.getBlockByIndex(index + 1)?.holder.querySelector<HTMLElement>(".tc-cell");
      if (firstCell) {
        const range = document.createRange();
        range.selectNodeContents(firstCell);
        range.collapse(true);
        this.restoreRange(range);
        this.lastCell = firstCell;
        firstCell.focus();
      }
    } else if (focus) {
      this.focusBlockOffset(newId, 0);
    }
    this.afterDomWrite();
    return newId;
  }

  replaceBlock(
    id: string,
    type: string,
    data: Record<string, unknown>,
    focus = true,
  ): void {
    const index = this.editor.blocks.getBlockIndex(id);
    if (index < 0) return;
    this.editor.blocks.insert(type, data, undefined, index, focus, true, id);
    if (focus) this.focusBlockOffset(id, 0);
    this.afterDomWrite();
  }

  moveBlockTo(from: number, to: number): void {
    if (from === to) return;
    this.editor.blocks.move(to, from);
    this.afterDomWrite();
  }

  deleteBlockAt(index: number): void {
    if (this.editor.blocks.getBlocksCount() <= 1) {
      const api = this.editor.blocks.getBlockByIndex(0);
      if (api) this.setBlockText(api.id, "");
      return;
    }
    this.editor.blocks.delete(index);
    this.afterDomWrite();
  }

  setBlocks(blocks: Block[]): void {
    const data = blocksToEditorData(blocks);
    void this.editor.render(data).then(() => {
      this.undo?.initialize(data);
      this.refreshAll();
      this.emitChange();
    });
  }

  undoAction(): void {
    this.undo?.undo();
  }

  redoAction(): void {
    this.undo?.redo();
  }

  resetHistory(data?: OutputData): void {
    this.undo?.initialize(data ?? this.internalData());
  }

  /* ------------------------------ CELLULES ----------------------------- */

  focusCell(tableId: string, row: number, col: number): void {
    const index = this.editor.blocks.getBlockIndex(tableId);
    const holder = index >= 0 ? this.editor.blocks.getBlockByIndex(index)?.holder : null;
    const rows = holder?.querySelectorAll<HTMLElement>(".tc-row");
    const cell = rows?.[row]?.querySelectorAll<HTMLElement>(":scope > .tc-cell")[col];
    if (!cell) return;
    const range = document.createRange();
    range.selectNodeContents(cell);
    range.collapse(true);
    this.restoreRange(range);
    this.lastCell = cell;
    cell.focus();
  }

  currentCell(): CellInfo | null {
    const range = this.currentRange();
    const fromRange = range ? closestCell(range.startContainer, this.holder) : null;
    const cell = fromRange ?? (this.lastCell && this.holder.contains(this.lastCell) ? this.lastCell : null);
    if (!cell) return null;
    const block = closestBlockElement(cell, this.holder);
    const tableId = block?.dataset.blockId;
    if (!tableId) return null;
    const row = cell.closest(".tc-row");
    const table = cell.closest(".tc-table");
    if (!row || !table) return null;
    const rows = Array.from(table.querySelectorAll(".tc-row"));
    const cells = Array.from(row.querySelectorAll(":scope > .tc-cell"));
    const data = this.blockData(tableId);
    const ids = tableCellIds(data, tableId);
    const r = rows.indexOf(row);
    const c = cells.indexOf(cell);
    return {
      tableId,
      row: r,
      col: c,
      cellId: ids[r]?.[c] ?? `${tableId}#r${r}c${c}`,
      element: cell,
    };
  }

  /* ------------------------------ RAFRAICHIS --------------------------- */

  refreshAll(): void {
    if (!this.ready || this.destroyed || !this.editor.blocks) return;
    this.syncBlockDomIds();
    this.refreshListMarkers();
    this.refreshOutline();
    this.refreshTableIds();
  }

  syncBlockDomIds(): void {
    const count = this.editor.blocks.getBlocksCount();
    for (let index = 0; index < count; index += 1) {
      const api = this.editor.blocks.getBlockByIndex(index);
      if (api) api.holder.dataset.blockId = api.id;
    }
  }

  refreshListMarkers(): void {
    const counters: number[] = [];
    const count = this.editor.blocks.getBlocksCount();
    for (let index = 0; index < count; index += 1) {
      const api = this.editor.blocks.getBlockByIndex(index);
      if (!api) continue;
      if (api.name !== "outline_item") {
        counters.length = 0;
        continue;
      }
      const data = this.blockData(api.id);
      const indent = Math.min(3, Number(data.indent ?? 0) || 0);
      const style = String(data.style ?? "bullet");
      counters.length = Math.max(counters.length, indent + 1);
      for (let level = indent + 1; level < counters.length; level += 1) counters[level] = 0;
      if (style === "ordered") {
        counters[indent] = (counters[indent] ?? 0) + 1;
        const label = api.holder.querySelector(".outline-number");
        if (label) label.textContent = `${counters[indent]}.`;
      } else {
        counters[indent] = 0;
      }
    }
  }

  refreshOutline(): void {
    const collapsed: number[] = [];
    let previous: { indent: number; api: BlockAPI } | null = null;
    const count = this.editor.blocks.getBlocksCount();

    for (let index = 0; index < count; index += 1) {
      const api = this.editor.blocks.getBlockByIndex(index);
      if (!api) continue;
      const isOutline = api.name === "outline_item";
      const data = isOutline ? this.blockData(api.id) : {};
      const indent = isOutline ? Number(data.indent ?? 0) || 0 : 0;

      while (collapsed.length > 0 && indent <= collapsed[collapsed.length - 1]) {
        collapsed.pop();
      }
      const hidden = collapsed.length > 0;
      api.holder.style.display = hidden ? "none" : "";
      api.holder.dataset.collapsedHidden = hidden ? "true" : "false";

      if (isOutline) {
        const wrapper = api.holder.querySelector<HTMLElement>(".outline-item");
        if (wrapper) {
          wrapper.dataset.hasChildren = "false";
          if (previous && previous.indent < indent) {
            const previousWrapper = previous.api.holder.querySelector<HTMLElement>(".outline-item");
            if (previousWrapper) previousWrapper.dataset.hasChildren = "true";
          }
        }
        if (data.collapsed === true) collapsed.push(indent);
      }
      previous = { indent, api };
    }
  }

  refreshTableIds(): void {
    const count = this.editor.blocks.getBlocksCount();
    for (let index = 0; index < count; index += 1) {
      const api = this.editor.blocks.getBlockByIndex(index);
      if (!api || api.name !== "table") continue;
      const data = this.blockData(api.id);
      const ids = tableCellIds(data, api.id);
      const cells = Array.from(api.holder.querySelectorAll<HTMLTableCellElement>(".tc-cell"));
      let at = 0;
      for (let r = 0; r < ids.length; r += 1) {
        for (let c = 0; c < ids[r].length; c += 1) {
          const cell = cells[at];
          at += 1;
          if (cell) cell.dataset.blockId = ids[r][c];
        }
      }
    }
  }

  rowIdForCell(cellId: string): string | null {
    const blocks = this.blocks();
    const cell = blocks.find((block) => block.id === cellId);
    return cell?.table ?? null;
  }

  tableRowId(tableId: string, row: number): string {
    return tableRowId(tableId, row);
  }

  textOfBlock(blockId: string): string {
    const block = this.blocks().find((item) => item.id === blockId);
    return block ? blockText(block.html) : "";
  }
}

export function blockPlainText(block: Block): string {
  return blockText(block.html);
}

export function blocksText(blocks: Block[]): string {
  return `${blocks.map((block) => blockText(block.html)).join("\n")}\n`;
}

export function blockIds(blocks: Block[]): string[] {
  return blocks.map((block) => block.id);
}

export function hasBlock(blocks: Block[], id: string): boolean {
  return blocks.some((block) => block.id === id);
}

export function blockAt(blocks: Block[], index: number): Block | undefined {
  return blocks[index];
}

export function blockIndexById(blocks: Block[], id: string): number {
  return blocks.findIndex((block) => block.id === id);
}

export function replaceBlockIn(blocks: Block[], id: string, patch: Partial<Block>): Block[] {
  return blocks.map((block) => (block.id === id ? { ...block, ...patch } : block));
}