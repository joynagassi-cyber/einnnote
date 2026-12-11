import { describe, expect, it } from "vitest";
import { Schema } from "@domternal/pm/model";
import type { Node as PMNode } from "@domternal/pm/model";
import { EditorState } from "@domternal/pm/state";
import { blockIdentityChanges } from "./BlockIdentity";
import type { IdentityChange } from "./BlockIdentity";

/**
 * La règle d’identité, sur des documents nus : un conteneur neuf qui
 * enveloppe un bloc connu prend son identifiant ; un conteneur qui disparaît
 * le lui rend ; un conteneur qui en remplace un autre en hérite. Tout le
 * reste — blocs neufs, contenu déplacé — ne bouge pas.
 */

const ATTR = "data-block-id";

/* Schéma minimal, calqué sur celui de l’éditeur pour les nœuds qui comptent. */
const identifiant = { [ATTR]: { default: null } };
const schema = new Schema({
  nodes: {
    doc: { content: "block+" },
    paragraph: { group: "block", content: "text*", attrs: identifiant },
    heading: { group: "block", content: "text*", attrs: identifiant },
    blockquote: { group: "block", content: "paragraph+", attrs: identifiant },
    callout: { group: "block", content: "paragraph+", attrs: identifiant },
    bulletList: { group: "block", content: "listItem+" },
    orderedList: { group: "block", content: "listItem+" },
    taskList: { group: "block", content: "taskItem+" },
    listItem: { content: "paragraph+", attrs: identifiant },
    taskItem: { content: "paragraph+", attrs: { ...identifiant, checked: { default: false } } },
    text: { group: "inline" },
  },
});

/* `[type, identifiant, …enfants]` — ou directement un nœud. */
type Especes = PMNode | [type: string, identifiant: string | null, ...Especes[]];

function noeud(espece: Especes): PMNode {
  if (!Array.isArray(espece)) return espece;
  const [type, identifiantDuBloc, ...enfants] = espece;
  return schema.nodes[type].create(
    { [ATTR]: identifiantDuBloc },
    enfants.map(noeud),
  );
}

const texte = (valeur: string) => schema.text(valeur);
const p = (identifiantDuBloc: string | null, valeur = "x") =>
  noeud(["paragraph", identifiantDuBloc, texte(valeur)]);
const doc = (...enfants: Especes[]) => noeud(["doc", null, ...enfants]);
const li = (identifiantDuBloc: string | null, ...paragraphes: Especes[]) =>
  noeud(["listItem", identifiantDuBloc, ...paragraphes]);
const tâche = (identifiantDuBloc: string | null, ...paragraphes: Especes[]) =>
  noeud(["taskItem", identifiantDuBloc, ...paragraphes]);
const puces = (...items: Especes[]) => noeud(["bulletList", null, ...items]);
const listeDeTâches = (...items: Especes[]) => noeud(["taskList", null, ...items]);
const citation = (identifiantDuBloc: string | null, ...paragraphes: Especes[]) =>
  noeud(["blockquote", identifiantDuBloc, ...paragraphes]);
const encadré = (identifiantDuBloc: string | null, ...paragraphes: Especes[]) =>
  noeud(["callout", identifiantDuBloc, ...paragraphes]);

/* Arborescence lisible : `doc{bulletList{listItem#A{p#N(x)}},p#B(x)}`. */
function arbre(n: PMNode): string {
  if (n.isText) return n.text ?? "";
  const identifiantDuBloc = n.attrs[ATTR] as string | null;
  const nom = n.type.name === "paragraph" ? "p" : n.type.name;
  const étiquette = nom + (identifiantDuBloc ? `#${identifiantDuBloc}` : "");
  if (n.isTextblock) return `${étiquette}(${n.textContent})`;
  const enfants: string[] = [];
  n.forEach((enfant) => enfants.push(arbre(enfant)));
  return `${étiquette}{${enfants.join(",")}}`;
}

/* Applique les changements comme le fait le greffon (`setNodeMarkup`). */
function transformer(avant: PMNode, après: PMNode): PMNode {
  const changements: IdentityChange[] = blockIdentityChanges(avant, après, ATTR);
  const état = EditorState.create({ doc: après });
  const tr = état.tr;
  for (const changement of changements) {
    tr.setNodeMarkup(changement.pos, undefined, {
      ...changement.node.attrs,
      [ATTR]: changement.id || null,
    });
  }
  return tr.doc;
}

