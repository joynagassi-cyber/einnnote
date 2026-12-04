import { Node, type CommandSpec } from "@domternal/core";
import { ReactNodeViewRenderer } from "@domternal/react";
import { CalloutView } from "@/lib/editor/domternal/extensions/CalloutView";
import type { CalloutTone } from "@/lib/editor/domternal/extensions/calloutTones";

export type { CalloutTone };

declare module "@domternal/core" {
  interface RawCommands {
    setCallout: CommandSpec<[attrs?: { tone?: CalloutTone; icon?: string }]>;
    toggleCallout: CommandSpec<[attrs?: { tone?: CalloutTone; icon?: string }]>;
  }
}

export const CALLOUT_ICON_SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="M15 14c.2-1 .7-1.7 1.5-2.5 1-.9 1.5-2.2 1.5-3.5A6 6 0 0 0 6 8c0 1 .2 2.2 1.5 3.5.7.7 1.3 1.5 1.5 2.5"/><path d="M9 18h6"/><path d="M10 22h4"/></svg>';

export const Callout = Node.create({
  name: "callout",
  group: "block",
  content: "block+",
  defining: true,

  addAttributes() {
    return {
      tone: {
        default: "info",
        parseHTML: (element) => (element.getAttribute("data-tone") as CalloutTone) || "info",
        renderHTML: (attrs) => ({ "data-tone": String(attrs.tone ?? "info") }),
      },
      icon: {
        default: "lightbulb",
        parseHTML: (element) => element.getAttribute("data-icon") || "lightbulb",
        renderHTML: (attrs) => ({ "data-icon": String(attrs.icon ?? "lightbulb") }),
      },
    };
  },

  parseHTML() {
    return [{ tag: 'div[data-type="callout"]' }];
  },

  renderHTML({ HTMLAttributes }) {
    return [
      "div",
      {
        ...HTMLAttributes,
        "data-type": "callout",
        class: `einnote-callout einnote-callout--${HTMLAttributes["data-tone"] ?? "info"}`,
      },
      0,
    ];
  },

  addNodeView() {
    return ReactNodeViewRenderer(CalloutView, {
      as: "div",
      contentDOMElement: "div",
    });
  },

  addCommands() {
    return {
      setCallout:
        (attrs: { tone?: CalloutTone; icon?: string } = {}) =>
        ({ commands }) => {
          return commands.wrapIn(this.name, {
            tone: attrs.tone ?? "info",
            icon: attrs.icon ?? "lightbulb",
          });
        },
      toggleCallout:
        (attrs: { tone?: CalloutTone; icon?: string } = {}) =>
        ({ commands }) => {
          return commands.toggleWrap(this.name, {
            tone: attrs.tone ?? "info",
            icon: attrs.icon ?? "lightbulb",
          });
        },
    };
  },

  addToolbarItems() {
    return [
      {
        type: "button",
        name: "callout",
        command: "toggleCallout",
        commandArgs: [{ tone: "info", icon: "lightbulb" }],
        isActive: "callout",
        icon: "calloutBox",
        label: "Encadré",
        tooltip: "Encadré / Callout",
        group: "blocks",
        priority: 145,
      },
    ];
  },

  addFloatingMenuItems() {
    return [
      {
        name: "callout",
        label: "Encadré",
        description: "Bloc mis en valeur avec icône et couleur",
        icon: "calloutBox",
        group: "Basic",
        groupLabel: "Blocs de base",
        priority: 165,
        keywords: ["encadre", "callout", "box", "note", "astuce", "info", "alert"],
        command: (editor) => {
          editor.chain().focus().toggleCallout({ tone: "tip", icon: "lightbulb" }).run();
        },
      },
    ];
  },
});
