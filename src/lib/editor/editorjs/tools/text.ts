import type {
  BlockToolConstructorOptions,
  SanitizerConfig,
} from "@editorjs/editorjs";
import Paragraph from "@editorjs/paragraph";
import Header from "@editorjs/header";
import Quote from "@editorjs/quote";
import Delimiter from "@editorjs/delimiter";
import {
  applyMeta,
  INLINE_SANITIZE,
  metaData,
  readMeta,
  readTextElement,
  setTextElement,
  textOf,
  type BlockMeta,
} from "./meta";
import { registerTool, unregisterTool, type SyncTool } from "../registry";

/**
 * Les outils de texte officiels, habillés pour Einnnote.
 *
 * On ne réécrit ni le paragraphe, ni le titre, ni la citation : ces outils
 * gèrent le collage, la conversion et le clavier. On ajoute seulement ce que
 * le produit demande : identité stable (fournie par Editor.js), marquage,
 * retrait, alignement, et une sérialisation synchrone.
 */

type TextData = Record<string, unknown> & { text?: string };

abstract class MetaTextTool implements SyncTool {
  protected meta: BlockMeta;
  protected element?: HTMLElement;
  protected readonly blockId: string;
  protected readonly blockApi: BlockToolConstructorOptions["block"];

  protected constructor(
    options: BlockToolConstructorOptions,
    private readonly kind: "paragraph" | "header" | "quote" | "delimiter",
  ) {
    this.meta = readMeta(options.data as Record<string, unknown>);
    this.blockId = options.block.id;
    this.blockApi = options.block;
    registerTool(this.blockId, this);
  }

  setMeta(patch: Record<string, unknown>): void {
    this.meta = { ...this.meta, ...readMeta(patch) };
    if (this.element) applyMeta(this.element, this.meta);
    this.blockApi.dispatchChange();
  }

  setText(text: string): void {
    if (!this.element) return;
    const target =
      this.kind === "quote"
        ? this.element.querySelector<HTMLElement>(".cdx-quote__text") ?? this.element
        : this.element;
    setTextElement(target, text);
    this.blockApi.dispatchChange();
  }

  saveSync(): Record<string, unknown> {
    return this.save(this.element as HTMLElement);
  }

  abstract save(element: HTMLElement): Record<string, unknown>;

  removed(): void {
    unregisterTool(this.blockId, this);
  }

  protected finish(element: HTMLElement): HTMLElement {
    this.element = element;
    applyMeta(element, this.meta);
    return element;
  }

  protected metaFields(): Record<string, unknown> {
    return metaData(this.meta);
  }
}

export class ParagraphTool extends MetaTextTool {
  private readonly inner: Paragraph;

  static get sanitize(): SanitizerConfig {
    return { text: INLINE_SANITIZE } as unknown as SanitizerConfig;
  }

  static get isReadOnlySupported(): boolean {
    return true;
  }

  constructor(options: BlockToolConstructorOptions) {
    super(options, "paragraph");
    this.inner = new Paragraph({
      data: options.data as { text: string },
      config: options.config,
      api: options.api,
      readOnly: options.readOnly,
    });
  }

  render(): HTMLElement {
    return this.finish(this.inner.render());
  }

  save(element: HTMLElement): Record<string, unknown> {
    return { text: readTextElement(element), ...this.metaFields() };
  }

  merge(data: { text?: string }): void {
    this.inner.merge({ text: data.text ?? "" });
  }

  validate(data: TextData): boolean {
    return this.inner.validate({ text: textOf(data) });
  }

  static get conversionConfig(): { export: string; import: string } {
    return { export: "text", import: "text" };
  }

  static get pasteConfig(): { tags: string[] } {
    return { tags: ["P"] };
  }

  onPaste(event: unknown): void {
    void this.inner.onPaste(event as Parameters<Paragraph["onPaste"]>[0]);
  }
}

export class HeaderTool extends MetaTextTool {
  private readonly inner: Header;

  static get sanitize(): SanitizerConfig {
    return { text: INLINE_SANITIZE, level: false } as unknown as SanitizerConfig;
  }

  static get isReadOnlySupported(): boolean {
    return true;
  }

  static get toolbox(): { title: string; icon: string } {
    return { title: "Titre", icon: "H" };
  }

  constructor(options: BlockToolConstructorOptions) {
    super(options, "header");
    this.inner = new Header({
      data: options.data as { text: string; level: number },
      config: options.config,
      api: options.api,
      readOnly: options.readOnly,
    });
  }

  render(): HTMLElement {
    return this.finish(this.inner.render());
  }

  save(element: HTMLElement): Record<string, unknown> {
    const saved = this.inner.save(element as HTMLHeadingElement);
    return { ...saved, text: readTextElement(element), ...this.metaFields() };
  }

  merge(data: { text?: string }): void {
    this.inner.merge({ text: data.text ?? "", level: 2 });
  }

  validate(data: TextData): boolean {
    return this.inner.validate({ text: textOf(data), level: 2 });
  }

  renderSettings(): ReturnType<Header["renderSettings"]> {
    return this.inner.renderSettings();
  }

  static get conversionConfig(): { export: string; import: string } {
    return { export: "text", import: "text" };
  }
}

export class QuoteTool extends MetaTextTool {
  private readonly inner: Quote;

  static get sanitize(): SanitizerConfig {
    return {
      text: INLINE_SANITIZE,
      caption: INLINE_SANITIZE,
      alignment: false,
    } as unknown as SanitizerConfig;
  }

  static get isReadOnlySupported(): boolean {
    return true;
  }

  static get enableLineBreaks(): boolean {
    return true;
  }

  constructor(options: BlockToolConstructorOptions) {
    super(options, "quote");
    this.inner = new Quote({
      data: options.data as never,
      config: options.config,
      api: options.api,
      readOnly: options.readOnly,
      block: options.block,
    });
  }

  render(): HTMLElement {
    return this.finish(this.inner.render());
  }

  save(element: HTMLElement): Record<string, unknown> {
    return { ...this.inner.save(element as HTMLDivElement), ...this.metaFields() };
  }

  renderSettings(): ReturnType<Quote["renderSettings"]> {
    return this.inner.renderSettings();
  }
}

export class DelimiterTool extends MetaTextTool {
  private readonly inner: Delimiter;

  static get isReadOnlySupported(): boolean {
    return true;
  }

  static get contentless(): boolean {
    return true;
  }

  constructor(options: BlockToolConstructorOptions) {
    super(options, "delimiter");
    this.inner = new Delimiter(options);
  }

  render(): HTMLElement {
    return this.finish(this.inner.render());
  }

  save(): Record<string, unknown> {
    return { ...this.metaFields() };
  }
}

export function textData(data: Record<string, unknown>): string {
  return textOf(data);
}

export function readElementText(element: HTMLElement | undefined): string {
  return readTextElement(element);
}