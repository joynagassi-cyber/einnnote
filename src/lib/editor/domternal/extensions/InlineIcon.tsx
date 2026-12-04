import { Node, type CommandSpec } from "@domternal/core";
import {
  NodeViewWrapper,
  ReactNodeViewRenderer,
  type ReactNodeViewProps,
} from "@domternal/react";
import { getEinnoteIcon } from "@/lib/editor/domternal/icons";

declare module "@domternal/core" {
  interface RawCommands {
    insertInlineIcon: CommandSpec<[name: string]>;
  }
}

function InlineIconView({ node }: ReactNodeViewProps) {
  const name = (node.attrs.name as string) || "lightbulb";
  const def = getEinnoteIcon(name);
  const Icon = def.component;
  return (
    <NodeViewWrapper
      as="span"
      data-einnote-icon={name}
      title={def.label}
      className="einnote-inline-icon"
    >
      <Icon size={16} strokeWidth={1.75} />
    </NodeViewWrapper>
  );
}

export const InlineIcon = Node.create({
  name: "inlineIcon",
  group: "inline",
  inline: true,
  atom: true,

  addAttributes() {
    return {
      name: {
        default: "lightbulb",
        parseHTML: (element) => element.getAttribute("data-einnote-icon") || "lightbulb",
        renderHTML: (attrs) => ({ "data-einnote-icon": String(attrs.name ?? "lightbulb") }),
      },
    };
  },

  parseHTML() {
    return [{ tag: "span[data-einnote-icon]" }];
  },

  renderHTML({ HTMLAttributes }) {
    return [
      "span",
      {
        ...HTMLAttributes,
        class: "einnote-inline-icon",
      },
      "",
    ];
  },

  addNodeView() {
    return ReactNodeViewRenderer(InlineIconView, {
      as: "span",
      contentDOMElement: null,
    });
  },

  addCommands() {
    return {
      insertInlineIcon:
        (name: string) =>
        ({ commands }) => {
          return commands.insertContent({
            type: this.name,
            attrs: { name },
          });
        },
    };
  },

  addToolbarItems() {
    return [
      {
        type: "button",
        name: "inlineIcon",
        command: "insertInlineIcon",
        commandArgs: ["lightbulb"],
        icon: "sparkleIcon",
        label: "Icône",
        tooltip: "Insérer une icône",
        group: "insert",
        priority: 135,
        emitEvent: "openIconPicker",
      },
    ];
  },

  addFloatingMenuItems() {
    return [
      {
        name: "inlineIcon",
        label: "Icône",
        description: "Insérer une icône vectorielle dans le texte",
        icon: "sparkleIcon",
        group: "Media",
        groupLabel: "Médias et extras",
        priority: 185,
        keywords: ["icone", "icon", "symbole", "sparkle", "badge"],
        command: (editor) => {
          editor.emit("openIconPicker", {});
        },
      },
    ];
  },
});
