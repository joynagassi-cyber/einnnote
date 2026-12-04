import { useMemo } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowRight, CaretRight, CheckCircle, Clock, GraduationCap } from "@phosphor-icons/react";
import { Screen } from "@/components/Layout";
import { TopBar } from "@/components/TopBar";
import { SpacesDiagram } from "@/components/learn/SpacesDiagram";
import { METHODS } from "@/lib/methods";
import {
  HUB_LESSON,
  TOTAL_LESSONS,
  TRACKS,
  countDone,
  isLessonDone,
  lessonsOf,
  nextLesson,
} from "@/lib/learn";
import { useContentStore } from "@/stores/useContentStore";

/**
 * Apprendre — et rien ne s’apprend avant **où ranger ce qu’on apprend**.
 *
 * La page s’ouvre donc sur les espaces, pas sur la liste des méthodes : un
 * projet contient des notes et plusieurs vaults, un vault contient des
 * fiches. Le schéma du haut est calculé sur les données réelles — c’est le seul
 * moyen qu’un schéma d’hierarchie reste vrai le jour où l’on crée son deuxième
 * vault.
 *
 * Trois pistes, dans cet ordre : le socle, les outils, le cours de lecture.
 * L’ordre est celui de `TRACKS` (`src/lib/learn.ts`) et non l’ordre des
 * numéros de piste — c’est une décision de parcours, pas un détail de tri.
 */