const identité = (avant: PMNode, après: PMNode) => arbre(transformer(avant, après));

describe("blockIdentityChanges", () => {
  it("donne son identifiant au conteneur neuf qui enveloppe un bloc connu", () => {
    /* Ce que produit la barre : le conteneur a un identifiant frais, le
       paragraphe interne garde le sien. */
    expect(identité(doc(p("A"), p("B")), doc(puces(li("N1", p("A"))), p("B")))).toBe(
      "doc{bulletList{listItem#A{p#N1(x)}},p#B(x)}",
    );
    expect(identité(doc(p("A")), doc(listeDeTâches(tâche("N1", p("A")))))).toBe(
      "doc{taskList{taskItem#A{p#N1(x)}}}",
    );
    expect(identité(doc(p("A")), doc(citation("Q", p("A"))))).toBe(
      "doc{blockquote#A{p#Q(x)}}",
    );
    expect(identité(doc(p("A")), doc(encadré("C", p("A"))))).toBe("doc{callout#A{p#C(x)}}");
  });

  it("rend son identifiant au bloc qui sort d’un conteneur disparu", () => {
    expect(identité(doc(puces(li("A", p("N")))), doc(p("N")))).toBe("doc{p#A(x)}");
    expect(identité(doc(listeDeTâches(tâche("A", p("N")))), doc(p("N")))).toBe("doc{p#A(x)}");
    expect(identité(doc(citation("Q", p("N")), p("B")), doc(p("N"), p("B")))).toBe(
      "doc{p#Q(x),p#B(x)}",
    );
  });

  it("fait hériter un conteneur neuf de celui qu’il remplace", () => {
    expect(
      identité(doc(puces(li("A", p("N")))), doc(listeDeTâches(tâche("M", p("N"))))),
    ).toBe("doc{taskList{taskItem#A{p#N(x)}}}");
    expect(identité(doc(puces(li("A", p("N")))), doc(citation("Q", p("N"))))).toBe(
      "doc{blockquote#A{p#N(x)}}",
    );
    expect(identité(doc(citation("Q", p("N"))), doc(encadré("C", p("N"))))).toBe(
      "doc{callout#Q{p#N(x)}}",
    );
  });

  it("ne touche pas aux blocs neufs : « Entrée », collage, duplication", () => {
    /* « Entrée » à la fin d’une tâche : l’item neuf a le sien, l’ancien reste. */
    const entrée: [PMNode, PMNode] = [
      doc(listeDeTâches(tâche("A", p("N1")))),
      doc(listeDeTâches(tâche("A", p("N1")), tâche("M", p("K")))),
    ];
    expect(blockIdentityChanges(entrée[0], entrée[1], ATTR)).toEqual([]);

    /* Un item collé sous un item connu. */
    const collage: [PMNode, PMNode] = [
      doc(puces(li("A", p("N")))),
      doc(puces(li("A", p("N")), li("M", p("K")))),
    ];
    expect(blockIdentityChanges(collage[0], collage[1], ATTR)).toEqual([]);

    /* Une liste collée après un paragraphe connu. */
    expect(blockIdentityChanges(doc(p("A")), doc(p("A"), puces(li("M", p("K")))), ATTR)).toEqual(
      [],
    );
  });

  it("ne touche ni au changement de type ni au contenu d’un conteneur connu", () => {
    expect(blockIdentityChanges(doc(p("A")), doc(noeud(["heading", "A", texte("x")])), ATTR)).toEqual(
      [],
    );
    const contenu: [PMNode, PMNode] = [
      doc(puces(li("A", p("N")))),
      doc(puces(li("A", p("N", "modifié")))),
    ];
    expect(blockIdentityChanges(contenu[0], contenu[1], ATTR)).toEqual([]);
    const interne: [PMNode, PMNode] = [doc(citation("Q", p("N"))), doc(citation("Q", p("K")))];
    expect(blockIdentityChanges(interne[0], interne[1], ATTR)).toEqual([]);
  });

  it("fait tenir un bloc de plusieurs paragraphes sous un seul identifiant, dans les deux sens", () => {
    const avant = doc(p("A"), p("B"));
    const enveloppé = transformer(avant, doc(citation("Q", p("A"), p("B"))));
    expect(arbre(enveloppé)).toBe("doc{blockquote#A{p#Q(x),p#B(x)}}");
    expect(arbre(transformer(enveloppé, doc(p("Q"), p("B"))))).toBe("doc{p#A(x),p#B(x)}");
  });
});
