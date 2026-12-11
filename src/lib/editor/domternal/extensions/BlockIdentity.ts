import { Extension } from "@domternal/core";
import type { Node as PMNode } from "@domternal/pm/model";
import { Plugin, PluginKey } from "@domternal/pm/state";
import type { EditorState, Transaction } from "@domternal/pm/state";

/**
 * Un bloc garde son identifiant quand on change son type.
 *
 * Einnote sauvegarde un item de liste sous l’identifiant de son élément
 * (`listItem`, `taskItem`), une citation sous celui de son bloc
 * `blockquote`, un encadré sous celui de son `callout`. Or transformer un
 * paragraphe en puce, en case à cocher, en citation ou en encadré
 * *enveloppe* le paragraphe dans un nœud neuf : l’enveloppe reçoit
 * un identifiant neuf, le paragraphe garde le sien à l’intérieur. Le bloc se
 * trouvait donc sauvegardé sous un identifiant neuf — et une question ancrée
 * dessus (pastille, défilement depuis le panneau) perdait son ancre. Le
 * sens inverse (puce → paragraphe) changeait lui aussi l’identifiant : celui
 * du paragraphe interne remplaçait celui de l’élément disparu.
 *
 * Le greffon rétablit la continuité **au moment de la transformation**, en
 * comparant le document d’avant et d’après, sans toucher au format enregistré
 * ni aux notes existantes :
 *
 *  1. un conteneur neuf qui enveloppe un bloc de texte préexistant, jusque-là
 *     hors conteneur, **prend son identifiant** et lui laisse le sien (les
 *     identifiants restent uniques : c’est un échange, pas une copie) ;
 *  2. un conteneur qui disparaît **rend son identifiant** au bloc de texte qui
 *     en sort (c’est le même bloc, redevenu paragraphe) ;
 *  3. un conteneur neuf qui reçoit le bloc de texte d’un conteneur disparu
 *     (puce → case à cocher) **prend l’identifiant de ce conteneur**.
 *
 * Il ne fait rien dans tous les autres cas : item créé par « Entrée », collé,
 * dupliqué, contenu déplacé — autant de blocs neufs, qui doivent avoir un
 * identifiant neuf.
 *
 * À placer juste après `UniqueID` : l’identifiant frais de l’enveloppe doit
 * déjà exister, puisque c’est lui qui est donné au bloc de texte.
 */

export const blockIdentityKey = new PluginKey<undefined>("einnoteBlockIdentity");

/**
 * Conteneurs dont l’identifiant est celui du bloc sauvegardé : l’item de
 * liste, la ligne de tâche, la citation et l’encadré (`docToBlocks` retient
 * l’identifiant du conteneur, pas celui du paragraphe qu’il enveloppe).
 */
export const IDENTITY_CONTAINERS: readonly string[] = [
  "listItem",
  "taskItem",
  "blockquote",
  "callout",
];

/** Un nœud, sa position (devant lui) et son parent. */
interface Placed {
  node: PMNode;
  pos: number;
  parent: PMNode | null;
}

/** Un identifiant à écrire sur un nœud du document d’arrivée. */
export interface IdentityChange {
  pos: number;
  node: PMNode;
  /** Chaîne vide : l’identifiant est retiré (UniqueID en attribue un autre). */
  id: string;
}

function blockId(node: PMNode, attributeName: string): string | null {
  const value = node.attrs?.[attributeName];
  return typeof value === "string" && value.length > 0 ? value : null;
}

function isContainer(node: PMNode | null, types: readonly string[]): node is PMNode {
  return node !== null && types.includes(node.type.name);
}

/** Parcourt les blocs ; un bloc de texte est une feuille, on n’y descend pas. */
function walkBlocks(doc: PMNode, visit: (node: PMNode, pos: number, parent: PMNode | null) => void): void {
  const step = (node: PMNode, pos: number, parent: PMNode | null): void => {
    visit(node, pos, parent);
    if (node.isTextblock) return;
    node.forEach((child, offset) => step(child, pos + 1 + offset, node));
  };
  doc.forEach((child, offset) => step(child, offset, null));
}

/** Indexe, par identifiant, les nœuds qui en portent un. */
function indexById(doc: PMNode, attributeName: string): Map<string, Placed> {
  const index = new Map<string, Placed>();
  walkBlocks(doc, (node, pos, parent) => {
    const id = blockId(node, attributeName);
    if (id && !index.has(id)) index.set(id, { node, pos, parent });
  });
  return index;
}

function containersOf(doc: PMNode, types: readonly string[]): Placed[] {
  const out: Placed[] = [];
  walkBlocks(doc, (node, pos, parent) => {
    if (isContainer(node, types)) out.push({ node, pos, parent });
  });
  return out;
}

