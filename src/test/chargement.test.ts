import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

/**
 * Le document `index.html`, lu comme texte.
 *
 * Une feuille de style externe bloque l’affichage jusqu’à sa réponse. Quand
 * Google Fonts ne répondait pas — réseau filtré, hors ligne, requête
 * perdue —, l’application restait blanche, pour deux styles de journal
 * facultatifs (« Élégante », « Manuscrite ») alors qu’Inter et Literata
 * sont embarquées dans l’application.
 */

/* Le document tel qu’un navigateur avec JavaScript l’analyse : le contenu de
   `<noscript>` n’y est pas lu comme des éléments. */
const html = readFileSync(join(process.cwd(), "index.html"), "utf8").replace(
  /<noscript>[\s\S]*?<\/noscript>/g,
  "",
);
const brut = readFileSync(join(process.cwd(), "index.html"), "utf8");

const balises = (nom: "link" | "script") =>
  [...html.matchAll(new RegExp(`<${nom}\\b[^>]*>`, "g"))].map((correspondance) =>
    correspondance[0].replace(/\s+/g, " "),
  );

describe("Le chargement de la page", () => {
  it("ne laisse aucune ressource externe bloquer l’affichage", () => {
    const externes = balises("link").filter((balise) => /href="https?:\/\//.test(balise));
    expect(externes.length).toBeGreaterThan(0);
    for (const lien of externes) {
      expect(lien).toMatch(/rel="stylesheet"/);
      /* Chargée en arrière-plan (`media="print"`), appliquée une fois reçue. */
      expect(lien).toMatch(/media="print"/);
      expect(lien).toMatch(/onload="this\.media='all'"/);
    }
    expect(balises("script").filter((balise) => /src="https?:\/\//.test(balise))).toEqual([]);
  });

  it("annonce quand même la feuille de style aux navigateurs sans JavaScript", () => {
    expect(brut).toMatch(/<noscript>\s*<link\b[^>]*rel="stylesheet"[^>]*fonts\.googleapis\.com/);
  });
});
