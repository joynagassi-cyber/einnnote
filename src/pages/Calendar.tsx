import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  ArrowRight,
  CalendarBlank,
  CaretDown,
  CaretLeft,
  CaretRight,
  CaretUp,
  NotePencil,
  ClockCounterClockwise,
  Stack,
  GraduationCap,
} from "@phosphor-icons/react";
import { Screen } from "@/components/Layout";
import { TopBar } from "@/components/TopBar";
import { useContentStore } from "@/stores/useContentStore";
import {
  calendarEvents,
  dayLabel,
  daySummary,
  monthGrid,
  monthLabel,
  type CalendarEvent,
  type EventKind,
} from "@/lib/calendar";
import { useProjects } from "@/lib/useProjects";
import { dayKey } from "@/lib/stats";
import { cn } from "@/lib/utils";

/**
 * **Calendrier** — tout ce qui s’est passé, tout ce qui arrive.
 *
 * Un mois d’un côté, le jour choisi de l’autre. Les événements ne sont pas
 * saisis : ils sont dérivés des notes, du journal de révision, des échéances
 * FSRS et des leçons terminées (`src/lib/calendar.ts`). Un calendrier qui
 * demanderait une double saisie serait un second cahier, pas un calendrier.
 */

const KINDS: { id: EventKind; label: string; dot: string }[] = [
  { id: "note", label: "Notes", dot: "var(--accent)" },
  { id: "review", label: "Révisions", dot: "color-mix(in srgb, var(--accent) 62%, var(--ink))" },
  { id: "due", label: "Échéances", dot: "color-mix(in srgb, var(--accent) 34%, transparent)" },
  { id: "lesson", label: "Leçons", dot: "var(--muted)" },
];

const WEEKDAYS = ["Lun", "Mar", "Mer", "Jeu", "Ven", "Sam", "Dim"];

/* Le fil du bas nomme chaque événement : une pastille de couleur suffit dans la
   grille, pas dans une liste qu’on lit. */
const KIND_META: Record<EventKind, { label: string; icon: typeof NotePencil }> = {
  note: { label: "Note", icon: NotePencil },
  review: { label: "Révision", icon: ClockCounterClockwise },
  due: { label: "Échéance", icon: Stack },
  lesson: { label: "Leçon", icon: GraduationCap },
};

