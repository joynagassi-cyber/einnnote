import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import {
  BookOpen,
  CaretRight,
  ChatsCircle,
  DownloadSimple,
  Eye,
  EyeSlash,
  IdentificationCard,
  PencilSimple,
} from "@phosphor-icons/react";
import { AppBar, EmptyState, Screen, Sheet } from "@/components/Layout";
import { TopBar } from "@/components/TopBar";
import { NoteEditor, type NoteEditorHandle } from "@/components/editor/NoteEditor";
import { Fiche } from "@/components/note/Fiche";
import { MindCanvas } from "@/components/canvas/MindCanvas";
import { FicheWindow } from "@/components/note/FicheWindow";
import { NoteHeader } from "@/components/note/NoteHeader";
import {
  QuestionsPanel,
  type QuestionEntry,
  type QuestionStatus,
} from "@/components/note/QuestionsPanel";
import { NoteTemplateGallery } from "@/components/TemplateGallery";
import { groupItems, sortItems, type DisplayFields } from "@/lib/display";
import { useSurfacePrefs } from "@/stores/useDisplayStore";
import { useIsDesktop, useIsWide } from "@/lib/useMediaQuery";
import { useContentStore } from "@/stores/useContentStore";
import { useAppStore } from "@/stores/useAppStore";
import { useToast } from "@/stores/useToast";
import { cn } from "@/lib/utils";
import { METHODS } from "@/lib/methods";
import { blocksToMarkdown } from "@/lib/editor/blocks";
import { backlinksTo, outgoingFrom } from "@/lib/links/notes";
import { buildTagIndex } from "@/lib/editor/tags";
import { noteTemplatesFor, type NoteTemplate } from "@/lib/templates/notes";
import { blocksFromTemplate } from "@/lib/templates/apply";
import type { Block } from "@/types";

const QUESTIONS_WIDTH_KEY = "engram.questions.width";

function readQuestionsWidth(): number {
  try {
    const raw = Number(localStorage.getItem(QUESTIONS_WIDTH_KEY));
    return Number.isFinite(raw) && raw >= 260 && raw <= 460 ? raw : 340;
  } catch {
    return 340;
  }
}

