import type { Editor } from "@domternal/core";
import { splitBlock as pmSplitBlock } from "@domternal/pm/commands";
import type { Mark as PMMark, Node as PMNode } from "@domternal/pm/model";
import { liftListItem, sinkListItem, splitListItem } from "@domternal/pm/schema-list";
import { TextSelection } from "@domternal/pm/state";
import {
  applyCase,
  EMPTY_ATTRS,
  type Align,
  type BlockAttrs,
  type BlockTarget,
  type CaseMode,
  type EditorHost,
  type MarkName,
} from "@/lib/editor/host";
import type { Block } from "@/types";
import { blocksToHtml, docToBlocks } from "@/lib/editor/domternal/blocks";

/**
 * Traduit un décalage texte absolu (`doc.textBetween(0, pos, "\n").length`)
 * en position ProseMirror réelle, et inversement.
 */
export function posToTextOffset(doc: PMNode, pos: number): number {
  const clamped = Math.max(0, Math.min(pos, doc.content.size));
  return doc.textBetween(0, clamped, "\n").length;
}

export function textOffsetToPos(doc: PMNode, target: number): number {
  const clampedTarget = Math.max(0, target);
  let acc = 0;
  let seenBlock = false;
  let foundPos: number | null = null;

  doc.descendants((node, pos) => {
    if (foundPos !== null) return false;
    if (node.isTextblock) {
      if (seenBlock) {
        if (acc >= clampedTarget) {
          foundPos = pos + 1;
          return false;
        }
        acc += 1; // '\n' entre deux blocs texte
      }
      seenBlock = true;
      if (node.content.size === 0) {
        if (acc >= clampedTarget) {
          foundPos = pos + 1;
          return false;
        }
        return false;
      }
      return true;
    }
    if (node.isText && node.text) {
      const len = node.text.length;
      if (acc + len >= clampedTarget) {
        foundPos = pos + (clampedTarget - acc);
        return false;
      }
      acc += len;
      return false;
    }
    return true;
  });

  if (foundPos !== null) return foundPos;
  return Math.max(1, doc.content.size - 1);
}

function activeBlockInfo(editor: Editor): { node: PMNode; pos: number; depth: number } | null {
  const { $from } = editor.state.selection;
  for (let d = $from.depth; d >= 1; d--) {
    const node = $from.node(d);
    if (node.isBlock) {
      return { node, pos: $from.before(d), depth: d };
    }
  }
  return null;
}

const CONTAINER_ID_TYPES = new Set([
  "listItem",
  "taskItem",
  "blockquote",
  "callout",
  "details",
  "table",
]);

function readBlockId(editor: Editor): string | null {
  const { $from } = editor.state.selection;
  for (let d = $from.depth; d >= 1; d--) {
    const node = $from.node(d);
    if (CONTAINER_ID_TYPES.has(node.type.name)) {
      const id = node.attrs?.["data-block-id"];
      if (typeof id === "string" && id.length > 0) return id;
    }
  }
  for (let d = $from.depth; d >= 1; d--) {
    const node = $from.node(d);
    const id = node.attrs?.["data-block-id"];
    if (typeof id === "string" && id.length > 0) return id;
  }
  return null;
}

function readKind(editor: Editor): BlockTarget {
  if (editor.isActive("heading", { level: 1 })) return "h1";
  if (editor.isActive("heading", { level: 2 })) return "h2";
  if (editor.isActive("heading", { level: 3 })) return "h3";
  if (editor.isActive("blockquote")) return "quote";
  if (editor.isActive("horizontalRule")) return "rule";
  return "p";
}

function readAlign(editor: Editor): Align {
  const { $from } = editor.state.selection;
  for (let d = $from.depth; d >= 1; d--) {
    const align = $from.node(d).attrs?.textAlign;
    if (align === "center" || align === "right") return align;
    if (align === "left" || align === "justify") return "left";
  }
  return "left";
}

function readTaskAttrs(editor: Editor): { task: boolean; checked: boolean } {
  const { $from } = editor.state.selection;
  for (let d = $from.depth; d >= 1; d--) {
    const node = $from.node(d);
    if (node.type.name === "taskItem") {
      return { task: true, checked: Boolean(node.attrs?.checked) };
    }
  }
  return { task: false, checked: false };
}

