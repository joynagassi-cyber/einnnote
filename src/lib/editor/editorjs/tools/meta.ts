import type { SanitizerConfig } from "@editorjs/editorjs";

/** Les métadonnées produit portées par chaque bloc, quel que soit l’outil. */
export interface BlockMeta {
  marked?: boolean;
  indent?: number;
  align?: "center" | "right";
  collapsed?: boolean;
}

export const INLINE_SANITIZE: SanitizerConfig = {
  br: true,
  b: true,
  strong: true,
  i: true,
  em: true,
  u: true,
  s: true,
  strike: true,
  del: true,
  code: true,
  sub: true,
  sup: true,
  mark: { class: true, "data-color": true },
  a: { href: true, target: true, rel: true },
  span: { class: true, style: true },
  font: { color: true },
} as unknown as SanitizerConfig;

export function readMeta(data: Record<string, unknown> | undefined): BlockMeta {
  const source = data ?? {};
  const meta: BlockMeta = {};
  if (source.marked === true) meta.marked = true;
  const indent = Number(source.indent ?? 0);
  if (indent > 0) meta.indent = Math.min(3, Math.floor(indent));
  if (source.align === "center" || source.align === "right") meta.align = source.align;
  if (source.collapsed === true) meta.collapsed = true;
  return meta;
}

/** Les métadonnées dans le DOM : elles survivent à la relecture de l’outil. */
export function applyMeta(element: HTMLElement, meta: BlockMeta): void {
  if (meta.marked) element.dataset.marked = "true";
  else delete element.dataset.marked;

  element.dataset.indent = String(meta.indent ?? 0);
  element.style.marginLeft = meta.indent ? `${meta.indent * 28}px` : "";

  element.style.textAlign = meta.align ?? "";
  if (meta.align) element.dataset.align = meta.align;
  else delete element.dataset.align;

  element.classList.toggle("is-collapsed", meta.collapsed === true);
}

/** Les métadonnées telles qu’elles sont enregistrées dans `data`. */
export function metaData(meta: BlockMeta): Record<string, unknown> {
  return {
    ...(meta.marked ? { marked: true } : {}),
    ...(meta.indent ? { indent: meta.indent } : {}),
    ...(meta.align ? { align: meta.align } : {}),
    ...(meta.collapsed ? { collapsed: true } : {}),
  };
}

export function textOf(data: Record<string, unknown> | undefined): string {
  return typeof data?.text === "string" ? data.text : "";
}

export function makeId(prefix = "b"): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

/**
 * Règle de collage commune : les outils de texte n’acceptent que nos balises.
 * Le collage riche est géré par Editor.js ; ce filet évite qu’un outil maison
 * laisse entrer une balise active.
 */
export const TEXT_PASTE_CONFIG = {
  tags: ["P", "BR", "STRONG", "B", "EM", "I", "U", "S", "MARK", "A", "CODE", "SUP", "SUB", "SPAN"],
};

export type TextToolElement = HTMLElement & {
  innerHTML: string;
};

/** Petit utilitaire : un outil de texte doit pouvoir être vidé sans `<br>`. */
export function cleanText(html: string): string {
  return html === "<br>" ? "" : html;
}

export function setTextElement(element: HTMLElement, text: string): void {
  element.innerHTML = text;
}

export function readTextElement(element: HTMLElement | undefined): string {
  if (!element) return "";
  const clone = element.cloneNode(true) as HTMLElement;
  for (const decoration of Array.from(
    clone.querySelectorAll<HTMLElement>("a[data-note-link], span.einnote-tag"),
  )) {
    decoration.replaceWith(...Array.from(decoration.childNodes));
  }
  const html = clone.innerHTML.replace(
    /color:\s*rgb\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*\)/gi,
    (_match, red: string, green: string, blue: string) =>
      `color: #${[red, green, blue].map((part) => Number(part).toString(16).padStart(2, "0")).join("")}`,
  );
  return cleanText(html);
}

export function stop(event: Event): void {
  event.preventDefault();
  event.stopPropagation();
}

