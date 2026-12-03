import type {
  BlockToolConstructorOptions,
  SanitizerConfig,
  ToolboxConfig,
} from "@editorjs/editorjs";
import {
  applyMeta,
  INLINE_SANITIZE,
  metaData,
  readMeta,
  readTextElement,
  setTextElement,
  type BlockMeta,
} from "./meta";
import { registerTool, unregisterTool, type SyncTool } from "../registry";

/**
 * L’item d’outline — l’outil maison central de la migration.
 *
 * L’outil List officiel range plusieurs items dans **un** bloc : leurs
 * identités ne sont alors pas des identités Editor.js, et une question ancrée
 * sur un item ne survivrait pas à un déplacement. Ici, **chaque item est un
 * bloc** : il a son `id`, son retrait, son état de case et son repli.
 *
 * Le prix est assumé : Entrée, Tabulation, déplacement de sous-arbre et
 * numérotation sont gérés par le moteur d’Einnnote, pas par un `<ul>`.
 */

export type OutlineStyle = "bullet" | "ordered" | "task";

export interface OutlineData extends BlockMeta {
  text?: string;
  style?: OutlineStyle;
  checked?: boolean;
}

const ICONS = {
  bullet: '<svg width="18" height="18" viewBox="0 0 18 18"><circle cx="3" cy="4.5" r="1.4" fill="currentColor"/><circle cx="3" cy="9" r="1.4" fill="currentColor"/><circle cx="3" cy="13.5" r="1.4" fill="currentColor"/><rect x="7" y="3.5" width="9" height="2" rx="1" fill="currentColor"/><rect x="7" y="8" width="9" height="2" rx="1" fill="currentColor"/><rect x="7" y="12.5" width="9" height="2" rx="1" fill="currentColor"/></svg>',
  ordered: '<svg width="18" height="18" viewBox="0 0 18 18"><path d="M2 3h2v4H2zm0 6h2v4H2z" fill="currentColor"/><rect x="7" y="3.5" width="9" height="2" rx="1" fill="currentColor"/><rect x="7" y="8" width="9" height="2" rx="1" fill="currentColor"/><rect x="7" y="12.5" width="9" height="2" rx="1" fill="currentColor"/></svg>',
  task: '<svg width="18" height="18" viewBox="0 0 18 18"><rect x="1.5" y="2.5" width="5" height="5" rx="1.2" fill="none" stroke="currentColor" stroke-width="1.4"/><path d="M2.8 5l1.2 1.2L6 3.7" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round"/><rect x="8" y="3.5" width="8" height="2" rx="1" fill="currentColor"/><rect x="1.5" y="10.5" width="5" height="5" rx="1.2" fill="none" stroke="currentColor" stroke-width="1.4"/><rect x="8" y="11.5" width="8" height="2" rx="1" fill="currentColor"/></svg>',
};

export class OutlineItemTool implements SyncTool {
  static get sanitize(): SanitizerConfig {
    return { text: INLINE_SANITIZE } as unknown as SanitizerConfig;
  }

  static get isReadOnlySupported(): boolean {
    return true;
  }

  static get toolbox(): ToolboxConfig {
    return [
      { title: "Puce", icon: ICONS.bullet, data: { style: "bullet" } },
      { title: "Numérotation", icon: ICONS.ordered, data: { style: "ordered" } },
      { title: "Case à cocher", icon: ICONS.task, data: { style: "task" } },
    ] as unknown as ToolboxConfig;
  }

  static get conversionConfig(): { export: string; import: string } {
    return { export: "text", import: "text" };
  }

  private data: OutlineData;
  private readonly blockId: string;
  private readonly blockApi: BlockToolConstructorOptions["block"];
  private readonly readOnly: boolean;
  private wrapper?: HTMLElement;
  private textEl?: HTMLElement;
  private markerEl?: HTMLElement;
  private checkboxEl?: HTMLButtonElement;

