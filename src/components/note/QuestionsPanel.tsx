import {
  useMemo,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
} from "react";
import {
  ArrowUpRight,
  Brain,
  Layers,
  Check,
  CircleCheck,
  CircleDashed,
  Clock,
  Eye,
  Pencil,
  Plus,
  Trash2,
  X,
} from "lucide-react";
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
  hasCard?: boolean;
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
  answered: { label: "Répondue", icon: CircleCheck },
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
  onCreateCard,
  onEmptyAction,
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
  onCreateCard?: (question: QuestionEntry) => void;
  onEmptyAction?: () => void;
  showMenu?: boolean;
}) {
  const [needle,search]=useState('');
  const [filter, setFilter] = useState<QuestionFilter>("all");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingText, setEditingText] = useState("");
  const [newText, setNewText] = useState("");
  const [newError, setNewError] = useState<string | null>(null);
  const [testingId, setTestingId] = useState<string | null>(null);
  const [attempts, setAttempts] = useState<Record<string, string>>({});
  const [revealedIds, setRevealedIds] = useState<Record<string, boolean>>({});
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
      if(!q.text.toLocaleLowerCase().includes(needle.trim().toLocaleLowerCase()))return false;
      if (filter === "all") return true;
      if (filter === "todo") return q.status !== "answered";
      return q.status === "answered";
    };
    return groups
      .map((g) => ({ ...g, items: g.items.filter(keep) }))
      .filter((g) => g.items.length > 0);
  }, [groups, filter,needle]);

  const flatFiltered = useMemo(
    () => filteredGroups.flatMap((g) => g.items),
    [filteredGroups],
  );

  const restoreFocusToRow = (questionId: string) => {
    window.requestAnimationFrame(() => {
      listContainerRef.current
        ?.querySelector<HTMLElement>(`[data-q-row="${CSS.escape(questionId)}"]`)
        ?.focus();
    });
  };

  const startEdit = (question: QuestionEntry) => {
    setEditingId(question.id);
    setEditingText(question.text);
  };

  const cancelEdit = () => {
    const id = editingId;
    setEditingId(null);
    setEditingText("");
    if (id) restoreFocusToRow(id);
  };

  const commitEdit = () => {
    if (!editingId) return;
    const id = editingId;
    const trimmed = editingText.trim();
    if (trimmed) onUpdate(id, trimmed);
    setEditingId(null);
    setEditingText("");
    restoreFocusToRow(id);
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
    <div className="flex min-h-0 flex-1 flex-col">
      {/* Filtres par état (onglets soulignés v10) + tri */}
      {questions.length > 0 && (
        <div className="mx-4 flex flex-wrap items-center justify-between gap-2 border-b border-line">
          <div
            role="group"
            aria-label="Filtrer les questions par état"
            className="flex flex-wrap items-center gap-0.5"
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
                data-active={filter === opt.id ? "true" : "false"}
                onClick={() => setFilter(opt.id)}
                className={cn(
                  "notion-view-tab min-h-[38px] px-2 text-[12.5px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent",
                  filter === opt.id
                    ? "border-b-ink font-semibold text-ink"
                    : "text-muted hover:text-ink",
                )}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <input type="search" className="q-search" aria-label="Rechercher une question" placeholder="Rechercher…" value={needle} onChange={e=>search(e.target.value)}/>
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

      {/* Liste défilante des questions (v10 #qs ol) */}
      <div ref={listContainerRef} className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
        {questions.length === 0 ? (
          <div className="flex flex-col items-center gap-3 px-4 py-8 text-center">
            <p className="text-[13.5px] leading-[1.55] text-muted">
              Aucune question pour l’instant.
              <br />
              Sélectionnez un passage, puis créez une question pour ancrer vos révisions.
            </p>
            {onEmptyAction && (
              <button
                type="button"
                onClick={onEmptyAction}
                className="min-h-[40px] rounded-rect border border-line bg-bg px-3 text-[13px] font-medium text-ink hover:bg-surface-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
              >
                Créer une question à partir du passage sélectionné
              </button>
            )}
          </div>
        ) : filteredGroups.length === 0 ? (
          <p className="px-4 py-6 text-center text-[13.5px] text-muted">
            Aucune question dans ce filtre.
          </p>
        ) : (
          <div className="flex flex-col">
            {filteredGroups.map((group) => (
              <div key={group.key}>
                {group.label && (
                  <h3 className="flex items-center gap-2 border-b border-line bg-surface/60 px-4 py-1.5 text-[12px] font-semibold text-muted">
                    {group.label}
                    <span className="rounded-full bg-surface-2 px-1.5 py-0.5 text-[11px] font-semibold text-ink">
                      {group.items.length}
                    </span>
                  </h3>
                )}
                <ul
                  className={
                    display.view === "grid"
                      ? "grid grid-cols-1 gap-2 p-3"
                      : "flex flex-col"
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
                          "group/q relative flex flex-col gap-1.5 transition-colors",
                          display.view === "grid"
                            ? "rounded-card border bg-bg p-3"
                            : "border-b border-line px-4 py-3",
                          active
                            ? "bg-surface"
                            : "hover:bg-surface/55",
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
                                  event.stopPropagation();
                                  cancelEdit();
                                }
                              }}
                              autoFocus
                              aria-label={`Modifier la question ${question.number}`}
                              className="h-11 min-w-0 flex-1 rounded-field border border-line bg-surface px-2.5 text-[14px] outline-none focus:border-accent"
                            />
                          </div>
                          <div className="flex justify-end gap-1">
                            <button
                              type="button"
                              aria-label="Annuler la modification"
                              onClick={cancelEdit}
                              className="icon-btn min-h-[44px] min-w-[44px] text-muted"
                            >
                              <X size={15} aria-hidden />
                            </button>
                            <button
                              type="button"
                              aria-label="Enregistrer la question"
                              disabled={!editingText.trim()}
                              onClick={commitEdit}
                              className="icon-btn min-h-[44px] min-w-[44px] text-accent-ink disabled:opacity-40"
                            >
                              <Check size={15} aria-hidden />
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
                              <p
                                className="font-medium leading-[1.55] text-ink"
                                style={{
                                  fontFamily: "var(--font-note)",
                                  fontSize: "var(--note-size, 15px)",
                                }}
                              >
                                {question.text}
                              </p>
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
                                  className="inline-flex min-h-[44px] shrink-0 items-center gap-0.5 rounded-md px-2 text-[12px] font-medium text-accent-ink hover:bg-accent-soft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                                >
                                  <span>Aller au passage</span>
                                  <ArrowUpRight size={12} aria-hidden />
                                </button>
                              )}
                            </div>
                          )}

                          {testingId === question.id && (
                            <div className="mt-1 flex flex-col gap-2 rounded-rect border border-line bg-surface p-2.5">
                              <label
                                htmlFor={`memory-answer-${question.id}`}
                                className="text-[12px] font-medium text-muted"
                              >
                                Votre réponse de mémoire
                              </label>
                              <textarea
                                id={`memory-answer-${question.id}`}
                                rows={2}
                                value={attempts[question.id] ?? ""}
                                onChange={(e) =>
                                  setAttempts((prev) => ({
                                    ...prev,
                                    [question.id]: e.target.value,
                                  }))
                                }
                                placeholder="Écrivez ce dont vous vous souvenez avant de comparer…"
                                className="field min-h-[58px] w-full resize-y py-1.5 text-[12.5px]"
                              />
                              <div className="flex items-center justify-between gap-2">
                                <button
                                  type="button"
                                  onClick={() =>
                                    setRevealedIds((prev) => ({
                                      ...prev,
                                      [question.id]: !prev[question.id],
                                    }))
                                  }
                                  className="inline-flex min-h-[34px] items-center gap-1 rounded-rect bg-accent px-2.5 text-[12px] font-semibold text-on-accent"
                                >
                                  <Eye size={13} aria-hidden />
                                  {revealedIds[question.id] ? "Masquer la comparaison" : "Comparer"}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setTestingId(null)}
                                  className="text-[12px] text-muted hover:text-ink"
                                >
                                  Fermer
                                </button>
                              </div>
                              {revealedIds[question.id] && (
                                <div className="rounded-rect border border-accent/30 bg-accent-soft/30 p-2 text-[12.5px] leading-[1.45]">
                                  <div className="font-semibold text-accent-ink">Passage de référence</div>
                                  <p className="mt-0.5 text-ink">
                                    {question.passage || "Aucun passage lié."}
                                  </p>
                                </div>
                              )}
                            </div>
                          )}

                          <div className="flex flex-wrap items-center gap-1 pt-0.5 opacity-95 transition-opacity md:opacity-85 md:group-hover/q:opacity-100 md:group-focus-within/q:opacity-100">
                            <button
                              type="button"
                              aria-label={`Tester de mémoire la question ${question.number}`}
                              aria-pressed={testingId === question.id}
                              onClick={() =>
                                setTestingId((cur) =>
                                  cur === question.id ? null : question.id,
                                )
                              }
                              className={cn(
                                "inline-flex min-h-[44px] items-center gap-1 rounded-rect px-2 text-[12px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent",
                                testingId === question.id
                                  ? "bg-accent-soft text-accent-ink font-medium"
                                  : "text-muted hover:bg-surface-2 hover:text-ink",
                              )}
                            >
                              <Brain size={15} aria-hidden />
                              <span>Répondre</span>
                            </button>
                            <button
                              type="button"
                              aria-label={`Modifier la question ${question.number}`}
                              title="Modifier (F2)"
                              onClick={() => startEdit(question)}
                              className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center gap-1 rounded-rect px-2 text-[12px] text-muted hover:bg-surface-2 hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                            >
                              <Pencil size={15} aria-hidden />
                              <span className="hidden xl:inline">Modifier</span>
                            </button>
                            <button
                              type="button"
                              aria-label={`Supprimer la question ${question.number}`}
                              title="Supprimer (Suppr)"
                              onClick={() => onDelete(question)}
                              className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center gap-1 rounded-rect px-2 text-[12px] text-muted hover:bg-surface-2 hover:text-danger focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                            >
                              <Trash2 size={15} aria-hidden />
                              <span className="hidden xl:inline">Supprimer</span>
                            </button>
                            {onCreateCard && !question.hasCard && (
                              <button
                                type="button"
                                aria-label={`Créer une carte pour la question ${question.number}`}
                                onClick={() => onCreateCard(question)}
                                className="inline-flex min-h-[44px] items-center gap-1 rounded-rect px-2.5 text-[12px] font-medium text-accent-ink hover:bg-accent-soft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                              >
                                <Layers size={15} aria-hidden />
                                <span>Créer une carte</span>
                              </button>
                            )}
                          </div>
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

      {/* Compositeur bas de colonne (v10 #qs .comp) */}
      {onAdd && (
        <div className="m-3 rounded-[8px] border border-line-strong bg-bg px-2.5 py-2">
          <label
            htmlFor="new-question-input"
            className="mb-1 block text-[11.5px] font-semibold text-muted"
          >
            Ajouter une question
          </label>
          <div className="flex items-center gap-1.5">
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
              placeholder="Que voulez-vous retenir ?"
              className="min-h-[34px] min-w-0 flex-1 border-0 bg-transparent text-[13.5px] text-ink outline-none placeholder:text-muted"
            />
            <button
              type="button"
              onClick={handleAddSubmit}
              aria-label="Ajouter la question"
              className="notion-btn-primary h-[30px] min-h-0 shrink-0 px-2.5 text-[12.5px]"
            >
              <Plus size={13} aria-hidden />
              <span>Ajouter</span>
            </button>
          </div>
          {newError && (
            <p id="new-question-error" role="alert" className="mt-1 text-[12px] text-danger">
              {newError}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