export default function Learn() {
  const navigate = useNavigate();
  const progress = useContentStore((s) => s.progress);
  const projects = useContentStore((s) => s.projects);
  const vaults = useContentStore((s) => s.vaults);
  const notes = useContentStore((s) => s.notes);
  const zettel = useContentStore((s) => s.zettel);

  const doneTotal = TRACKS.reduce((sum, track) => sum + countDone(progress, track.id).done, 0);

  /* Le projet montré : celui qui porte le plus de vaults, sinon le premier.
     C’est celui dont le schéma apprend le plus. */
  const showcase = useMemo(() => {
    if (!projects.length) return null;
    const ranked = [...projects]
      .map((project) => ({
        project,
        vaults: vaults.filter((vault) => vault.projectId === project.id),
      }))
      .sort((a, b) => b.vaults.length - a.vaults.length);
    const { project, vaults: own } = ranked[0];
    return {
      id: project.id,
      name: project.name,
      noteCount: notes.filter((note) => note.projectId === project.id).length,
      vaults: own.map((vault) => ({
        id: vault.id,
        name: vault.name,
        noteCount: notes.filter((note) => note.vaultId === vault.id && !note.deletedAt)
          .length,
        cardCount: zettel.filter((card) => card.vaultId === vault.id).length,
      })),
    };
  }, [projects, vaults, notes, zettel]);

  const next = nextLesson(progress);
  const socle = countDone(progress, 3);
  const firstVisit = progress.length === 0;

  return (
    <Screen withNav className="screen-wide">
      <TopBar
        trail={[
          { label: "Einnote", to: "/" },
          {
            label: "Apprendre",
            icon: <GraduationCap size={14} weight="duotone" className="text-muted" aria-hidden />,
          },
        ]}
      />

      <div className="notion-pg">
        <header className="mb-5">
          <div className="mb-2 flex h-12 w-12 items-center justify-center rounded-card bg-surface-2 text-accent">
            <GraduationCap size={26} weight="duotone" aria-hidden />
          </div>
          <h1 className="notion-h1">Apprendre</h1>
          <p className="mt-1.5 text-[14.5px] leading-[22px] text-muted">
            Leçons de quatre à six minutes : une idée, le geste qui l’applique, le
            critère qui dit qu’elle est acquise.
          </p>
        </header>

        {/* ------------------------------------------------ le centre : Espaces */}
        <section
          className="rounded-card border border-line bg-bg p-5"
          aria-labelledby="socle"
        >
          <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-accent">
            {firstVisit ? "Commencez ici" : "Le centre de tout"}
          </p>
          <h2 id="socle" className="mt-1 font-serif text-[22px] font-semibold leading-snug">
            Un projet, des vaults, des notes
          </h2>
          <p className="mt-1 text-[13.5px] leading-[20px] text-muted">
            Un projet se découpe en vaults, c’est-à-dire en catégories : chaque vault
            range les notes d’une partie du sujet, et les fiches qui en sortent pour
            la révision.
          </p>

          <div className="mt-4 grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:items-center">
            {showcase ? (
              <SpacesDiagram
                projectName={showcase.name}
                noteCount={showcase.noteCount}
                vaults={showcase.vaults}
              />
            ) : (
              <div className="rounded-rect border border-dashed border-line-strong p-4 text-[13px] text-muted">
                Aucun projet pour l’instant : le premier geste de l’app en crée un.
              </div>
            )}

            <div className="flex flex-col gap-2.5">
              <div className="flex items-center justify-between text-[12.5px]">
                <span className="font-semibold text-muted">Le socle</span>
                <span className="tabnum font-semibold">
                  {socle.done} / {socle.total}
                </span>
              </div>
              <div className="notion-bar">
                <div
                  className="notion-bar-fill"
                  style={{ width: `${socle.total ? (socle.done / socle.total) * 100 : 0}%` }}
                />
              </div>

              <button
                type="button"
                onClick={() => navigate(`/learn/${next?.lesson.id ?? HUB_LESSON}`)}
                className="notion-btn-primary mt-1 min-h-[38px] w-full justify-between px-4 text-[14px]"
              >
                {!next
                  ? "Revoir le socle"
                  : socle.done === 0 && next.track.id === 3
                    ? "Commencer le socle"
                    : `Continuer · ${next.lesson.title}`}
                <ArrowRight size={15} weight="bold" aria-hidden />
              </button>
              <button
                type="button"
                onClick={() => navigate("/spaces")}
                className="notion-btn min-h-[36px] w-full justify-between px-4 text-[13.5px]"
              >
                Ouvrir Espaces
                <CaretRight size={14} weight="bold" className="text-muted" aria-hidden />
              </button>
            </div>
          </div>
        </section>

        {/* ------------------------------------------------ progression globale */}
        <section className="notion-callout mt-4 flex-col items-stretch gap-2">
          <div className="flex items-baseline justify-between">
            <span className="text-[13px] font-semibold text-ink">Votre parcours</span>
            <span className="text-[13px] font-semibold tabular-nums">
              {doneTotal} / {TOTAL_LESSONS}
            </span>
          </div>
          <div className="notion-bar">
            <div
              className="notion-bar-fill"
              style={{ width: `${TOTAL_LESSONS ? (doneTotal / TOTAL_LESSONS) * 100 : 0}%` }}
            />
          </div>
          <p className="text-[12.5px] leading-[18px] text-muted">
            {next
              ? `Prochaine leçon · ${next.track.label} : ${next.lesson.title}.`
              : "Parcours complet. Les leçons restent ouvertes pour les gestes à revoir."}
          </p>
        </section>

        {TRACKS.map((track) => {
          const lessons = lessonsOf(track.id).sort((a, b) => a.index - b.index);
          const stats = countDone(progress, track.id);
          return (
            <section key={track.id} className="mt-6">
              <div className="mb-1 flex items-baseline justify-between gap-3 border-b border-line pb-2">
                <div>
                  <h2 className="text-[14px] font-semibold text-ink">{track.label}</h2>
                  <p className="mt-0.5 text-[12.5px] text-muted">{track.blurb}</p>
                </div>
                <span className="notion-tag tabnum shrink-0" data-tone="muted">
                  {stats.done}/{stats.total}
                </span>
              </div>

              <ul className="notion-list mt-1 divide-y divide-line">
                {lessons.map((lesson) => {
                  const isDone = isLessonDone(progress, lesson.id);
                  const Icon = lesson.method ? METHODS[lesson.method].icon : CheckCircle;
                  return (
                    <li key={lesson.id}>
                      <button
                        type="button"
                        onClick={() => navigate(`/learn/${lesson.id}`)}
                        className="notion-list-row py-2.5"
                      >
                        <span
                          className={
                            isDone
                              ? "flex h-8 w-8 shrink-0 items-center justify-center rounded-rect bg-accent-soft text-accent"
                              : "flex h-8 w-8 shrink-0 items-center justify-center rounded-rect bg-surface-2 text-muted"
                          }
                          aria-hidden="true"
                        >
                          {isDone ? (
                            <CheckCircle size={18} weight="duotone" />
                          ) : lesson.method ? (
                            <Icon size={18} />
                          ) : (
                            <span className="text-[13px] font-semibold">{lesson.index}</span>
                          )}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block font-serif text-[15px] font-semibold text-ink">
                            {lesson.title}
                          </span>
                          <span className="mt-0.5 block truncate text-[12.5px] text-muted">
                            {lesson.outcome}
                          </span>
                        </span>
                        <span className="hidden shrink-0 items-center gap-1 text-[12px] text-muted sm:flex">
                          <Clock size={12} aria-hidden="true" />
                          {lesson.minutes} min
                        </span>
                        <CaretRight size={14} className="shrink-0 text-muted" aria-hidden="true" />
                      </button>
                    </li>
                  );
                })}
              </ul>
            </section>
          );
        })}
      </div>
    </Screen>
  );
}
