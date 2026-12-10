import fs from "node:fs";
import path from "node:path";
import { beforeEach, describe, expect, it } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import App from "@/App";
import { demoContent } from "@/test/fixtures";
import { DEFAULT_SETTINGS, useAppStore } from "@/stores/useAppStore";
import { useContentStore } from "@/stores/useContentStore";
import { useDisplayStore } from "@/stores/useDisplayStore";
import { useNavStore } from "@/stores/useNavStore";

function open(pathUrl: string) {
  window.history.pushState({}, "", pathUrl);
  return render(<App />);
}

function withDesktop<T>(run: () => Promise<T> | T): Promise<T> {
  const original = window.matchMedia;
  window.matchMedia = ((query: string) => ({
    matches:
      query.includes("min-width: 1280px") ||
      query.includes("min-width: 1180px") ||
      query.includes("min-width: 1024px") ||
      query.includes("min-width: 768px") ||
      query.includes("color-scheme"),
    media: query,
    onchange: null,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
    addListener: () => undefined,
    removeListener: () => undefined,
    dispatchEvent: () => false,
  })) as unknown as typeof window.matchMedia;
  return Promise.resolve(run()).finally(() => {
    window.matchMedia = original;
  });
}

beforeEach(() => {
  cleanup();
  localStorage.clear();
  document.documentElement.style.removeProperty("--rail-custom");
  useAppStore.setState({ settings: DEFAULT_SETTINGS });
  useDisplayStore.getState().resetAll();
  useNavStore.getState().resetAll();
  useContentStore.setState({ ...demoContent });
});

describe("Architecture visuelle Notion — pleine largeur, barre redimensionnable et vues", () => {
  it("supprime la boîte centrée sur .screen et expose les classes .notion-* dans index.css", () => {
    const css = fs.readFileSync(path.resolve(process.cwd(), "src/index.css"), "utf8");
    expect(css).toContain(".notion-topbar");
    expect(css).toContain(".notion-tbl");
    expect(css).toContain(".notion-gal-card");
    expect(css).toContain(".notion-rail-grip");
    expect(css).toContain("--rail-custom");
  });

  it("bascule la Bibliothèque entre Galerie, Tableau (table Notion) et Liste", async () => {
    const user = userEvent.setup();
    await withDesktop(async () => {
      open("/");
      expect(screen.getByRole("tab", { name: /Galerie/ })).toBeTruthy();
      expect(screen.getByRole("tab", { name: /Tableau/ })).toBeTruthy();
      expect(screen.getByRole("tab", { name: /Liste/ })).toBeTruthy();

      await user.click(screen.getByRole("tab", { name: /Tableau/ }));
      const table = document.querySelector("table.notion-tbl") as HTMLElement | null;
      expect(table).toBeTruthy();
      expect(within(table!).getByText("Contrats commerciaux")).toBeTruthy();

      await user.click(screen.getByRole("tab", { name: /Liste/ }));
      expect(document.querySelector(".notion-list-row")).toBeTruthy();
    });
  });

  it("redimensionne la barre latérale au clavier et mémorise engram.rail.width", async () => {
    await withDesktop(async () => {
      open("/");
      const sep = screen.getByRole("separator", { name: "Redimensionner la barre latérale" });
      expect(sep.getAttribute("aria-valuenow")).toBe("256");

      fireEvent.keyDown(sep, { key: "ArrowRight" });
      expect(localStorage.getItem("engram.rail.width")).toBe("268");
      expect(document.documentElement.style.getPropertyValue("--rail-custom")).toBe("268px");
    });
  });

  it("affiche la carte mentale avec le plan à gauche et l’inspecteur à droite sur bureau", async () => {
    await withDesktop(async () => {
      open("/mindmap/m-systeme");
      await waitFor(() => expect(document.getElementById("mmplan")).toBeTruthy());
      expect(document.getElementById("mminsp")).toBeTruthy();

      const plan = document.getElementById("mmplan")!;
      const centralBtn = Array.from(plan.querySelectorAll("button")).find((btn) =>
        btn.textContent?.includes("Central"),
      );
      expect(centralBtn).toBeTruthy();
      fireEvent.click(centralBtn!);

      const inspInput = await screen.findByLabelText("Libellé");
      expect((inspInput as HTMLInputElement).value).toBe("Central");
      fireEvent.change(inspInput, { target: { value: "SNC" } });
      expect(
        useContentStore
          .getState()
          .mindmaps.find((m) => m.id === "m-systeme")
          ?.nodes.some((n) => n.text === "SNC"),
      ).toBe(true);
    });
  });

  it("replie durablement une branche et masque les niveaux profonds en mode test", async () => {
    const user = userEvent.setup();
    await withDesktop(async () => {
      open("/mindmap/m-systeme");
      const tree = await screen.findByRole("tree", { name: "Plan de la carte" });
      const central = within(tree).getByRole("treeitem", { name: /Central/ });
      expect(central.getAttribute("aria-level")).toBe("2");
      expect(central.getAttribute("aria-expanded")).toBe("true");
      await user.click(central);
      await user.click(await screen.findByRole("button", { name: "Replier la branche de Central" }));
      await waitFor(() => expect(useContentStore.getState().mindmaps.find((m) => m.id === "m-systeme")?.nodes.find((n) => n.text === "Central")?.collapsed).toBe(true));
      expect(screen.queryByText("Encéphale")).toBeNull();
      await user.click(screen.getByRole("button", { name: /Mode test/ }));
      expect(screen.getAllByText("Idée masquée").length).toBeGreaterThan(0);
      expect(screen.queryByText("Encéphale")).toBeNull();
    });
  });

  it("crée une relation pointillée entre deux idées sans remplacer les liens de l’arbre", async () => {
    await withDesktop(async () => {
      open("/mindmap/m-systeme");
      const tree = await screen.findByRole("tree", { name: "Plan de la carte" });
      await userEvent.click(within(tree).getByRole("treeitem", { name: /Central/ }));
      await userEvent.click(screen.getByRole("button", { name: "Relier" }));
      const target = Array.from(document.querySelectorAll<HTMLElement>(".react-flow__node")).find((node) => node.textContent?.includes("Périphérique"));
      expect(target).toBeTruthy();
      fireEvent.click(target!);
      await waitFor(() => expect(useContentStore.getState().mindmaps.find((m) => m.id === "m-systeme")?.relations).toHaveLength(1));
      expect(useContentStore.getState().mindmaps.find((m) => m.id === "m-systeme")?.edges.length).toBeGreaterThan(0);
    });
  });

  it("affiche le fil d’Ariane Notion sur Espaces, Révision, Statistiques, Calendrier, Apprendre et Réglages", () => {
    for (const route of ["/spaces", "/review", "/stats", "/calendar", "/learn", "/settings"]) {
      cleanup();
      open(route);
      expect(screen.getByRole("banner", { name: "Barre de page" })).toBeTruthy();
      expect(screen.getByRole("navigation", { name: "Fil d’Ariane" })).toBeTruthy();
    }
  });
});
