import { useEffect, useState, type KeyboardEvent as ReactKeyboardEvent } from "react";
import { Sparkles, X } from "lucide-react";
import type { Editor } from "@domternal/core";
import { IconGridShared } from "@/components/note/IconGridShared";
import { modalKeys } from "@/lib/surfaceKeys";
import { cn } from "@/lib/utils";
import { useScrollLock } from "@/lib/useScrollLock";

export function IconPickerModal({
  editor,
  open,
  onClose,
  returnFocusTo,
}: {
  editor: Editor | null;
  open: boolean;
  onClose: () => void;
  /**
   * reçoit le focus quand on referme le sélecteur sans choisir : le bouton
   * « Tous les outils » s’il vient du catalogue, la note sinon. Après un
   * choix, la commande d’insertion place elle-même le focus dans la note.
   */
  returnFocusTo: () => void;
}) {
  const [mode, setMode] = useState<"inline" | "callout">("inline");

  useEffect(() => {
    if (!open) return;
    setMode(editor?.isActive("callout") ? "callout" : "inline");
  }, [open, editor]);

  /* Avant la sortie anticipée : un hook ne se saute pas d’un rendu à l’autre. */
  useScrollLock(open);

  if (!open || !editor) return null;

  const cancel = () => {
    onClose();
    returnFocusTo();
  };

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

  const onKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => modalKeys(event, cancel);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/35 p-4 backdrop-blur-[2px]"
      onClick={cancel}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Sélecteur d’icône"
        onClick={(event) => event.stopPropagation()}
        onKeyDown={onKeyDown}
        className="w-full max-w-md rounded-2xl border border-line bg-surface p-4"
      >
        <div className="mb-3 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-accent-soft text-accent-ink">
              <Sparkles size={18} strokeWidth={1.75} />
            </span>
            <h2 className="text-[15.5px] font-semibold">Choisir une icône</h2>
          </div>
          <button
            type="button"
            onClick={cancel}
            aria-label="Fermer"
            className="icon-btn h-8 w-8"
          >
            <X size={16} />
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
