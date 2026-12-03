import type { BlockToolConstructorOptions, SanitizerConfig } from "@editorjs/editorjs";
import Table from "@editorjs/table";
import { applyMeta, metaData, readMeta, type BlockMeta } from "./meta";
import { registerTool, unregisterTool, type SyncTool } from "../registry";
import { cellId } from "../data";

/**
 * Le tableau officiel, avec une mémoire des identités.
 *
 * Le tableau Editor.js ne stocke que `content: string[][]`. Einnnote, lui, doit
 * pouvoir ancrer une question sur une cellule. On ajoute donc un tableau
 * parallèle `cellIds`, recalé à chaque enregistrement : une ligne insérée ne
 * change pas l’identité des cellules déjà écrites.
 */

interface TableDataShape {
  withHeadings?: boolean;
  stretched?: boolean;
  content?: string[][];
  cellIds?: string[][];
}

export class TableTool extends Table implements SyncTool {
  private readonly blockId: string;
  private meta: BlockMeta;
  private cellIds: string[][];
  private element?: HTMLElement;

  static get sanitize(): SanitizerConfig {
    return {
      content: {
        br: true,
        b: true,
        strong: true,
        i: true,
        em: true,
        u: true,
        s: true,
        mark: true,
        a: { href: true },
        span: { style: true, class: true },
      },
    } as unknown as SanitizerConfig;
  }

  constructor(options: BlockToolConstructorOptions) {
    super(options as never);
    this.blockId = options.block.id;
    this.meta = readMeta(options.data as Record<string, unknown>);
    const data = options.data as TableDataShape;
    this.cellIds = Array.isArray(data?.cellIds) ? data.cellIds.map((row) => [...row]) : [];
    registerTool(this.blockId, this);
  }

  render(): HTMLDivElement {
    const element = super.render();
    this.element = element;
    applyMeta(element, this.meta);
    return element;
  }

  private ensureCellIds(content: string[][]): void {
    for (let r = 0; r < content.length; r += 1) {
      if (!Array.isArray(this.cellIds[r])) this.cellIds[r] = [];
      for (let c = 0; c < content[r].length; c += 1) {
        if (!this.cellIds[r][c]) this.cellIds[r][c] = cellId(this.blockId, r, c);
      }
      this.cellIds[r].length = content[r].length;
    }
    this.cellIds.length = content.length;
  }

  save(): ReturnType<Table["save"]> {
    /* Le plugin officiel élimine les rangées vides dans save(). Einnnote ne
       peut pas le faire : un tableau vierge doit garder sa grille et ses IDs. */
    const grid = this.element?.querySelector<HTMLElement>(".tc-table") ??
      this.element?.querySelector<HTMLElement>(".tc-table__wrapper");
    const content = grid
      ? Array.from(grid.querySelectorAll<HTMLElement>(".tc-row"), (row) =>
          Array.from(row.querySelectorAll<HTMLElement>(":scope > .tc-cell"), (cell) => cell.innerHTML),
        )
      : [];
    this.ensureCellIds(content);
    return {
      withHeadings: grid?.classList.contains("tc-table--heading") ?? false,
      content,
      cellIds: this.cellIds.map((row) => [...row]),
      ...metaData(this.meta),
    } as unknown as ReturnType<Table["save"]>;
  }

  saveSync(): Record<string, unknown> {
    return this.save() as unknown as Record<string, unknown>;
  }

  setMeta(patch: Record<string, unknown>): void {
    this.meta = { ...this.meta, ...readMeta(patch) };
    if (this.element) applyMeta(this.element, this.meta);
    this.block.dispatchChange();
  }

  setText(): void {
    /* Un tableau ne se remplace pas par une ligne de texte. */
  }

  get ids(): string[][] {
    return this.cellIds.map((row) => [...row]);
  }

  removed(): void {
    unregisterTool(this.blockId, this);
  }
}

export function tableContent(data: Record<string, unknown> | undefined): string[][] {
  const content = data?.content;
  return Array.isArray(content)
    ? content.map((row) => (Array.isArray(row) ? row.map((cell) => String(cell ?? "")) : []))
    : [];
}

export function tableCellIds(
  data: Record<string, unknown> | undefined,
  tableId: string,
): string[][] {
  const ids = data?.cellIds;
  const content = tableContent(data);
  return content.map((row, r) =>
    row.map((_, c) => {
      const stored = Array.isArray(ids) && Array.isArray(ids[r]) ? ids[r][c] : undefined;
      return typeof stored === "string" && stored ? stored : cellId(tableId, r, c);
    }),
  );
}

export function tableWithHeadings(data: Record<string, unknown> | undefined): boolean {
  return data?.withHeadings === true;
}

export function tableData(
  content: string[][],
  ids: string[][],
  withHeadings = false,
): Record<string, unknown> {
  return { withHeadings, content, cellIds: ids };
}

export function setCell(content: string[][], row: number, col: number, value: string): string[][] {
  return content.map((line, r) =>
    r === row ? line.map((cell, c) => (c === col ? value : cell)) : [...line],
  );
}

