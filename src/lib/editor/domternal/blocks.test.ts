import { describe, expect, it } from "vitest";
import { Schema } from "@domternal/pm/model";
import type { Editor } from "@domternal/core";
import type { Node as PMNode } from "@domternal/pm/model";
import { blocksToHtml, docToBlocks } from "./blocks";
import type { Block } from "@/types";

/**
 * Sauvegarde d’un item de liste qui contient plus qu’un paragraphe.
 *
 * Le schéma autorise `paragraph block*` dans un item : un collage de
 * plusieurs paragraphes les range dans le même item. Un bloc sauvegardé
 * n’a qu’un paragraphe — la sauvegarde ne retenait que le premier et
 * abandonnait le reste. Désormais chaque paragraphe de plus devient un item
 * à part entière, et tout autre bloc sort de la liste à sa place.
 */

const ATTR = "data-block-id";
const identifiant = { [ATTR]: { default: null } };
/* L’attribut voyage dans le HTML, comme avec `UniqueID`. */
const avecIdentifiant = {
  parseHTML: (dom: HTMLElement) => dom.getAttribute(ATTR),
};

/* Schéma minimal, calqué sur celui de l’éditeur pour les nœuds qui comptent. */
const schema = new Schema({
  nodes: {
    doc: { content: "block+" },
    paragraph: {
      group: "block",
      content: "text*",
      attrs: identifiant,
      parseHTML: avecIdentifiant,
      toDOM: (node) => ["p", { [ATTR]: node.attrs[ATTR] }, 0],
    },
    heading: {
      group: "block",
      content: "text*",
      attrs: identifiant,
      parseHTML: avecIdentifiant,
      toDOM: (node) => ["h2", { [ATTR]: node.attrs[ATTR] }, 0],
    },
    bulletList: { group: "block", content: "listItem+", toDOM: () => ["ul", 0] },
    orderedList: { group: "block", content: "listItem+", toDOM: () => ["ol", 0] },
    taskList: {
      group: "block",
      content: "taskItem+",
      toDOM: () => ["ul", { "data-type": "taskList" }, 0],
    },
    listItem: {
      content: "paragraph block*",
      attrs: identifiant,
      parseHTML: avecIdentifiant,
      toDOM: (node) => ["li", { [ATTR]: node.attrs[ATTR] }, 0],
    },
    taskItem: {
      content: "paragraph block*",
      attrs: { ...identifiant, checked: { default: false } },
      parseHTML: avecIdentifiant,
      toDOM: (node) => ["li", { [ATTR]: node.attrs[ATTR] }, 0],
    },
    codeBlock: {
      group: "block",
      content: "text*",
      attrs: identifiant,
      code: true,
      toDOM: () => ["pre", ["code", 0]],
    },
    callout: {
      group: "block",
      content: "paragraph+",
      attrs: identifiant,
      toDOM: () => ["div", { "data-type": "callout" }, 0],
    },
    text: { group: "inline" },
  },
});

const p = (id: string, valeur: string) =>
  schema.node("paragraph", { [ATTR]: id }, valeur ? [schema.text(valeur)] : []);
const item = (id: string, ...enfants: PMNode[]) =>
  schema.node("listItem", { [ATTR]: id }, enfants);
const tâche = (id: string, cochée: boolean, ...enfants: PMNode[]) =>
  schema.node("taskItem", { [ATTR]: id, checked: cochée }, enfants);
const code = (id: string, valeur: string) =>
  schema.node("codeBlock", { [ATTR]: id }, [schema.text(valeur)]);
const encadré = (id: string, ...paragraphes: PMNode[]) =>
  schema.node("callout", { [ATTR]: id }, paragraphes);
const doc = (...enfants: PMNode[]) => schema.node("doc", null, enfants);

/* `docToBlocks` ne lit que le document et le schéma. */
function sauvegarder(document: PMNode): Block[] {
  return docToBlocks({ state: { doc: document }, schema } as unknown as Editor);
}

const aplatir = (blocks: Block[]) =>
  blocks.map((b) => `${b.id}|${b.bullet ? "puce " : ""}${b.ordered ? "numéroté " : ""}${b.task ? (b.checked ? "tâche cochée " : "tâche ") : ""}${b.indent}:${b.html}`);

describe("docToBlocks — item de liste à plusieurs blocs", () => {
  it("fait de chaque paragraphe de plus un item à part entière", () => {
    const blocks = sauvegarder(
      doc(
        schema.node("bulletList", null, [
          item("A", p("N1", "un"), p("P2", "deux"), p("P3", "trois")),
          item("B", p("N4", "quatre")),
        ]),
      ),
    );
    expect(aplatir(blocks)).toEqual([
      "A|puce 0:un",
      "P2|puce 0:deux",
      "P3|puce 0:trois",
      "B|puce 0:quatre",
    ]);
  });

  it("garde l’état « cochée » sur le premier seul", () => {
    const blocks = sauvegarder(
      doc(
        schema.node("taskList", null, [
          tâche("A", true, p("N1", "faite"), p("P2", "à faire ensuite")),
          tâche("B", false, p("N3", "autre")),
        ]),
      ),
    );
    expect(aplatir(blocks)).toEqual([
      "A|tâche cochée 0:faite",
      "P2|tâche 0:à faire ensuite",
      "B|tâche 0:autre",
    ]);
  });

  it("sort de la liste tout autre bloc, sans rien abandonner", () => {
    const blocks = sauvegarder(
      doc(
        schema.node("orderedList", null, [
          item("A", p("N1", "un"), code("C", "let x = 1;"), encadré("D", p("N2", "une note"))),
          item("B", p("N3", "deux")),
        ]),
        schema.node("paragraph", { [ATTR]: "E" }, [schema.text("après")]),
      ),
    );
    expect(aplatir(blocks)).toEqual([
      "A|numéroté 0:un",
      'C|0:<pre><code>let x = 1;</code></pre>',
      'D|0:<div data-type="callout"><p data-block-id="N2">une note</p></div>',
      "B|numéroté 0:deux",
      "E|0:après",
    ]);

    /* Tout repart au chargement suivant, sans enveloppe de paragraphe. */
    const html = blocksToHtml(blocks);
    expect(html).toContain("let x = 1;");
    expect(html).toContain("une note");
    expect(html).not.toMatch(/<p\b[^>]*>\s*<(pre|div|ol|ul)\b/i);
  });

  it("descend les sous-listes d’un niveau, comme avant", () => {
    const blocks = sauvegarder(
      doc(
        schema.node("bulletList", null, [
          item("A", p("N1", "parent"), schema.node("taskList", null, [tâche("B", true, p("N2", "enfant"))])),
        ]),
      ),
    );
    expect(aplatir(blocks)).toEqual(["A|puce 0:parent", "B|tâche cochée 1:enfant"]);
  });

  it("donne un identifiant de repli à un bloc qui n’en a pas", () => {
    const sansId = doc(
      schema.node("bulletList", null, [item("A", p("N1", "un"), schema.node("paragraph"))]),
    );
    const blocks = sauvegarder(sansId);
    expect(blocks).toHaveLength(2);
    for (const block of blocks) {
      expect(block.id.length).toBeGreaterThan(0);
    }
    expect(new Set(blocks.map((b) => b.id)).size).toBe(2);
  });
});
