import { useEffect, useMemo, useState } from "react";
import { MagnifyingGlass, Sparkle, X } from "@phosphor-icons/react";
import type { Editor } from "@domternal/core";
import { EINNOTE_ICONS } from "@/lib/editor/domternal/icons";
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
  const [query, setQuery] = useState("");
  const [mode, setMode] = useState<"inline" | "callout">("inline");

  useEffect(() => {
    if (!open) return;
    setQuery("");
    setMode(editor?.isActive("callout") ? "callout" : "inline");
  }, [open, editor]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return EINNOTE_ICONS;
    return EINNOTE_ICONS.filter(
      (item) =>
        item.label.toLowerCase().includes(q) ||
        item.name.toLowerCase().includes(q) ||
        item.keywords.some((k) => k.includes(q)),
    );
  }, [query]);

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
        className="w-full max-w-md rounded-2xl border border-line bg-surface p-4 shadow-2xl"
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
              mode === "inline" ? "bg-surface text-ink shadow-sm" : "text-muted",
            )}
          >
            Icône dans le texte
          </button>
          <button
            type="button"
            onClick={() => setMode("callout")}
            className={cn(
              "flex-1 rounded-lg py-1.5 text-[12.5px] font-semibold transition-colors",
              mode === "callout" ? "bg-surface text-ink shadow-sm" : "text-muted",
            )}
          >
            Encadré avec icône
          </button>
        </div>

        <div className="relative mb-3">
          <MagnifyingGlass
            size={16}
            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted"
          />
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Rechercher (idée, attention, cours, clé…)"
            aria-label="Rechercher une icône"
            autoFocus
            className="field pl-9"
          />
        </div>

        <div className="grid max-h-64 grid-cols-4 gap-1.5 overflow-y-auto pr-1">
          {filtered.map((item) => {
            const Icon = item.component;
            return (
              <button
                key={item.name}
                type="button"
                onClick={() => pick(item.name)}
                className="flex flex-col items-center gap-1 rounded-xl border border-transparent px-2 py-2.5 text-center transition-colors hover:border-line hover:bg-surface-2"
              >
                <Icon size={20} weight="duotone" className="text-accent-ink" />
                <span className="line-clamp-1 text-[11px] font-medium text-muted">
                  {item.label.split("/")[0].trim()}
                </span>
              </button>
            );
          })}
          {filtered.length === 0 && (
            <p className="col-span-4 py-6 text-center text-[13px] text-muted">
              Aucune icône ne correspond à « {query} ».
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
