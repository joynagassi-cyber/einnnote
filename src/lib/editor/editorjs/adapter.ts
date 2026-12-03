import { blockText, normalizeInlineHtml } from "./inline";
import { toolFor } from "./registry";
import type { Align, BlockAttrs, BlockTarget, CaseMode, EditorHost, MarkName } from "@/lib/editor/host";
import { applyCase } from "@/lib/editor/host";
import { tableCellIds, tableContent } from "./data";
import type { Block } from "@/types";
import {
  hasAncestorTag,
  highlightActive,
  INLINE_TAGS,
  linkActive,
  markActive,
  removeTagsInRange,
  replaceRangeText,
  selectedRange,
  surroundSelection,
  clearInlineRange,
} from "./tools/meta";
import { EditorEngine, type BlockInfo } from "./engine";

/**
 * L’adaptateur Editor.js du contrat `EditorHost`.
 *
 * Il reprend exactement les quinze méthodes de l’ancien adaptateur. Toute la
 * barre d’outils, la palette et les commandes continuent donc d’appeler la même
 * surface ; seul le moteur change.
 *
 * Deux choses méritent d’être lues ici :
 *
 * - les mutations sont appliquées **dans le DOM** puis notifiées au moteur,
 *   ce qui garde l’annulation native et la frappe au clavier fluides ;
 * - les blocs-listes sont des blocs `outline_item` autonomes : les opérations
 *   de retrait, de sous-arbre et de numérotation travaillent donc par blocs,
 *   comme le faisaient les listes riches.
 */
export class EditorJsAdapter implements EditorHost {
  readonly root: HTMLElement;
  selectedLink: HTMLAnchorElement | null = null;

  constructor(
    private readonly engine: EditorEngine,
    private readonly holder: HTMLElement,
  ) {
    this.root = holder;
  }