function readListDepth(editor: Editor): number {
  const { $from } = editor.state.selection;
  let lists = 0;
  for (let d = 1; d <= $from.depth; d++) {
    const name = $from.node(d).type.name;
    if (name === "bulletList" || name === "orderedList" || name === "taskList") {
      lists += 1;
    }
  }
  return Math.max(0, lists - 1);
}

export class DomternalHost implements EditorHost {
  private readonly editor: Editor;
  private readonly onMutate?: () => void;

  constructor(editor: Editor, onMutate?: () => void) {
    this.editor = editor;
    this.onMutate = onMutate;
  }

  get isReady(): boolean {
    return !this.editor.isDestroyed;
  }

  focus(): void {
    this.editor.commands.focus();
  }

  focusAt(where: "start" | "end"): void {
    this.editor.commands.focus(where);
  }

  hasSelection(): boolean {
    return !this.editor.state.selection.empty;
  }

  selectedText(): string {
    const { from, to } = this.editor.state.selection;
    if (from === to) return "";
    return this.editor.state.doc.textBetween(from, to, "\n");
  }

  selectionOffsets(): { from: number; to: number } {
    const { doc, selection } = this.editor.state;
    return {
      from: posToTextOffset(doc, selection.from),
      to: posToTextOffset(doc, selection.to),
    };
  }

  selectRange(from: number, to: number): void {
    const { doc, tr } = this.editor.state;
    const pmFrom = textOffsetToPos(doc, from);
    const pmTo = textOffsetToPos(doc, to);
    const sel = TextSelection.create(doc, pmFrom, pmTo);
    this.editor.view.dispatch(tr.setSelection(sel).scrollIntoView());
    this.editor.view.focus();
  }

  isMarkActive(mark: MarkName): boolean {
    return this.editor.isActive(mark);
  }

  toggleMark(mark: MarkName): void {
    const chain = this.editor.chain().focus();
    switch (mark) {
      case "bold":
        chain.toggleBold().run();
        break;
      case "italic":
        chain.toggleItalic().run();
        break;
      case "underline":
        chain.toggleUnderline().run();
        break;
      case "strike":
        chain.toggleStrike().run();
        break;
      case "code":
        chain.toggleCode().run();
        break;
      case "highlight":
        chain.toggleHighlight().run();
        break;
      case "superscript":
        chain.toggleSuperscript().run();
        break;
      case "subscript":
        chain.toggleSubscript().run();
        break;
      case "link":
        this.editor.emit("linkEdit", {});
        break;
    }
    this.onMutate?.();
  }

  highlight(color: string | null): void {
    const chain = this.editor.chain().focus();
    if (color === null) {
      chain.unsetHighlight().run();
    } else {
      chain.setHighlight({ color }).run();
    }
    this.onMutate?.();
  }

  currentColor(): string | null {
    const { doc, selection, storedMarks } = this.editor.state;
    const colorOf = (marks: readonly PMMark[]) => {
      const color = marks.find((mark) => mark.type.name === "textStyle")?.attrs.color;
      return typeof color === "string" ? color : null;
    };
    /* Au curseur : la couleur mémorisée, ou celle du texte autour. Sur une
       sélection : celle du premier passage colorisé — `getAttributes` ne lit
       que le bord gauche (ou les marques mémorisées), et ne voit donc pas un
       mot coloré précédé de texte neutre. */
    if (selection.empty) return colorOf(storedMarks ?? selection.$from.marks());
    let color: string | null = null;
    doc.nodesBetween(selection.from, selection.to, (node) => {
      color = colorOf(node.marks);
      return color === null;
    });
    return color;
  }

  setColor(color: string | null): void {
    const chain = this.editor.chain().focus();
    if (color === null) {
      chain.unsetTextColor().run();
    } else {
      chain.setTextColor(color).run();
    }
    this.onMutate?.();
  }

  setLink(href: string | null): void {
    const chain = this.editor.chain().focus();
    if (href === null) {
      chain.unsetLink().run();
    } else {
      chain.setLink({ href }).run();
    }
    this.onMutate?.();
  }

  currentHref(): string | undefined {
    const attrs = this.editor.getAttributes("link") as { href?: string };
    return attrs?.href;
  }

  clearMarks(): void {
    this.editor.chain().focus().unsetAllMarks().run();
    this.onMutate?.();
  }

