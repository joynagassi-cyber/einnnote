import { Extension } from "@domternal/core";
import type { Node as PMNode } from "@domternal/pm/model";
import { Plugin, PluginKey } from "@domternal/pm/state";
import { Decoration, DecorationSet } from "@domternal/pm/view";

export interface TestModeStateRef {
  testMode: boolean;
  testRevealed: boolean;
  revealedIds: Set<string>;
}

export interface TestModeOptions {
  stateRef: { current: TestModeStateRef };
}

export const testModePluginKey = new PluginKey<DecorationSet>("einnoteTestMode");

const LIST_TYPES = new Set(["bulletList", "orderedList", "taskList"]);
const ITEM_TYPES = new Set(["listItem", "taskItem"]);

function collectLevel3Items(
  node: PMNode,
  pos: number,
  listDepth: number,
  state: TestModeStateRef,
  out: Decoration[],
): void {
  if (!state.testMode) return;

  node.forEach((child, offset) => {
    const childPos = pos + offset + 1;
    const name = child.type.name;

    if (LIST_TYPES.has(name)) {
      collectLevel3Items(child, childPos, listDepth + 1, state, out);
      return;
    }

    if (ITEM_TYPES.has(name)) {
      if (listDepth >= 3) {
        const rawId = child.attrs?.["data-block-id"];
        const key = typeof rawId === "string" && rawId ? rawId : `detail-${childPos}`;
        const revealed = state.testRevealed || state.revealedIds.has(key);
        out.push(
          Decoration.node(
            childPos - 1,
            childPos - 1 + child.nodeSize,
            revealed
              ? {
                  "data-test-masked": "true",
                  "data-test-revealed": "true",
                  "data-test-key": key,
                }
              : {
                  "data-test-masked": "true",
                  "data-test-key": key,
                  "aria-hidden": "true",
                  inert: "",
                },
          ),
        );
      }
      collectLevel3Items(child, childPos, listDepth, state, out);
      return;
    }

    if (!child.isLeaf && child.content.size > 0) {
      collectLevel3Items(child, childPos, listDepth, state, out);
    }
  });
}

function buildTestDecorations(doc: PMNode, state: TestModeStateRef): DecorationSet {
  if (!state.testMode) return DecorationSet.empty;
  const decorations: Decoration[] = [];
  doc.forEach((child, offset) => {
    const name = child.type.name;
    if (LIST_TYPES.has(name)) {
      collectLevel3Items(child, offset + 1, 1, state, decorations);
    }
  });
  return DecorationSet.create(doc, decorations);
}

/**
 * Mode test accessible via décorations ProseMirror :
 * pose `aria-hidden="true"`, `inert=""` et `data-test-masked="true"` sur les
 * détails de niveau ≥ 3 sans modifier le document ni être écrasé par DOMObserver.
 */
export const TestMode = Extension.create<TestModeOptions>({
  name: "einnoteTestMode",

  addOptions() {
    return {
      stateRef: {
        current: {
          testMode: false,
          testRevealed: false,
          revealedIds: new Set<string>(),
        },
      },
    };
  },

  addProseMirrorPlugins() {
    const { stateRef } = this.options;
    return [
      new Plugin({
        key: testModePluginKey,
        state: {
          init(_config, state) {
            return buildTestDecorations(state.doc, stateRef.current);
          },
          apply(_tr, _old, _oldState, newState) {
            return buildTestDecorations(newState.doc, stateRef.current);
          },
        },
        props: {
          decorations(state) {
            return testModePluginKey.getState(state);
          },
        },
      }),
    ];
  },
});
