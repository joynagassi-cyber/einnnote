import { useEffect, useRef, useState } from "react";
import {
  ChevronDown,
  ChevronUp,
  Search,
  X,
} from "lucide-react";
import type { EditorHost } from "@/lib/editor/host";
import { findMatches, stepMatch } from "@/lib/editor/search";
import { surfaceKeys } from "@/lib/surfaceKeys";
import { submitsOnEnter } from "@/lib/keyboard";

/**
 * Chercher et remplacer **dans la note ouverte**.
 *
 * Le panneau vit au-dessus du document, pas dans une fenêtre : on veut voir
 * l’occurrence pendant qu’on tape la requête. Il compte les occurrences, dit
 * laquelle on regarde, et laisse `Entrée` enchaîner — trois choses qu’une
 * simple boîte de dialogue du navigateur ne fait pas.
 *
 * Ce composant ne connaît pas l’éditeur : il demande son texte à l’hôte,
 * calcule les occurrences, et **sélectionne** celle qu’on regarde. La
 * recherche n’écrit jamais dans le document d’elle-même.
 */
export function FindReplace({
  host,
  version,
  open,
  onClose,
  onDone,
  focusField = "query",
}: {
  host: EditorHost | null;
  /** change à chaque frappe dans la note : le compteur doit suivre */
  version: number;
  open: boolean;
  onClose: () => void;
  /** relance l’enregistrement après un remplacement */
  onDone: () => void;
  /** champ qui prend le focus à l’ouverture (la palette sait pourquoi) */
  focusField?: "query" | "replacement";
}) {
  const [query, setQuery] = useState("");
  const [replacement, setReplacement] = useState("");
  const [active, setActive] = useState(-1);
  const inputRef = useRef<HTMLInputElement>(null);
  const replaceRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) {
      setQuery("");
      setReplacement("");
      setActive(-1);
      return;
    }
    const target = focusField === "replacement" ? replaceRef.current : inputRef.current;
    const focus = window.setTimeout(() => target?.focus(), 30);
    return () => window.clearTimeout(focus);
  }, [open, focusField]);

  if (!open || !host) return null;

  /* Le texte est relu à chaque frappe (`version`) : aucune copie, donc aucun
     compteur périmé après une correction. */
  const matches = findMatches(host.text(), query);
  const total = matches.length;
  const resolvedActive = total === 0 ? -1 : active >= total ? total - 1 : active;
  const position = total === 0 ? 0 : resolvedActive < 0 ? 1 : resolvedActive + 1;

  const show = (index: number) => {
    setActive(index);
    const match = matches[index];
    if (match) host.selectRange(match.from, match.to);
  };

  const step = (direction: 1 | -1) => {
    const next = stepMatch(matches, resolvedActive, direction);
    if (next >= 0) show(next);
  };

  const doReplace = () => {
    const targetIndex = resolvedActive >= 0 ? resolvedActive : 0;
    const match = matches[targetIndex];
    if (!match) return;
    host.replaceOne(match, replacement);
    onDone();
    setActive(total > 1 ? Math.min(targetIndex, total - 2) : -1);
  };

  const doReplaceAll = () => {
    if (total === 0) return;
    host.replaceAll(query, replacement);
    onDone();
    setActive(-1);
  };

  /* Refermer rend le focus à la note : c'est là qu'on reprend la lecture.
     `surfaceKeys` pose sur la barre la règle des surfaces non modales —
     Échap et les touches nues (`n`, `/`, `?`…) hors des champs restent à la
     barre, pour que la page ne crée pas une note pendant qu'on cherche. */
  const close = () => {
    onClose();
    host.focus();
  };

  return (
    <div
      className="find-bar"
      role="search"
      aria-label="Rechercher dans la note"
      onKeyDown={(event) => surfaceKeys(event, close)}
    >
      <div className="flex min-w-[12rem] flex-1 items-center gap-0.5">
        <span className="flex h-9 w-8 shrink-0 items-center justify-center text-muted" aria-hidden>
          <Search size={16} />
        </span>

        <input
          ref={inputRef}
          value={query}
          onChange={(event) => {
            setQuery(event.target.value);
            setActive(-1);
          }}
          onKeyDown={(event) => {
            if (submitsOnEnter(event)) {
              event.preventDefault();
              step(event.shiftKey ? -1 : 1);
            }
          }}
          aria-label="Texte à chercher"
          placeholder="Chercher dans la note"
          className="h-9 min-w-0 flex-1 bg-transparent text-[13.5px] outline-none"
        />

        <span
          key={version}
          className="tabnum shrink-0 px-1 text-[12px] text-muted"
          aria-live="polite"
        >
          {query.trim() ? `${position} / ${total}` : "—"}
        </span>

        <button
          type="button"
          aria-label="Occurrence précédente"
          onClick={() => step(-1)}
          disabled={!total}
          className="editor-tool h-8 w-8 disabled:opacity-40"
        >
          <ChevronUp size={15} />
        </button>
        <button
          type="button"
          aria-label="Occurrence suivante"
          onClick={() => step(1)}
          disabled={!total}
          className="editor-tool h-8 w-8 disabled:opacity-40"
        >
          <ChevronDown size={15} />
        </button>
      </div>

      <div className="flex w-full items-center gap-1 border-t border-line pt-1 sm:w-auto sm:flex-1 sm:border-l sm:border-t-0 sm:pl-2 sm:pt-0">
        <input
          ref={replaceRef}
          value={replacement}
          onChange={(event) => setReplacement(event.target.value)}
          onKeyDown={(event) => {
            if (submitsOnEnter(event)) {
              event.preventDefault();
              doReplace();
            }
          }}
          aria-label="Remplacer par"
          placeholder="Remplacer par"
          className="h-9 min-w-[6rem] flex-1 bg-transparent text-[13.5px] outline-none"
        />

        <button
          type="button"
          onClick={doReplace}
          disabled={!total}
          className="h-8 shrink-0 rounded-field px-2 text-[12.5px] font-semibold text-accent disabled:opacity-40"
        >
          Remplacer
        </button>
        <button
          type="button"
          onClick={doReplaceAll}
          disabled={!total}
          className="h-8 shrink-0 rounded-field px-2 text-[12.5px] font-semibold text-accent disabled:opacity-40"
        >
          Tout
        </button>
        <button
          type="button"
          aria-label="Fermer la recherche"
          onClick={close}
          className="editor-tool h-8 w-8 shrink-0"
        >
          <X size={15} />
        </button>
      </div>
    </div>
  );
}