  get isReady(): boolean { return this.engine.isReady; }
  hasSelection(): boolean { return Boolean(this.selection); }
  selectedText(): string { const s = this.selection; const value = this.text(); return s ? value.slice(s.index, s.index + s.length) : ""; }
  selectionOffsets(): { from: number; to: number } { return this.engine.selectionOffsets(); }
  selectRange(from: number, to: number): void { this.engine.selectRange(from, to); }
  isMarkActive(mark: MarkName): boolean { return this.inlineActive(mark); }
  toggleMark(mark: MarkName): void { this.format(mark, this.inlineActive(mark) ? false : true); }
  highlight(color: string | null): void { this.format("highlight", color); }
  currentColor(): string | null { return this.inlineColor() ?? null; }
  setColor(color: string | null): void { this.format("color", color); }
  setLink(href: string | null): void { this.format("link", href); }
  currentHref(): string | undefined { return this.linkAtCursor(); }
  clearMarks(): void { const range = this.engine.currentRange(); if (range) { clearInlineRange(range, this.root); this.engine.afterDomWrite(); } }
  attrs(): BlockAttrs {
    const info = this.engine.currentBlockInfo();
    if (!info) return { id: null, kind: "p", bullet: false, ordered: false, task: false, checked: false, indent: 0, align: "left", marked: false };
    const kind = info.name === "header" ? `h${info.data.level ?? 2}` as BlockTarget : info.name === "quote" ? "quote" : info.name === "delimiter" ? "rule" : "p";
    const style = String(info.data.style ?? "");
    return { id: info.id, kind, bullet: style === "bullet", ordered: style === "ordered", task: style === "task", checked: info.data.checked === true, indent: Number(info.data.indent ?? 0), align: (info.data.align as Align) ?? "left", marked: info.data.marked === true };
  }
  setAttrs(attrs: Partial<BlockAttrs>): boolean { const info = this.engine.currentBlockInfo(); if (!info) return false; if (attrs.kind) this.convertInfo(info, String(info.data.text ?? ""), attrs.kind); if (attrs.bullet || attrs.ordered || attrs.task) this.toggleList(attrs.task ? "task" : attrs.ordered ? "ordered" : "bullet", true); if (attrs.indent !== undefined) this.patchCurrentBlock({ indent: attrs.indent }); if (attrs.align) this.patchCurrentBlock({ align: attrs.align === "left" ? null : attrs.align }); if (attrs.marked !== undefined) this.patchCurrentBlock({ marked: attrs.marked }); return true; }
  turnInto(target: BlockTarget): boolean { const info = this.engine.currentBlockInfo(); if (!info) return false; this.convertInfo(info, String(info.data.text ?? ""), target); return true; }
  toggleMeta(name: "bullet" | "ordered"): boolean { this.toggleList(name); return true; }
  toggleQuote(): boolean { const a = this.attrs(); return this.turnInto(a.kind === "quote" ? "p" : "quote"); }
  toggleTask(): boolean { this.toggleList("task"); return true; }
  toggleChecked(): boolean { this.toggleCheckbox(); return true; }
  changeIndent(delta: number): boolean { this.adjustIndent(delta); return true; }
  setAlign(align: Align): boolean { this.patchCurrentBlock({ align: align === "left" ? null : align }); return true; }
  clearFormatting(): boolean { this.clearMarks(); const a = this.attrs(); this.setAttrs({ kind: "p", bullet: false, ordered: false, task: false, indent: 0, align: "left", marked: false }); return true; }
  moveBlock(direction: -1 | 1): boolean { const id = this.engine.currentBlockId(); if (!id) return false; const at = this.engine.blockIndex(id); const to = at + direction; if (to < 0 || to >= this.engine.editor.blocks.getBlocksCount()) return false; this.engine.moveBlockTo(at, to); return true; }
  duplicateBlock(): boolean { const info = this.engine.currentBlockInfo(); if (!info) return false; const id = this.engine.insertBlockAfter(info.id, info.name, { ...info.data }, true); return Boolean(id); }
  deleteBlock(): boolean { const id = this.engine.currentBlockId(); if (!id) return false; this.engine.deleteBlockAt(this.engine.blockIndex(id)); return true; }
  insertRule(): boolean { const id = this.engine.currentBlockId(); if (!id) return false; this.engine.insertBlockAfter(id, "delimiter", {}, true); return true; }
  insertTable(rows: number, cols: number): boolean { const id = this.engine.currentBlockId(); if (!id) return false; const content = Array.from({ length: Math.max(1, rows) }, () => Array.from({ length: Math.max(1, cols) }, () => "")); this.engine.insertBlockAfter(id, "table", { content, withHeadings: false }, true); return true; }
  inTable(): boolean { return Boolean(this.engine.currentCell()); }
  tableCommand(action: "rowAbove" | "rowBelow" | "columnLeft" | "columnRight" | "deleteRow" | "deleteColumn" | "deleteTable"): boolean { if (action === "rowAbove") this.addRow("above"); else if (action === "rowBelow") this.addRow("below"); else if (action === "columnLeft") this.addColumn("left"); else if (action === "columnRight") this.addColumn("right"); else if (action === "deleteRow") this.deleteRow(); else if (action === "deleteColumn") this.deleteColumn(); else this.deleteTable(); return true; }
  splitBlock(patch: Partial<BlockAttrs> = {}): boolean {
    if (!this.engine.currentBlockInfo()) {
      const len = this.text().length;
      this.selectRange(len, len);
    }
    this.engine.insertText("\n");
    if (Object.keys(patch).length) this.setAttrs(patch);
    return true;
  }
  toggleCheckedById(blockId: string): boolean { const info = this.engine.blockInfo(blockId); if (!info || info.name !== "outline_item") return false; this.engine.replaceBlock(blockId, info.name, { ...info.data, checked: !info.data.checked }, false); return true; }
  blockIdAtCursor(): string | null { return this.engine.currentBlockId(); }
  blockText(): string { return this.engine.currentBlockText(); }
  changeCase(mode: CaseMode): boolean { const s = this.selection; if (!s) return false; this.engine.replaceRange(s.index, s.index + s.length, applyCase(this.selectedText(), mode)); return true; }
  words(): number { return (this.text().match(/[\p{L}\p{N}]+/gu) ?? []).length; }
  replaceAll(query: string, replacement: string): number {
    if (!query) return 0;
    const source = this.text();
    const escaped = query.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const matches = [...source.matchAll(new RegExp(escaped, "g"))];
    for (const match of matches.reverse()) {
      this.engine.replaceRange(match.index!, match.index! + query.length, replacement);
    }
    return matches.length;
  }
  replaceOne(match: { from: number; to: number }, replacement: string): void { this.engine.replaceRange(match.from, match.to, replacement); }
  undo(): void { this.engine.undoAction(); }
  redo(): void { this.engine.redoAction(); }
  blocks(): Block[] { return this.engine.blocks(); }
  setBlocks(blocks: Block[]): void { this.engine.setBlocks(blocks); }
  private adjustIndent(delta: number): void { const info = this.engine.currentBlockInfo(); if (!info) return; this.patchCurrentBlock({ indent: Math.min(3, Math.max(0, Number(info.data.indent ?? 0) + delta)) }); }