/** Identifiant du premier bloc de texte direct d’un conteneur. */
function firstTextId(container: PMNode, attributeName: string): string | null {
  const first = container.firstChild;
  return first && first.isTextblock ? blockId(first, attributeName) : null;
}

/**
 * Identifiants à écrire pour que les blocs survivant à la transformation
 * gardent celui sous lequel ils étaient connus.
 *
 * @param before document d’origine
 * @param after document d’arrivée (les positions sont les siennes)
 */
export function blockIdentityChanges(
  before: PMNode,
  after: PMNode,
  attributeName: string,
  containerTypes: readonly string[] = IDENTITY_CONTAINERS,
): IdentityChange[] {
  const old = indexById(before, attributeName);
  const recent = indexById(after, attributeName);
  const changes: IdentityChange[] = [];
  const touched = new Set<number>();

  /* Un nœud n’est réécrit qu’une fois : la première règle qui le vise l’emporte. */
  const set = (placed: Placed, id: string | null): void => {
    if (touched.has(placed.pos)) return;
    touched.add(placed.pos);
    changes.push({ pos: placed.pos, node: placed.node, id: id ?? "" });
  };

  for (const container of containersOf(after, containerTypes)) {
    const ownId = blockId(container.node, attributeName);
    /* Un conteneur connu n’est pas une enveloppe neuve. */
    if (ownId && old.has(ownId)) continue;

    const textId = firstTextId(container.node, attributeName);
    const was = textId ? old.get(textId) : undefined;
    const now = textId ? recent.get(textId) : undefined;
    if (!textId || !was || !was.node.isTextblock || !now || now.parent !== container.node) {
      continue;
    }

    if (!isContainer(was.parent, containerTypes)) {
      /* 1. Enveloppement : échange d’identifiant avec le bloc de texte. */
      set(container, textId);
      set(now, ownId);
      continue;
    }

    /* 3. Changement de conteneur : l’ancien a disparu, le neuf prend sa place. */
    const parentId = blockId(was.parent, attributeName);
    if (parentId && !recent.has(parentId)) set(container, parentId);
  }

  for (const container of containersOf(before, containerTypes)) {
    const ownId = blockId(container.node, attributeName);
    if (!ownId || recent.has(ownId)) continue;

    const textId = firstTextId(container.node, attributeName);
    const now = textId ? recent.get(textId) : undefined;
    /* 2. Sortie : le bloc de texte est redevenu un bloc à part entière. */
    if (!now || !now.node.isTextblock || isContainer(now.parent, containerTypes)) continue;
    set(now, ownId);
  }

  return changes;
}

export interface BlockIdentityOptions {
  /** Nom de l’attribut d’identifiant — le même que celui de `UniqueID`. */
  attributeName: string;
  /** Conteneurs dont l’identifiant est celui du bloc sauvegardé. */
  containerTypes: readonly string[];
}

export const BlockIdentity = Extension.create<BlockIdentityOptions>({
  name: "einnoteBlockIdentity",

  addOptions() {
    return {
      attributeName: "data-block-id",
      containerTypes: IDENTITY_CONTAINERS,
    };
  },

  addProseMirrorPlugins() {
    const { attributeName, containerTypes } = this.options;

    const skip = (transactions: readonly Transaction[]): boolean =>
      transactions.every((tr) => tr.getMeta(blockIdentityKey) === true) ||
      !transactions.some((tr) => tr.docChanged);

    return [
      new Plugin({
        key: blockIdentityKey,
        appendTransaction(transactions: readonly Transaction[], oldState: EditorState, newState: EditorState) {
          if (skip(transactions)) return null;
          const changes = blockIdentityChanges(oldState.doc, newState.doc, attributeName, containerTypes);
          if (changes.length === 0) return null;

          const tr = newState.tr;
          const storedMarks = tr.storedMarks;
          for (const change of changes) {
            tr.setNodeMarkup(change.pos, undefined, {
              ...change.node.attrs,
              [attributeName]: change.id || null,
            });
          }
          if (storedMarks !== null) tr.setStoredMarks(storedMarks);

          /* L’échange suit le geste dans l’historique : annuler le geste
             annule l’échange, jamais l’un sans l’autre. */
          const followsAnEdit = transactions.some(
            (other) => other.docChanged && other.getMeta("addToHistory") !== false,
          );
          if (!followsAnEdit) tr.setMeta("addToHistory", false);
          tr.setMeta(blockIdentityKey, true);
          return tr;
        },
      }),
    ];
  },
});