export const TOOL_ATTR = "data-einnote-tool";

export function tag(name: string, className: string, attrs: Record<string, string> = {}): HTMLElement {
  const element = document.createElement(name);
  element.className = className;
  for (const [key, value] of Object.entries(attrs)) element.setAttribute(key, value);
  return element;
}

export function text(content: string): Text {
  return document.createTextNode(content);
}

export function inline(tag: string): HTMLElement {
  return document.createElement(tag);
}

export const NO_BREAK = " ";

export function empty(element: HTMLElement): boolean {
  return (element.textContent ?? "").length === 0;
}

export type InlineTag = "strong" | "em" | "u" | "s" | "code" | "sup" | "sub" | "mark" | "a" | "span";

export function wrap(element: HTMLElement, tag: InlineTag): HTMLElement {
  const wrapper = document.createElement(tag);
  wrapper.append(element);
  return wrapper;
}

export function unwrap(element: HTMLElement): void {
  const parent = element.parentNode;
  if (!parent) return;
  while (element.firstChild) parent.insertBefore(element.firstChild, element);
  parent.removeChild(element);
}

export function isText(node: Node): node is Text {
  return node.nodeType === Node.TEXT_NODE;
}

export function isElement(node: Node): node is HTMLElement {
  return node.nodeType === Node.ELEMENT_NODE;
}

export function closestElement(node: Node | null, selector: string, root: HTMLElement): HTMLElement | null {
  const element = node && (isElement(node) ? node : node.parentElement);
  const found = element?.closest(selector) as HTMLElement | null;
  return found && root.contains(found) ? found : null;
}

export function selectedRange(root: HTMLElement): Range | null {
  const selection = window.getSelection();
  if (!selection || selection.rangeCount === 0) return null;
  const range = selection.getRangeAt(0);
  if (!root.contains(range.commonAncestorContainer)) return null;
  return range;
}

export function textNodes(range: Range, root: HTMLElement): Text[] {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const nodes: Text[] = [];
  let node = walker.nextNode() as Text | null;
  while (node) {
    if (range.intersectsNode(node)) nodes.push(node);
    node = walker.nextNode() as Text | null;
  }
  return nodes;
}

export function blockRoot(node: Node | null, root: HTMLElement): HTMLElement | null {
  return closestElement(node, ".ce-block__content", root);
}

export const INLINE_TAGS: Record<string, string[]> = {
  bold: ["strong", "b"],
  italic: ["em", "i"],
  underline: ["u"],
  strike: ["s", "strike", "del"],
  code: ["code"],
  superscript: ["sup"],
  subscript: ["sub"],
};

export function hasAncestorTag(
  node: Node | null,
  tags: string[],
  root: HTMLElement,
): HTMLElement | null {
  let current: HTMLElement | null = node && (isElement(node) ? node : node.parentElement);
  while (current && current !== root) {
    if (tags.includes(current.tagName.toLowerCase())) return current;
    current = current.parentElement;
  }
  return null;
}

export function markActive(range: Range | null, root: HTMLElement, tags: string[]): boolean {
  if (!range) return false;
  const nodes = textNodes(range, root).filter((node) => (node.textContent ?? "").length > 0);
  if (nodes.length === 0) {
    return Boolean(hasAncestorTag(range.startContainer, tags, root));
  }
  return nodes.every((node) => Boolean(hasAncestorTag(node, tags, root)));
}

export function linkActive(range: Range | null, root: HTMLElement): HTMLAnchorElement | null {
  if (!range) return null;
  return hasAncestorTag(range.startContainer, ["a"], root) as HTMLAnchorElement | null;
}

export function highlightActive(range: Range | null, root: HTMLElement): HTMLElement | null {
  if (!range) return null;
  return hasAncestorTag(range.startContainer, ["mark"], root);
}