  /* ------------------------------ ANCIEN CONTRAT ----------------------- */

  format(name: string, value: unknown): void {
    if (name === "link" && value === null) {
      const range = this.engine.currentRange();
      if (range) removeTagsInRange(range, this.root, ["a"]);
      this.selectedLink = null;
      this.engine.afterDomWrite();
      return;
    }
    const range = this.engine.currentRange();
    if (!range) return;
    this.applyInline(name, value, range);
    this.selectedLink = linkActive(range, this.root);
    this.engine.afterDomWrite();
  }

  private applyInline(name: string, value: unknown, range: Range): void {
    const tags = INLINE_TAGS[name];
    if (tags) {
      if (value === false) removeTagsInRange(range, this.root, tags);
      else surroundSelection(range, this.root, () => document.createElement(tags[0]));
      return;
    }
    if (name === "highlight") {
      const active = highlightActive(range, this.root);
      removeTagsInRange(range, this.root, ["mark"]);
      if (typeof value === "string" && value) {
        surroundSelection(range, this.root, () => {
          const mark = document.createElement("mark");
          mark.dataset.color = value;
          mark.style.backgroundColor = value;
          return mark;
        });
      } else if (!active) {
        /* rien à retirer */
      }
      return;
    }
    if (name === "color") {
      removeTagsInRange(range, this.root, ["span", "font"]);
      if (typeof value === "string" && value) {
        surroundSelection(range, this.root, () => {
          const span = document.createElement("span");
          span.style.color = value;
          return span;
        });
      }
      return;
    }
    if (name === "link") {
      removeTagsInRange(range, this.root, ["a"]);
      if (typeof value === "string" && value.trim()) {
        const href = value.trim();
        surroundSelection(range, this.root, () => {
          const link = document.createElement("a");
          link.href = href;
          link.target = "_blank";
          link.rel = "noopener noreferrer";
          return link;
        });
      }
    }
  }

  focus(): void {
    this.engine.focus();
  }

  isBlank(): boolean {
    const blocks = this.engine.blocks();
    return blocks.length <= 1 && blockText(blocks[0]?.html ?? "").trim().length === 0;
  }

  getHTML(): string {
    const blocks = this.engine.blocks();
    if (blocks.length === 0) return "";
    const html = blocks
      .map((block) => {
        if (block.kind === "rule") return "<hr>";
        const text = normalizeInlineHtml(block.html);
        if (block.table) return text;
        if (block.kind.startsWith("h")) return `<${block.kind}>${text}</${block.kind}>`;
        if (block.kind === "quote") return `<blockquote>${text}</blockquote>`;
        if (block.task) return `<p>☐ ${text}</p>`;
        if (block.bullet || block.ordered) return `<p>${text}</p>`;
        return `<p>${text}</p>`;
      })
      .join("");
    return html === "<p><br></p>" ? "" : html;
  }

