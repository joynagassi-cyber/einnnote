import { useMemo, useState, type RefObject } from "react";
import {
  Calendar,
  ChevronDown,
  ChevronRight,
  CircleCheck,
  CircleDashed,
  CircleDot,
  Clock,
  Folder,
  Image,
  MoveVertical,
  Pencil,
  Smile,
  Sparkles,
  Trash2,
} from "lucide-react";
import { NoteCoverPicker, coverBackgroundStyle } from "@/components/note/NoteCoverPicker";
import { NoteIconPicker } from "@/components/note/NoteIconPicker";
import { NoteIconView } from "@/components/note/NoteIconView";
import { METHODS } from "@/lib/methods";
import { tagsInBlocks } from "@/lib/editor/tags";
import { cn } from "@/lib/utils";
import type { Note, NoteCover, NoteIcon, NoteStatus, Project, ZettelVault } from "@/types";

const METHOD_TAG_TONE: Record<string, string> = {
  cornell: "violet",
  outline: "blue",
  zettelkasten: "amber",
  mindmap: "green",
  whiteboard: "rose",
};

const STATUS_META: Record<
  NoteStatus,
  { label: string; icon: typeof CircleDashed; tone: string }
> = {
  draft: { label: "Brouillon", icon: CircleDashed, tone: "amber" },
  captured: { label: "En cours", icon: Pencil, tone: "amber" },
  questioned: { label: "Questionnée", icon: Sparkles, tone: "violet" },
  done: { label: "Maîtrisée", icon: CircleCheck, tone: "green" },
};

export function NoteCoverBanner({
  cover,
  reading,
  onCoverChange,
}: {
  cover?: NoteCover;
  reading: boolean;
  onCoverChange: (cover: NoteCover | undefined) => void;
}) {
  const [coverOpen, setCoverOpen] = useState(false);
  const [repositionOpen, setRepositionOpen] = useState(false);
  const coverStyle = useMemo(
    () => (cover ? coverBackgroundStyle(cover) : null),
    [cover],
  );
  const coverY = cover?.y ?? 50;

  if (!cover || !coverStyle) return null;

  return (
    <div className="notion-cover w-full">
      {coverStyle.src ? (
        <img
          src={coverStyle.src}
          alt=""
          aria-hidden="true"
          className="h-full w-full object-cover"
          style={{ objectPosition: `center ${coverY}%` }}
        />
      ) : (
        <div
          className="h-full w-full"
          style={{ background: coverStyle.background }}
          aria-hidden="true"
        />
      )}

      {!reading && (
        <div className="notion-cover-actions">
          {coverStyle.src && (
            <button
              type="button"
              onClick={() => setRepositionOpen((v) => !v)}
              aria-expanded={repositionOpen}
              className="notion-btn h-7 min-h-0 bg-bg/95 px-2.5 text-[12px]"
            >
              <MoveVertical size={13} aria-hidden />
              Recadrer
            </button>
          )}
          <NoteCoverPicker
            cover={cover}
            open={coverOpen}
            onOpenChange={setCoverOpen}
            onChange={onCoverChange}
            trigger={
              <button
                type="button"
                onClick={() => setCoverOpen(true)}
                className="notion-btn h-7 min-h-0 bg-bg/95 px-2.5 text-[12px]"
              >
                <Image size={13} aria-hidden />
                Changer la couverture
              </button>
            }
          />
          <button
            type="button"
            onClick={() => onCoverChange(undefined)}
            aria-label="Retirer la couverture"
            className="notion-btn h-7 min-h-0 bg-bg/95 px-2 text-[12px] text-muted hover:text-danger"
          >
            <Trash2 size={13} aria-hidden />
            <span className="sr-only md:not-sr-only">Retirer</span>
          </button>
        </div>
      )}

      {repositionOpen && coverStyle.src && !reading && (
        <div className="absolute left-4 top-3 flex items-center gap-2 rounded-rect border border-line bg-bg/95 px-2.5 py-1.5">
          <label htmlFor="cover-y-range" className="text-[11.5px] font-medium text-ink">
            Position verticale
          </label>
          <input
            id="cover-y-range"
            type="range"
            min={0}
            max={100}
            value={coverY}
            onChange={(e) =>
              onCoverChange({ ...cover, y: Number(e.target.value) })
            }
            className="w-24 accent-accent"
          />
        </div>
      )}
    </div>
  );
}