  attrs(): BlockAttrs {
    if (this.editor.isDestroyed) return EMPTY_ATTRS;
    const { task, checked } = readTaskAttrs(this.editor);
    return {
      id: readBlockId(this.editor),
      kind: readKind(this.editor),
      bullet: this.editor.isActive("bulletList") && !task,
      ordered: this.editor.isActive("orderedList"),
      task,
      checked,
      indent: readListDepth(this.editor),
      align: readAlign(this.editor),
      marked: false,
    };
  }

  setAttrs(patch: Partial<BlockAttrs>): boolean {
    let ok = true;
    if (patch.kind !== undefined) ok = this.turnInto(patch.kind) && ok;
    if (patch.align !== undefined) ok = this.setAlign(patch.align) && ok;
    if (patch.bullet !== undefined && patch.bullet !== this.attrs().bullet) {
      ok = this.toggleMeta("bullet") && ok;
    }
    if (patch.ordered !== undefined && patch.ordered !== this.attrs().ordered) {
      ok = this.toggleMeta("ordered") && ok;
    }
    if (patch.task !== undefined && patch.task !== this.attrs().task) {
      ok = this.toggleTask() && ok;
    }
    if (patch.checked !== undefined && patch.checked !== this.attrs().checked) {
      ok = this.toggleChecked() && ok;
    }
    return ok;
  }

  turnInto(target: BlockTarget): boolean {
    const chain = this.editor.chain().focus();
    let ok = false;
    switch (target) {
      case "p":
        ok = chain.setParagraph().run();
        break;
      case "h1":
        ok = chain.setHeading({ level: 1 }).run();
        break;
      case "h2":
        ok = chain.setHeading({ level: 2 }).run();
        break;
      case "h3":
        ok = chain.setHeading({ level: 3 }).run();
        break;
      case "quote":
        ok = chain.toggleBlockquote().run();
        break;
      case "rule":
        ok = chain.setHorizontalRule().run();
        break;
    }
    this.onMutate?.();
    return ok;
  }

  toggleMeta(name: "bullet" | "ordered"): boolean {
    const chain = this.editor.chain().focus();
    const ok =
      name === "bullet" ? chain.toggleBulletList().run() : chain.toggleOrderedList().run();
    this.onMutate?.();
    return ok;
  }

  toggleQuote(): boolean {
    const ok = this.editor.chain().focus().toggleBlockquote().run();
    this.onMutate?.();
    return ok;
  }

  toggleTask(): boolean {
    const ok = this.editor.chain().focus().toggleTaskList().run();
    this.onMutate?.();
    return ok;
  }

  toggleChecked(): boolean {
    const { $from } = this.editor.state.selection;
    for (let d = $from.depth; d >= 1; d--) {
      const node = $from.node(d);
      if (node.type.name === "taskItem") {
        const pos = $from.before(d);
        const { tr } = this.editor.state;
        tr.setNodeMarkup(pos, undefined, {
          ...node.attrs,
          checked: !node.attrs.checked,
        });
        this.editor.view.dispatch(tr);
        this.onMutate?.();
        return true;
      }
    }
    return false;
  }

  changeIndent(delta: number): boolean {
    const typeName = this.attrs().task ? "taskItem" : "listItem";
    const itemType = this.editor.schema.nodes[typeName];
    if (!itemType) return false;
    const cmd = delta > 0 ? sinkListItem(itemType) : liftListItem(itemType);
    const ok = cmd(this.editor.state, (tr) => this.editor.view.dispatch(tr));
    this.onMutate?.();
    return ok;
  }

  setAlign(align: Align): boolean {
    const ok = this.editor.chain().focus().setTextAlign(align).run();
    this.onMutate?.();
    return ok;
  }

  clearFormatting(): boolean {
    const ok = this.editor.chain().focus().unsetAllMarks().setParagraph().run();
    this.onMutate?.();
    return ok;
  }