  constructor(options: BlockToolConstructorOptions) {
    this.data = {
      text: typeof options.data?.text === "string" ? options.data.text : "",
      style: (options.data?.style as OutlineStyle) ?? "bullet",
      checked: options.data?.checked === true,
      ...readMeta(options.data as Record<string, unknown>),
    };
    this.blockId = options.block.id;
    this.blockApi = options.block;
    this.readOnly = options.readOnly;
    registerTool(this.blockId, this);
  }

  render(): HTMLElement {
    const wrapper = document.createElement("div");
    wrapper.className = "outline-item";
    wrapper.dataset.style = this.data.style ?? "bullet";
    wrapper.dataset.checked = this.data.checked ? "true" : "false";

    const marker = document.createElement("span");
    marker.className = "outline-marker";
    marker.setAttribute("aria-hidden", "false");

    const collapse = document.createElement("button");
    collapse.type = "button";
    collapse.className = "outline-collapse";
    collapse.tabIndex = -1;
    collapse.setAttribute("aria-label", "Replier ou déplier les enfants");
    collapse.innerHTML =
      '<svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true"><path d="M4 2.5L8 6L4 9.5" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>';
    collapse.addEventListener("mousedown", (event) => event.preventDefault());
    collapse.addEventListener("click", (event) => {
      event.preventDefault();
      event.stopPropagation();
      this.data.collapsed = !this.data.collapsed;
      this.apply();
      this.blockApi.dispatchChange();
      wrapper.dispatchEvent(
        new CustomEvent("einnote:outline-toggle", {
          bubbles: true,
          detail: { blockId: this.blockId, collapsed: this.data.collapsed },
        }),
      );
    });
    marker.append(collapse);

    if (this.data.style === "task") {
      const checkbox = document.createElement("button");
      checkbox.type = "button";
      checkbox.className = "outline-checkbox";
      checkbox.setAttribute("role", "checkbox");
      checkbox.setAttribute("aria-checked", this.data.checked ? "true" : "false");
      checkbox.tabIndex = -1;
      checkbox.addEventListener("mousedown", (event) => {
        event.preventDefault();
        event.stopPropagation();
      });
      checkbox.addEventListener("click", (event) => {
        event.preventDefault();
        event.stopPropagation();
        this.toggleChecked();
      });
      this.checkboxEl = checkbox;
      marker.append(checkbox);
    } else if (this.data.style === "ordered") {
      const number = document.createElement("span");
      number.className = "outline-number";
      number.textContent = "1.";
      marker.append(number);
    } else {
      const bullet = document.createElement("span");
      bullet.className = "outline-bullet";
      bullet.textContent = "•";
      marker.append(bullet);
    }

    const text = document.createElement("div");
    text.className = "outline-text ce-paragraph";
    const editable = this.readOnly ? "false" : "true";
    text.contentEditable = editable;
    text.setAttribute("contenteditable", editable);
    text.dataset.placeholder = "Écrivez…";
    text.innerHTML = this.data.text ?? "";
    this.textEl = text;

    wrapper.append(marker, text);
    this.wrapper = wrapper;
    this.markerEl = marker;
    this.apply();
    return wrapper;
  }

  private apply(): void {
    if (!this.wrapper) return;
    this.wrapper.dataset.style = this.data.style ?? "bullet";
    this.wrapper.dataset.checked = this.data.checked ? "true" : "false";
    this.wrapper.classList.toggle("is-collapsed", this.data.collapsed === true);
    applyMeta(this.wrapper, this.data);
    this.checkboxEl?.setAttribute("aria-checked", this.data.checked ? "true" : "false");
  }

  private toggleChecked(): void {
    this.data.checked = !this.data.checked;
    this.apply();
    this.blockApi.dispatchChange();
  }

  setMeta(patch: Record<string, unknown>): void {
    this.data = { ...this.data, ...readMeta(patch) };
    this.apply();
    this.blockApi.dispatchChange();
  }

  setText(text: string): void {
    if (!this.textEl) return;
    setTextElement(this.textEl, text);
    this.blockApi.dispatchChange();
  }

