import { useMemo, useState, type RefObject } from "react";
import {
  ArrowsVertical,
  CalendarBlank,
  CaretDown,
  CaretRight,
  CheckCircle,
  CircleDashed,
  Clock,
  ImageSquare,
  PencilSimple,
  Smiley,
  Sparkle,
  Trash,
} from "@phosphor-icons/react";
import { NoteCoverPicker, coverBackgroundStyle } from "@/components/note/NoteCoverPicker";
import { NoteIconPicker } from "@/components/note/NoteIconPicker";
import { NoteIconView } from "@/components/note/NoteIconView";
import { METHODS } from "@/lib/methods";
import { tagsInBlocks } from "@/lib/editor/tags";
import { cn } from "@/lib/utils";
import type { Note, NoteCover, NoteIcon, NoteStatus, Project, ZettelVault } from "@/types";

const STATUS_META: Record<
  NoteStatus,
  { label: string; icon: typeof CircleDashed }
> = {
  draft: { label: "Brouillon", icon: CircleDashed },
  captured: { label: "Capturée", icon: PencilSimple },
  questioned: { label: "Questionnée", icon: Sparkle },
  done: { label: "Maîtrisée", icon: CheckCircle },
};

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
  const [repositionOpen, setRepositionOpen] = useState(false);

  const tags = useMemo(() => tagsInBlocks(note.blocks), [note.blocks]);
  const coverStyle = useMemo(
    () => (note.cover ? coverBackgroundStyle(note.cover) : null),
    [note.cover],
  );
  const coverY = note.cover?.y ?? 50;
  const StatusMeta = STATUS_META[note.status];
  const StatusIcon = StatusMeta.icon;
  const MethodIcon = METHODS[note.method].icon;

  return (
    <header className="note-head-wrap">
      {/* Couverture de page (200 px bureau / 140 px mobile) */}
      {note.cover && coverStyle && (
        <div className="group/cover relative mb-4 h-[140px] w-full overflow-hidden rounded-card border border-line md:h-[200px]">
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
            <div className="absolute bottom-2.5 right-2.5 flex items-center gap-1.5 opacity-95 transition-opacity md:opacity-0 md:group-hover/cover:opacity-100 md:group-focus-within/cover:opacity-100">
              {coverStyle.src && (
                <button
                  type="button"
                  onClick={() => setRepositionOpen((v) => !v)}
                  aria-expanded={repositionOpen}
                  className="flex h-8 items-center gap-1 rounded-rect border border-line bg-surface/95 px-2.5 text-[12px] font-medium text-ink hover:bg-surface-2"
                >
                  <ArrowsVertical size={13} aria-hidden />
                  Recadrer
                </button>
              )}
              <NoteCoverPicker
                cover={note.cover}
                open={coverOpen}
                onOpenChange={setCoverOpen}
                onChange={onCoverChange}
                trigger={
                  <button
                    type="button"
                    onClick={() => setCoverOpen(true)}
                    className="flex h-8 items-center gap-1 rounded-rect border border-line bg-surface/95 px-2.5 text-[12px] font-medium text-ink hover:bg-surface-2"
                  >
                    <ImageSquare size={13} aria-hidden />
                    Changer la couverture
                  </button>
                }
              />
              <button
                type="button"
                onClick={() => onCoverChange(undefined)}
                aria-label="Retirer la couverture"
                className="flex h-8 items-center gap-1 rounded-rect border border-line bg-surface/95 px-2 text-[12px] text-muted hover:text-danger"
              >
                <Trash size={13} aria-hidden />
                <span className="sr-only md:not-sr-only">Retirer</span>
              </button>
            </div>
          )}

          {repositionOpen && coverStyle.src && !reading && (
            <div className="absolute left-3 top-3 flex items-center gap-2 rounded-rect border border-line bg-surface/95 px-2.5 py-1.5">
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
                  onCoverChange({ ...note.cover!, y: Number(e.target.value) })
                }
                className="w-24 accent-accent"
              />
            </div>
          )}
        </div>
      )}

      {/* Ligne d’actions discrète (visible au survol, au focus ou sur tactile) */}
      {!reading && (!note.icon || !note.cover) && (
        <div className="group/actions mb-2 flex flex-wrap items-center gap-2 opacity-85 transition-opacity focus-within:opacity-100 md:opacity-60 md:hover:opacity-100">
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
                  className="flex h-7 items-center gap-1 rounded-rect px-2 text-[12.5px] text-muted hover:bg-surface-2 hover:text-ink"
                >
                  <Smiley size={14} aria-hidden />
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
                  className="flex h-7 items-center gap-1 rounded-rect px-2 text-[12.5px] text-muted hover:bg-surface-2 hover:text-ink"
                >
                  <ImageSquare size={14} aria-hidden />
                  Ajouter une couverture
                </button>
              }
            />
          )}
        </div>
      )}

      {/* Icône 40 px + Titre de la note */}
      <div className="flex items-start gap-3">
        {note.icon && (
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
                className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-line bg-surface transition-colors hover:bg-surface-2 disabled:pointer-events-none"
              >
                <NoteIconView icon={note.icon} size={28} />
              </button>
            }
          />
        )}

        <input
          ref={titleRef}
          value={note.title}
          onChange={(event) => onTitleChange(event.target.value)}
          readOnly={reading}
          placeholder="Titre de la note"
          aria-label="Titre de la note"
          className="min-w-0 flex-1 bg-transparent font-serif text-[28px] font-semibold leading-[1.2] text-ink outline-none placeholder:text-muted md:text-[38px]"
        />
      </div>

      {/* Ligne de repères + Propriétés repliables */}
      <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2 text-[13px] text-muted">
          {extraMeta}
          <span className="inline-flex items-center gap-1.5">
            <MethodIcon size={15} aria-hidden />
            {METHODS[note.method].label}
          </span>
          <span aria-hidden="true">·</span>
          <span className="inline-flex items-center gap-1">
            <StatusIcon size={14} aria-hidden />
            {StatusMeta.label}
          </span>
          {!reading && (
            <>
              <span aria-hidden="true">·</span>
              <button
                type="button"
                onClick={() => setPropsOpen((v) => !v)}
                aria-expanded={propsOpen}
                className="inline-flex items-center gap-1 rounded-rect px-1.5 py-0.5 text-[12.5px] font-medium text-muted hover:bg-surface-2 hover:text-ink"
              >
                {propsOpen ? <CaretDown size={12} aria-hidden /> : <CaretRight size={12} aria-hidden />}
                Propriétés
              </button>
            </>
          )}
        </div>
      </div>

      {propsOpen && !reading && (
        <section
          aria-label="Propriétés de la note"
          className="mt-3 border-y border-line py-3"
        >
          <dl className="notion-props">
            <dt className="text-muted">Projet</dt>
            <dd>
              <select
                aria-label="Projet de la note"
                value={note.projectId ?? projects[0]?.id ?? ""}
                onChange={(e) => onProjectChange(e.target.value)}
                className="field h-8 w-auto min-w-[9rem] text-[12.5px]"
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
                <dt className="text-muted">Vault</dt>
                <dd>
                  <select
                    aria-label="Vault de la note"
                    value={note.vaultId ?? ""}
                    onChange={(e) => onVaultChange(e.target.value || undefined)}
                    className="field h-8 w-auto min-w-[9rem] text-[12.5px]"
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

            <dt className="text-muted">Statut</dt>
            <dd>
              <select
                aria-label="Statut de la note"
                value={note.status}
                onChange={(e) => onStatusChange(e.target.value as NoteStatus)}
                className="field h-8 w-auto min-w-[9rem] text-[12.5px]"
              >
                {(Object.keys(STATUS_META) as NoteStatus[]).map((key) => (
                  <option key={key} value={key}>
                    {STATUS_META[key].label}
                  </option>
                ))}
              </select>
            </dd>

            <dt className="text-muted">Questions</dt>
            <dd className="tabular-nums font-medium text-ink">{questionCount}</dd>

            <dt className="flex items-center gap-1 text-muted">
              <CalendarBlank size={13} aria-hidden />
              Créée / Modifiée
            </dt>
            <dd className="text-ink">
              {new Date(note.createdAt).toLocaleDateString("fr-FR")} ·{" "}
              {new Date(note.updatedAt).toLocaleDateString("fr-FR")}
            </dd>

            <dt className="flex items-center gap-1 text-muted">
              <Clock size={13} aria-hidden />
              Prochaine révision
            </dt>
            <dd className="text-ink">
              {nextReviewAt
                ? new Date(nextReviewAt).toLocaleDateString("fr-FR")
                : "Aucune carte due"}
            </dd>

            <dt className="text-muted">Étiquettes</dt>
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
