import {
  useMemo,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
} from "react";
import {
  ArrowUpRight,
  Check,
  CheckCircle,
  CircleDashed,
  Clock,
  PencilSimple,
  Plus,
  Trash,
  X,
} from "@phosphor-icons/react";
import { DisplayMenu } from "@/components/DisplayMenu";
import { cn } from "@/lib/utils";

export type QuestionStatus = "todo" | "learning" | "answered";
export type QuestionFilter = "all" | "todo" | "answered";

export interface QuestionEntry {
  id: string;
  number: number;
  text: string;
  passage: string;
  blockId: string;
  status: QuestionStatus;
  createdAt: string;
}

export interface QuestionGroup {
  key: string;
  label: string;
  items: QuestionEntry[];
}

const STATUS_DISPLAY: Record<
  QuestionStatus,
  { label: string; icon: typeof CircleDashed }
> = {
  todo: { label: "À répondre", icon: CircleDashed },
  learning: { label: "En cours", icon: Clock },
  answered: { label: "Répondue", icon: CheckCircle },
};

export function QuestionsPanel({
  questions,
  groups,
  display,
  activeQuestionId,
  onSelectQuestion,
  onJump,
  onAdd,
  onUpdate,
  onDelete,
  showMenu = false,
}: {
  questions: QuestionEntry[];
  groups: QuestionGroup[];
  display: { view: string };
  activeQuestionId?: string | null;
  onSelectQuestion?: (question: QuestionEntry) => void;
  onJump: (blockId: string, question?: QuestionEntry) => void;
  onAdd?: (text: string) => void;
  onUpdate: (questionId: string, text: string) => void;
  onDelete: (question: QuestionEntry) => void;
  showMenu?: boolean;
}) {
  const [filter, setFilter] = useState<QuestionFilter>("all");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingText, setEditingText] = useState("");
  const [newText, setNewText] = useState("");
  const [newError, setNewError] = useState<string | null>(null);
  const [focusedId, setFocusedId] = useState<string | null>(
    () => questions[0]?.id ?? null,
  );
  const listContainerRef = useRef<HTMLDivElement>(null);

  const counts = useMemo(() => {
    const todo = questions.filter((q) => q.status !== "answered").length;
    const answered = questions.filter((q) => q.status === "answered").length;
    return { all: questions.length, todo, answered };
  }, [questions]);

  const filteredGroups = useMemo(() => {
    const keep = (q: QuestionEntry) => {
      if (filter === "all") return true;
      if (filter === "todo") return q.status !== "answered";
      return q.status === "answered";
    };
    return groups
      .map((g) => ({ ...g, items: g.items.filter(keep) }))
      .filter((g) => g.items.length > 0);
  }, [groups, filter]);

  const flatFiltered = useMemo(
    () => filteredGroups.flatMap((g) => g.items),
    [filteredGroups],
  );

  const startEdit = (question: QuestionEntry) => {
    setEditingId(question.id);
    setEditingText(question.text);
  };

  const commitEdit = () => {
    if (!editingId) return;
    const trimmed = editingText.trim();
    if (trimmed) onUpdate(editingId, trimmed);
    setEditingId(null);
    setEditingText("");
  };

  const handleAddSubmit = () => {
    if (!onAdd) return;
    const trimmed = newText.trim();
    if (!trimmed) {
      setNewError("Écrivez une question avant de l’ajouter.");
      return;
    }
    setNewError(null);
    onAdd(trimmed);
    setNewText("");
  };

  const handleRowKeyDown = (
    event: ReactKeyboardEvent<HTMLElement>,
    question: QuestionEntry,
  ) => {
    if (editingId === question.id) return;
    const idx = flatFiltered.findIndex((q) => q.id === question.id);
    if (idx === -1) return;

    if (event.key === "ArrowDown") {
      event.preventDefault();
      const next = flatFiltered[Math.min(flatFiltered.length - 1, idx + 1)];
      if (next) {
        setFocusedId(next.id);
        listContainerRef.current
          ?.querySelector<HTMLElement>(`[data-q-row="${CSS.escape(next.id)}"]`)
          ?.focus();
      }
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      const prev = flatFiltered[Math.max(0, idx - 1)];
      if (prev) {
        setFocusedId(prev.id);
        listContainerRef.current
          ?.querySelector<HTMLElement>(`[data-q-row="${CSS.escape(prev.id)}"]`)
          ?.focus();
      }
    } else if (event.key === "Enter") {
      event.preventDefault();
      onSelectQuestion?.(question);
      onJump(question.blockId, question);
    } else if (event.key === "F2") {
      event.preventDefault();
      startEdit(question);
    } else if (event.key === "Delete") {
      event.preventDefault();
      onDelete(question);
    }
  };

  return (
    <div className="flex flex-col gap-3">
      {/* Formulaire d’ajout avec libellé visible */}
      {onAdd && (
        <div className="flex flex-col gap-1.5">
          <label
            htmlFor="new-question-input"
            className="text-[12.5px] font-medium text-muted"
          >
            Ajouter une question
          </label>
          <div className="flex gap-1.5">
            <input
              id="new-question-input"
              value={newText}
              onChange={(e) => {
                setNewText(e.target.value);
                if (newError) setNewError(null);
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  handleAddSubmit();
                }
              }}
              aria-invalid={Boolean(newError)}
              aria-describedby={newError ? "new-question-error" : undefined}
              placeholder="Quelle idée vérifier ?"
              className="field h-9 min-w-0 flex-1 text-[13.5px]"
            />
            <button
              type="button"
              onClick={handleAddSubmit}
              aria-label="Ajouter la question"
              className="flex h-9 shrink-0 items-center gap-1 rounded-rect bg-accent px-2.5 text-[13px] font-semibold text-on-accent"
            >
              <Plus size={14} weight="bold" aria-hidden />
              <span>Ajouter</span>
            </button>
          </div>
          {newError && (
            <p id="new-question-error" role="alert" className="text-[12px] text-danger">
              {newError}
            </p>
          )}
        </div>
      )}

      {/* Filtres par état + tri */}
      {questions.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div
            role="group"
            aria-label="Filtrer les questions par état"
            className="flex flex-wrap items-center gap-1"
          >
            {(
              [
                { id: "all", label: `Toutes (${counts.all})` },
                { id: "todo", label: `À répondre (${counts.todo})` },
                { id: "answered", label: `Répondues (${counts.answered})` },
              ] as { id: QuestionFilter; label: string }[]
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                aria-pressed={filter === opt.id}
                onClick={() => setFilter(opt.id)}
                className={cn(
                  "min-h-[30px] rounded-full border px-2.5 text-[12px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent",
                  filter === opt.id
                    ? "border-accent bg-accent-soft text-accent-ink"
                    : "border-line bg-bg text-muted hover:text-ink",
                )}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {showMenu && (
            <DisplayMenu
              surface="questions"
              views={[
                { value: "list", label: "Liste", hint: "Une question par ligne" },
                { value: "grid", label: "Grille", hint: "Par deux" },
              ]}
              defaults={{ sortBy: "number", view: "list" }}
              groupOptions={[
                { value: "anchor", label: "Ancrage" },
                { value: "length", label: "Longueur du passage" },
              ]}
              sortOptions={[
                { value: "number", label: "Numéro" },
                { value: "created", label: "Date de création" },
                { value: "text", label: "Texte A → Z" },
                { value: "length", label: "Longueur du passage" },
              ]}
              label="Trier"
            />
          )}
        </div>
      )}

      {questions.length === 0 ? (
        <p className="py-5 text-center text-[14px] leading-[1.5] text-muted">
          Aucune question pour l’instant.
          <br />
          Sélectionnez un passage, puis « Question », ou ajoutez-en une ci-dessus.
        </p>
      ) : filteredGroups.length === 0 ? (
        <p className="py-4 text-center text-[13.5px] text-muted">
          Aucune question dans ce filtre.
        </p>
      ) : (
        <div ref={listContainerRef} className="flex flex-col gap-3">
          {filteredGroups.map((group) => (
            <div key={group.key}>
              {group.label && (
                <h3 className="mb-1.5 flex items-center gap-2 text-[12.5px] font-semibold text-muted">
                  {group.label}
                  <span className="rounded-full bg-surface-2 px-1.5 py-0.5 text-[11px] font-semibold text-ink">
                    {group.items.length}
                  </span>
                </h3>
              )}
              <ul
                className={
                  display.view === "grid"
                    ? "grid grid-cols-1 gap-2 xl:grid-cols-2"
                    : "flex flex-col gap-2"
                }
              >
                {group.items.map((question, idx) => {
                  const editing = editingId === question.id;
                  const active = activeQuestionId === question.id;
                  const rowTabIndex =
                    focusedId === question.id || (!focusedId && idx === 0) ? 0 : -1;
                  const statusMeta = STATUS_DISPLAY[question.status];
                  const StatusIcon = statusMeta.icon;

                  return (
                    <li
                      key={question.id}
                      data-selected={active ? "true" : "false"}
                      className={cn(
                        "group/q relative flex flex-col gap-2 rounded-card border bg-bg p-3 transition-colors",
                        active ? "border-accent bg-accent-soft/25" : "border-line",
                      )}
                    >
                      {editing ? (
                        <div className="flex flex-col gap-2">
                          <div className="flex items-center gap-2">
                            <span className="flex h-6 min-w-7 shrink-0 items-center justify-center rounded-full bg-accent px-1.5 text-[12px] font-semibold text-on-accent">
                              Q{question.number}
                            </span>
                            <input
                              value={editingText}
                              onChange={(event) => setEditingText(event.target.value)}
                              onKeyDown={(event) => {
                                if (event.key === "Enter") {
                                  event.preventDefault();
                                  commitEdit();
                                } else if (event.key === "Escape") {
                                  event.preventDefault();
                                  setEditingId(null);
                                }
                              }}
                              autoFocus
                              aria-label={`Modifier Q${question.number}`}
                              className="h-8 min-w-0 flex-1 rounded-field border border-line bg-surface px-2 text-[14px] outline-none focus:border-accent"
                            />
                          </div>
                          <div className="flex justify-end gap-1">
                            <button
                              type="button"
                              aria-label="Annuler la modification"
                              onClick={() => setEditingId(null)}
                              className="icon-btn h-8 w-8 text-muted"
                            >
                              <X size={15} aria-hidden />
                            </button>
                            <button
                              type="button"
                              aria-label="Enregistrer la question"
                              disabled={!editingText.trim()}
                              onClick={commitEdit}
                              className="icon-btn h-8 w-8 text-accent-ink disabled:opacity-40"
                            >
                              <Check size={15} weight="bold" aria-hidden />
                            </button>
                          </div>
                        </div>
                      ) : (
                        <>
                          <div className="flex items-start justify-between gap-2">
                            <div
                              role="button"
                              data-q-row={question.id}
                              tabIndex={rowTabIndex}
                              onFocus={() => setFocusedId(question.id)}
                              onKeyDown={(e) => handleRowKeyDown(e, question)}
                              onClick={() => {
                                onSelectQuestion?.(question);
                                onJump(question.blockId, question);
                              }}
                              className="min-w-0 flex-1 cursor-pointer rounded-md text-left outline-none focus-visible:ring-2 focus-visible:ring-accent"
                            >
                              <div className="mb-1 flex flex-wrap items-center gap-1.5">
                                <span className="inline-flex h-6 min-w-7 items-center justify-center rounded-full bg-accent px-1.5 text-[12px] font-semibold text-on-accent">
                                  Q{question.number}
                                </span>
                                <span className="inline-flex items-center gap-1 rounded-full border border-line bg-surface px-2 py-0.5 text-[11.5px] font-medium text-muted">
                                  <StatusIcon size={12} aria-hidden />
                                  {statusMeta.label}
                                </span>
                              </div>
                              <p className="text-[14.5px] font-medium leading-[1.5] text-ink">
                                {question.text}
                              </p>
                            </div>

                            <div className="flex shrink-0 items-center gap-0.5 opacity-90 transition-opacity md:opacity-0 md:group-hover/q:opacity-100 md:group-focus-within/q:opacity-100">
                              <button
                                type="button"
                                aria-label={`Modifier Q${question.number}`}
                                title="Modifier (F2)"
                                onClick={() => startEdit(question)}
                                className="icon-btn h-8 w-8 text-muted hover:text-ink"
                              >
                                <PencilSimple size={15} aria-hidden />
                              </button>
                              <button
                                type="button"
                                aria-label={`Supprimer Q${question.number}`}
                                title="Supprimer (Suppr)"
                                onClick={() => onDelete(question)}
                                className="icon-btn h-8 w-8 text-muted hover:text-danger"
                              >
                                <Trash size={15} aria-hidden />
                              </button>
                            </div>
                          </div>

                          {question.passage && (
                            <div className="flex items-end justify-between gap-2 border-l-2 border-accent/50 pl-2.5">
                              <p className="line-clamp-2 flex-1 text-[12.5px] leading-[1.45] text-muted">
                                {question.passage}
                              </p>
                              {question.blockId && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    onSelectQuestion?.(question);
                                    onJump(question.blockId, question);
                                  }}
                                  className="inline-flex shrink-0 items-center gap-0.5 rounded-md px-1.5 py-0.5 text-[11.5px] font-medium text-accent-ink hover:bg-accent-soft"
                                >
                                  <span>Aller au passage</span>
                                  <ArrowUpRight size={12} aria-hidden />
                                </button>
                              )}
                            </div>
                          )}
                        </>
                      )}
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
