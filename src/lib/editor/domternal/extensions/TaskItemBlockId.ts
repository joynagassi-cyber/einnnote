import { TaskItem } from "@domternal/core";
import type { Node as PMNode } from "@domternal/pm/model";
import type { NodeView, NodeViewConstructor } from "@domternal/pm/view";

/**
 * La ligne de tâche de Domterminal, avec son identifiant de bloc dans le DOM.
 *
 * Domterminal rend une tâche par un node view maison, qui construit son
 * `<li>` à la main (`data-type`, `data-checked`) au lieu de passer par le
 * `renderHTML` du schéma. L’attribut `data-block-id`, que `UniqueID` pose sur
 * le nœud, n’atteignait donc jamais le DOM — alors que l’état du document le
 * conservait, donc la sauvegarde était indemne.
 *
 * Tout ce qui lit l’identifiant **dans le DOM** traitait ainsi une tâche à
 * part : défilement vers un bloc depuis une question, pastilles Cornell, clé
 * du recouvrement en mode test. On enveloppe le node view d’origine (case à
 * cocher, libellé localisé, `ignoreMutation`) en ne touchant qu’à un attribut,
 * à la création puis à chaque mise à jour acceptée.
 *
 * Elle remplace celle de `StarterKit` (`taskItem: false`) et doit la suivre
 * immédiatement : les raccourcis d’une même touche sont essayés de la
 * dernière extension à la première, et « Entrée » dans une tâche doit garder
 * la priorité que lui donne sa place dans le kit.
 */
export const TaskItemBlockId = TaskItem.extend({
  addNodeView() {
    const parent = this.parent?.() as NodeViewConstructor | undefined;
    if (!parent) {
      throw new Error("TaskItemBlockId : node view d’origine introuvable.");
    }
    return (...args) => {
      const inner = parent(...args);
      const sync = (node: PMNode) => {
        const id = node.attrs["data-block-id"];
        const value = typeof id === "string" ? id : "";
        /* Un nœud tout juste créé peut encore être sans identifiant : celui-ci
           arrive par une transaction d’UniqueID, donc par `update`. */
        if (inner.dom.getAttribute("data-block-id") === value) return;
        if (value) inner.dom.setAttribute("data-block-id", value);
        else inner.dom.removeAttribute("data-block-id");
      };
      sync(args[0]);
      const update = inner.update?.bind(inner);
      const wrapped: NodeView = {
        get dom() {
          return inner.dom;
        },
        get contentDOM() {
          return inner.contentDOM;
        },
        selectNode: () => inner.selectNode?.(),
        deselectNode: () => inner.deselectNode?.(),
        setSelection: (anchor, head, root) => inner.setSelection?.(anchor, head, root),
        multiType: inner.multiType,
        stopEvent: (event) => inner.stopEvent?.(event) ?? false,
        ignoreMutation: (mutation) => inner.ignoreMutation?.(mutation) ?? false,
        destroy: () => inner.destroy?.(),
      };
      if (update) {
        wrapped.update = (node, decorations, innerDecorations) => {
          const ok = update(node, decorations, innerDecorations);
          if (ok) sync(node);
          return ok;
        };
      }
      return wrapped;
    };
  },
});
