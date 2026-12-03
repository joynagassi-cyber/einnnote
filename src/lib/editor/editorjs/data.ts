import type { OutputBlockData, OutputData } from "@editorjs/editorjs";
import type { Block } from "@/types";
import { blockText } from "./inline";
import { makeId, metaData, readMeta, type BlockMeta } from "./tools/meta";

export const TABLE_ROW = /^(.*)#r(\d+)$/;
export function tableRowId(tableId: string, row: number): string { return `${tableId}#r${row}`; }
export function tableIdFromRow(rowId: string): string | null { return TABLE_ROW.exec(rowId)?.[1] ?? null; }
export function cellId(tableId: string, row: number, col: number): string { return `${tableId}#r${row}c${col}`; }

function groupTable(blocks: Block[], start: number): { tableId: string; rows: Block[][]; withHeadings: boolean; end: number } {
  const cells: Block[] = [];
  let end = start;
  while (end < blocks.length && blocks[end].table) cells.push(blocks[end++]);
  const grouped = new Map<string, Block[]>();
  for (const cell of cells) {
    const rowId = cell.table!;
    if (!grouped.has(rowId)) grouped.set(rowId, []);
    grouped.get(rowId)!.push(cell);
  }
  const ids = [...grouped.keys()];
  const tableId = ids.map(tableIdFromRow).find(Boolean) ?? `table-${cells[0]?.id ?? makeId()}`;
  return { tableId, rows: [...grouped.values()], withHeadings: cells[0]?.tableHeadings === true, end };
}

function blockToEditor(block: Block): OutputBlockData {
  const data = metaData({ marked: block.marked, indent: block.indent, align: block.align, collapsed: block.collapsed });
  const text = block.html;
  if (/^h[123]$/.test(block.kind)) return { id: block.id, type: "header", data: { text, level: Number(block.kind.slice(1)), ...data } };
  if (block.kind === "quote") return { id: block.id, type: "quote", data: { text, caption: block.caption ?? "", alignment: "left", ...data } };
  if (block.kind === "rule") return { id: block.id, type: "delimiter", data };
  if (block.task || block.bullet || block.ordered) return { id: block.id, type: "outline_item", data: { text, style: block.task ? "task" : block.ordered ? "ordered" : "bullet", checked: block.checked === true, ...data } };
  return { id: block.id, type: "paragraph", data: { text, ...data } };
}

export function blocksToEditorData(blocks: Block[]): OutputData {
  if (!blocks.length) blocks = [{ id: makeId(), html: "", kind: "p", bullet: false, indent: 0 }];
  const output: OutputBlockData[] = [];
  for (let i = 0; i < blocks.length;) {
    const block = blocks[i];
    if (!block.table) { output.push(blockToEditor(block)); i++; continue; }
    const group = groupTable(blocks, i);
    const width = Math.max(1, ...group.rows.map((r) => r.length));
    const content = group.rows.map((row) => Array.from({ length: width }, (_, c) => row[c]?.html ?? ""));
    const cellIds = group.rows.map((row, r) => Array.from({ length: width }, (_, c) => row[c]?.id ?? cellId(group.tableId, r, c)));
    output.push({ id: group.tableId, type: "table", data: { withHeadings: group.withHeadings, content, cellIds } });
    i = group.end;
  }
  return { blocks: output };
}

function fromEditor(raw: OutputBlockData, makeIdFn: () => string): Block[] {
  const id = raw.id || makeIdFn();
  const d = (raw.data ?? {}) as Record<string, unknown>;
  const meta: BlockMeta = readMeta(d);
  const base = { id, kind: "p" as const, bullet: false, indent: meta.indent ?? 0, ...(meta.align ? { align: meta.align } : {}), ...(meta.marked ? { marked: true } : {}), ...(meta.collapsed ? { collapsed: true } : {}) };
  const html = String(d.text ?? "");
  switch (raw.type) {
    case "header": { const level = Number(d.level ?? 2); return [{ ...base, kind: (`h${level}` as Block["kind"]), html }]; }
    case "quote": return [{ ...base, kind: "quote", html, ...(d.caption ? { caption: String(d.caption) } : {}) }];
    case "delimiter": return [{ ...base, kind: "rule", html: "" }];
    case "outline_item": case "list": case "checklist": {
      const style = String(d.style ?? "bullet"); const task = raw.type === "checklist" || style === "task"; const ordered = style === "ordered";
      return [{ ...base, html, bullet: !task && !ordered, ...(task ? { task: true, checked: d.checked === true } : {}), ...(ordered ? { ordered: true } : {}) }];
    }
    case "table": {
      const content = tableContent(d); const ids = tableCellIds(d, id); const headings = d.withHeadings === true;
      return content.flatMap((row, r) => row.map((value, c) => ({ id: ids[r]?.[c] ?? cellId(id, r, c), html: value, kind: "p" as const, bullet: false, indent: 0, table: tableRowId(id, r), ...(r === 0 && c === 0 && headings ? { tableHeadings: true } : {}) })));
    }
    default: return [{ ...base, html }];
  }
}

export function editorDataToBlocks(data: OutputData | OutputBlockData[] | null | undefined, makeIdFn: () => string = () => makeId()): Block[] {
  const raw = Array.isArray(data) ? data : data?.blocks ?? [];
  const blocks = raw.flatMap((item) => fromEditor(item, makeIdFn));
  return blocks.length ? blocks : [{ id: makeIdFn(), html: "", kind: "p", bullet: false, indent: 0 }];
}
export function editorBlocksText(blocks: Block[]): string { return `${blocks.map((block) => blockText(block.html)).join("\n")}\n`; }
export function tableContent(data: Record<string, unknown> | undefined): string[][] {
  return Array.isArray(data?.content) ? (data!.content as unknown[][]).map((row) => (Array.isArray(row) ? row.map((v) => String(v ?? "")) : [])) : [];
}
export function tableCellIds(data: Record<string, unknown> | undefined, id: string): string[][] {
  const content = tableContent(data); const stored = data?.cellIds;
  return content.map((row, r) => row.map((_, c) => Array.isArray(stored) && Array.isArray(stored[r]) && typeof stored[r][c] === "string" ? String(stored[r][c]) : cellId(id, r, c)));
}
