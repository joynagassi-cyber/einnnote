import { useState } from "react";
import {
  NodeViewContent,
  NodeViewWrapper,
  type ReactNodeViewProps,
} from "@domternal/react";
import { EINNOTE_ICONS, getEinnoteIcon } from "@/lib/editor/domternal/icons";
import {
  CALLOUT_TONES,
  type CalloutTone,
} from "@/lib/editor/domternal/extensions/calloutTones";
import { cn } from "@/lib/utils";

export function CalloutView({ node, updateAttributes }: ReactNodeViewProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const tone = (node.attrs.tone as CalloutTone) || "info";
  const iconName = (node.attrs.icon as string) || "lightbulb";
  const blockId = (node.attrs["data-block-id"] as string | null | undefined) ?? undefined;
  const iconDef = getEinnoteIcon(iconName);
  const Icon = iconDef.component;

  return (
    <NodeViewWrapper
      as="div"
      data-type="callout"
      data-tone={tone}
      data-icon={iconName}
      data-block-id={blockId}
      className={cn("einnote-callout", `einnote-callout--${tone}`)}
    >
      <div className="einnote-callout-gutter" contentEditable={false}>
        <button
          type="button"
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => setMenuOpen((open) => !open)}
          aria-label="Personnaliser l’icône et le style de l’encadré"
          aria-expanded={menuOpen}
          title="Changer l’icône ou le style"
          className="einnote-callout-icon-btn"
        >
          <Icon size={18} strokeWidth={1.75} />
        </button>

        {menuOpen && (
          <div
            className="einnote-callout-popover"
            role="dialog"
            aria-label="Style de l’encadré"
            onMouseDown={(event) => event.preventDefault()}
          >
            <div className="mb-2 flex flex-wrap gap-1">
              {CALLOUT_TONES.map((entry) => (
                <button
                  key={entry.tone}
                  type="button"
                  onClick={() => {
                    updateAttributes({ tone: entry.tone });
                  }}
                  aria-pressed={tone === entry.tone}
                  className={cn(
                    "rounded-full border px-2 py-0.5 text-[11.5px] font-medium transition-colors",
                    tone === entry.tone
                      ? "border-accent bg-accent-soft text-accent-ink"
                      : "border-line bg-bg text-muted hover:text-ink",
                  )}
                >
                  {entry.label}
                </button>
              ))}
            </div>
            <div className="grid grid-cols-8 gap-1 border-t border-line pt-2">
              {EINNOTE_ICONS.map((candidate) => {
                const CandidateIcon = candidate.component;
                return (
                  <button
                    key={candidate.name}
                    type="button"
                    title={candidate.label}
                    aria-label={candidate.label}
                    aria-pressed={iconName === candidate.name}
                    onClick={() => {
                      updateAttributes({ icon: candidate.name });
                      setMenuOpen(false);
                    }}
                    className={cn(
                      "flex h-7 w-7 items-center justify-center rounded-md transition-colors",
                      iconName === candidate.name
                        ? "bg-accent-soft text-accent-ink"
                        : "text-muted hover:bg-surface-2 hover:text-ink",
                    )}
                  >
                    <CandidateIcon size={16} strokeWidth={1.75} />
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>

      <NodeViewContent className="einnote-callout-body" />
    </NodeViewWrapper>
  );
}
