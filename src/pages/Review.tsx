import { useMemo, useState } from "react";
import {
  ArrowRight,
  Library,
  Layers,
  Repeat,
  Folder,
  NotebookPen,
  SlidersHorizontal,
  Sparkles,
} from "lucide-react";
import { Screen } from "@/components/Layout";
import { TopBar } from "@/components/TopBar";
import { Hint } from "@/components/Hint";
import { useContentStore } from "@/stores/useContentStore";
import { useAppStore } from "@/stores/useAppStore";
import { reviewSettings } from "@/lib/scheduler";
import { allReviewItems, itemsInTarget, summarize, type ReviewTarget } from "@/lib/review";
import { useIsDesktop } from "@/lib/useMediaQuery";
import { cn } from "@/lib/utils";
import { DataTable } from "@/components/ui/data-table";
import { useViewNavigate } from "@/lib/useViewNavigate";

/**
 * Entrée de la révision : on **choisit la portée** avant de commencer.
 *
 * Pourquoi un écran d’entrée plutôt qu’une séance automatique : une séance qui
 * démarre sur « tout ce qui est dû » ne laisse aucune prise. Ici on peut
 * réviser un projet entier, un vault, ou une seule note Cornell — et voir,
 * avant de cliquer, combien de cartes cela représente.
 */
