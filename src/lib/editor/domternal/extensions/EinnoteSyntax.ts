import { Extension } from "@domternal/core";
import { Plugin, PluginKey } from "@domternal/pm/state";
import { Decoration, DecorationSet } from "@domternal/pm/view";
import { findTags } from "@/lib/editor/tags";

const NOTELINK_PATTERN = /\[\[([^[\]\n]{1,160})\]\]/g;

export interface EinnoteSyntaxOptions {
  noteExistsRef: { current: (title: string) => boolean };
  onOpenNoteTitleRef: { current: (title: string) => void };
}

export const einnoteSyntaxPluginKey = new PluginKey<DecorationSet>("einnoteSyntax");

function buildDecorations(
  doc: Parameters<typeof DecorationSet.create>[0],
  noteExists: (title: string) => boolean,
): DecorationSet {
  const decorations: Decoration[] = [];

  doc.descendants((node, pos) => {
    if (!node.isText || !node.text) return;
    const text = node.text;

    NOTELINK_PATTERN.lastIndex = 0;
    let match: RegExpExecArray | null;
    while ((match = NOTELINK_PATTERN.exec(text)) !== null) {
      const title = match[1].trim();
      if (!title) continue;
      const from = pos + match.index;
      const to = from + match[0].length;
      const alive = noteExists(title);
      decorations.push(
        Decoration.inline(from, to, {
          class: alive ? "note-link" : "note-link note-link--broken",
          "data-note-link": title,
        }),
      );
    }

    for (const found of findTags(text)) {
      const from = pos + found.start;
      const to = pos + found.end;
      decorations.push(
        Decoration.inline(from, to, {
          class: "einnote-tag",
          "data-tag": found.name,
        }),
      );
    }
  });

  return DecorationSet.create(doc, decorations);
}

/**
 * Habille en direct `[[Titre]]` et `#étiquette` par des décorations
 * ProseMirror sans altérer le texte brut, et ouvre la note au clic.
 */
export const EinnoteSyntax = Extension.create<EinnoteSyntaxOptions>({
  name: "einnoteSyntax",

  addOptions() {
    return {
      noteExistsRef: { current: () => false },
      onOpenNoteTitleRef: { current: () => undefined },
    };
  },

  addProseMirrorPlugins() {
    const { noteExistsRef, onOpenNoteTitleRef } = this.options;
    return [
      new Plugin({
        key: einnoteSyntaxPluginKey,
        state: {
          init(_config, state) {
            return buildDecorations(state.doc, (title) => noteExistsRef.current(title));
          },
          apply(tr, _old, _oldState, newState) {
            return buildDecorations(newState.doc, (title) => noteExistsRef.current(title));
          },
        },
        props: {
          decorations(state) {
            return einnoteSyntaxPluginKey.getState(state);
          },
          handleDOMEvents: {
            click(_view, event) {
              const target = event.target as HTMLElement | null;
              const linkEl = target?.closest<HTMLElement>("[data-note-link]");
              if (!linkEl) return false;
              const title = linkEl.getAttribute("data-note-link")?.trim();
              if (!title) return false;
              event.preventDefault();
              onOpenNoteTitleRef.current(title);
              return true;
            },
          },
        },
      }),
    ];
  },
});
