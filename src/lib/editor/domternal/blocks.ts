import type { Editor } from "@domternal/core";
import type { Node as PMNode } from "@domternal/pm/model";
import { DOMSerializer } from "@domternal/pm/model";
import type { Block, BlockKind } from "@/types";
import { sanitizeHtml } from "@/lib/editor/blocks";

/**
 * Conversion bidirectionnelle entre les `Block[]` persistés d’Einnote et
 * le document ProseMirror / HTML de Domternal.
 *
 * Règle clé : chaque bloc conserve son identifiant (`data-block-id`), ses
 * attributs structurels (`bullet`, `ordered`, `task`, `checked`, `indent`,
 * `align`), et les blocs riches Domternal (`callout`, `image`, `codeBlock`,
 * `details`, `table`, `h4`) voyagent dans `html` sans perdre une seule propriété.
 */

function escapeAttr(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

/**
 * Bloc riche Domterminal stocké tel quel (encadré, image, code, accordéon,
 * tableau, titre 4).
 *
 * On regarde la première balise et, pour un `<div>`, son `data-type` — pas
 * l’ordre des attributs. La sérialisation de Domterminal écrit en effet
 * `data-tone` et `data-icon` avant `data-type` : exiger `<div data-type=…`
 * en tête faisait passer un encadré pour un paragraphe, qui était alors
 * réenveloppé dans un `<p>` — et se cassait au chargement suivant.
 */
function isRichWrapperHtml(html: string): boolean {
  const open = /^<([a-z0-9-]+)([^<>]*)>/i.exec(html.trim());
  if (!open) return false;
  const tag = open[1]?.toLowerCase() ?? "";
  const attributes = open[2] ?? "";
  if (tag === "div") {
    return /(^|\s)data-type=(["'])callout\2/i.test(attributes);
  }
  return ["img", "figure", "pre", "details", "table", "h4"].includes(tag);
}

function injectBlockId(html: string, id: string): string {
  if (!id || /data-block-id=/.test(html)) return html;
  return html.replace(
    /^<([a-z0-9-]+)(\s|>)/i,
    '<$1 data-block-id="' + escapeAttr(id) + '"$2',
  );
}

export function blocksToHtml(blocks: Block[]): string {
  if (blocks.length === 0) return "<p></p>";

  const out: string[] = [];
  let i = 0;

  while (i < blocks.length) {
    const block = blocks[i];

    /* 1. Tableaux legacy stockés ligne par ligne (`block.table`) */
    if (block.table !== undefined) {
      const tableRows: { cells: Block[] }[] = [];
      let rowId = block.table;
      let currentCells: Block[] = [];
      while (i < blocks.length && blocks[i].table !== undefined) {
        const cell = blocks[i];
        if (cell.table !== rowId && currentCells.length > 0) {
          tableRows.push({ cells: currentCells });
          currentCells = [];
          rowId = cell.table!;
        }
        currentCells.push(cell);
        i++;
      }
      if (currentCells.length > 0) tableRows.push({ cells: currentCells });

      const withHeader = Boolean(tableRows[0]?.cells[0]?.tableHeadings);
      const rowsHtml = tableRows
        .map((row, rIndex) => {
          const tag = withHeader && rIndex === 0 ? "th" : "td";
          const cells = row.cells
            .map((cell) => `<${tag}><p>${sanitizeHtml(cell.html)}</p></${tag}>`)
            .join("");
          return `<tr>${cells}</tr>`;
        })
        .join("");
      out.push(`<table data-block-id="${escapeAttr(block.id)}"><tbody>${rowsHtml}</tbody></table>`);
      continue;
    }

    /* 2. Listes groupées (puces, numérotées, tâches) avec imbrication `indent` */
    if (block.task || block.bullet || block.ordered) {
      type ListMode = "task" | "bullet" | "ordered";
      const modeOf = (blk: Block): ListMode | null =>
        blk.task ? "task" : blk.ordered ? "ordered" : blk.bullet ? "bullet" : null;

      const listRun: Block[] = [];
      const firstMode = modeOf(block);
      while (i < blocks.length) {
        const m = modeOf(blocks[i]);
        if (!m || (listRun.length > 0 && blocks[i].indent === 0 && m !== firstMode)) break;
        listRun.push(blocks[i]);
        i++;
      }

      const openTag = (mode: ListMode) =>
        mode === "task"
          ? '<ul data-type="taskList">'
          : mode === "ordered"
            ? "<ol>"
            : "<ul>";
      const closeTag = (mode: ListMode) => (mode === "ordered" ? "</ol>" : "</ul>");

      const stack: { mode: ListMode; openLi: boolean }[] = [];
      let html = "";

      for (const item of listRun) {
        const mode = modeOf(item) ?? "bullet";
        const targetDepth = Math.max(1, (item.indent ?? 0) + 1);

        while (stack.length > targetDepth) {
          const top = stack.pop()!;
          if (top.openLi) html += "</li>";
          html += closeTag(top.mode);
        }

        if (stack.length === targetDepth && stack[stack.length - 1].mode !== mode && targetDepth === 1) {
          const top = stack.pop()!;
          if (top.openLi) html += "</li>";
          html += closeTag(top.mode);
        }

        while (stack.length < targetDepth) {
          if (stack.length > 0 && !stack[stack.length - 1].openLi) {
            html += "<li><p></p>";
            stack[stack.length - 1].openLi = true;
          }
          html += openTag(mode);
          stack.push({ mode, openLi: false });
        }

        const current = stack[stack.length - 1];
        if (current.openLi) {
          html += "</li>";
          current.openLi = false;
        }

        const liAttrs =
          mode === "task"
            ? ` data-type="taskItem" data-checked="${item.checked ? "true" : "false"}"`
            : "";
        html += `<li${liAttrs} data-block-id="${escapeAttr(item.id)}"><p>${sanitizeHtml(item.html)}</p>`;
        current.openLi = true;
      }

      while (stack.length > 0) {
        const top = stack.pop()!;
        if (top.openLi) html += "</li>";
        html += closeTag(top.mode);
      }

      out.push(html);
      continue;
    }

    /* 3. Blocs enrichis Domternal stockés tels quels */
    if (isRichWrapperHtml(block.html)) {
      out.push(injectBlockId(sanitizeHtml(block.html.trim()), block.id));
      i++;
      continue;
    }

    const alignAttr = block.align ? ` style="text-align: ${block.align}"` : "";
    const idAttr = ` data-block-id="${escapeAttr(block.id)}"`;
    const body = sanitizeHtml(block.html);

    if (block.kind === "rule") {
      out.push(`<hr${idAttr} />`);
    } else if (block.kind === "quote") {
      if (/^<p[\s>]/i.test(body.trim())) {
        out.push(`<blockquote${idAttr}>${body}</blockquote>`);
      } else {
        out.push(`<blockquote${idAttr}><p${alignAttr}>${body}</p></blockquote>`);
      }
    } else if (block.kind === "h1" || block.kind === "h2" || block.kind === "h3") {
      out.push(`<${block.kind}${idAttr}${alignAttr}>${body}</${block.kind}>`);
    } else {
      out.push(`<p${idAttr}${alignAttr}>${body}</p>`);
    }
    i++;
  }

  return out.join("");
}

function serializeInnerHtml(node: PMNode, serializer: DOMSerializer): string {
  const wrap = document.createElement("div");
  node.content.forEach((child) => {
    wrap.appendChild(serializer.serializeNode(child));
  });
  return wrap.innerHTML;
}

function serializeOuterHtml(node: PMNode, serializer: DOMSerializer): string {
  const wrap = document.createElement("div");
  wrap.appendChild(serializer.serializeNode(node));
  return wrap.innerHTML;
}

function readAlign(node: PMNode): "center" | "right" | undefined {
  const align = node.attrs?.textAlign as string | undefined;
  if (align === "center" || align === "right") return align;
  return undefined;
}

function ensureId(node: PMNode, fallback: string): string {
  const raw = node.attrs?.["data-block-id"];
  return typeof raw === "string" && raw.length > 0 ? raw : fallback;
}

/**
 * L’identifiant d’un bloc, ou un repli numéroté dans l’ordre du document.
 * Le compteur avance pour chaque bloc, avec ou sans identifiant : un bloc
 * sauvegardé n’a jamais un identifiant vide.
 */
function nextId(node: PMNode, counter: { n: number }): string {
  return ensureId(node, `b-${++counter.n}`);
}

function isTextBlock(node: PMNode | null): node is PMNode {
  return node !== null && (node.type.name === "paragraph" || node.type.name === "heading");
}

type ListMode = "bullet" | "ordered" | "task";

/**
 * Un item de liste → un bloc. `item` porte l’identifiant et l’état « cochée »,
 * `text` est le bloc de texte qu’on sauvegarde (le premier de l’item, ou un
 * paragraphe de plus quand l’item en contient plusieurs).
 */
function pushItemBlock(
  item: PMNode,
  text: PMNode | null,
  mode: ListMode,
  indent: number,
  serializer: DOMSerializer,
  blocks: Block[],
  counter: { n: number },
): void {
  blocks.push({
    id: nextId(item, counter),
    html: isTextBlock(text)
      ? serializeInnerHtml(text, serializer)
      : serializeInnerHtml(item, serializer),
    kind: "p",
    bullet: mode === "bullet",
    ordered: mode === "ordered" ? true : undefined,
    task: mode === "task" ? true : undefined,
    checked: mode === "task" ? Boolean(item.attrs?.checked) : undefined,
    indent,
    align: text ? readAlign(text) : undefined,
  });
}

function collectListBlocks(
  listNode: PMNode,
  mode: ListMode,
  indent: number,
  serializer: DOMSerializer,
  blocks: Block[],
  counter: { n: number },
): void {
  listNode.forEach((item) => {
    pushItemBlock(item, item.firstChild, mode, indent, serializer, blocks, counter);

    /* Ce qui suit le premier paragraphe de l’item. Un bloc sauvegardé ne
       contient qu’un paragraphe : les sous-listes descendent d’un niveau,
       chaque paragraphe de plus devient un item à part entière, et tout
       autre bloc (encadré, code, tableau…) sort de la liste. Rien n’est
       abandonné — un collage de plusieurs paragraphes dans un item perdait
       tout ce qui suivait le premier. */
    item.forEach((child, _offset, idx) => {
      if (idx === 0 && isTextBlock(child)) return;
      const name = child.type.name;
      if (isTextBlock(child)) {
        pushItemBlock(child, child, mode, indent, serializer, blocks, counter);
      } else if (name === "bulletList") {
        collectListBlocks(child, "bullet", indent + 1, serializer, blocks, counter);
      } else if (name === "orderedList") {
        collectListBlocks(child, "ordered", indent + 1, serializer, blocks, counter);
      } else if (name === "taskList") {
        collectListBlocks(child, "task", indent + 1, serializer, blocks, counter);
      } else {
        collectNodeBlocks(child, serializer, blocks, counter);
      }
    });
  });
}

/** Un bloc hors liste (de premier niveau, ou sorti d’une liste) → ses blocs. */
function collectNodeBlocks(
  node: PMNode,
  serializer: DOMSerializer,
  blocks: Block[],
  counter: { n: number },
): void {
  const name = node.type.name;

  if (name === "bulletList") {
    collectListBlocks(node, "bullet", 0, serializer, blocks, counter);
    return;
  }
  if (name === "orderedList") {
    collectListBlocks(node, "ordered", 0, serializer, blocks, counter);
    return;
  }
  if (name === "taskList") {
    collectListBlocks(node, "task", 0, serializer, blocks, counter);
    return;
  }

  const id = nextId(node, counter);

  if (name === "horizontalRule") {
    blocks.push({ id, html: "", kind: "rule", bullet: false, indent: 0 });
    return;
  }

  if (name === "heading") {
    const level = Number(node.attrs?.level ?? 1);
    if (level >= 1 && level <= 3) {
      const kind = (`h${level}`) as BlockKind;
      blocks.push({
        id,
        html: serializeInnerHtml(node, serializer),
        kind,
        bullet: false,
        indent: 0,
        align: readAlign(node),
      });
    } else {
      blocks.push({
        id,
        html: serializeOuterHtml(node, serializer),
        kind: "h3",
        bullet: false,
        indent: 0,
        align: readAlign(node),
      });
    }
    return;
  }

  if (name === "blockquote") {
    const inner =
      node.childCount === 1 && node.firstChild?.type.name === "paragraph"
        ? serializeInnerHtml(node.firstChild, serializer)
        : serializeInnerHtml(node, serializer);
    blocks.push({
      id,
      html: inner,
      kind: "quote",
      bullet: false,
      indent: 0,
      align: node.firstChild ? readAlign(node.firstChild) : undefined,
    });
    return;
  }

  if (name === "table") {
    const hasHeader = Boolean(
      node.firstChild?.firstChild?.type.name === "tableHeader",
    );
    node.forEach((row, _offset, rIndex) => {
      const rowId = `${id}-r${rIndex}`;
      row.forEach((cell, _cOffset, cIndex) => {
        const inner =
          cell.childCount === 1 && cell.firstChild?.type.name === "paragraph"
            ? serializeInnerHtml(cell.firstChild, serializer)
            : serializeInnerHtml(cell, serializer);
        blocks.push({
          id: `${rowId}-c${cIndex}`,
          html: inner,
          kind: "p",
          bullet: false,
          indent: 0,
          table: rowId,
          tableHeadings: rIndex === 0 && cIndex === 0 && hasHeader ? true : undefined,
        });
      });
    });
    return;
  }

  if (
    name === "callout" ||
    name === "image" ||
    name === "codeBlock" ||
    name === "details"
  ) {
    blocks.push({
      id,
      html: serializeOuterHtml(node, serializer),
      kind: "p",
      bullet: false,
      indent: 0,
    });
    return;
  }

  /* Paragraphe standard (ou bloc inconnu) */
  blocks.push({
    id,
    html: serializeInnerHtml(node, serializer),
    kind: "p",
    bullet: false,
    indent: 0,
    align: readAlign(node),
  });
}

export function docToBlocks(editor: Editor): Block[] {
  const { doc } = editor.state;
  const serializer = DOMSerializer.fromSchema(editor.schema);
  const blocks: Block[] = [];
  const counter = { n: 0 };

  doc.forEach((node) => collectNodeBlocks(node, serializer, blocks, counter));

  if (blocks.length === 0) {
    blocks.push({
      id: "b-1",
      html: "",
      kind: "p",
      bullet: false,
      indent: 0,
    });
  }

  return blocks;
}
