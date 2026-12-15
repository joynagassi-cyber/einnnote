import {
  useEffect,
  useId,
  useRef,
  useState,
  type FormEvent,
  type RefObject,
} from "react";
import { PenLine, Sigma, X, type LucideIcon } from "lucide-react";
import { modalKeys } from "@/lib/surfaceKeys";
import { cn } from "@/lib/utils";
import { isImeComposing } from "@/lib/keyboard";

export type InsertPromptKind = "formula" | "footnote";

const PROMPTS: Record<
  InsertPromptKind,
  {
    title: string;
    label: string;
    initial: string;
    help: string;
    submit: string;
    icon: LucideIcon;
  }
> = {
  formula: {
    title: "Insérer une formule",
    label: "Formule (syntaxe LaTeX)",
    initial: "E = mc^2",
    help: "La formule s’insère à la suite du texte, entre doubles dollars ($$…$$). Elle reste écrite telle quelle : la note ne la met pas encore en forme.",
    submit: "Insérer la formule",
    icon: Sigma,
  },
  footnote: {
    title: "Insérer une note de bas de page",
    label: "Note de bas de page",
    initial: "Source ou précision",
    help: "Le renvoi [^…] s’insère après le mot ou la sélection, sans remplacer le texte.",
    submit: "Insérer la note",
    icon: PenLine,
  },
};

/**
 * Demande une valeur avant d’insérer (formule, note de bas de page).
 *
 * Un vrai dialogue plutôt que `window.prompt` : le focus y entre, y reste
 * (Tab, Maj+Tab), Échap et Entrée font ce qu’on attend, et il s’annonce comme
 * modal. Ses touches restent au dialogue (`modalKeys`). En annulant, le focus
 * revient au bouton qui a ouvert le catalogue — après une insertion, il reste
 * dans la note, là où l’on vient d’écrire.
 */
export function InsertPromptDialog({
  kind,
  returnFocusTo,
  onClose,
  onSubmit,
}: {
  kind: InsertPromptKind;
  onClose: () => void;
  /** reçoit la valeur saisie, sans espaces de part et d’autre */
  onSubmit: (value: string) => void;
  /** l’élément qui reprend le focus quand on annule */
  returnFocusTo: RefObject<HTMLElement | null>;
}) {
  const spec = PROMPTS[kind];
  const Icon = spec.icon;
  const [value, setValue] = useState(spec.initial);
  const inputRef = useRef<HTMLInputElement>(null);
  const titleId = useId();
  const helpId = `${titleId}-help`;
  const fieldId = `${titleId}-field`;

  /* La valeur d’exemple est sélectionnée : taper la remplace, Entrée la garde. */
  useEffect(() => {
    inputRef.current?.select();
  }, []);

  const cancel = () => {
    onClose();
    returnFocusTo.current?.focus();
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const text = value.trim();
    if (!text) return;
    onSubmit(text);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/35 p-4 backdrop-blur-[2px]"
      onClick={cancel}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={helpId}
        onClick={(event) => event.stopPropagation()}
        onKeyDown={(event) => modalKeys(event, cancel)}
        className="w-full max-w-[26rem] rounded-2xl border border-line bg-surface p-5 shadow-xl"
      >
        <form onSubmit={submit} noValidate>
          <div className="mb-4 flex items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-2.5">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-rect bg-accent-soft text-accent-ink">
                <Icon size={18} strokeWidth={1.75} aria-hidden />
              </span>
              <h2 id={titleId} className="text-[16px] font-semibold leading-snug text-ink">
                {spec.title}
              </h2>
            </div>
            <button
              type="button"
              onClick={cancel}
              aria-label="Fermer"
              className="icon-btn h-8 w-8 shrink-0"
            >
              <X size={16} aria-hidden />
            </button>
          </div>

          <label htmlFor={fieldId} className="mb-1.5 block text-[13.5px] font-semibold text-muted">
            {spec.label}
          </label>
          <input
            ref={inputRef}
            id={fieldId}
            autoFocus
            spellCheck={false}
            autoComplete="off"
            value={value}
            onChange={(event) => setValue(event.target.value)}
            onKeyDown={(event) => {
              /* Entrée valide la saisie, sauf en cours de composition (IME). */
              if (event.key === "Enter" && isImeComposing(event)) {
                event.preventDefault();
              }
            }}
            className={cn("field h-11 py-2", kind === "formula" && "font-mono")}
          />
          <p id={helpId} className="mt-2 text-[12.5px] leading-relaxed text-muted">
            {spec.help}
          </p>

          <div className="mt-5 flex justify-end gap-2">
            <button type="button" onClick={cancel} className="btn-secondary">
              Annuler
            </button>
            <button type="submit" className="btn-primary" disabled={!value.trim()}>
              {spec.submit}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
