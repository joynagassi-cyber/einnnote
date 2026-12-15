import { useMemo, useRef, useState } from "react";
import { ArrowUpRight, Plus } from "lucide-react";
import { insertLink, openLinkQuery, wordCount } from "@/lib/zettel/wikilink";
import type { ZettelCard } from "@/types";
import { submitsOnEnter } from "@/lib/keyboard";

/** Corps d’une fiche : compteur « une idée par fiche » et liens `[[`. */
export function LinkTextarea({ value, onChange, cards, onLinked, onCreate }: {
  value: string;
  onChange: (next: string) => void;
  /** fiches du même coffre, sans la fiche en cours */
  cards: ZettelCard[];
  onLinked: (code: string) => void;
  onCreate: (title: string) => ZettelCard;
}) {
  const ref = useRef<HTMLTextAreaElement>(null);
  const [caret, setCaret] = useState(0);
  const [active, setActive] = useState(0);
  const [closed, setClosed] = useState(false);
  const query = closed ? null : openLinkQuery(value, caret);
  const matches = useMemo(() => {
    if (query === null) return [];
    const q = query.trim().toLowerCase();
    return cards.filter((c) => `${c.code} ${c.title}`.toLowerCase().includes(q)).slice(0, 6);
  }, [cards, query]);
  const canCreate = Boolean(query?.trim()) && !matches.some((c) => c.title.toLowerCase() === query!.trim().toLowerCase());
  const total = matches.length + (canCreate ? 1 : 0);
  const index = Math.min(active, Math.max(0, total - 1));

  const choose = (i: number) => {
    const card = matches[i] ?? onCreate(query!.trim());
    const next = insertLink(value, caret, card);
    onChange(next.text);
    onLinked(card.code);
    setCaret(next.caret);
    setActive(0);
    requestAnimationFrame(() => { ref.current?.focus(); ref.current?.setSelectionRange(next.caret, next.caret); });
  };
  const count = wordCount(value);
  const option = "flex h-8 w-full items-center gap-2 rounded-[6px] px-2 text-left text-[13px] aria-selected:bg-accent-soft";

  return (
    <div>
      <p aria-live="polite" className={count > 150 ? "text-[12px] text-danger" : "text-[12px] text-muted"}>
        Une idée par fiche : {count} mot{count > 1 ? "s" : ""} sur 150
      </p>
      <textarea
        ref={ref} id="zettel-body" value={value} rows={7}
        aria-label="Dans vos propres mots" aria-autocomplete="list" aria-expanded={total > 0} aria-controls="zettel-links"
        aria-activedescendant={total ? `zettel-link-${index}` : undefined}
        placeholder="Reformulez l’idée sans copier la source. Tapez [[ pour lier une fiche."
        className="note-text field-grow w-full resize-y border-0 bg-transparent py-1 text-ink outline-none placeholder:text-muted"
        onChange={(e) => { onChange(e.target.value); setCaret(e.target.selectionStart); setClosed(false); setActive(0); }}
        onSelect={(e) => setCaret(e.currentTarget.selectionStart)}
        onKeyDown={(e) => {
          if (!total) return;
          if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); setActive((index + (e.key === "ArrowDown" ? 1 : total - 1)) % total); }
          else if (submitsOnEnter(e) || e.key === "Tab") { e.preventDefault(); choose(index); }
          else if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); setClosed(true); }
        }}
      />
      {total > 0 && (
        <div id="zettel-links" role="listbox" aria-label="Fiches à lier" className="rounded-[8px] border border-line bg-bg p-1 shadow-md">
          {matches.map((c, i) => (
            <button key={c.id} id={`zettel-link-${i}`} type="button" role="option" aria-selected={i === index} onMouseDown={(e) => e.preventDefault()} onClick={() => choose(i)} className={option}>
              <ArrowUpRight size={14} aria-hidden /><span className="font-mono text-[12px] text-accent">{c.code}</span><span className="truncate">{c.title}</span>
            </button>
          ))}
          {canCreate && (
            <button id={`zettel-link-${matches.length}`} type="button" role="option" aria-selected={index === matches.length} onMouseDown={(e) => e.preventDefault()} onClick={() => choose(matches.length)} className={option}>
              <Plus size={14} aria-hidden />Créer la fiche « {query!.trim()} »
            </button>
          )}
        </div>
      )}
    </div>
  );
}