/** Applique une balise à chaque morceau de texte sélectionné. */
export function surroundSelection(
  range: Range,
  root: HTMLElement,
  make: () => HTMLElement,
): void {
  const nodes = textNodes(range, root);
  for (const node of nodes.reverse()) {
    const length = node.textContent?.length ?? 0;
    if (length === 0) continue;
    const start = node === range.startContainer ? range.startOffset : 0;
    const end = node === range.endContainer ? range.endOffset : length;
    if (end <= start) continue;
    const piece = document.createRange();
    piece.setStart(node, start);
    piece.setEnd(node, end);
    const wrapper = make();
    try {
      piece.surroundContents(wrapper);
    } catch {
      /* Un morceau peut chevaucher une frontière de balise : on l’extrait
         plutôt que de perdre la mise en forme demandée. */
      wrapper.append(piece.extractContents());
      piece.insertNode(wrapper);
    }
  }
}

/** Retire les balises demandées dans la sélection, sans toucher au texte. */
export function removeTagsInRange(
  range: Range,
  root: HTMLElement,
  tags: string[],
): void {
  const nodes = textNodes(range, root);
  for (const node of nodes) {
    let ancestor = hasAncestorTag(node, tags, root);
    while (ancestor) {
      /* On ne déplie que si tout le texte de la balise est sélectionné :
         sinon, on laisse la balise et on coupe le morceau choisi. */
      const all = document.createRange();
      all.selectNodeContents(ancestor);
      const selected = document.createRange();
      selected.setStart(node, node === range.startContainer ? range.startOffset : 0);
      selected.setEnd(
        node,
        node === range.endContainer ? range.endOffset : node.textContent?.length ?? 0,
      );
      if (
        all.toString() === selected.toString() &&
        ancestor.textContent === selected.toString()
      ) {
        const parent = ancestor.parentNode;
        unwrap(ancestor);
        if (!parent) break;
      } else {
        /* Cas partiel : on isole le texte sélectionné hors de la balise. */
        const fragment = selected.extractContents();
        const holder = document.createElement("span");
        holder.append(fragment);
        selected.insertNode(holder);
        const before = document.createRange();
        before.selectNodeContents(ancestor);
        before.setEndBefore(holder);
        const after = document.createRange();
        after.selectNodeContents(ancestor);
        after.setStartAfter(holder);
        const beforeFrag = before.extractContents();
        const afterFrag = after.extractContents();
        ancestor.replaceWith(beforeFrag, holder, afterFrag);
        unwrap(holder);
      }
      ancestor = hasAncestorTag(node, tags, root);
    }
  }
}

/** Retire toutes les marques en ligne de la sélection. */
export function clearInlineRange(range: Range, root: HTMLElement): void {
  const all = [
    "strong",
    "b",
    "em",
    "i",
    "u",
    "s",
    "strike",
    "del",
    "code",
    "sup",
    "sub",
    "mark",
    "a",
    "span",
    "font",
  ];
  removeTagsInRange(range, root, all);
}

function toHexColor(value: string): string | undefined {
  const match = value.match(/^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/i);
  if (!match) return value;
  return `#${match.slice(1, 4).map((part) => Number(part).toString(16).padStart(2, "0")).join("")}`;
}

export function colorAt(range: Range | null, root: HTMLElement): string | null {
  if (!range) return null;
  const span = hasAncestorTag(range.startContainer, ["span", "font"], root);
  if (!span) return null;
  const value = span.style.color || span.getAttribute("color");
  return value ? toHexColor(value) ?? value : null;
}

export function hrefAt(range: Range | null, root: HTMLElement): string | undefined {
  return linkActive(range, root)?.getAttribute("href") ?? undefined;
}

export function replaceRangeText(range: Range, value: string): void {
  range.deleteContents();
  const node = document.createTextNode(value);
  range.insertNode(node);
  range.setStartAfter(node);
  range.collapse(true);
  const selection = window.getSelection();
  selection?.removeAllRanges();
  selection?.addRange(range);
}

export function absoluteTextOffset(root: HTMLElement, node: Node, offset: number): number {
  const range = document.createRange();
  range.selectNodeContents(root);
  range.setEnd(node, offset);
  return range.toString().length;
}