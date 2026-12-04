import { useMemo, useState, type KeyboardEvent as ReactKeyboardEvent } from "react";
import { Check, MagnifyingGlass } from "@phosphor-icons/react";
import { EINNOTE_ICONS, type EinnoteIconDef } from "@/lib/editor/domternal/icons";
import { cn } from "@/lib/utils";

/**
 * Grille partagée d’icônes Phosphor (`EINNOTE_ICONS`).
 * Utilisée par le sélecteur d’icône en texte (`IconPickerModal`) et le
 * sélecteur d’icône de page (`NoteIconPicker`) pour garder un seul catalogue.
 */
export function IconGridShared({
  selected,
  onSelect,
  autoFocusSearch = false,
  columns = 4,
}: {
  selected?: string;
  onSelect: (name: string) => void;
  autoFocusSearch?: boolean;
  columns?: number;
}) {
  const [query, setQuery] = useState("");
  const [focusIndex, setFocusIndex] = useState(0);

  const filtered = useMemo<EinnoteIconDef[]>(() => {
    const q = query.trim().toLowerCase();
    if (!q) return EINNOTE_ICONS;
    return EINNOTE_ICONS.filter(
      (item) =>
        item.label.toLowerCase().includes(q) ||
        item.name.toLowerCase().includes(q) ||
        item.keywords.some((k) => k.includes(q)),
    );
  }, [query]);

  const handleGridKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    if (filtered.length === 0) return;
    let next = focusIndex;
    if (event.key === "ArrowRight") next = Math.min(filtered.length - 1, focusIndex + 1);
    else if (event.key === "ArrowLeft") next = Math.max(0, focusIndex - 1);
    else if (event.key === "ArrowDown") next = Math.min(filtered.length - 1, focusIndex + columns);
    else if (event.key === "ArrowUp") next = Math.max(0, focusIndex - columns);
    else if (event.key === "Home") next = 0;
    else if (event.key === "End") next = filtered.length - 1;
    else return;

    event.preventDefault();
    setFocusIndex(next);
    const btn = event.currentTarget.querySelectorAll<HTMLButtonElement>("button")[next];
    btn?.focus();
  };

  return (
    <div>
      <div className="relative mb-2.5">
        <MagnifyingGlass
          size={15}
          className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted"
          aria-hidden
        />
        <input
          value={query}
          onChange={(event) => {
            setQuery(event.target.value);
            setFocusIndex(0);
          }}
          placeholder="Rechercher (idée, attention, cours, clé…)"
          aria-label="Rechercher une icône"
          autoFocus={autoFocusSearch}
          className="field h-9 pl-9 text-[13.5px]"
        />
      </div>

      <div
        role="grid"
        aria-label="Catalogue d’icônes Einnote"
        onKeyDown={handleGridKeyDown}
        className="grid max-h-60 grid-cols-4 gap-1.5 overflow-y-auto pr-1"
      >
        {filtered.map((item, idx) => {
          const Icon = item.component;
          const isSelected = selected === item.name;
          return (
            <div key={item.name} role="gridcell" aria-selected={isSelected}>
              <button
                type="button"
                aria-pressed={isSelected}
                tabIndex={idx === focusIndex ? 0 : -1}
                onFocus={() => setFocusIndex(idx)}
                onClick={() => onSelect(item.name)}
                className={cn(
                  "relative flex w-full flex-col items-center gap-1 rounded-xl border px-2 py-2 text-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent",
                  isSelected
                    ? "border-accent bg-accent-soft text-accent-ink"
                    : "border-transparent hover:border-line hover:bg-surface-2",
                )}
              >
                {isSelected && (
                  <Check
                    size={11}
                    weight="bold"
                    aria-hidden
                    className="absolute right-1.5 top-1.5 text-accent-ink"
                  />
                )}
                <Icon size={20} weight="duotone" className="text-accent-ink" />
                <span className="line-clamp-1 text-[11px] font-medium text-muted">
                  {item.label.split("/")[0].trim()}
                </span>
              </button>
            </div>
          );
        })}
        {filtered.length === 0 && (
          <p className="col-span-4 py-6 text-center text-[13px] text-muted">
            Aucune icône ne correspond à « {query} ».
          </p>
        )}
      </div>
    </div>
  );
}