  pasteHTML(html: string): void {
    const doc = new DOMParser().parseFromString(html || "", "text/html");
    const lines = Array.from(doc.body.children)
      .map((node) => (node.textContent ?? "").replace(/\u00a0/g, " "))
      .map((line) => line.trim())
      .filter(Boolean);
    const text = lines.length > 0 ? lines.join("\n") : (doc.body.textContent ?? "").trim();
    if (!text) return;
    this.engine.focus();
    this.engine.insertText(text);
  }

  text(): string {
    return this.engine.text();
  }

  get selection(): { index: number; length: number } | null {
    const range = this.engine.currentRange();
    if (!range || range.collapsed) return null;
    const offsets = this.engine.selectionOffsets();
    return { index: offsets.from, length: Math.max(0, offsets.to - offsets.from) };
  }

  setSelection(index: number, length = 0): void {
    this.engine.selectRange(index, index + length);
  }

  setText(text: string): void {
    const value = text.replace(/\r/g, "");
    this.engine.focus();
    const current = this.engine.currentRange();
    if (!current) return;
    /* On remplace tout le document par un paragraphe par ligne : c’est ce que
       faisait l’ancien moteur, et c’est ce qu’attend `insertNoteText`. */
    const lines = value.split("\n");
    const blocks: Block[] = lines.map((line) => ({
      id: "",
      html: line.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;"),
      kind: "p" as const,
      bullet: false,
      indent: 0,
    }));
    if (blocks.length === 0) return;
    this.engine.setBlocks(blocks);
    this.engine.afterDomWrite();
  }

  insertText(text: string): void;
  insertText(index: number, text: string): void;
  insertText(first: number | string, second?: string): void {
    if (typeof first === "number") { this.engine.selectRange(first, first); this.engine.insertText(second ?? ""); }
    else this.engine.insertText(first);
  }

  deleteText(index: number, length: number): void {
    this.engine.replaceRange(index, index + length, "");
  }

  insertEmbed(index: number, type: string, value: unknown): void {
    if (type !== "divider") return;
    const target = this.engine.segments().find(
      (segment) => index >= segment.start && index <= segment.start + segment.text.length,
    );
    if (!target) return;
    if (target.text.length === 0) {
      this.engine.replaceBlock(target.editorBlockId, "delimiter", {});
      return;
    }
    this.engine.insertBlockAfter(target.editorBlockId, "delimiter", {});
  }

  getBounds(index: number): { left: number; top: number; height: number } | null {
    const segment = this.engine.segments().find(
      (item) => index >= item.start && index <= item.start + item.text.length,
    );
    if (!segment) return null;
    const range = document.createRange();
    const local = Math.max(0, Math.min(index - segment.start, segment.text.length));
    const walker = document.createTreeWalker(segment.element, NodeFilter.SHOW_TEXT);
    let remaining = local;
    let node = walker.nextNode() as Text | null;
    while (node) {
      const length = node.textContent?.length ?? 0;
      if (remaining <= length) {
        range.setStart(node, remaining);
        break;
      }
      remaining -= length;
      node = walker.nextNode() as Text | null;
    }
    if (!node) {
      range.selectNodeContents(segment.element);
      range.collapse(true);
    }
    const rect = range.getBoundingClientRect();
    const parent = this.holder.getBoundingClientRect();
    const fallback = segment.element.getBoundingClientRect();
    const use = rect && (rect.width > 0 || rect.height > 0) ? rect : fallback;
    return {
      left: use.left - parent.left,
      top: use.top - parent.top,
      height: use.height || fallback.height,
    };
  }

  convertBlock(index: number, _length: number, kind: Block["kind"]): void {
    const segment = this.engine.segments().find(
      (item) => index >= item.start && index <= item.start + item.text.length,
    );
    if (!segment) return;
    const info = this.engine.blockInfo(segment.editorBlockId);
    if (!info) return;
    const text = info.name === "delimiter" ? "" : normalizeInlineHtml(String(info.data.text ?? ""));
    this.convertInfo(info, text, kind);
  }