export function NoteHeader({
  note,
  titleRef,
  projects,
  vaults,
  questionCount,
  nextReviewAt,
  reading,
  onTitleChange,
  onIconChange,
  onCoverChange,
  onProjectChange,
  onVaultChange,
  onStatusChange,
  extraMeta,
}: {
  note: Note;
  titleRef: RefObject<HTMLInputElement | null>;
  projects: Project[];
  vaults: ZettelVault[];
  questionCount: number;
  nextReviewAt?: string;
  reading: boolean;
  onTitleChange: (title: string) => void;
  onIconChange: (icon: NoteIcon | undefined) => void;
  onCoverChange: (cover: NoteCover | undefined) => void;
  onProjectChange: (projectId: string) => void;
  onVaultChange: (vaultId: string | undefined) => void;
  onStatusChange: (status: NoteStatus) => void;
  extraMeta?: React.ReactNode;
}) {
  const [iconOpen, setIconOpen] = useState(false);
  const [coverOpen, setCoverOpen] = useState(false);
  const [propsOpen, setPropsOpen] = useState(false);

  const tags = useMemo(() => tagsInBlocks(note.blocks), [note.blocks]);
  const StatusMeta = STATUS_META[note.status];
  const StatusIcon = StatusMeta.icon;
  const MethodIcon = METHODS[note.method].icon;
  const currentProject = projects.find((p) => p.id === note.projectId) ?? projects[0];

  return (
    <header className="note-head group">
      {/* Icône 56 px (v10 .pic, chevauche la couverture de -34 px si présente) */}
      {note.icon && (
        <div className={cn("mb-2", note.cover && "notion-pic--overlap")}>
          <NoteIconPicker
            icon={note.icon}
            open={iconOpen}
            onOpenChange={setIconOpen}
            onChange={onIconChange}
            trigger={
              <button
                type="button"
                disabled={reading}
                onClick={() => !reading && setIconOpen(true)}
                aria-label="Changer l’icône de la note"
                title="Changer l’icône"
                className="notion-pic bg-bg disabled:pointer-events-none"
              >
                <NoteIconView icon={note.icon} size={36} />
              </button>
            }
          />
        </div>
      )}

      {/* Actions au survol (v10 .acts) */}
      {!reading && (!note.icon || !note.cover) && (
        <div className="mb-1.5 -ml-2 flex flex-wrap gap-1 opacity-80 transition-opacity group-hover:opacity-100 focus-within:opacity-100">
          {!note.icon && (
            <NoteIconPicker
              icon={note.icon}
              open={iconOpen}
              onOpenChange={setIconOpen}
              onChange={onIconChange}
              trigger={
                <button
                  type="button"
                  onClick={() => setIconOpen(true)}
                  className="flex h-[26px] items-center gap-1.5 rounded-rect px-2 text-[12px] text-muted hover:bg-surface-2 hover:text-ink"
                >
                  <Smile size={13} aria-hidden />
                  Ajouter une icône
                </button>
              }
            />
          )}
          {!note.cover && (
            <NoteCoverPicker
              cover={note.cover}
              open={coverOpen}
              onOpenChange={setCoverOpen}
              onChange={onCoverChange}
              trigger={
                <button
                  type="button"
                  onClick={() => setCoverOpen(true)}
                  className="flex h-[26px] items-center gap-1.5 rounded-rect px-2 text-[12px] text-muted hover:bg-surface-2 hover:text-ink"
                >
                  <Image size={13} aria-hidden />
                  Ajouter une couverture
                </button>
              }
            />
          )}
        </div>
      )}

      {/* Titre <h1> (36 px, v10 .h1) */}
      <input
        ref={titleRef}
        value={note.title}
        onChange={(event) => onTitleChange(event.target.value)}
        readOnly={reading}
        placeholder="Titre de la note"
        aria-label="Titre de la note"
        className="mb-1.5 w-full bg-transparent font-note text-[30px] font-bold leading-[1.18] tracking-[-0.02em] text-ink outline-none placeholder:text-muted md:text-[36px]"
      />

      {/* Propriétés principales (maquette v10 : Espace, Méthode, Révision + détails dépliables) */}
      <dl className="notion-props">
        <dt>
          <Folder size={13} aria-hidden />
          <span>Espace</span>
        </dt>
        <dd className="flex items-center gap-2">
          {currentProject ? (
            <span className="text-[13.5px] font-medium text-ink">{currentProject.name}</span>
          ) : (
            <span className="text-muted">Sans espace</span>
          )}
        </dd>

        <dt>
          <CircleDot size={13} aria-hidden />
          <span>Méthode</span>
        </dt>
        <dd className="flex flex-wrap items-center gap-2">
          <span className="notion-tag" data-tone={METHOD_TAG_TONE[note.method] ?? "accent"}>
            <MethodIcon size={12} aria-hidden />
            {METHODS[note.method].label}
          </span>
          <span className="notion-tag" data-tone={StatusMeta.tone}>
            <StatusIcon size={12} aria-hidden />
            {StatusMeta.label}
          </span>
        </dd>

        <dt>
          <Calendar size={13} aria-hidden />
          <span>Révision</span>
        </dt>
        <dd className="flex flex-wrap items-center gap-2">
          {extraMeta}
          <span className="text-[13px] text-muted">
            {nextReviewAt
              ? `Prochaine : ${new Date(nextReviewAt).toLocaleDateString("fr-FR")}`
              : questionCount > 0
                ? `${questionCount} ${questionCount > 1 ? "questions" : "question"}`
                : "Aucune question"}
          </span>
          {!reading && (
            <button
              type="button"
              onClick={() => setPropsOpen((v) => !v)}
              aria-expanded={propsOpen}
              className="ml-auto inline-flex shrink-0 whitespace-nowrap items-center gap-1 rounded-rect px-1.5 py-0.5 text-[12px] font-medium text-muted hover:bg-surface-2 hover:text-ink"
            >
              {propsOpen ? <ChevronDown size={12} aria-hidden /> : <ChevronRight size={12} aria-hidden />}
              Propriétés
            </button>
          )}
        </dd>
      </dl>

      {propsOpen && !reading && (
        <section
          aria-label="Propriétés de la note"
          className="mb-3 border-b border-line pb-3"
        >
          <dl className="notion-props my-0 border-b-0 py-0">
            <dt>Projet</dt>
            <dd>
              <select
                aria-label="Projet de la note"
                value={note.projectId ?? projects[0]?.id ?? ""}
                onChange={(e) => onProjectChange(e.target.value)}
                className="field field-fit h-8 w-auto min-w-[9rem] text-[12.5px]"
              >
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </dd>

            {vaults.length > 0 && (
              <>
                <dt>Vault</dt>
                <dd>
                  <select
                    aria-label="Vault de la note"
                    value={note.vaultId ?? ""}
                    onChange={(e) => onVaultChange(e.target.value || undefined)}
                    className="field field-fit h-8 w-auto min-w-[9rem] text-[12.5px]"
                  >
                    <option value="">Aucun</option>
                    {vaults.map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.name}
                      </option>
                    ))}
                  </select>
                </dd>
              </>
            )}

            <dt>Statut</dt>
            <dd>
              <select
                aria-label="Statut de la note"
                value={note.status}
                onChange={(e) => onStatusChange(e.target.value as NoteStatus)}
                className="field field-fit h-8 w-auto min-w-[9rem] text-[12.5px]"
              >
                {(Object.keys(STATUS_META) as NoteStatus[]).map((key) => (
                  <option key={key} value={key}>
                    {STATUS_META[key].label}
                  </option>
                ))}
              </select>
            </dd>

            <dt>Questions</dt>
            <dd className="tabular-nums font-medium text-ink">{questionCount}</dd>

            <dt>
              <Calendar size={13} aria-hidden />
              <span>Créée / Modifiée</span>
            </dt>
            <dd className="text-ink">
              {new Date(note.createdAt).toLocaleDateString("fr-FR")} ·{" "}
              {new Date(note.updatedAt).toLocaleDateString("fr-FR")}
            </dd>

            <dt>
              <Clock size={13} aria-hidden />
              <span>Prochaine révision</span>
            </dt>
            <dd className="text-ink">
              {nextReviewAt
                ? new Date(nextReviewAt).toLocaleDateString("fr-FR")
                : "Aucune carte due"}
            </dd>

            <dt>Étiquettes</dt>
            <dd className="flex flex-wrap items-center gap-1.5">
              {tags.length > 0 ? (
                tags.map((tag) => (
                  <span key={tag} className="notion-tag" data-tone="muted">
                    #{tag}
                  </span>
                ))
              ) : (
                <span className="text-muted">Aucune (#mot-clé dans le texte)</span>
              )}
            </dd>
          </dl>
        </section>
      )}
    </header>
  );
}
