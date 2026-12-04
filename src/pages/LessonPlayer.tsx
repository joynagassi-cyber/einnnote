import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { CaretLeft, CheckCircle, X } from "@phosphor-icons/react";
import { Screen } from "@/components/Layout";
import { TopBar } from "@/components/TopBar";
import { Illustration } from "@/components/Illustration";
import { seedLessons } from "@/data/lessons";
import { trackOf } from "@/lib/learn";
import { useContentStore } from "@/stores/useContentStore";
import { useToast } from "@/stores/useToast";
import { cn } from "@/lib/utils";

export default function LessonPlayer() {
  const { lessonId = "" } = useParams();
  const navigate = useNavigate();
  const toast = useToast((s) => s.show);
  const progress = useContentStore((s) => s.progress);
  const setLessonStep = useContentStore((s) => s.setLessonStep);
  const completeLesson = useContentStore((s) => s.completeLesson);

  const lesson = seedLessons.find((l) => l.id === lessonId);
  const siblings = useMemo(
    () => seedLessons.filter((l) => l.track === lesson?.track),
    [lesson?.track],
  );

  const stored = progress.find((p) => p.lessonId === lessonId);
  const [step, setStep] = useState(() =>
    stored && !stored.doneAt ? Math.min(stored.step, (lesson?.steps.length ?? 1) - 1) : 0,
  );
  const start = useRef({ x: 0, y: 0 });

  useEffect(() => {
    if (lesson && !stored?.doneAt) setLessonStep(lesson.id, step);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lesson, step, setLessonStep]);

  if (!lesson) {
    return (
      <Screen className="px-5">
        <div className="py-20 text-center text-muted">Leçon introuvable.</div>
      </Screen>
    );
  }

  const current = lesson.steps[Math.min(step, lesson.steps.length - 1)];
  const last = step >= lesson.steps.length - 1;
  const trackLabel = trackOf(lesson).label;
  const position = siblings.findIndex((l) => l.id === lesson.id) + 1;

  const next = () => {
    if (last) {
      completeLesson(lesson.id);
      toast("Leçon terminée", "accent");
      navigate("/learn");
      return;
    }
    setStep((value) => value + 1);
  };

  const previous = () => setStep((value) => Math.max(0, value - 1));

  return (
    <Screen>
      <TopBar
        backTo={() => navigate("/learn")}
        trail={[
          { label: "Einnote", to: "/" },
          { label: "Apprendre", to: "/learn" },
          { label: `${trackLabel} · Leçon ${position} / ${siblings.length}` },
        ]}
        right={
          <div className="flex items-center gap-2">
            <span className="tabnum text-[12px] text-muted">{lesson.minutes} min</span>
            <button
              type="button"
              aria-label="Fermer la leçon"
              onClick={() => navigate("/learn")}
              className="notion-btn min-h-[28px] px-2 text-muted"
            >
              <X size={14} weight="bold" aria-hidden />
            </button>
          </div>
        }
      />

      <div className="notion-pg-note">
        <p className="text-[12.5px] font-medium text-muted">
          {trackLabel} · Leçon {position} sur {siblings.length}
        </p>

        {/* Ce que la leçon promet, en une phrase */}
        <p className="mt-1 font-serif text-[15px] leading-[23px] text-muted">
          {lesson.outcome}
        </p>

        {lesson.phases && (
          <ol className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-[12px] text-muted">
            {lesson.phases.map((phase, index) => (
              <li key={phase} className="flex items-center gap-2">
                {index > 0 && <span aria-hidden>·</span>}
                <span>{phase}</span>
              </li>
            ))}
          </ol>
        )}

        <div className="mb-5 mt-3 flex gap-1.5" aria-hidden="true">
          {lesson.steps.map((_, index) => (
            <div
              key={index}
              className={cn(
                "h-1.5 flex-1 rounded-full transition-colors",
                index <= step ? "bg-accent" : "bg-line",
              )}
            />
          ))}
        </div>

        <div
          className="flex flex-1 flex-col"
          onPointerDown={(event) => {
            const target = event.target as HTMLElement;
            if (target.closest("button, a, input, textarea")) return;
            start.current = { x: event.clientX, y: event.clientY };
          }}
          onPointerUp={(event) => {
            const target = event.target as HTMLElement;
            if (target.closest("button, a, input, textarea")) return;
            const dx = event.clientX - start.current.x;
            const dy = event.clientY - start.current.y;
            if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy)) {
              if (dx < 0) next();
              else previous();
            }
          }}
        >
          <Illustration kind={current.illustration} />

          <h1 className="notion-h1 mt-5 text-[24px] md:text-[28px]">
            {current.title}
          </h1>
          <p className="mt-2.5 font-serif text-[16.5px] leading-[28px] text-ink">
            {current.body}
          </p>

          {current.points && current.points.length > 0 && (
            <ul className="mt-4 flex flex-col gap-1.5 border-l-2 border-accent-soft pl-3.5">
              {current.points.map((point) => (
                <li key={point} className="text-[14.5px] leading-[23px] text-ink">
                  {point}
                </li>
              ))}
            </ul>
          )}

          {current.mistakes && current.mistakes.length > 0 && (
            <div className="mt-4">
              <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted">
                Erreur fréquente
              </p>
              <ul className="mt-1.5 flex flex-col gap-1">
                {current.mistakes.map((mistake) => (
                  <li key={mistake} className="text-[14px] leading-[22px] text-muted">
                    {mistake}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {current.check && (
            <p className="notion-callout mt-4" data-tone="accent">
              <CheckCircle size={17} weight="fill" className="mt-[2px] shrink-0 text-accent" aria-hidden />
              <span>
                <strong className="font-semibold text-ink">C’est acquis si&nbsp;:</strong>{" "}
                {current.check}
              </span>
            </p>
          )}

          {current.practice && (
            <div className="mt-5 rounded-card border border-line bg-bg p-4">
              <div className="mb-1.5 text-[13.5px] font-semibold text-accent">
                {current.practice.title}
              </div>
              <p className="text-[14.5px] leading-[22px] text-ink">{current.practice.text}</p>
              {current.practice.href && (
                <button
                  type="button"
                  onClick={() => navigate(current.practice!.href!)}
                  className="notion-btn-primary mt-3"
                >
                  {current.practice.hrefLabel ?? "Faire le geste"}
                </button>
              )}
            </div>
          )}

          <div className="mt-6 flex items-center gap-2 border-t border-line pt-4">
            <button
              type="button"
              onClick={previous}
              disabled={step === 0}
              aria-label="Carte précédente"
              className="notion-btn disabled:opacity-30"
            >
              <CaretLeft size={16} weight="bold" aria-hidden />
              Précédent
            </button>
            <button
              type="button"
              onClick={next}
              className="notion-btn-primary ml-auto"
            >
              {last ? "Terminer la leçon" : "Continuer"}
            </button>
          </div>
        </div>
      </div>
    </Screen>
  );
}