  /* ------------------------------ BLOCS -------------------------------- */

  private convertInfo(info: BlockInfo, text: string, kind: Block["kind"]): void {
    if (kind === "rule") {
      this.engine.replaceBlock(info.id, "delimiter", {}, true);
      return;
    }
    if (kind === "h1" || kind === "h2" || kind === "h3") {
      const level = Number(kind.slice(1));
      this.engine.replaceBlock(
        info.id,
        "header",
        { text, level },
        true,
      );
      return;
    }
    if (kind === "quote") {
      this.engine.replaceBlock(
        info.id,
        "quote",
        { text, caption: "", alignment: "left" },
        true,
      );
      return;
    }
    this.engine.replaceBlock(info.id, "paragraph", { text }, true);
  }

  hasBlockAt(index: number): string | null {
    const segment = this.engine.segments().find(
      (item) => index >= item.start && index <= item.start + item.text.length,
    );
    if (!segment) return null;
    const info = this.engine.blockInfo(segment.editorBlockId);
    return info?.name ?? null;
  }

  removeBlock(index: number): void {
    const segment = this.engine.segments().find(
      (item) => index >= item.start && index <= item.start + item.text.length,
    );
    if (!segment) return;
    this.engine.deleteBlockAt(this.engine.blockIndex(segment.editorBlockId));
  }

  focusAt(where: "start" | "end"): void {
    this.engine.focusAt(where);
  }

  currentBlockId(): string | null {
    return this.engine.currentBlockId();
  }

  /* ------------------------------ INLINE ------------------------------- */

  inlineActive(name: string): boolean {
    const range = this.engine.currentRange();
    if (name === "link") return Boolean(linkActive(range, this.root));
    if (name === "highlight") return Boolean(highlightActive(range, this.root));
    const tags = INLINE_TAGS[name];
    return tags ? markActive(range, this.root, tags) : false;
  }