export default function Editor() {
  const { id = "" } = useParams();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const note = useContentStore((s) => s.notes.find((n) => n.id === id));
  const allQuestions = useContentStore((s) => s.questions);
  const allLinks = useContentStore((s) => s.links);
  const allCards = useContentStore((s) => s.cards);
  const updateNote = useContentStore((s) => s.updateNote);
  const allVaults = useContentStore((s) => s.vaults);
  const projects = useContentStore((s) => s.projects);
  const allNotes = useContentStore((s) => s.notes);
  const createNote = useContentStore((s) => s.createNote);
  const allTags = useContentStore((s) => s.tags);
  const allMaps = useContentStore((s) => s.mindmaps);
  const boardMap = useMemo(
    () =>
      allMaps.find((m) => m.id === note?.mindmapId || m.noteId === note?.id),
    [allMaps, note?.id, note?.mindmapId],
  );

  const plainText = (blocks: Block[]) =>
    blocks.map((block) => block.html.replace(/<[^>]+>/g, " ")).join("\n");

  const tagIndex = useMemo(() => buildTagIndex(allNotes, allTags ?? []), [allNotes, allTags]);
  const liveNotes = useMemo(
    () =>
      allNotes
        .filter((candidate) => candidate.id !== id && !candidate.deletedAt)
        .map((candidate) => ({ id: candidate.id, title: candidate.title })),
    [allNotes, id],
  );

  const replaceBlocks = useContentStore((s) => s.replaceBlocks);
  const addQuestion = useContentStore((s) => s.addQuestion);
  const updateQuestion = useContentStore((s) => s.updateQuestion);
  const deleteQuestion = useContentStore((s) => s.deleteQuestion);
  const restoreQuestionSnapshot = useContentStore((s) => s.restoreQuestionSnapshot);
  const trashNote = useContentStore((s) => s.trashNote);

  const notePaper = useAppStore((s) => s.settings.notePaper);
  const desktop = useIsDesktop();
  const wide = useIsWide();
  const toast = useToast((s) => s.show);

  const projectVaults = useMemo(
    () => allVaults.filter((vault) => vault.projectId === note?.projectId),
    [allVaults, note?.projectId],
  );
  const activeProject = useMemo(
    () => projects.find((p) => p.id === note?.projectId) ?? projects[0],
    [projects, note?.projectId],
  );

  const [sheet, setSheet] = useState<"none" | "ask" | "menu" | "templates">("none");
  const [questionsOpen, setQuestionsOpen] = useState(desktop && wide);
  const [questionsWidth, setQuestionsWidth] = useState<number>(readQuestionsWidth);
  const [activeQuestionId, setActiveQuestionId] = useState<string | null>(null);
  const [activeBlockId, setActiveBlockId] = useState<string | null>(null);
  const [liveStatus, setLiveStatus] = useState("");
  const [testMode, setTestMode] = useState(false);
  const [testRevealed, setTestRevealed] = useState(false);

  const [boardMode, setBoardMode] = useState<"text" | "board" | "split">(
    desktop && wide ? "split" : "text",
  );
  const [panelDrag, setPanelDrag] = useState(0);
  const swipeFrom = useRef<number | null>(null);
  const [draft, setDraft] = useState("");
  const [editorEpoch, setEditorEpoch] = useState(0);
  const [reading, setReading] = useState(false);
  const editorRef = useRef<NoteEditorHandle>(null);
  const titleRef = useRef<HTMLInputElement>(null);
  const questionsTriggerRef = useRef<HTMLButtonElement>(null);
  const [pending, setPending] = useState<{ blockId: string; text: string } | null>(
    null,
  );

  const updateQuestionsWidth = useCallback((nextWidth: number) => {
    const clamped = Math.max(260, Math.min(460, nextWidth));
    setQuestionsWidth(clamped);
    try {
      localStorage.setItem(QUESTIONS_WIDTH_KEY, String(clamped));
    } catch {
      /* ignore */
    }
  }, []);

  const questions = useMemo<QuestionEntry[]>(
    () =>
      allQuestions
        .filter((q) => q.noteId === id)
        .map((q) => {
          const link = allLinks.find((l) => l.questionId === q.id);
          const card = allCards.find((c) => c.questionId === q.id);
          const status: QuestionStatus =
            !card || card.reps === 0
              ? "todo"
              : card.reps >= 2 && card.lapses === 0
                ? "answered"
                : "learning";
          return {
            id: q.id,
            number: 1,
            text: q.text,
            passage: link?.passage ?? "",
            blockId: link?.blockId ?? "",
            status,
            createdAt: q.createdAt,
          };
        })
        .sort(
          (a, b) =>
            new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime(),
        )
        .map((q, index) => ({ ...q, number: index + 1 })),
    [allQuestions, allLinks, allCards, id],
  );

  const nextReviewAt = useMemo(() => {
    const noteCards = allCards.filter((c) => c.noteId === id);
    if (noteCards.length === 0) return undefined;
    return noteCards.reduce(
      (earliest, card) => (card.due < earliest ? card.due : earliest),
      noteCards[0].due,
    );
  }, [allCards, id]);

  const { prefs: display } = useSurfacePrefs("questions");
  const questionFields: DisplayFields<QuestionEntry> = useMemo(
    () => ({
      number: { label: "Numéro", value: (question) => question.number, type: "number" },
      text: { label: "Texte", value: (question) => question.text },
      created: {
        label: "Créée",
        value: (question) => question.createdAt,
        type: "date",
      },
      anchor: {
        label: "Ancrage",
        value: (question) => (question.blockId ? "Ancrée" : "Orpheline"),
      },
      length: {
        label: "Longueur du passage",
        value: (question) => question.passage.length,
        type: "number",
      },
    }),
    [],
  );

  const questionGroups = useMemo(() => {
    const ordered = sortItems(questions, questionFields, [
      display.sortBy,
      display.thenBy,
    ]);
    return groupItems(ordered, questionFields, display.groupBy);
  }, [questions, questionFields, display.sortBy, display.thenBy, display.groupBy]);

  const markers = useMemo(() => {
    const map = new Map<string, number[]>();
    questions.forEach((q) => {
      if (!q.blockId) return;
      map.set(q.blockId, [...(map.get(q.blockId) ?? []), q.number]);
    });
    return map;
  }, [questions]);

  const flashBlock = useCallback((blockId: string, question?: QuestionEntry) => {
    if (!blockId) return;
    setActiveBlockId(blockId);
    const prev = document.querySelectorAll(".einnote-block-active");
    prev.forEach((node) => node.classList.remove("einnote-block-active"));
    const el = document.querySelector<HTMLElement>(`[data-block-id="${blockId}"]`);
    if (!el) return;
    el.scrollIntoView({ behavior: "smooth", block: "center" });
    el.classList.add("animate-mark-flash", "einnote-block-active");
    if (question) {
      setLiveStatus(`Question Q${question.number} sélectionnée — passage mis en évidence.`);
    }
    window.setTimeout(() => el.classList.remove("animate-mark-flash"), 2600);
  }, []);

  const targetQuestion = searchParams.get("q");
  useEffect(() => {
    if (!targetQuestion) return;
    const link = allLinks.find((l) => l.questionId === targetQuestion);
    if (!link) return;
    setQuestionsOpen(true);
    setActiveQuestionId(targetQuestion);
    const timer = window.setTimeout(() => flashBlock(link.blockId), 340);
    return () => window.clearTimeout(timer);
  }, [targetQuestion, allLinks, flashBlock]);

  const jumpTo = useCallback(
    (blockId: string, question?: QuestionEntry) => {
      setSheet("none");
      if (question) setActiveQuestionId(question.id);
      if (note?.method === "whiteboard" && boardMode === "board") {
        setBoardMode(desktop && wide ? "split" : "text");
        window.setTimeout(() => flashBlock(blockId, question), 80);
        return;
      }
      flashBlock(blockId, question);
    },
    [note?.method, boardMode, desktop, wide, flashBlock],
  );

  const createCard = () => {
    if (!note || !pending || !draft.trim()) return;
    addQuestion({
      noteId: note.id,
      text: draft.trim(),
      blockId: pending.blockId,
      passage: pending.text,
    });
    setSheet("none");
    setDraft("");
    setPending(null);
    toast("1 carte créée", "accent");
  };

  const handleDeleteQuestionWithUndo = (entry: QuestionEntry) => {
    const qObj = allQuestions.find((q) => q.id === entry.id);
    if (!qObj) return;
    const linkObj = allLinks.find((l) => l.questionId === entry.id);
    const cardObj = linkObj ? allCards.find((c) => c.id === linkObj.cardId) : undefined;
    deleteQuestion(entry.id);
    setLiveStatus(`Question Q${entry.number} supprimée.`);
    toast(`Question Q${entry.number} supprimée`, "neutral", {
      durationMs: 8000,
      action: {
        label: "Annuler",
        onClick: () => {
          restoreQuestionSnapshot({ question: qObj, link: linkObj, card: cardObj });
          setLiveStatus(`Question Q${entry.number} restaurée.`);
        },
      },
    });
  };

  const exportMarkdown = () => {
    if (!note) return;
    const body = blocksToMarkdown(note.blocks);
    const qs = questions
      .map((q) => `Q${q.number}. ${q.text}\n> ${q.passage}`)
      .join("\n\n");
    const markdown = `# ${note.title}\n\n${body}\n\n## Questions\n\n${qs || "Aucune question."}\n`;
    const blob = new Blob([markdown], { type: "text/markdown" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `${note.title.replace(/[^\p{L}\p{N} -]/gu, "").trim() || "note"}.md`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
    setSheet("none");
    toast("Note exportée en Markdown", "accent");
  };

  const copyAll = async () => {
    if (!note) return;
    await navigator.clipboard.writeText(blocksToMarkdown(note.blocks));
    setSheet("none");
    toast("Texte copié", "accent");
  };

  const copyLink = async () => {
    if (!note) return;
    const url = `${window.location.origin}/note/${note.id}`;
    try {
      await navigator.clipboard.writeText(url);
      toast("Lien de la note copié", "accent");
    } catch {
      toast("Le navigateur a refusé l’accès au presse-papiers");
    }
    setSheet("none");
  };

  const moveToProject = (projectId: string) => {
    if (!note) return;
    const keepVault = allVaults.some(
      (vault) => vault.id === note.vaultId && vault.projectId === projectId,
    );
    updateNote(note.id, {
      projectId,
      vaultId: keepVault ? note.vaultId : undefined,
    });
    setSheet("none");
    toast("Note déplacée", "accent");
  };

  const noteRefs = useMemo(
    () =>
      allNotes
        .filter((candidate) => !candidate.deletedAt)
        .map((candidate) => ({ id: candidate.id, title: candidate.title })),
    [allNotes],
  );
  const backlinks = useMemo(() => {
    if (!note) return [];
    const sources = allNotes
      .filter((candidate) => !candidate.deletedAt && candidate.id !== note.id)
      .map((candidate) => ({
        note: { id: candidate.id, title: candidate.title },
        text: plainText(candidate.blocks),
      }));
    return backlinksTo({ id: note.id, title: note.title }, sources);
  }, [allNotes, note]);
  const outgoing = useMemo(
    () => (note ? outgoingFrom(plainText(note.blocks), noteRefs) : []),
    [note, noteRefs],
  );

  const insertTemplate = (template: NoteTemplate) => {
    if (!note) return;
    const normalize = (html: string) => html.replace(/<[^>]+>/g, "").trim();
    const existing = new Set(note.blocks.map((block) => normalize(block.html)));
    const fresh = blocksFromTemplate(template.blocks).filter(
      (block) => !existing.has(normalize(block.html)),
    );
    if (fresh.length === 0) {
      setSheet("none");
      toast("Ce modèle est déjà en place");
      return;
    }
    replaceBlocks(note.id, [...note.blocks, ...fresh]);
    setEditorEpoch((value) => value + 1);
    setSheet("none");
    toast(`Sections « ${template.name} » ajoutées`, "accent");
  };

  /* Ctrl/⌘ . — la fiche */
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "." || !(event.metaKey || event.ctrlKey)) return;
      event.preventDefault();
      setSheet((current) => (current === "menu" ? "none" : "menu"));
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);

  /* Échap replie le panneau des questions et restitue le focus au bouton */
  useEffect(() => {
    if (!questionsOpen) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      if (document.querySelector('[role="menu"],[role="dialog"]')) return;
      setQuestionsOpen(false);
      window.requestAnimationFrame(() => questionsTriggerRef.current?.focus());
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [questionsOpen]);

  /* Échap quitte la lecture */
  useEffect(() => {
    if (!reading) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setReading(false);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [reading]);

  if (!note) {
    return (
      <Screen className="screen-note">
        <AppBar back onBack={() => navigate("/")} title="" />
        <EmptyState
          title="Note introuvable"
          description="Cette note n’existe pas ou a été déplacée dans la corbeille."
          action={
            <button type="button" className="btn-primary" onClick={() => navigate("/")}>
              Retour à la bibliothèque
            </button>
          }
        />
      </Screen>
    );
  }

  const fiche = (
    <Fiche
      title={note.title}
      vaults={projectVaults.map((vault) => ({ id: vault.id, name: vault.name }))}
      vaultId={note.vaultId}
      projects={projects.map((project) => ({ id: project.id, name: project.name }))}
      projectId={note.projectId ?? projects[0]?.id ?? ""}
      onVault={(vaultId) => {
        updateNote(note.id, { vaultId });
        const target = projectVaults.find((vault) => vault.id === vaultId);
        toast(
          target ? `Note rangée dans « ${target.name} »` : "Note retirée du vault",
          target ? "accent" : undefined,
        );
      }}
      onProject={moveToProject}
      onRename={() => {
        setSheet("none");
        titleRef.current?.focus();
        titleRef.current?.select();
      }}
      onReading={() => {
        setSheet("none");
        setReading(true);
      }}
      onFind={(mode) => {
        setSheet("none");
        setReading(false);
        if (note.method === "whiteboard" && boardMode === "board") {
          setBoardMode(desktop && wide ? "split" : "text");
        }
        window.requestAnimationFrame(() => editorRef.current?.find(mode));
      }}
      onExport={exportMarkdown}
      onCopyText={copyAll}
      onCopyLink={copyLink}
      onTemplate={
        note.method === "outline" || note.method === "cornell"
          ? () => setSheet("templates")
          : undefined
      }
      backlinks={backlinks.map((link) => ({
        id: link.from.id,
        title: link.from.title,
        excerpt: link.excerpt,
      }))}
      outgoing={outgoing.map((link) => ({ title: link.title, id: link.note?.id }))}
      onOpenLink={(noteId) => {
        setSheet("none");
        navigate(`/note/${noteId}`);
      }}
      onLinkNote={desktop ? () => editorRef.current?.link() : undefined}
      onTrash={() => {
        trashNote(note.id);
        setSheet("none");
        toast("Note déplacée dans la corbeille");
        navigate("/");
      }}
    />
  );

  const isBoard = note.method === "whiteboard";
  const showText = !isBoard || boardMode !== "board";
  const showBoard = isBoard && boardMode !== "text" && Boolean(boardMap);
  const showQuestions = !(showBoard && boardMode === "split");
  const supportsTestMode = note.method === "outline" || note.method === "cornell";
  const summaryWords = (note.summary ?? "").trim()
    ? (note.summary ?? "").trim().split(/\s+/).length
    : 0;

  const boardToggle = isBoard ? (
    <span
      role="group"
      aria-label="Vue du tableau blanc"
      className="flex shrink-0 items-center gap-0.5 rounded-full border border-line p-0.5"
    >
      {(
        [
          { value: "text", label: "Texte" },
          { value: "board", label: "Planche" },
          ...(desktop && wide ? [{ value: "split", label: "Les deux" }] : []),
        ] as { value: "text" | "board" | "split"; label: string }[]
      ).map((option) => (
        <button
          key={option.value}
          type="button"
          onClick={() => setBoardMode(option.value)}
          aria-pressed={boardMode === option.value}
          className={cn(
            "h-7 rounded-full px-2.5 text-[12px] font-semibold",
            boardMode === option.value ? "bg-accent-soft text-accent-ink" : "text-muted",
          )}
        >
          {option.label}
        </button>
      ))}
    </span>
  ) : null;

  const modeSwitch = (
    <button
      type="button"
      onClick={() => setReading((value) => !value)}
      aria-label={reading ? "Revenir à l’écriture" : "Passer en lecture"}
      aria-pressed={reading}
      title={reading ? "Revenir à l’écriture" : "Présenter sans distraction"}
      className="notion-btn"
    >
      {reading ? (
        <PencilSimple size={14} weight="duotone" aria-hidden />
      ) : (
        <BookOpen size={14} weight="duotone" aria-hidden />
      )}
      {desktop && (reading ? "Écrire" : "Présenter")}
    </button>
  );

  const noteVault = allVaults.find((v) => v.id === note.vaultId);

  return (
    <div
      className="paper screen screen-editor"
      data-sheet={notePaper}
      data-reading={reading ? "true" : undefined}
    >
      <TopBar
        backTo="/"
        trail={[
          { label: "Espaces", to: "/spaces" },
          ...(activeProject
            ? [{ label: activeProject.name, to: `/spaces/${activeProject.id}` }]
            : []),
          ...(noteVault
            ? [{ label: noteVault.name, to: `/vault/${noteVault.id}` }]
            : []),
          { label: note.title || "Note sans titre" },
        ]}
        right={
          <div className="flex shrink-0 items-center gap-1.5">
            {boardToggle}
            {supportsTestMode && !reading && (
              <button
                type="button"
                aria-pressed={testMode}
                onClick={() => {
                  setTestMode((v) => {
                    const next = !v;
                    setTestRevealed(false);
                    setLiveStatus(
                      next
                        ? "Mode test activé : les détails de niveau 3 sont masqués."
                        : "Mode test désactivé.",
                    );
                    return next;
                  });
                }}
                className={cn(
                  "notion-btn",
                  testMode && "border-accent bg-accent-soft text-accent-ink",
                )}
              >
                {testMode ? <EyeSlash size={14} aria-hidden /> : <Eye size={14} aria-hidden />}
                <span className="hidden md:inline">Mode test</span>
              </button>
            )}
            {modeSwitch}
            {desktop && (
              <button
                type="button"
                onClick={exportMarkdown}
                aria-label="Exporter la note en Markdown"
                className="notion-btn"
              >
                <DownloadSimple size={14} aria-hidden />
                Exporter
              </button>
            )}
            <button
              type="button"
              onClick={() => setSheet("menu")}
              aria-label="Fiche de la note"
              className="notion-btn"
            >
              <IdentificationCard size={15} weight="duotone" aria-hidden />
              <span className="hidden sm:inline">Fiche</span>
              {desktop && <kbd className="kbd-shortcut" aria-hidden>Ctrl .</kbd>}
            </button>
          </div>
        }
      />

      <div className="relative flex min-h-0 flex-1 items-start">
        <main className={cn("min-w-0 flex-1", showBoard && boardMode === "split" && "flex items-stretch")}>
          <div className={cn("min-w-0", showBoard && boardMode === "split" && "flex-1")}>
            {showQuestions && !reading && (
              <a href="#questions-panel" className="skip-to-questions">
                Aller aux questions
              </a>
            )}

            <div className="note-head">
              <NoteHeader
                note={note}
                titleRef={titleRef}
                projects={projects}
                vaults={projectVaults}
                questionCount={questions.length}
                nextReviewAt={nextReviewAt}
                reading={reading}
                onTitleChange={(title) => updateNote(note.id, { title })}
                onIconChange={(icon) => updateNote(note.id, { icon })}
                onCoverChange={(cover) => updateNote(note.id, { cover })}
                onProjectChange={moveToProject}
                onVaultChange={(vaultId) => updateNote(note.id, { vaultId })}
                onStatusChange={(status) => updateNote(note.id, { status })}
                extraMeta={
                  showQuestions ? (
                    <button
                      ref={questionsTriggerRef}
                      type="button"
                      onClick={() => setQuestionsOpen((value) => !value)}
                      aria-expanded={questionsOpen}
                      aria-controls="questions-panel"
                      aria-label={
                        questionsOpen
                          ? "Replier le panneau des questions"
                          : `Ouvrir le panneau des questions (${questions.length})`
                      }
                      className={cn(
                        "-ml-1 inline-flex h-7 shrink-0 items-center gap-1.5 rounded-full px-2 text-[12.5px] font-medium",
                        questionsOpen
                          ? "bg-accent-soft text-accent-ink"
                          : "border border-line bg-surface text-ink hover:bg-surface-2",
                      )}
                    >
                      <ChatsCircle size={15} weight={questionsOpen ? "fill" : "regular"} aria-hidden />
                      <span>Questions ({questions.length})</span>
                    </button>
                  ) : null
                }
              />
            </div>

            {testMode && supportsTestMode && (
              <div
                role="region"
                aria-label="Contrôle du mode test"
                className="mx-auto mb-3 flex max-w-[min(1040px,100%)] items-center justify-between gap-3 rounded-card border border-line bg-surface px-4 py-2.5 text-[13.5px]"
              >
                <span>
                  {testRevealed
                    ? "Réponses visibles pour vérification."
                    : "Mode test actif — rappelez les détails avant d’afficher la réponse."}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setTestRevealed((v) => {
                      const next = !v;
                      setLiveStatus(next ? "Réponse affichée." : "Réponse masquée.");
                      return next;
                    });
                  }}
                  aria-pressed={testRevealed}
                  className="rounded-rect bg-accent px-3 py-1.5 text-[12.5px] font-semibold text-on-accent"
                >
                  {testRevealed ? "Masquer les réponses" : "Afficher la réponse"}
                </button>
              </div>
            )}

            {showText && (
              <NoteEditor
                key={`${note.id}:${editorEpoch}`}
                ref={editorRef}
                blocks={note.blocks}
                reading={reading}
                testMode={testMode}
                testRevealed={testRevealed}
                activeBlockId={activeBlockId}
                noteId={note.id}
                notes={liveNotes}
                tags={tagIndex}
                onOpenNote={(target) => navigate(`/note/${target.id}`)}
                onCreateNote={(title) => {
                  const created = createNote(note.method, {
                    title,
                    projectId: note.projectId,
                    ...(note.vaultId ? { vaultId: note.vaultId } : {}),
                  });
                  toast(`Note « ${title} » créée`, "accent");
                  return { id: created.id, title: created.title };
                }}
                onFiche={() => setSheet("menu")}
                onToggleReading={() => setReading((value) => !value)}
                onChange={(blocks: Block[]) => replaceBlocks(note.id, blocks)}
                onBlockFocus={(blockId) => {
                  setActiveBlockId(blockId);
                  const linked = questions.find((q) => q.blockId === blockId);
                  if (linked) setActiveQuestionId(linked.id);
                }}
                markers={markers}
                onBadgeClick={(blockId) => {
                  setQuestionsOpen(true);
                  const linked = questions.find((q) => q.blockId === blockId);
                  if (linked) setActiveQuestionId(linked.id);
                  window.setTimeout(() => jumpTo(blockId, linked), 150);
                }}
                onAsk={(payload) => {
                  setPending(payload);
                  setDraft("");
                  setSheet("ask");
                }}
              />
            )}

            {/* Section Synthèse Cornell en bas de page */}
            {note.method === "cornell" && (
              <section
                aria-label="Synthèse de la note"
                className="mx-auto mt-4 max-w-[min(1040px,100%)] px-3 pb-10"
              >
                <div className="rounded-card border border-line bg-surface p-4">
                  <div className="mb-2 flex items-center justify-between gap-2">
                    <label htmlFor="cornell-summary" className="text-[14px] font-semibold text-ink">
                      Synthèse
                    </label>
                    <span className="text-[12px] text-muted">
                      {summaryWords} {summaryWords > 1 ? "mots" : "mot"} · 2 phrases conseillées
                    </span>
                  </div>
                  <textarea
                    id="cornell-summary"
                    rows={3}
                    readOnly={reading}
                    value={note.summary ?? ""}
                    onChange={(e) => updateNote(note.id, { summary: e.target.value })}
                    placeholder="Résumez l’essentiel de cette page en deux phrases avec vos propres mots…"
                    className="field min-h-[84px] w-full resize-y py-2.5 text-[14.5px] leading-[1.55]"
                  />
                </div>
              </section>
            )}
          </div>

          {showBoard && (
            <div
              className={cn(
                "board-pane relative min-w-0",
                boardMode === "split" ? "w-[46%] min-w-[380px] shrink-0" : "flex-1",
              )}
            >
              <MindCanvas
                mapId={boardMap?.id ?? ""}
                onOpenFull={() => navigate(`/mindmap/${boardMap?.id ?? ""}`)}
              />
            </div>
          )}
        </main>

        {/* Panneau des questions inclusif : après le texte dans le DOM */}
        {showQuestions && (
          <aside
            id="questions-panel"
            className="editor-aside"
            role="complementary"
            aria-label="Questions de la note"
            data-open={questionsOpen ? "true" : "false"}
            aria-hidden={!questionsOpen}
            inert={!questionsOpen}
            style={{
              ["--panel-drag" as string]: `${panelDrag}px`,
              ["--questions-width" as string]: `${questionsWidth}px`,
            }}
            onPointerDown={(event) => {
              if (desktop) return;
              swipeFrom.current = event.clientX;
            }}
            onPointerMove={(event) => {
              if (desktop || swipeFrom.current === null) return;
              const dx = event.clientX - swipeFrom.current;
              if (dx > 0) setPanelDrag(dx);
            }}
            onPointerUp={() => {
              if (desktop) return;
              if (panelDrag > 64) setQuestionsOpen(false);
              setPanelDrag(0);
              swipeFrom.current = null;
            }}
            onPointerCancel={() => {
              setPanelDrag(0);
              swipeFrom.current = null;
            }}
          >
            {desktop && questionsOpen && (
              <div
                role="separator"
                tabIndex={0}
                aria-orientation="vertical"
                aria-label="Redimensionner le panneau des questions"
                aria-valuemin={260}
                aria-valuemax={460}
                aria-valuenow={questionsWidth}
                onKeyDown={(e) => {
                  if (e.key === "ArrowLeft") {
                    e.preventDefault();
                    updateQuestionsWidth(questionsWidth + 16);
                  } else if (e.key === "ArrowRight") {
                    e.preventDefault();
                    updateQuestionsWidth(questionsWidth - 16);
                  } else if (e.key === "Home") {
                    e.preventDefault();
                    updateQuestionsWidth(260);
                  } else if (e.key === "End") {
                    e.preventDefault();
                    updateQuestionsWidth(460);
                  }
                }}
                onPointerDown={(e) => {
                  e.preventDefault();
                  const startX = e.clientX;
                  const startW = questionsWidth;
                  const onMove = (ev: PointerEvent) => {
                    updateQuestionsWidth(startW + (startX - ev.clientX));
                  };
                  const onUp = () => {
                    window.removeEventListener("pointermove", onMove);
                    window.removeEventListener("pointerup", onUp);
                  };
                  window.addEventListener("pointermove", onMove);
                  window.addEventListener("pointerup", onUp);
                }}
                className="absolute inset-y-0 left-0 w-1.5 cursor-col-resize hover:bg-accent/40 focus-visible:bg-accent focus-visible:outline-none"
              />
            )}

            <div className="mb-3 flex items-center justify-between gap-2">
              <h2 className="text-[14px] font-semibold text-ink">
                Questions ({questions.length})
              </h2>
              <button
                type="button"
                onClick={() => {
                  setQuestionsOpen(false);
                  window.requestAnimationFrame(() => questionsTriggerRef.current?.focus());
                }}
                aria-label="Replier le panneau des questions"
                title="Replier (Échap)"
                className="icon-btn h-9 w-9"
              >
                <CaretRight size={17} weight="bold" aria-hidden />
              </button>
            </div>

            <QuestionsPanel
              questions={questions}
              groups={questionGroups}
              display={display}
              activeQuestionId={activeQuestionId}
              onSelectQuestion={(q) => setActiveQuestionId(q.id)}
              onJump={(blockId, q) => {
                jumpTo(blockId, q);
                if (!desktop) setQuestionsOpen(false);
              }}
              onAdd={(text) => {
                const targetBlock = activeBlockId ?? note.blocks[0]?.id ?? "";
                const targetText =
                  note.blocks.find((b) => b.id === targetBlock)?.html.replace(/<[^>]+>/g, " ").trim() ??
                  note.title;
                const created = addQuestion({
                  noteId: note.id,
                  text,
                  blockId: targetBlock,
                  passage: targetText,
                });
                setActiveQuestionId(created.id);
                setLiveStatus(`Question « ${created.text} » ajoutée.`);
                toast("Question ajoutée", "accent");
              }}
              onUpdate={(questionId, text) => {
                updateQuestion(questionId, text);
                toast("Question mise à jour", "accent");
              }}
              onDelete={handleDeleteQuestionWithUndo}
              showMenu
            />
          </aside>
        )}
      </div>

      {/* Poignée de bord persistante quand le panneau est fermé */}
      {showQuestions && !questionsOpen && !reading && (
        <button
          type="button"
          onClick={() => setQuestionsOpen(true)}
          aria-label={`Ouvrir les questions (${questions.length})`}
          className="fixed right-3 top-20 z-[24] flex h-9 items-center gap-1.5 rounded-full border border-line bg-surface px-3 text-[12.5px] font-medium text-ink hover:bg-surface-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
        >
          <ChatsCircle size={15} aria-hidden />
          <span>Questions ({questions.length})</span>
        </button>
      )}

      {/* Annonceur lecteur d’écran */}
      <p className="sr-only" role="status" aria-live="polite">
        {liveStatus}
      </p>

      {/* Feuille : ajouter une question */}
      <Sheet
        open={sheet === "ask"}
        onClose={() => setSheet("none")}
        title="Ajouter une question"
      >
        {pending && (
          <>
            <p className="mb-1 text-[14px] font-semibold text-muted">
              Passage sélectionné
            </p>
            <p className="passage mb-4 rounded-[6px] px-2.5 py-2 font-serif text-[16px] leading-[26px]">
              {pending.text}
            </p>
            <label
              htmlFor="question-text"
              className="mb-1.5 block text-[14px] font-semibold text-muted"
            >
              Quelle question vous fera retrouver ce passage ?
            </label>
            <textarea
              id="question-text"
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
              rows={3}
              autoFocus
              placeholder="Ex. Quelles sont les trois conditions de validité ?"
              className="field resize-none py-3 leading-[24px]"
            />
            <p className="mt-2 text-[13px] leading-[19px] text-muted">
              Cette liaison crée une carte de révision : question au recto,
              votre passage au verso.
            </p>
            <div className="mt-4 flex gap-2">
              <button
                type="button"
                className="btn-secondary flex-1"
                onClick={() => setSheet("none")}
              >
                Annuler
              </button>
              <button
                type="button"
                className="btn-primary flex-1"
                disabled={!draft.trim()}
                onClick={createCard}
              >
                Créer la carte
              </button>
            </div>
          </>
        )}
      </Sheet>

      {/* Fiche */}
      {desktop ? (
        sheet === "menu" && (
          <FicheWindow onClose={() => setSheet("none")}>
            {fiche}
          </FicheWindow>
        )
      ) : (
        <Sheet
          open={sheet === "menu"}
          onClose={() => setSheet("none")}
          title="Cette note"
        >
          {fiche}
        </Sheet>
      )}

      {reading && (
        <button
          type="button"
          onClick={() => setReading(false)}
          className="lecture-sortie"
          aria-label="Quitter la lecture"
        >
          <BookOpen size={16} weight="duotone" aria-hidden />
          Quitter la lecture
          <kbd aria-hidden>Échap</kbd>
        </button>
      )}

      <Sheet
        open={sheet === "templates"}
        onClose={() => setSheet("none")}
        title={`Modèles ${METHODS[note.method].label}`}
        size="wide"
      >
        <p className="mb-3 text-[14px] leading-[21px] text-muted">
          Les sections du modèle s’ajoutent à la suite de la note. Rien de ce
          que vous avez écrit n’est remplacé.
        </p>
        <NoteTemplateGallery
          templates={noteTemplatesFor(note.method as "outline" | "cornell")}
          onPick={insertTemplate}
        />
      </Sheet>
    </div>
  );
}
