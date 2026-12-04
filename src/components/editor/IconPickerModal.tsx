import { useEffect, useState } from "react";
import { Sparkle, X } from "@phosphor-icons/react";
import type { Editor } from "@domternal/core";
import { IconGridShared } from "@/components/note/IconGridShared";
import { cn } from "@/lib/utils";

export function IconPickerModal({
  editor,
  open,
  onClose,
}: {
  editor: Editor | null;
  open: boolean;
  onClose: () => void;
}) {
  const [mode, setMode] = useState<"inline" | "callout">("inline");

  useEffect(() => {
    if (!open) return;
    setMode(editor?.isActive("callout") ? "callout" : "inline");
  }, [open, editor]);

  if (!open || !editor) return null;

  const pick = (name: string) => {
    if (mode === "callout") {
      if (editor.isActive("callout")) {
        editor.chain().focus().updateAttributes("callout", { icon: name }).run();
      } else {
        editor.chain().focus().toggleCallout({ tone: "tip", icon: name }).run();
      }
    } else {
      editor.chain().focus().insertInlineIcon(name).run();
    }
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/35 p-4 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Sélecteur d’icône"
        onClick={(event) => event.stopPropagation()}
        className="w-full max-w-md rounded-2xl border border-line bg-surface p-4"
      >
        <div className="mb-3 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-accent-soft text-accent-ink">
              <Sparkle size={18} weight="duotone" />
            </span>
            <h2 className="text-[15.5px] font-semibold">Choisir une icône</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer"
            className="icon-btn h-8 w-8"
          >
            <X size={17} />
          </button>
        </div>

        <div className="mb-3 flex rounded-xl border border-line bg-surface-2 p-1">
          <button
            type="button"
            onClick={() => setMode("inline")}
            className={cn(
              "flex-1 rounded-lg py-1.5 text-[12.5px] font-semibold transition-colors",
              mode === "inline" ? "bg-surface text-ink" : "text-muted",
            )}
          >
            Icône dans le texte
          </button>
          <button
            type="button"
            onClick={() => setMode("callout")}
            className={cn(
              "flex-1 rounded-lg py-1.5 text-[12.5px] font-semibold transition-colors",
              mode === "callout" ? "bg-surface text-ink" : "text-muted",
            )}
          >
            Encadré avec icône
          </button>
        </div>

        <IconGridShared onSelect={pick} autoFocusSearch />
      </div>
    </div>
  );
}
