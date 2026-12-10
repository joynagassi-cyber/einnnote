import { readFileSync } from "node:fs";
import { join } from "node:path";
import { beforeEach, describe, expect, it } from "vitest";
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import App from "@/App";
import { demoContent } from "@/test/fixtures";
import { useAppStore, DEFAULT_SETTINGS } from "@/stores/useAppStore";
import { useContentStore } from "@/stores/useContentStore";
import { useDisplayStore } from "@/stores/useDisplayStore";
import { useLibraryFilters } from "@/stores/useLibraryFilters";
import { useSessionStore } from "@/stores/useSessionStore";
import { DEFAULT_FILTERS } from "@/lib/libraryFilters";
import { caretAtEndOfNote, indexOfInNote, selectInNote } from "@/test/typing";

const css = ["index.css", "lib/editor/domternal/domternal.css"]
  .map((file) => readFileSync(join(process.cwd(), "src", file), "utf8"))
  .join("\n");

function rule(selector: string): string {
  const source = css.replace(/\/\*[\s\S]*?\*\//g, "");
  const bodies: string[] = [];
  const pattern = /\{([^{}]*)\}/g;
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(source)) !== null) {
    const before = source.slice(0, match.index);
    const cut = Math.max(
      before.lastIndexOf("}"),
      before.lastIndexOf("{"),
      before.lastIndexOf(";"),
    );
    const selectors = before
      .slice(cut + 1)
      .split(",")
      .map((item) => item.trim());
    if (selectors.includes(selector)) bodies.push(match[1]);
  }
  return bodies.join("\n");
}

function open(path: string) {
  window.history.pushState({}, "", path);
  return render(<App />);
}

const blocksOf = (noteId: string) =>
  useContentStore.getState().notes.find((note) => note.id === noteId)!.blocks;

beforeEach(() => {
  cleanup();
  localStorage.clear();
  useAppStore.setState({ settings: DEFAULT_SETTINGS });
  useLibraryFilters.setState({ filters: DEFAULT_FILTERS });
  useContentStore.persist.clearStorage();
  useAppStore.setState({ activeProjectId: null });
  useDisplayStore.getState().resetAll();
  useSessionStore.getState().resetSession();
  useContentStore.setState({ ...demoContent });
});

describe("La page de texte Domternal", () => {
  it("n’enferme plus le texte dans un cadre", () => {
    expect(rule(".einnote-editor-shell .dm-editor")).toMatch(/border:\s*0/);
    expect(rule(".einnote-editor-shell .dm-editor .ProseMirror")).toMatch(
      /overflow:\s*visible/,
    );
  });

  it("aligne la barre d’outils sur une seule ligne bureau sans couper les menus", () => {
    expect(rule(".editor-bar.einnote-toolbar-sticky")).toMatch(/overflow:\s*visible/);
    expect(rule(".editor-bar.einnote-toolbar-sticky .dm-toolbar")).toMatch(
      /flex-wrap:\s*nowrap/,
    );
  });

  it("ne met le côté des questions dans la colonne qu’à partir de 1180 px", () => {
    expect(css).not.toMatch(/@media \(min-width: 768px\) \{\s*\.editor-aside/);
    expect(css).toMatch(/@media \(min-width: 1180px\) \{\s*\.editor-aside/);
  });

  it("dessine un tableau avec les filets de la page", () => {
    expect(rule(".einnote-editor-shell .dm-editor .ProseMirror td")).toMatch(
      /border:\s*1px solid var\(--line\)/,
    );
    expect(rule(".einnote-editor-shell .dm-editor .ProseMirror table")).toMatch(
      /width:\s*100%/,
    );
  });
});

describe("La couleur du texte", () => {
  it("colore le passage sélectionné et le garde en mémoire", async () => {
    const user = userEvent.setup();
    open("/note/n-plan");

    const from = indexOfInNote("article");
    selectInNote(from, from + "article".length, "user");

    await user.click(await screen.findByRole("button", { name: "Couleur du texte" }));
    const menu = await screen.findByRole("menu");
    const swatches = within(menu).getAllByRole("menuitem");
    const redSwatch =
      swatches.find(
        (btn) => btn.classList.contains("dm-color-swatch") && btn.textContent?.includes("red"),
      ) ?? swatches[1];
    await user.click(redSwatch);

    await waitFor(() => {
      const blocks = blocksOf("n-plan");
      expect(blocks.some((block) => /color:/i.test(block.html))).toBe(true);
    });
  });

  it("revient à la couleur du thème", async () => {
    const user = userEvent.setup();
    open("/note/n-plan");

    const from = indexOfInNote("article");
    selectInNote(from, from + "article".length, "user");
    await user.click(await screen.findByRole("button", { name: "Couleur du texte" }));
    let menu = await screen.findByRole("menu");
    const swatches = within(menu).getAllByRole("menuitem");
    await user.click(swatches[1]);
    await waitFor(() =>
      expect(blocksOf("n-plan").some((block) => /color:/i.test(block.html))).toBe(true),
    );

    selectInNote(from, from + "article".length, "user");
    await user.click(await screen.findByRole("button", { name: "Couleur du texte" }));
    menu = await screen.findByRole("menu");
    await user.click(within(menu).getByRole("menuitem", { name: "Couleur du thème" }));

    await waitFor(() =>
      expect(blocksOf("n-plan").some((block) => /color:/i.test(block.html))).toBe(false),
    );
  });
});

describe("Les tableaux", () => {
  it("insère un tableau et le garde dans la note", async () => {
    const user = userEvent.setup();
    open("/note/n-plan");
    caretAtEndOfNote();

    await user.click(await screen.findByRole("button", { name: "Tableau" }));

    await waitFor(() => {
      expect(document.querySelector(".ProseMirror table")).not.toBeNull();
    });
    expect(document.querySelectorAll(".ProseMirror table tr").length).toBeGreaterThanOrEqual(2);
    expect(
      document.querySelectorAll(".ProseMirror table td, .ProseMirror table th").length,
    ).toBeGreaterThanOrEqual(4);

    await waitFor(() => {
      expect(blocksOf("n-plan").some((block) => block.table !== undefined)).toBe(true);
    });
    const ids = blocksOf("n-plan").map((block) => block.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("monte les contrôles de bloc (.dm-editor + .dm-block-handle) sans cadre vert de focus", async () => {
    open("/note/n-plan");

    await waitFor(() => {
      const dmEditor = document.querySelector(".einnote-editor-shell .dm-editor");
      expect(dmEditor).not.toBeNull();
      expect(dmEditor?.querySelector(".ProseMirror")).not.toBeNull();
      expect(dmEditor?.querySelector(".dm-block-handle")).not.toBeNull();
    });

    expect(css).toContain(":focus-visible:not(.ProseMirror)");
    expect(rule(".einnote-editor-shell .dm-editor .ProseMirror ul")).toMatch(
      /list-style-type:\s*disc/,
    );
  });
});
