import { useMemo, useState } from "react";
import {
  ArrowRight,
  ChartColumn,
} from "lucide-react";
import { Screen } from "@/components/Layout";
import { TopBar } from "@/components/TopBar";
import { useContentStore } from "@/stores/useContentStore";
import { allReviewItems, summarize } from "@/lib/review";
import {
  PERIODS,
  byProject,
  dailyActivity,
  dueForecast,
  methodBreakdown,
  periodStart,
  retention,
  streak,
  weeklyRetention,
  ratingBreakdown,
  regularity,
  weekdayRhythm,
  type Period,
} from "@/lib/stats";
import { METHODS } from "@/lib/methods";
import {
  ActivityChart,
  ForecastChart,
  RatingBar,
  RegularityHeatmap,
  RetentionChart,
  RhythmChart,
} from "@/components/stats/Charts";
import { dueCards } from "@/lib/scheduler";
import { cn } from "@/lib/utils";
import { DataTable } from "@/components/ui/data-table";
import { useViewNavigate } from "@/lib/useViewNavigate";

/**
 * **Statistiques** — quatre chiffres, cinq lectures, aucune décoration.
 *
 * Chaque valeur affichée est calculée ici à partir de ce qui est réellement
 * enregistré : dates de création, journal de révision, échéances FSRS. Le temps
 * d’étude n’existe pas dans le modèle, donc il n’y a pas de graphique de durée —
 * c’est une absence assumée, pas un oubli.
 */