  inlineColor(): string | undefined {
    const range = this.engine.currentRange();
    if (!range) return undefined;
    const span = hasAncestorTag(range.startContainer, ["span", "font"], this.root);
    if (!span) return undefined;
    const color = span.style.color || span.getAttribute("color") || "";
    if (!color) return undefined;
    if (color.startsWith("#")) return color.toLowerCase();
    const match = color.match(/rgba?\(([^)]+)\)/i);
    if (!match) return undefined;
    const [r, g, b] = match[1].split(",").map((part) => Number.parseFloat(part));
    if ([r, g, b].some((value) => !Number.isFinite(value))) return undefined;
    return (
      "#" +
      [r, g, b]
        .map((value) => Math.max(0, Math.min(255, Math.round(value))).toString(16).padStart(2, "0"))
        .join("")
    ).toLowerCase();
  }

  highlightColor(): string | undefined {
    const range = this.engine.currentRange();
    if (!range) return undefined;
    const mark = highlightActive(range, this.root);
    if (!mark) return undefined;
    return mark.dataset.color || mark.style.backgroundColor || undefined;
  }

  linkAtCursor(): string | undefined {
    return linkActive(this.engine.currentRange(), this.root)?.getAttribute("href") ?? undefined;
  }

  insertLink(label: string, url: string): void {
    const range = this.engine.currentRange();
    const href = url.trim();
    if (!href) return;
    if (!range || range.collapsed) {
      const target = range ?? this.engine.currentRange();
      if (!target) return;
      const link = document.createElement("a");
      link.href = href;
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      link.textContent = label || href;
      target.insertNode(link);
      target.setStartAfter(link);
      target.collapse(true);
      this.engine.restoreRange(target);
      this.engine.afterDomWrite();
      return;
    }
    removeTagsInRange(range, this.root, ["a"]);
    const text = label || href;
    const link = document.createElement("a");
    link.href = href;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    link.textContent = text;
    range.deleteContents();
    range.insertNode(link);
    range.setStartAfter(link);
    range.collapse(true);
    this.engine.restoreRange(range);
    this.selectedLink = link;
    this.engine.afterDomWrite();
  }

  /* ------------------------------ RETRAIT / LISTES --------------------- */

  currentIndent(): number {
    const info = this.engine.currentBlockInfo();
    return Number(info?.data.indent ?? 0) || 0;
  }

  indent(): void {
    this.changeIndent(1);
  }

  outdent(): void {
    this.changeIndent(-1);
  }

  private changeIndentLegacy(delta: 1 | -1): void {
    const info = this.engine.currentBlockInfo();
    if (!info) return;
    const current = Number(info.data.indent ?? 0) || 0;
    const next = Math.min(3, Math.max(0, current + delta));
    if (next === current) return;
    this.patchCurrentBlock({ indent: next });
  }

  private patchCurrentBlock(patch: Record<string, unknown>): void {
    const info = this.engine.currentBlockInfo();
    if (!info) return;
    const tool = toolFor(info.id);
    if (tool?.setMeta) {
      tool.setMeta(patch);
    } else {
      this.engine.replaceBlock(info.id, info.name, { ...info.data, ...patch }, false);
    }
    this.engine.refreshAll();
    this.engine.afterDomWrite();
  }

  private outlineInfo(): BlockInfo | null {
    const info = this.engine.currentBlockInfo();
    return info?.name === "outline_item" ? info : null;
  }

  isOutline(): boolean {
    return Boolean(this.outlineInfo());
  }

  outlineActive(style?: "bullet" | "ordered" | "task" | "check" | "off"): boolean {
    const info = this.outlineInfo();
    if (!info) return false;
    if (!style || style === "off") return true;
    const current = String(info.data.style ?? "bullet");
    if (style === "check") return current === "task";
    return current === style;
  }

  toggleOrderedList(): void {
    this.toggleList("ordered");
  }

  toggleBulletList(): void {
    this.toggleList("bullet");
  }

  toggleChecklist(style: "task" = "task"): void {
    this.toggleList(style);
  }

  setListStyle(kind: "bullet" | "ordered" | "task" | "check"): void {
    this.toggleList(kind === "check" ? "task" : kind, true);
  }

  private toggleList(style: "bullet" | "ordered" | "task", force = false): void {
    const info = this.engine.currentBlockInfo();
    if (!info) return;
    const isOutline = info.name === "outline_item";
    const currentStyle = isOutline ? String(info.data.style ?? "bullet") : null;
    if (isOutline && currentStyle === style && !force) {
      this.engine.replaceBlock(info.id, "paragraph", { text: String(info.data.text ?? "") }, true);
      return;
    }
    const text = info.name === "delimiter" ? "" : normalizeInlineHtml(String(info.data.text ?? ""));
    if (isOutline) {
      const tool = toolFor(info.id);
      if (tool?.setMeta) {
        /* `setMeta` ne change pas le style : on remplace le bloc en gardant
           son identité, son retrait et son marquage. */
        this.engine.replaceBlock(
          info.id,
          "outline_item",
          {
            text,
            style,
            checked: info.data.checked === true && style === "task",
            indent: Number(info.data.indent ?? 0) || 0,
            ...(info.data.marked ? { marked: true } : {}),
            ...(info.data.align ? { align: info.data.align } : {}),
          },
          true,
        );
        return;
      }
    }
    this.engine.replaceBlock(
      info.id,
      "outline_item",
      {
        text,
        style,
        checked: false,
        indent: Number(info.data.indent ?? 0) || 0,
      },
      true,
    );
  }

  toggleCheckbox(): void {
    const info = this.engine.currentBlockInfo();
    if (!info || info.name !== "outline_item") return;
    const tool = toolFor(info.id);
    const data = tool?.saveSync() ?? info.data;
    if (String(data.style ?? "bullet") !== "task") return;
    this.engine.replaceBlock(
      info.id,
      "outline_item",
      {
        text: String(data.text ?? ""),
        style: "task",
        checked: !(data.checked === true),
        indent: Number(data.indent ?? 0) || 0,
        ...(data.marked ? { marked: true } : {}),
        ...(data.align ? { align: data.align } : {}),
      },
      true,
    );
  }

  applyIndent(index: number, _length: number, indent: number): void {
    const segment = this.engine.segments().find(
      (item) => index >= item.start && index <= item.start + item.text.length,
    );
    if (!segment) return;
    const info = this.engine.blockInfo(segment.editorBlockId);
    if (!info) return;
    const tool = toolFor(info.id);
    if (tool?.setMeta) tool.setMeta({ indent: Math.min(3, Math.max(0, indent)) });
    this.engine.refreshAll();
    this.engine.afterDomWrite();
  }

  /* ------------------------------ MARQUAGE / ALIGNEMENT ---------------- */

  isMarked(): boolean {
    const info = this.engine.currentBlockInfo();
    return info?.data.marked === true;
  }

  toggleBlockMarked(): void {
    const info = this.engine.currentBlockInfo();
    if (!info) return;
    this.patchCurrentBlock({ marked: !(info.data.marked === true) });
  }

  isAlign(align: "center" | "right"): boolean {
    const info = this.engine.currentBlockInfo();
    return info?.data.align === align;
  }

  toggleAlign(align: "center" | "right"): void {
    const info = this.engine.currentBlockInfo();
    if (!info) return;
    this.patchCurrentBlock({ align: info.data.align === align ? null : align });
  }

  /* ------------------------------ BLOCS MULTIPLES ---------------------- */

  applyToBlocks(
    from: number,
    to: number,
    action: (blockId: string, index: number) => void,
  ): void {
    const segments = this.engine.segments();
    let touched = 0;
    for (const segment of segments) {
      const start = segment.start;
      const end = segment.start + segment.text.length;
      if (to < start || from > end) continue;
      action(segment.blockId, touched);
      touched += 1;
    }
  }

  /* ------------------------------ CELLULES ----------------------------- */

  isInCell(): boolean {
    return Boolean(this.engine.currentCell());
  }

  cellIdAtSelection(): string | null {
    return this.engine.currentCell()?.cellId ?? null;
  }

  cellTextOffset(): number {
    const cell = this.engine.currentCell();
    const range = this.engine.currentRange();
    if (!cell || !range) return 0;
    const local = document.createRange();
    local.selectNodeContents(cell.element);
    local.setEnd(range.startContainer, range.startOffset);
    return local.toString().length;
  }

  cellStart(): number {
    const cell = this.engine.currentCell();
    if (!cell) return 0;
    return this.engine.blockStartOffset(cell.cellId);
  }

  cellContent(): string {
    return this.engine.currentCell()?.element.textContent ?? "";
  }

  cellColIndex(): number {
    return this.engine.currentCell()?.col ?? 0;
  }

  cellRowIndex(): number {
    const cell = this.engine.currentCell();
    if (!cell) return 0;
    const blocks = this.engine.blocks();
    const rowId = blocks.find((block) => block.id === cell.cellId)?.table;
    if (!rowId) return 0;
    const rows: string[] = [];
    for (const block of blocks) {
      if (block.table && !rows.includes(block.table)) rows.push(block.table);
    }
    return Math.max(0, rows.indexOf(rowId));
  }

  isTableNameCell(): boolean {
    const cell = this.engine.currentCell();
    if (!cell) return false;
    const block = this.engine.blocks().find((item) => item.id === cell.cellId);
    return Boolean(block?.tableHeadings);
  }

  private tableInfo(): { id: string; data: Record<string, unknown> } | null {
    const cell = this.engine.currentCell();
    if (!cell) return null;
    return { id: cell.tableId, data: this.engine.blockData(cell.tableId) };
  }

  private updateTable(data: Record<string, unknown>): void {
    const table = this.tableInfo();
    const cell = this.engine.currentCell();
    if (!table || !cell) return;
    this.engine.replaceBlock(table.id, "table", data, false);
    this.engine.focusCell(table.id, cell.row, cell.col);
  }

  addRow(where: "above" | "below"): void {
    const cell = this.engine.currentCell();
    const table = this.tableInfo();
    if (!cell || !table) return;
    const content = tableContent(table.data).map((row) => [...row]);
    const ids = tableCellIds(table.data, table.id);
    const at = where === "above" ? cell.row : cell.row + 1;
    const width = Math.max(1, ...content.map((row) => row.length));
    content.splice(at, 0, Array.from({ length: width }, () => ""));
    ids.splice(
      at,
      0,
      Array.from({ length: width }, (_, c) => `${table.id}#r${at}c${c}-${Date.now().toString(36)}`),
    );
    this.updateTable({ ...table.data, content, cellIds: ids });
  }

  addColumn(where: "left" | "right"): void {
    const cell = this.engine.currentCell();
    const table = this.tableInfo();
    if (!cell || !table) return;
    const content = tableContent(table.data).map((row) => [...row]);
    const ids = tableCellIds(table.data, table.id);
    const at = where === "left" ? cell.col : cell.col + 1;
    content.forEach((row, r) => {
      row.splice(at, 0, "");
      ids[r].splice(at, 0, `${table.id}#r${r}c${at}-${Date.now().toString(36)}`);
    });
    this.updateTable({ ...table.data, content, cellIds: ids });
  }

  deleteRow(): void {
    const cell = this.engine.currentCell();
    const table = this.tableInfo();
    if (!cell || !table) return;
    const content = tableContent(table.data).map((row) => [...row]);
    const ids = tableCellIds(table.data, table.id);
    if (content.length <= 1) return;
    content.splice(cell.row, 1);
    ids.splice(cell.row, 1);
    this.updateTable({ ...table.data, content, cellIds: ids });
  }

  deleteColumn(): void {
    const cell = this.engine.currentCell();
    const table = this.tableInfo();
    if (!cell || !table) return;
    const content = tableContent(table.data).map((row) => [...row]);
    const ids = tableCellIds(table.data, table.id);
    if ((content[0]?.length ?? 0) <= 1) return;
    content.forEach((row) => row.splice(cell.col, 1));
    ids.forEach((row) => row.splice(cell.col, 1));
    this.updateTable({ ...table.data, content, cellIds: ids });
  }

  toggleTableName(): void {
    const table = this.tableInfo();
    if (!table) return;
    this.updateTable({
      ...table.data,
      withHeadings: !(table.data.withHeadings === true),
    });
  }

  deleteTable(): void {
    const table = this.tableInfo();
    if (!table) return;
    this.engine.deleteBlockAt(this.engine.blockIndex(table.id));
  }
}

/** Même garde-fou que l’ancien adaptateur : ne pas transformer un bloc riche. */
export function isSafeWrapTarget(node: HTMLElement): boolean {
  return !node.closest("table, .outline-item");
}

export { blockText };

export function selectionRange(root: HTMLElement): Range | null {
  return selectedRange(root);
}

export function textOf(html: string): string {
  return blockText(html);
}

export function normalized(html: string): string {
  return normalizeInlineHtml(html);
}

export function markRange(root: HTMLElement, range: Range, color: string): void {
  removeTagsInRange(range, root, ["mark"]);
  if (!color) return;
  surroundSelection(range, root, () => {
    const mark = document.createElement("mark");
    mark.dataset.color = color;
    mark.style.backgroundColor = color;
    return mark;
  });
}

export function clearMarks(root: HTMLElement, range: Range): void {
  clearInlineRange(range, root);
}

export function replaceRange(range: Range, value: string): void {
  replaceRangeText(range, value);
}

export function tableContentOf(data: Record<string, unknown> | undefined): string[][] {
  return tableContent(data);
}