  moveBlock(direction: -1 | 1): boolean {
    const { doc, selection } = this.editor.state;
    const { $from } = selection;

    /* Dans une liste, le bloc utile est l’item courant et non toute la liste.
       Hors liste, on revient au bloc de premier niveau. Le déplacement reste
       parmi les frères du même parent : il ne change jamais l’indentation. */
    let pos: number | null = null;
    for (let depth = $from.depth; depth >= 1; depth--) {
      const name = $from.node(depth).type.name;
      if (name === "listItem" || name === "taskItem") {
        pos = $from.before(depth);
        break;
      }
    }
    if (pos === null) {
      if ($from.depth < 1) return false;
      pos = $from.before(1);
    }

    const node = doc.nodeAt(pos);
    if (!node) return false;
    const $pos = doc.resolve(pos);
    const parent = $pos.parent;
    const index = $pos.index();
    const targetIndex = index + direction;
    if (targetIndex < 0 || targetIndex >= parent.childCount) return false;

    const sibling = parent.child(targetIndex);
    const selectionOffset = Math.max(0, selection.from - pos);
    const originalInsertPos =
      direction < 0
        ? pos - sibling.nodeSize
        : pos + node.nodeSize + sibling.nodeSize;
    const tr = this.editor.state.tr.delete(pos, pos + node.nodeSize);
    const insertPos = tr.mapping.map(originalInsertPos);
    tr.insert(insertPos, node);

    const nextSelectionPos = Math.max(
      0,
      Math.min(insertPos + selectionOffset, tr.doc.content.size),
    );
    tr.setSelection(TextSelection.near(tr.doc.resolve(nextSelectionPos)));
    this.editor.view.dispatch(tr.scrollIntoView());
    this.onMutate?.();
    return true;
  }

  duplicateBlock(): boolean {
    const { doc, selection } = this.editor.state;
    const { $from } = selection;
    if ($from.depth < 1) return false;
    const pos = $from.before(1);
    const node = doc.nodeAt(pos);
    if (!node) return false;
    const copy = node.type.create(
      { ...node.attrs, "data-block-id": null },
      node.content,
      node.marks,
    );
    const tr = this.editor.state.tr.insert(pos + node.nodeSize, copy);
    this.editor.view.dispatch(tr);
    this.onMutate?.();
    return true;
  }

  deleteBlock(): boolean {
    const info = activeBlockInfo(this.editor);
    if (!info) return false;
    const tr = this.editor.state.tr.delete(info.pos, info.pos + info.node.nodeSize);
    this.editor.view.dispatch(tr);
    this.onMutate?.();
    return true;
  }

  insertRule(): boolean {
    const ok = this.editor.chain().focus().setHorizontalRule().run();
    this.onMutate?.();
    return ok;
  }

  insertTable(rows: number, cols: number): boolean {
    const ok = this.editor
      .chain()
      .focus()
      .insertTable({ rows, cols, withHeaderRow: true })
      .run();
    this.onMutate?.();
    return ok;
  }

  inTable(): boolean {
    return this.editor.isActive("table");
  }

  tableCommand(
    action:
      | "rowAbove"
      | "rowBelow"
      | "columnLeft"
      | "columnRight"
      | "deleteRow"
      | "deleteColumn"
      | "deleteTable",
  ): boolean {
    const chain = this.editor.chain().focus();
    let ok = false;
    switch (action) {
      case "rowAbove":
        ok = chain.addRowBefore().run();
        break;
      case "rowBelow":
        ok = chain.addRowAfter().run();
        break;
      case "columnLeft":
        ok = chain.addColumnBefore().run();
        break;
      case "columnRight":
        ok = chain.addColumnAfter().run();
        break;
      case "deleteRow":
        ok = chain.deleteRow().run();
        break;
      case "deleteColumn":
        ok = chain.deleteColumn().run();
        break;
      case "deleteTable":
        ok = chain.deleteTable().run();
        break;
    }
    this.onMutate?.();
    return ok;
  }

  splitBlock(patch?: Partial<BlockAttrs>): boolean {
    const dispatch = (tr: typeof this.editor.state.tr) =>
      this.editor.view.dispatch(tr);
    const itemTypeName = this.attrs().task
      ? "taskItem"
      : this.attrs().bullet || this.attrs().ordered
        ? "listItem"
        : null;
    const itemType = itemTypeName ? this.editor.schema.nodes[itemTypeName] : null;
    const ok =
      (itemType && splitListItem(itemType)(this.editor.state, dispatch)) ||
      pmSplitBlock(this.editor.state, dispatch);
    if (patch) this.setAttrs(patch);
    this.onMutate?.();
    return ok;
  }