export function insertRow(content: string[][], at: number): string[][] {
  const width = Math.max(1, ...content.map((row) => row.length));
  const next = content.map((row) => [...row]);
  next.splice(at, 0, Array.from({ length: width }, () => ""));
  return next;
}

export function removeRow(content: string[][], at: number): string[][] {
  if (content.length <= 1) return content.map((row) => [...row]);
  return content.filter((_, index) => index !== at).map((row) => [...row]);
}

export function insertColumn(content: string[][], at: number): string[][] {
  return content.map((row) => {
    const next = [...row];
    next.splice(at, 0, "");
    return next;
  });
}

export function removeColumn(content: string[][], at: number): string[][] {
  if ((content[0]?.length ?? 0) <= 1) return content.map((row) => [...row]);
  return content.map((row) => row.filter((_, index) => index !== at));
}

export function clampCell(value: number, max: number): number {
  return Math.min(Math.max(0, value), Math.max(0, max));
}

export function moveRow(content: string[][], from: number, to: number): string[][] {
  const next = content.map((row) => [...row]);
  const [moved] = next.splice(from, 1);
  if (!moved) return next;
  next.splice(Math.min(Math.max(0, to), next.length), 0, moved);
  return next;
}

export function moveColumn(content: string[][], from: number, to: number): string[][] {
  return content.map((row) => {
    const next = [...row];
    const [moved] = next.splice(from, 1);
    if (moved === undefined) return next;
    next.splice(Math.min(Math.max(0, to), next.length), 0, moved);
    return next;
  });
}

export function tableDimensions(content: string[][]): { rows: number; cols: number } {
  return {
    rows: content.length,
    cols: Math.max(0, ...content.map((row) => row.length)),
  };
}

export function emptyTable(rows: number, cols: number): string[][] {
  return Array.from({ length: Math.max(1, rows) }, () =>
    Array.from({ length: Math.max(1, cols) }, () => ""),
  );
}

export function normalizeTable(content: string[][]): string[][] {
  const width = Math.max(1, ...content.map((row) => row.length));
  return content.map((row) => {
    const next = row.map((cell) => String(cell ?? ""));
    while (next.length < width) next.push("");
    return next;
  });
}

export function isTableTool(name: string | undefined): boolean {
  return name === "table";
}

export function tableBlockData(
  data: Record<string, unknown> | undefined,
  tableId: string,
): { withHeadings: boolean; content: string[][]; cellIds: string[][] } {
  const content = normalizeTable(tableContent(data));
  return {
    withHeadings: tableWithHeadings(data),
    content,
    cellIds: tableCellIds({ ...data, content }, tableId),
  };
}

export function tableRowIds(ids: string[][]): string[] {
  return ids.map((_, index) => `row-${index}`);
}

export function tableCellAt(ids: string[][], row: number, col: number): string | undefined {
  return ids[row]?.[col];
}

export function tableCellPosition(
  ids: string[][],
  id: string,
): { row: number; col: number } | null {
  for (let row = 0; row < ids.length; row += 1) {
    const col = ids[row].indexOf(id);
    if (col >= 0) return { row, col };
  }
  return null;
}

export function tableCellCount(ids: string[][]): number {
  return ids.reduce((sum, row) => sum + row.length, 0);
}

export function tableRow(ids: string[][], row: number): string[] {
  return ids[row] ? [...ids[row]] : [];
}

export function tableColumn(ids: string[][], col: number): string[] {
  return ids.map((row) => row[col]).filter(Boolean) as string[];
}

export function replaceCellId(
  ids: string[][],
  row: number,
  col: number,
  id: string,
): string[][] {
  return ids.map((line, r) => line.map((cell, c) => (r === row && c === col ? id : cell)));
}

export function ensureTableIds(
  ids: string[][],
  content: string[][],
  tableId: string,
): string[][] {
  return content.map((row, r) =>
    row.map((_, c) => ids[r]?.[c] || cellId(tableId, r, c)),
  );
}

export function tableRowIdAt(ids: string[][], row: number): string {
  return ids[row]?.[0] ?? `row-${row}`;
}

export function tableColumnIdAt(ids: string[][], col: number): string {
  return ids[0]?.[col] ?? `col-${col}`;
}

export function tableCellIdsFromBlocks(
  blocks: { id: string; table?: string }[],
): string[][] {
  const rows: string[][] = [];
  let current: string | null = null;
  for (const block of blocks) {
    if (!block.table) continue;
    if (block.table !== current) {
      rows.push([]);
      current = block.table;
    }
    rows[rows.length - 1].push(block.id);
  }
  return rows;
}

export function tableRowsFromBlocks(
  blocks: { id: string; table?: string; html: string }[],
): { rowId: string; cells: { id: string; html: string }[] }[] {
  const rows: { rowId: string; cells: { id: string; html: string }[] }[] = [];
  for (const block of blocks) {
    if (!block.table) continue;
    let row = rows[rows.length - 1];
    if (!row || row.rowId !== block.table) {
      row = { rowId: block.table, cells: [] };
      rows.push(row);
    }
    row.cells.push({ id: block.id, html: block.html });
  }
  return rows;
}