export default function Review() {
  const navigate = useViewNavigate();
  const notes = useContentStore((s) => s.notes);
  const questions = useContentStore((s) => s.questions);
  const links = useContentStore((s) => s.links);
  const cards = useContentStore((s) => s.cards);
  const zettel = useContentStore((s) => s.zettel);
  const vaults = useContentStore((s) => s.vaults);
  const projects = useContentStore((s) => s.projects);
  const settings = reviewSettings(useAppStore((s) => s.settings.review));
  const desktop = useIsDesktop();

  const [scope, setScope] = useState<"all" | "project" | "vault" | "note">("all");

  const items = useMemo(
    () =>
      allReviewItems({
        notes,
        questions,
        links,
        cards,
        zettel,
        vaults,
        projects,
      }),
    [notes, questions, links, cards, zettel, vaults, projects],
  );

  const now = new Date();
  /* Le compteur du haut décrit exactement ce que fera le bouton « Tout » :
     questions dues + fiches déjà travaillées. Les fiches neuves entrent par
     leur vault, pas par surprise. */
  const overall = summarize(itemsInTarget(items, { kind: "all" }), now);

  const byProject = useMemo(
    () =>
      projects
        .map((project) => ({
          target: { kind: "project", id: project.id } as ReviewTarget,
          label: project.name,
          hint: project.description ?? "",
          summary: summarize(
            items.filter((item) => item.projectId === project.id),
            now,
          ),
        }))
        .filter((row) => row.summary.total > 0),
    // `now` change à chaque rendu ; les compteurs n’en dépendent qu’au jour.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [projects, items],
  );

  const byVault = useMemo(
    () =>
      vaults
        .map((vault) => ({
          target: { kind: "vault", id: vault.id } as ReviewTarget,
          label: vault.name,
          hint: vault.note ?? "",
          summary: summarize(
            items.filter((item) => item.vaultId === vault.id),
            now,
          ),
        }))
        // Un vault sans fiche n’a rien à réviser : le montrer serait un
        // faux bouton. Il reste accessible depuis l’écran Vaults.
        .filter((row) => row.summary.total > 0),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [vaults, items],
  );

  const byNote = useMemo(
    () =>
      notes
        .filter((note) => !note.deletedAt)
        .map((note) => ({
          target: { kind: "note", id: note.id } as ReviewTarget,
          label: note.title,
          hint: note.collection,
          method: note.method,
          summary: summarize(
            items.filter((item) => item.noteId === note.id),
            now,
          ),
        }))
        .filter((row) => row.summary.total > 0)
        .sort((a, b) => b.summary.due - a.summary.due || b.summary.total - a.summary.total),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [notes, items],
  );

  const start = (target: ReviewTarget, mode: "due" | "all" = "due") => {
    const params = new URLSearchParams({ scope: target.kind });
    if (target.kind !== "all") params.set("id", target.id);
    params.set("mode", mode);
    navigate(`/review/session?${params.toString()}`);
  };

  const scopeOptions = [
    { value: "all" as const, label: "Tout" },
    { value: "project" as const, label: "Projet" },
    { value: "vault" as const, label: "Vault" },
    { value: "note" as const, label: "Note" },
  ];

  return (
    <Screen withNav className="screen-wide">
      <TopBar
        trail={[
          { label: "Einnote", to: "/" },
          {
            label: "Révision",
            icon: <Layers size={14} className="text-muted" aria-hidden />,
          },
        ]}
        right={
          <button
            type="button"
            onClick={() => navigate("/settings/review")}
            className="notion-btn"
          >
            <SlidersHorizontal size={14} aria-hidden />
            Réglages
          </button>
        }
      />

      <div className="notion-pg">
        <header className="mb-5">
          <div className="mb-2 flex h-12 w-12 items-center justify-center rounded-card bg-surface-2 text-accent">
            <Layers size={26} aria-hidden />
          </div>
          <h1 className="notion-h1">Réviser</h1>
          <p className="mt-1.5 max-w-[58ch] text-[14.5px] leading-[22px] text-muted">
            {overall.due > 0
              ? `${overall.due} carte${overall.due > 1 ? "s" : ""} à revoir aujourd’hui, dont ${overall.fresh} jamais vue${overall.fresh > 1 ? "s" : ""}. Choisissez ce que vous voulez travailler.`
              : "Rien n’est échu aujourd’hui. Vous pouvez tout de même réviser un projet, un vault ou une note — les intervalles seront recalculés normalement."}
          </p>
        </header>

        {/* Callout hero */}
        <section className="notion-callout mb-5 flex-wrap justify-between">
          <div className="min-w-0">
            <h2 className="text-[14.5px] font-semibold">Portée de la séance</h2>
            <p className="mt-0.5 text-[13px] text-muted">
              Un projet, un vault, une note — ou toutes les cartes dues.
            </p>
          </div>
          <button
            type="button"
            onClick={() => start({ kind: "all" }, overall.due > 0 ? "due" : "all")}
            className="notion-btn-primary shrink-0"
          >
            <Sparkles size={15} aria-hidden />
            {overall.due > 0
              ? `Réviser les ${overall.due} cartes dues`
              : `Réviser les ${overall.total} cartes`}
          </button>
        </section>

        <Hint
          hintId="reviser-deroule"
          href="/learn/t-reviser"
          hrefLabel="La leçon"
          className="mb-5"
        >
          Répondez de mémoire, retournez la carte, notez votre réponse : FSRS
          recalcule la date de retour.
        </Hint>

        {/* Onglets Notion de portée */}
        <div
          className="notion-views mb-4"
          role="group"
          aria-label="Portée de la révision"
        >
          {scopeOptions.map((option) => (
            <button
              key={option.value}
              type="button"
              onClick={() => setScope(option.value)}
              aria-pressed={scope === option.value}
              data-active={scope === option.value}
              className="notion-view-tab"
            >
              {option.label}
            </button>
          ))}
        </div>

        {scope === "all" && (
          <div>
            {byNote.length === 0 && byVault.length === 0 ? (
              <p className="py-6 text-center text-[13.5px] text-muted">
                Aucune carte ou question enregistrée pour l’instant.
              </p>
            ) : (
              <DataTable label="Cartes par note">
                <thead>
                  <tr>
                    <th>Cible</th>
                    <th>Type</th>
                    <th>Cartes</th>
                    <th>Maîtrise</th>
                    <th className="text-right">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {byNote.map((row) => {
                    const hasDue = row.summary.due > 0;
                    const pct = row.summary.total
                      ? Math.max(0, Math.round(((row.summary.total - row.summary.due) / row.summary.total) * 100))
                      : 100;
                    return (
                      <tr key={row.target.kind === "note" ? row.target.id : row.label}>
                        <td data-cell="row" className="font-medium text-ink">{row.label}</td>
                        <td data-label="Type">
                          <span className="notion-tag" data-tone="muted">
                            {row.hint || "Note"}
                          </span>
                        </td>
                        <td data-label="Cartes" className="tabular-nums text-muted">
                          {row.summary.total}
                          {hasDue ? ` · ${row.summary.due} due${row.summary.due > 1 ? "s" : ""}` : ""}
                        </td>
                        <td data-label="Maîtrise">
                          <div className="flex items-center gap-2">
                            <div className="notion-bar w-20">
                              <div className="notion-bar-fill" style={{ width: `${pct}%` }} />
                            </div>
                            <span className="text-[12px] tabular-nums text-muted">{pct} %</span>
                          </div>
                        </td>
                        <td data-label="Action" className="text-right">
                          <button
                            type="button"
                            onClick={() => start(row.target, hasDue ? "due" : "all")}
                            className="notion-btn"
                          >
                            {hasDue ? "Réviser" : "Tout revoir"}
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </DataTable>
            )}
          </div>
        )}

        {scope === "project" && (
          <ScopeList
            rows={byProject}
            icon={Folder}
            emptyLabel="Aucun projet ne contient encore de carte révisable."
            onStart={start}
          />
        )}
        {scope === "vault" && (
          <ScopeList
            rows={byVault}
            icon={Layers}
            emptyLabel="Aucun vault ne contient de fiche à réviser."
            onStart={start}
          />
        )}
        {scope === "note" && (
          <ScopeList
            rows={byNote}
            icon={NotebookPen}
            emptyLabel="Aucune note ne contient encore de question."
            onStart={start}
          />
        )}

        {overall.total > 0 && (
          <div className="mt-5 flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-line pt-3 text-[12.5px] text-muted">
            <span className="flex items-center gap-1.5">
              <Layers size={14} aria-hidden />
              {items.filter((item) => item.kind === "question").length} questions de notes
            </span>
            <span className="flex items-center gap-1.5">
              <Library size={14} aria-hidden />
              {items.filter((item) => item.kind === "fiche").length} fiches de vault
            </span>
            <span className="flex items-center gap-1.5">
              <Repeat size={14} aria-hidden />
              rétention visée {Math.round(settings.retention * 100)} %
            </span>
          </div>
        )}
      </div>
    </Screen>
  );
}

function ScopeList({
  rows,
  icon: Icon,
  emptyLabel,
  onStart,
}: {
  rows: {
    target: ReviewTarget;
    label: string;
    hint?: string;
    summary: { total: number; due: number; fresh: number };
  }[];
  icon: typeof Layers;
  emptyLabel: string;
  onStart: (target: ReviewTarget, mode?: "due" | "all") => void;
}) {
  if (rows.length === 0) {
    return <p className="py-6 text-center text-[13.5px] text-muted">{emptyLabel}</p>;
  }
  return (
    <DataTable label={emptyLabel} labelledBy="review-scope-title">
        <thead>
          <tr>
            <th>Nom</th>
            <th>Cartes</th>
            <th>Échéances</th>
            <th className="text-right">Action</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => {
            const hasDue = row.summary.due > 0;
            return (
              <tr key={`${row.target.kind}-${row.target.kind === "all" ? "all" : row.target.id}`}>
                <td data-cell="row">
                  <span className="flex items-center gap-2 font-medium text-ink">
                    <Icon size={16} className="shrink-0 text-accent" aria-hidden />
                    <span className="truncate">{row.label}</span>
                  </span>
                </td>
                <td data-label="Cartes" className="tabular-nums text-muted">
                  {row.summary.total} carte{row.summary.total > 1 ? "s" : ""}
                </td>
                <td data-label="Échéances">
                  {hasDue ? (
                    <span className="notion-tag font-semibold" data-tone="accent">
                      {row.summary.due} due{row.summary.due > 1 ? "s" : ""}
                    </span>
                  ) : (
                    <span className="text-[12.5px] text-muted">Aucune due</span>
                  )}
                </td>
                <td data-label="Action" className="text-right">
                  <button
                    type="button"
                    onClick={() => onStart(row.target, hasDue ? "due" : "all")}
                    className="notion-btn-primary"
                  >
                    {hasDue ? "Réviser" : "Tout revoir"}
                  </button>
                </td>
              </tr>
            );
          })}
        </tbody>
    </DataTable>
  );
}