  toggleCheckedById(blockId: string): boolean {
    let targetPos: number | null = null;
    let targetNode: PMNode | null = null;
    this.editor.state.doc.descendants((node, pos) => {
      if (targetPos !== null) return false;
      if (node.type.name === "taskItem" && node.attrs?.["data-block-id"] === blockId) {
        targetPos = pos;
        targetNode = node;
        return false;
      }
      return true;
    });
    if (targetPos === null || !targetNode) return false;
    const node = targetNode as PMNode;
    const tr = this.editor.state.tr.setNodeMarkup(targetPos, undefined, {
      ...node.attrs,
      checked: !node.attrs.checked,
    });
    this.editor.view.dispatch(tr);
    this.onMutate?.();
    return true;
  }

  blockIdAtCursor(): string | null {
    return readBlockId(this.editor);
  }

  insertText(text: string): void;
  insertText(index: number, text: string): void;
  insertText(arg1: string | number, arg2?: string): void {
    const { doc, tr, selection } = this.editor.state;
    const insertAt =
      typeof arg1 === "number" ? textOffsetToPos(doc, arg1) : selection.from;
    const rawText = typeof arg1 === "number" ? arg2 ?? "" : arg1;
    const lines = rawText.split("\n");
    if (lines.length === 1) {
      this.editor.view.dispatch(tr.insertText(rawText, insertAt));
    } else {
      const sel = TextSelection.create(doc, insertAt, insertAt);
      this.editor.view.dispatch(tr.setSelection(sel));
      if (lines[0]) {
        const pos = this.editor.state.selection.from;
        this.editor.view.dispatch(this.editor.state.tr.insertText(lines[0], pos));
      }
      for (let i = 1; i < lines.length; i++) {
        this.splitBlock();
        if (lines[i]) {
          const pos = this.editor.state.selection.from;
          this.editor.view.dispatch(this.editor.state.tr.insertText(lines[i], pos));
        }
      }
    }
    this.onMutate?.();
  }

  blockText(): string {
    const info = activeBlockInfo(this.editor);
    return info ? info.node.textContent : "";
  }

  changeCase(mode: CaseMode): boolean {
    const { from, to, empty } = this.editor.state.selection;
    if (empty) return false;
    const selected = this.editor.state.doc.textBetween(from, to, "\n");
    const next = applyCase(selected, mode);
    this.editor.view.dispatch(this.editor.state.tr.insertText(next, from, to));
    this.onMutate?.();
    return true;
  }

  words(): number {
    const text = this.text().trim();
    if (!text) return 0;
    return text.split(/\s+/).filter(Boolean).length;
  }

  text(): string {
    const { doc } = this.editor.state;
    return doc.textBetween(0, doc.content.size, "\n");
  }

  blocks(): Block[] {
    return docToBlocks(this.editor);
  }

  setBlocks(blocks: Block[]): void {
    this.editor.commands.setContent(blocksToHtml(blocks));
    this.onMutate?.();
  }

  replaceAll(query: string, replacement: string): number {
    if (!query) return 0;
    const text = this.text();
    const escaped = query.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const matches = [...text.matchAll(new RegExp(escaped, "gi"))];
    if (matches.length === 0) return 0;
    const { tr } = this.editor.state;
    for (let i = matches.length - 1; i >= 0; i--) {
      const m = matches[i];
      if (m.index === undefined) continue;
      const pmFrom = textOffsetToPos(tr.doc, m.index);
      const pmTo = textOffsetToPos(tr.doc, m.index + m[0].length);
      tr.insertText(replacement, pmFrom, pmTo);
    }
    this.editor.view.dispatch(tr);
    this.onMutate?.();
    return matches.length;
  }

  replaceOne(match: { from: number; to: number }, replacement: string): void {
    const { doc, tr } = this.editor.state;
    const pmFrom = textOffsetToPos(doc, match.from);
    const pmTo = textOffsetToPos(doc, match.to);
    this.editor.view.dispatch(tr.insertText(replacement, pmFrom, pmTo));
    this.onMutate?.();
  }

  undo(): void {
    this.editor.commands.undo();
    this.onMutate?.();
  }

  redo(): void {
    this.editor.commands.redo();
    this.onMutate?.();
  }
}
