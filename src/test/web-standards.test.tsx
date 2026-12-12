import fs from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { DataTable } from "@/components/ui/data-table";
import { useScrollLock } from "@/lib/useScrollLock";

/**
 * Les conventions « web » tenues par le produit, vérifiées là où elles
 * cassent en silence. Chaque bloc cite le guide Modern Web Guidance dont il
 * applique la recommandation.
 */
afterEach(cleanup);

function Locked({ count }: { count: number }) {
  useScrollLock(count > 0);
  useScrollLock(count > 1);
  return <p>couches : {count}</p>;
}

describe("Verrou de défilement compté", () => {
  it("ne relâche le document que quand la dernière couche se ferme", () => {
    const { rerender } = render(<Locked count={1} />);
    expect(document.body.style.overflow).toBe("hidden");

    /* Une seconde couche par-dessus : le verrou reste. */
    rerender(<Locked count={2} />);
    expect(document.body.style.overflow).toBe("hidden");

    /* La seconde se ferme : la première est encore ouverte, on ne défile
       toujours pas. */
    rerender(<Locked count={1} />);
    expect(document.body.style.overflow).toBe("hidden");

    rerender(<Locked count={0} />);
    expect(document.body.style.overflow).toBe("");
  });

  it("compense la barre de défilement pour éviter le saut horizontal", () => {
    /* jsdom ne réserve aucune place à une barre de défilement : on en simule
       une de 17 px pour vérifier la compensation, puis on la retire. */
    Object.defineProperty(document.documentElement, "clientWidth", {
      configurable: true,
      value: window.innerWidth - 17,
    });
    try {
      const { unmount } = render(<Locked count={1} />);
      expect(document.body.style.paddingRight).toBe("17px");
      unmount();
      expect(document.body.style.paddingRight).toBe("");
    } finally {
      Object.defineProperty(document.documentElement, "clientWidth", {
        configurable: true,
        value: window.innerWidth,
      });
    }
  });
});

describe("Cadre de tableau (« Responsive tables »)", () => {
  it("expose une région focalisable, nommée, et un tableau sémantique", () => {
    render(
      <DataTable label="Tableau des tests">
        <thead>
          <tr>
            <th>Nom</th>
            <th>Notes</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td data-cell="row">Projet</td>
            <td data-label="Notes">3</td>
          </tr>
        </tbody>
      </DataTable>,
    );

    const region = screen.getByRole("region", { name: "Tableau des tests" });
    expect(region.getAttribute("tabindex")).toBe("0");
    expect(region.querySelector("table")).toBeTruthy();
    /* Le tableau garde ses en-têtes réels : c’est le CSS qui empile. */
    expect(screen.getByRole("table")).toBeTruthy();
    expect(region.querySelector("thead th")).toBeTruthy();
  });
});

describe("Feuille de style : contrôles natifs et barres de défilement", () => {
  const css = fs.readFileSync(path.resolve(process.cwd(), "src/index.css"), "utf8");

  it("teinte les contrôles natifs avec l’accent du thème", () => {
    expect(css).toMatch(/html\s*\{\s*accent-color:\s*var\(--accent\)/);
    expect(css).toMatch(/::selection\s*\{[^}]*background:\s*var\(--accent-soft\)/);
  });

  it("donne une couleur de barre de défilement au moteur Gecko/Chromium", () => {
    expect(css).toMatch(/scrollbar-color:\s*color-mix\(\s*in srgb,\s*var\(--ink\)/);
  });

  it("garde les en-têtes de tableau en vue et empile les fiches sous 640 px", () => {
    expect(css).toMatch(/\.notion-tbl--stack thead th\s*\{\s*position:\s*sticky/);
    expect(css).toMatch(/\.notion-tbl--stack td\[data-label\]::before\s*\{\s*content:\s*attr\(data-label\)/);
  });
});