  save(): Record<string, unknown> {
    return {
      text: readTextElement(this.textEl),
      style: this.data.style ?? "bullet",
      checked: this.data.checked === true,
      ...metaData(this.data),
    };
  }

  saveSync(): Record<string, unknown> {
    return this.save();
  }

  merge(data: OutlineData): void {
    if (!this.textEl) return;
    this.textEl.innerHTML += data.text ?? "";
  }

  validate(data: OutlineData): boolean {
    return typeof data?.text === "string" || data?.style === "task" || Object.keys(data ?? {}).length > 0;
  }

  removed(): void {
    unregisterTool(this.blockId, this);
  }

  rendered(): void {
    this.wrapper?.dispatchEvent(
      new CustomEvent("einnote:outline-rendered", { bubbles: true }),
    );
  }

  get marker(): HTMLElement | undefined {
    return this.markerEl;
  }
}

export function isOutlineData(data: unknown): data is OutlineData {
  return Boolean(data) && typeof data === "object";
}

export function outlineText(data: OutlineData | undefined): string {
  return data?.text ?? "";
}

export function outlineStyle(data: OutlineData | undefined): OutlineStyle {
  return data?.style ?? "bullet";
}

export function outlineIndent(data: OutlineData | undefined): number {
  return Number(data?.indent ?? 0) || 0;
}

export function outlineChecked(data: OutlineData | undefined): boolean {
  return data?.checked === true;
}

export function outlineMarked(data: OutlineData | undefined): boolean {
  return data?.marked === true;
}

export function outlineCollapsed(data: OutlineData | undefined): boolean {
  return data?.collapsed === true;
}

export function outlineAlign(data: OutlineData | undefined): "center" | "right" | undefined {
  return data?.align;
}

export function isOutlineTool(name: string): boolean {
  return name === "outline_item";
}

export function outlineMeta(data: OutlineData | undefined): BlockMeta {
  return readMeta(data as Record<string, unknown>);
}

export function emptyOutline(style: OutlineStyle = "bullet"): OutlineData {
  return { text: "", style, checked: false };
}

export function cleanOutline(data: OutlineData): OutlineData {
  return {
    ...data,
    text: data.text === "<br>" ? "" : data.text ?? "",
    checked: data.checked === true,
  };
}

export function outlineDataAttributes(data: OutlineData): Record<string, string> {
  return {
    "data-style": data.style ?? "bullet",
    "data-checked": data.checked ? "true" : "false",
    "data-indent": String(data.indent ?? 0),
  };
}

export function setOutlineStyle(
  data: OutlineData,
  style: OutlineStyle,
): OutlineData {
  return { ...data, style, checked: style === "task" ? data.checked === true : false };
}

export function toggleOutlineChecked(data: OutlineData): OutlineData {
  return { ...data, checked: !(data.checked === true) };
}

export function indentOutline(data: OutlineData, delta: number): OutlineData {
  const indent = Math.min(3, Math.max(0, (Number(data.indent ?? 0) || 0) + delta));
  return { ...data, indent };
}

export function toggleOutlineCollapsed(data: OutlineData): OutlineData {
  return { ...data, collapsed: !(data.collapsed === true) };
}

export function outlineMarkerLabel(data: OutlineData, index: number): string {
  if (data.style === "ordered") return `${index + 1}.`;
  if (data.style === "task") return data.checked ? "☑" : "☐";
  return "•";
}

export function isOutlineBlock(name: string | undefined): boolean {
  return name === "outline_item";
}

export function outlineDataFrom(data: Record<string, unknown> | undefined): OutlineData {
  return {
    text: typeof data?.text === "string" ? data.text : "",
    style: (data?.style as OutlineStyle) ?? "bullet",
    checked: data?.checked === true,
    ...readMeta(data),
  };
}

export function outlineSaveData(data: OutlineData): Record<string, unknown> {
  return {
    text: data.text ?? "",
    style: data.style ?? "bullet",
    checked: data.checked === true,
    ...metaData(data),
  };
}