export default function Calendar() {
  const navigate = useNavigate();
  const notes = useContentStore((s) => s.notes);
  const logs = useContentStore((s) => s.logs);
  const cards = useContentStore((s) => s.cards);
  const zettel = useContentStore((s) => s.zettel);
  const progress = useContentStore((s) => s.progress);
  const { projects } = useProjects();

  const now = useMemo(() => new Date(), []);
  const [cursor, setCursor] = useState(() => new Date(now.getFullYear(), now.getMonth(), 1));
  const [selected, setSelected] = useState(() => new Date(now));
  const [projectId, setProjectId] = useState<string | null>(null);
  const [hidden, setHidden] = useState<EventKind[]>([]);
  const [showAll, setShowAll] = useState(false);

  /* Les événements du mois affiché, plus une marge d’une semaine de chaque
     côté : la grille montre les jours de débordement, ils doivent être remplis
     eux aussi, sinon un 31 apparaît vide alors qu’il ne l’est pas. */
  const events = useMemo(() => {
    const from = new Date(cursor.getFullYear(), cursor.getMonth(), -7);
    const to = new Date(cursor.getFullYear(), cursor.getMonth() + 1, 8);
    return calendarEvents({ notes, logs, cards, zettel, progress }, from, to, {
      includeUpdated: true,
    }).filter((event) => !projectId || event.projectId === projectId);
  }, [cursor, notes, logs, cards, zettel, progress, projectId]);

  const visible = events.filter((event) => !hidden.includes(event.kind));
  const days = monthGrid(cursor, visible, now);
  const selectedKey = `${selected.getFullYear()}-${`${selected.getMonth() + 1}`.padStart(2, "0")}-${`${selected.getDate()}`.padStart(2, "0")}`;
  const dayEvents = visible.filter((event) => event.date === selectedKey);

  const monthCounts = {
    notes: visible.filter((event) => event.kind === "note").length,
    reviews: visible.filter((event) => event.kind === "review").length,
    due: visible
      .filter((event) => event.kind === "due")
      .reduce((sum, event) => sum + (Number.parseInt(event.title, 10) || 0), 0),
  };

  const projectNameOf = (id?: string) =>
    projects.find((entry) => entry.id === id)?.name;

  /* Le fil du mois : les mêmes événements que la grille, mais lus dans l’ordre
     du temps, groupés par jour et détaillés. C’est la vue qui sert quand on
     cherche « qu’est-ce que j’ai fait cette semaine », pas « quel jour ». */
  const monthPrefix = `${cursor.getFullYear()}-${`${cursor.getMonth() + 1}`.padStart(2, "0")}`;
  const timeline = useMemo(() => {
    const inMonth = visible
      .filter((event) => event.date.startsWith(monthPrefix))
      .sort((a, b) => (a.date === b.date ? (b.time ?? "").localeCompare(a.time ?? "") : b.date.localeCompare(a.date)));
    const groups: { date: string; events: CalendarEvent[] }[] = [];
    for (const event of inMonth) {
      const last = groups[groups.length - 1];
      if (last && last.date === event.date) last.events.push(event);
      else groups.push({ date: event.date, events: [event] });
    }
    return groups;
  }, [visible, monthPrefix]);

  const shownGroups = showAll ? timeline : timeline.slice(0, 8);
  const hiddenCount = timeline.length - shownGroups.length;

  /* Répartition du mois par nature d’événement : ce que la grille ne peut pas
     dire, parce qu’une pastille de couleur ne se compte pas. */
  const monthByKind = useMemo(() => {
    const counts: Record<EventKind, number> = { note: 0, review: 0, due: 0, lesson: 0 };
    for (const group of timeline) {
      for (const event of group.events) counts[event.kind] += 1;
    }
    return counts;
  }, [timeline]);

  const shift = (delta: number) => {
    const next = new Date(cursor.getFullYear(), cursor.getMonth() + delta, 1);
    setCursor(next);
  };

  return (
    <Screen withNav className="screen-wide">
      <TopBar
        trail={[
          { label: "Einnote", to: "/" },
          {
            label: "Calendrier",
            icon: <CalendarBlank size={14} weight="duotone" className="text-muted" aria-hidden />,
          },
        ]}
        right={
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => shift(-1)}
              aria-label="Mois précédent"
              className="notion-btn min-h-[28px] px-2"
            >
              <CaretLeft size={14} weight="bold" aria-hidden />
            </button>
            <button
              type="button"
              onClick={() => {
                setCursor(new Date(now.getFullYear(), now.getMonth(), 1));
                setSelected(now);
              }}
              className="notion-btn min-h-[28px] px-2.5 text-[12.5px]"
            >
              Aujourd’hui
            </button>
            <button
              type="button"
              onClick={() => shift(1)}
              aria-label="Mois suivant"
              className="notion-btn min-h-[28px] px-2"
            >
              <CaretRight size={14} weight="bold" aria-hidden />
            </button>
          </div>
        }
      />

      <div className="notion-pg">
        <header className="mb-4 flex flex-wrap items-end justify-between gap-3">
          <div>
            <div className="mb-2 flex h-12 w-12 items-center justify-center rounded-card bg-surface-2 text-accent">
              <CalendarBlank size={26} weight="duotone" aria-hidden />
            </div>
            <h1 className="notion-h1">Calendrier</h1>
            <p className="mt-1 max-w-[62ch] text-[13.5px] leading-[19px] text-muted">
              {monthCounts.notes} notes créées · {monthCounts.reviews} révisions ·{" "}
              {monthCounts.due} cartes à échéance ce mois-ci.
            </p>
          </div>
        </header>

        <div className="mb-4 flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setProjectId(null)}
            aria-pressed={projectId === null}
            className={cn(
              "notion-btn text-[12.5px]",
              projectId === null && "border-accent bg-accent-soft text-accent-ink",
            )}
          >
            Tous les projets
          </button>
          {projects.slice(0, 4).map((project) => (
            <button
              key={project.id}
              type="button"
              onClick={() => setProjectId(project.id === projectId ? null : project.id)}
              aria-pressed={projectId === project.id}
              className={cn(
                "notion-btn max-w-[180px] truncate text-[12.5px]",
                projectId === project.id && "border-accent bg-accent-soft text-accent-ink",
              )}
            >
              {project.name}
            </button>
          ))}

          <span className="mx-1 h-4 w-px bg-line" aria-hidden />

          {KINDS.map((kind) => {
            const off = hidden.includes(kind.id);
            return (
              <button
                key={kind.id}
                type="button"
                onClick={() =>
                  setHidden((current) =>
                    current.includes(kind.id)
                      ? current.filter((entry) => entry !== kind.id)
                      : [...current, kind.id],
                  )
                }
                aria-pressed={!off}
                className={cn(
                  "notion-btn text-[12px]",
                  off && "text-muted line-through",
                )}
              >
                <span
                  className="h-2 w-2 rounded-full"
                  style={{ background: kind.dot, opacity: off ? 0.3 : 1 }}
                  aria-hidden
                />
                {kind.label}
              </button>
            );
          })}
        </div>

        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_280px]">
          <section className="overflow-hidden rounded-card border border-line bg-bg">
            <div className="flex items-center justify-between border-b border-line px-3.5 py-2.5">
              <h2 className="font-serif text-[18px] font-semibold">{monthLabel(cursor)}</h2>
              <span className="text-[11.5px] text-muted">
                {days.length / 7} semaines
              </span>
            </div>

            <div className="grid grid-cols-7 border-b border-line bg-surface py-1.5" aria-hidden>
              {WEEKDAYS.map((day) => (
                <span
                  key={day}
                  className="text-center text-[11px] font-medium uppercase tracking-wide text-muted"
                >
                  {day}
                </span>
              ))}
            </div>

            <div className="grid grid-cols-7">
              {days.map((day) => {
                const summary = daySummary(day.events);
                const isSelected = day.key === selectedKey;
                return (
                  <button
                    key={day.key}
                    type="button"
                    onClick={() => setSelected(day.date)}
                    aria-label={`${dayLabel(day.date)}${day.events.length > 0 ? `, ${day.events.length} événement${day.events.length > 1 ? "s" : ""}` : ""}`}
                    aria-current={isSelected ? "date" : undefined}
                    className={cn(
                      "flex min-h-[66px] flex-col items-start justify-between border-b border-r border-line p-1.5 text-left text-[12px] transition-colors",
                      day.inMonth ? "text-ink" : "text-muted/45",
                      isSelected ? "bg-accent-soft/60" : "hover:bg-surface-2",
                    )}
                  >
                    <span
                      className={cn(
                        "flex h-5 w-5 items-center justify-center rounded-full text-[11.5px] tabular-nums",
                        day.isToday && "bg-accent font-semibold text-on-accent",
                        isSelected && !day.isToday && "font-semibold text-accent-ink",
                      )}
                    >
                      {day.date.getDate()}
                    </span>
                    <span className="flex h-1.5 items-center gap-[3px]" aria-hidden>
                      {summary.kinds.slice(0, 3).map((kind) => (
                        <span
                          key={kind}
                          className="h-1.5 w-1.5 rounded-full"
                          style={{
                            background:
                              kind === "note"
                                ? "var(--accent)"
                                : kind === "review"
                                  ? "color-mix(in srgb, var(--accent) 62%, var(--ink))"
                                  : kind === "due"
                                    ? "color-mix(in srgb, var(--accent) 34%, transparent)"
                                    : "var(--muted)",
                            opacity: day.inMonth ? 1 : 0.4,
                          }}
                        />
                      ))}
                    </span>
                  </button>
                );
              })}
            </div>
          </section>

          <aside className="rounded-card border border-line bg-bg p-4">
            <h2 className="font-serif text-[17px] font-semibold">{dayLabel(selected)}</h2>
            <p className="mt-0.5 text-[12px] leading-[17px] text-muted">
              {dayEvents.length === 0
                ? "Rien ce jour-là."
                : `${dayEvents.length} événement${dayEvents.length > 1 ? "s" : ""}`}
            </p>

            <ul className="notion-list mt-3">
              {dayEvents.map((event) => (
                <DayEvent
                  key={event.id}
                  event={event}
                  projectName={projectNameOf(event.projectId)}
                  onOpen={() => event.noteId && navigate(`/note/${event.noteId}`)}
                />
              ))}
            </ul>

            {dayEvents.length === 0 && (
              <p className="mt-3 flex items-center gap-1.5 rounded-rect bg-surface-2 px-2.5 py-2 text-[12px] text-muted">
                <CalendarBlank size={14} aria-hidden />
                Aucune activité enregistrée.
              </p>
            )}
          </aside>
        </div>

        {/* ------------------------------------------------ fil du mois */}
        {timeline.length > 0 && (
          <section
            aria-label="Fil du mois"
            className="mt-6 border-t border-line pt-5"
          >
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="font-serif text-[18px] font-semibold">Fil du mois</h2>
              <p className="text-[12px] text-muted">
                {timeline.reduce((sum, group) => sum + group.events.length, 0)} événements ·{" "}
                {timeline.length} jour{timeline.length > 1 ? "s" : ""} actif
                {timeline.length > 1 ? "s" : ""}
              </p>
            </div>

            <ul className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-[12px] text-muted">
              {(Object.keys(KIND_META) as EventKind[])
                .filter((kind) => monthByKind[kind] > 0)
                .map((kind) => {
                  const Icon = KIND_META[kind].icon;
                  return (
                    <li key={kind} className="flex items-center gap-1">
                      <Icon size={13} weight="duotone" className="text-muted" aria-hidden />
                      <span className="tabular-nums">{monthByKind[kind]}</span>
                      <span>
                        {KIND_META[kind].label.toLowerCase()}
                        {monthByKind[kind] > 1 ? "s" : ""}
                      </span>
                    </li>
                  );
                })}
            </ul>

            <ol className="mt-4 flex flex-col">
              {shownGroups.map((group) => (
                <li key={group.date} className="relative flex gap-3 pb-4 last:pb-0">
                  <span
                    className="absolute left-[6px] top-4 h-full w-px bg-line last:hidden"
                    aria-hidden
                  />
                  <span
                    className={cn(
                      "relative z-[1] mt-1 h-[13px] w-[13px] shrink-0 rounded-full border-2",
                      group.date === dayKey(now)
                        ? "border-accent bg-accent"
                        : "border-line-strong bg-bg",
                    )}
                    aria-hidden
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-baseline justify-between gap-2">
                      <h3 className="text-[13.5px] font-semibold">
                        {dayLabelFromKey(group.date)}
                        {group.date === dayKey(now) && (
                          <span className="notion-tag ml-1.5 text-[10.5px] uppercase tracking-wide" data-tone="accent">
                            aujourd’hui
                          </span>
                        )}
                      </h3>
                      <span className="shrink-0 text-[11.5px] tabular-nums text-muted">
                        {group.events.length} événement{group.events.length > 1 ? "s" : ""}
                      </span>
                    </div>

                    <ul className="notion-list mt-1">
                      {group.events.map((event) => {
                        const meta = KIND_META[event.kind];
                        const Icon = meta.icon;
                        return (
                          <li key={event.id}>
                            <button
                              type="button"
                              onClick={() => event.noteId && navigate(`/note/${event.noteId}`)}
                              disabled={!event.noteId}
                              className="notion-list-row min-h-[32px] py-1 disabled:cursor-default"
                            >
                              <Icon
                                size={14}
                                weight="duotone"
                                className="shrink-0 text-muted"
                                aria-hidden
                              />
                              <span className="min-w-0 flex-1">
                                <span className="flex flex-wrap items-baseline gap-x-1.5">
                                  <span className="text-[12.5px] font-medium text-ink">
                                    {meta.label}
                                  </span>
                                  <span className="truncate text-[12.5px] text-muted">
                                    {event.title}
                                  </span>
                                  {event.time && (
                                    <span className="text-[11px] tabular-nums text-muted">
                                      {event.time}
                                    </span>
                                  )}
                                </span>
                                {(event.detail || projectNameOf(event.projectId)) && (
                                  <span className="block truncate text-[11.5px] text-muted">
                                    {[event.detail, projectNameOf(event.projectId)]
                                      .filter(Boolean)
                                      .join(" · ")}
                                  </span>
                                )}
                              </span>
                              {event.noteId && (
                                <ArrowRight size={12} className="shrink-0 text-muted" aria-hidden />
                              )}
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                </li>
              ))}
            </ol>

            {(hiddenCount > 0 || showAll) && (
              <button
                type="button"
                onClick={() => setShowAll((value) => !value)}
                className="notion-btn mt-3 w-full justify-center text-accent"
              >
                {showAll ? (
                  <>
                    <CaretUp size={13} weight="bold" aria-hidden /> Réduire
                  </>
                ) : (
                  <>
                    <CaretDown size={13} weight="bold" aria-hidden /> Afficher les{" "}
                    {hiddenCount} autres jours
                  </>
                )}
              </button>
            )}
          </section>
        )}
      </div>
    </Screen>
  );
}

/** `2026-10-08` → « Jeudi 8 octobre ». */
function dayLabelFromKey(key: string): string {
  const [year, month, day] = key.split("-").map(Number);
  return dayLabel(new Date(year, month - 1, day));
}

function DayEvent({
  event,
  projectName,
  onOpen,
}: {
  event: CalendarEvent;
  projectName?: string;
  onOpen: () => void;
}) {
  const dot =
    event.kind === "note"
      ? "var(--accent)"
      : event.kind === "review"
        ? "color-mix(in srgb, var(--accent) 62%, var(--ink))"
        : event.kind === "due"
          ? "color-mix(in srgb, var(--accent) 34%, transparent)"
          : "var(--muted)";

  return (
    <li>
      <button
        type="button"
        onClick={onOpen}
        disabled={!event.noteId}
        className="flex w-full items-start gap-2 rounded-field px-1.5 py-1.5 text-left transition-colors enabled:hover:bg-surface-2 disabled:cursor-default"
      >
        <span
          className="mt-1.5 h-2 w-2 shrink-0 rounded-full"
          style={{ background: dot }}
          aria-hidden
        />
        <span className="min-w-0 flex-1">
          <span className="flex items-baseline gap-1.5">
            <span className="truncate text-[13.5px] font-medium text-ink">{event.title}</span>
            {event.time && (
              <span className="shrink-0 text-[11px] tabular-nums text-muted">{event.time}</span>
            )}
          </span>
          {(event.detail || projectName) && (
            <span className="mt-0.5 block truncate text-[11.5px] text-muted">
              {[event.detail, projectName].filter(Boolean).join(" · ")}
            </span>
          )}
        </span>
        {event.noteId && (
          <ArrowRight size={13} className="mt-1 shrink-0 text-muted" aria-hidden />
        )}
      </button>
    </li>
  );
}