export default function Stats() {
  const navigate = useViewNavigate();
  const notes = useContentStore((s) => s.notes);
  const questions = useContentStore((s) => s.questions);
  const links = useContentStore((s) => s.links);
  const cards = useContentStore((s) => s.cards);
  const zettel = useContentStore((s) => s.zettel);
  const vaults = useContentStore((s) => s.vaults);
  const projects = useContentStore((s) => s.projects);
  const logs = useContentStore((s) => s.logs);

  const [period, setPeriod] = useState<Period>(30);
  const now = useMemo(() => new Date(), []);

  const live = useMemo(() => notes.filter((note) => !note.deletedAt), [notes]);
  const items = useMemo(
    () => allReviewItems({ notes, questions, links, cards, zettel, vaults, projects }),
    [notes, questions, links, cards, zettel, vaults, projects],
  );

  const since = periodStart(period, now);
  /* `now` est figé pour la durée de l’écran : la fenêtre ne bouge pas sous les
     yeux, et il peut donc figurer sans crainte dans les dépendances. */
  const activity = useMemo(
    () => dailyActivity(live, logs, period, now),
    [live, logs, period, now],
  );
  const weeks = useMemo(() => weeklyRetention(logs, 8, now), [logs, now]);
  const forecast = useMemo(
    () => dueForecast([...cards, ...zettel], 14, now),
    [cards, zettel, now],
  );
  const methods = useMemo(() => methodBreakdown(live), [live]);
  const heatmap = useMemo(() => regularity(live, logs, 13, now), [live, logs, now]);
  const rhythm = useMemo(() => weekdayRhythm(logs), [logs]);
  const ratings = useMemo(() => ratingBreakdown(logs, since), [logs, since]);
  const rows = useMemo(
    () =>
      byProject({
        projects,
        notes,
        cards,
        logs,
        dueNow: (card) => dueCards([card], now).length > 0,
      }).sort((a, b) => b.notes - a.notes),
    [projects, notes, cards, logs, now],
  );

  const created = activity.reduce((sum, point) => sum + point.created, 0);
  const reviews = activity.reduce((sum, point) => sum + point.reviews, 0);
  const rate = retention(logs, since);
  const days = streak(logs, now);
  const due = summarize(items, now).due;
  const maxMethod = Math.max(1, ...methods.map((row) => row.count));

  return (
    <Screen withNav className="screen-wide">
      <TopBar
        trail={[
          { label: "Einnote", to: "/" },
          {
            label: "Statistiques",
            icon: <ChartColumn size={14} className="text-muted" aria-hidden />,
          },
        ]}
      />

      <div className="notion-pg">
        <header className="mb-5 flex flex-wrap items-end justify-between gap-3">
          <div>
            <div className="mb-2 flex h-12 w-12 items-center justify-center rounded-card bg-surface-2 text-accent">
              <ChartColumn size={26} aria-hidden />
            </div>
            <h1 className="notion-h1">Statistiques</h1>
            <p className="mt-1 max-w-[62ch] text-[13.5px] leading-[19px] text-muted">
              Ce que vous avez produit, ce que vous retenez, ce qui vous attend.
              Aucun chiffre inventé : tout vient des dates et des révisions.
            </p>
          </div>
          <div className="notion-views" role="group" aria-label="Période">
            {PERIODS.map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => setPeriod(p)}
                aria-pressed={period === p}
                data-active={period === p}
                className="notion-view-tab"
              >
                {p} j
              </button>
            ))}
          </div>
        </header>

        <div className="notion-nums mb-6">
          <Kpi label="Notes créées" value={created} hint={`sur ${period} jours`} />
          <Kpi
            label="Série"
            value={days}
            hint={days === 1 ? "jour consécutif" : "jours consécutifs"}
          />
          <Kpi
            label="Rétention"
            value={rate ? `${rate.rate} %` : "—"}
            hint={rate ? `${rate.passed}/${rate.total} révisions réussies` : "aucune révision"}
          />
          <Kpi
            label="À revoir"
            value={due}
            hint={due === 0 ? "tout est à jour" : "maintenant"}
            accent={due > 0}
          />
        </div>

        <Panel
          title="Activité"
          hint={`${created} notes créées · ${reviews} révisions · ${period} derniers jours`}
        >
          <ActivityChart points={activity} />
        </Panel>

        <div className="mt-4 grid gap-4 lg:grid-cols-2">
          <Panel title="Rétention par semaine" hint="part des révisions réussies, 8 semaines">
            <RetentionChart weeks={weeks} />
          </Panel>

          <Panel
            title="Charge à venir"
            hint={`${forecast.reduce((sum, point) => sum + point.count, 0)} cartes sur 14 jours`}
          >
            <ForecastChart points={forecast} />
          </Panel>
        </div>

        <div className="mt-4">
          <Panel
            title="Régularité"
            hint="une case par jour, trois mois — les trous comptent autant que les pics"
          >
            <RegularityHeatmap weeks={heatmap} />
          </Panel>
        </div>

        <div className="mt-4 grid gap-4 lg:grid-cols-2">
          <Panel title="Rythme" hint="révisions par jour de la semaine, tout l’historique">
            <RhythmChart rhythm={rhythm} />
          </Panel>

          <Panel
            title="Notes de révision"
            hint={`${ratings.reduce((sum, row) => sum + row.count, 0)} réponses sur ${period} jours`}
          >
            <RatingBar rows={ratings} />
          </Panel>
        </div>

        <div className="mt-4 grid gap-4 lg:grid-cols-2">
          <Panel title="Par méthode" hint={`${live.length} notes vivantes`}>
            {methods.length === 0 ? (
              <Empty>Créez une note pour voir la répartition.</Empty>
            ) : (
              <ul className="flex flex-col gap-2.5">
                {methods.map((row) => {
                  const info = METHODS[row.method];
                  return (
                    <li key={row.method} className="flex items-center gap-2.5">
                      <span className="w-[104px] shrink-0 truncate text-[13px] font-medium">
                        {info?.label ?? row.method}
                      </span>
                      <span className="notion-bar flex-1">
                        <span
                          className="notion-bar-fill block"
                          style={{ width: `${Math.round((row.count / maxMethod) * 100)}%` }}
                        />
                      </span>
                      <span className="w-8 shrink-0 text-right text-[12.5px] font-semibold tabular-nums text-muted">
                        {row.count}
                      </span>
                    </li>
                  );
                })}
              </ul>
            )}
          </Panel>

          <Panel title="Par projet" hint="notes · à revoir · rétention">
            {rows.length === 0 ? (
              <Empty>Un projet range vos coffres. Il n’y en a pas encore.</Empty>
            ) : (
              <DataTable label="Tableau des projets">
                <thead>
                  <tr>
                    <th>Projet</th>
                    <th className="text-right">Notes</th>
                    <th className="text-right">À revoir</th>
                    <th className="text-right">Rétention</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row) => (
                    <tr key={row.id}>
                      <td data-cell="row" className="max-w-[180px] truncate font-medium">
                        {row.name}
                      </td>
                      <td data-label="Notes" className="text-right tabular-nums text-muted">
                        {row.notes}
                      </td>
                      <td
                        data-label="À revoir"
                        className={cn(
                          "text-right tabular-nums",
                          row.due > 0 ? "font-semibold text-accent" : "text-muted",
                        )}
                      >
                        {row.due}
                      </td>
                      <td data-label="Rétention" className="text-right tabular-nums text-muted">
                        {row.retention ? (
                          <span className="inline-flex items-center justify-end gap-1.5">
                            <span className="notion-bar w-12" aria-hidden>
                              <span
                                className="notion-bar-fill block"
                                style={{ width: `${row.retention.rate}%` }}
                              />
                            </span>
                            {row.retention.rate} %
                          </span>
                        ) : (
                          "—"
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </DataTable>
            )}
          </Panel>
        </div>

        <button
          type="button"
          onClick={() => navigate("/review")}
          className="notion-callout mt-5 w-full justify-between text-left transition-opacity hover:opacity-90"
        >
          <span className="flex items-center gap-3">
            <ChartColumn size={20} className="shrink-0 text-accent" aria-hidden />
            <span>
              <span className="block text-[14.5px] font-semibold">Passer à la révision</span>
              <span className="block text-[12.5px] text-muted">
                {due > 0 ? `${due} cartes vous attendent` : "Rien à revoir pour l’instant"}
              </span>
            </span>
          </span>
          <ArrowRight size={16} className="shrink-0 text-muted" aria-hidden />
        </button>
      </div>
    </Screen>
  );
}

/* ------------------------------------------------------------------ */
/* Briques                                                             */
/* ------------------------------------------------------------------ */

function Kpi({
  label,
  value,
  hint,
  accent = false,
}: {
  label: string;
  value: number | string;
  hint: string;
  accent?: boolean;
}) {
  return (
    <div>
      <p className={cn("text-[12px] font-medium", accent ? "text-accent-ink" : "text-muted")}>
        {label}
      </p>
      <p
        className={cn(
          "mt-1 font-serif text-[28px] font-semibold leading-none tabular-nums",
          accent ? "text-accent" : "text-ink",
        )}
      >
        {value}
      </p>
      <p className="mt-1.5 text-[12px] text-muted">{hint}</p>
    </div>
  );
}

function Panel({
  title,
  hint,
  children,
}: {
  title: string;
  hint: string;
  children: React.ReactNode;
}) {
  return (
    <section className="rounded-card border border-line bg-bg p-4">
      <div className="mb-3">
        <h2 className="text-[14px] font-semibold text-ink">{title}</h2>
        <p className="mt-0.5 text-[12px] leading-[17px] text-muted">{hint}</p>
      </div>
      {children}
    </section>
  );
}

function Empty({ children }: { children: React.ReactNode }) {
  return <p className="text-[13px] leading-[19px] text-muted">{children}</p>;
}
