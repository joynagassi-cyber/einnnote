import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import {
  ArrowRight,
  FolderPlus,
  Folder,
  Waypoints,
  Search,
  SquarePen,
  Pencil,
  LayoutGrid,
  Layers,
  X,
} from "lucide-react";
import { EmptyState, Screen } from "@/components/Layout";
import { TopBar } from "@/components/TopBar";
import { Hint } from "@/components/Hint";
import { ProjectSheet } from "@/components/spaces/ProjectSheet";
import { useContentStore } from "@/stores/useContentStore";
import { allReviewItems, itemsInTarget, summarize } from "@/lib/review";
import { timeAgo } from "@/lib/time";
import { cn } from "@/lib/utils";
import { DataTable } from "@/components/ui/data-table";
import { useViewNavigate } from "@/lib/useViewNavigate";

/**
 * Espaces — **la seule page de la hiérarchie**.
 *
 * Avant, trois pages se partageaient le même sujet : « Projets » listait les
 * projets, « Vaults » listait les vaults de tous les projets, « Espaces »
 * expliquait la structure. Trois endroits pour un seul objet, donc trois
 * chemins possibles et aucune évidence. Il n'en reste qu'un :
 *
 *     Espaces → un projet → ses vaults → le vault → ses fiches
 *
 * Chaque niveau est une adresse (`/spaces`, `/spaces/:id`, `/vault/:id`) : le
 * retour du navigateur, un lien partagé et un signet fonctionnent, et la page
 * où l'on est dit toujours dans quoi on est.
 */
export default function Spaces() {
  const navigate = useViewNavigate();
  const projects = useContentStore((s) => s.projects);
  const vaults = useContentStore((s) => s.vaults);
  const zettel = useContentStore((s) => s.zettel);
  const notes = useContentStore((s) => s.notes);
  const questions = useContentStore((s) => s.questions);
  const links = useContentStore((s) => s.links);
  const cards = useContentStore((s) => s.cards);

  /* Le bouton flottant navigue vers `/spaces?new=1` : la feuille est déjà
     ouverte en arrivant, il n'y a plus qu'à taper le nom. */
  const [params, setParams] = useSearchParams();
  const [sheetOpen, setSheetOpen] = useState(params.get("new") === "1");
  const [renameId, setRenameId] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<"recent" | "name" | "notes" | "due">("recent");
  const [status, setStatus] = useState<"all" | "due" | "active" | "empty">("all");

  /* Le bouton flottant navigue vers la même adresse avec `?new=1` : la page ne
     se remonte pas, donc l’état doit suivre le paramètre et pas seulement le
     premier rendu. */
  useEffect(() => {
    if (params.get("new") === "1") setSheetOpen(true);
  }, [params]);

  const closeSheet = () => {
    setSheetOpen(false);
    if (params.get("new")) {
      const next = new URLSearchParams(params);
      next.delete("new");
      setParams(next, { replace: true });
    }
  };

  const rows = useMemo(() => {
    const items = allReviewItems({
      notes,
      questions,
      links,
      cards,
      zettel,
      vaults,
      projects,
    });
    return projects.map((project) => {
      const owned = vaults.filter((vault) => vault.projectId === project.id);
      const vaultIds = new Set(owned.map((vault) => vault.id));
      const fiches = zettel.filter((card) => vaultIds.has(card.vaultId));
      const ownNotes = notes.filter(
        (note) => note.projectId === project.id && !note.deletedAt,
      );
      const dueCount = summarize(
        itemsInTarget(items, { kind: "project", id: project.id }),
      ).due;
      return {
        project,
        vaultCount: owned.length,
        noteCount: ownNotes.length,
        ficheCount: fiches.length,
        due: dueCount,
        last: [
          ...fiches.map((card) => card.updatedAt),
          ...ownNotes.map((note) => note.updatedAt),
        ].sort().pop(),
      };
    });
  }, [projects, vaults, zettel, notes, questions, links, cards]);

  const totalVaults = vaults.length;
  const totalFiches = zettel.length;

  /* Filtre et tri sont calculés, jamais figés : ce que la liste montre est
     exactement ce que la barre annonce. */
  const visibleRows = useMemo(() => {
    const needle = query.trim().toLowerCase();
    const filtered = rows.filter((row) => {
      if (needle) {
        const haystack = `${row.project.name} ${row.project.description ?? ""}`.toLowerCase();
        if (!haystack.includes(needle)) return false;
      }
      if (status === "due") return row.due > 0;
      if (status === "active") return row.noteCount > 0 || row.ficheCount > 0;
      if (status === "empty") return row.noteCount === 0 && row.ficheCount === 0;
      return true;
    });

    return [...filtered].sort((a, b) => {
      if (sort === "name") return a.project.name.localeCompare(b.project.name, "fr");
      if (sort === "notes") return b.noteCount - a.noteCount || b.ficheCount - a.ficheCount;
      if (sort === "due") return b.due - a.due || b.noteCount - a.noteCount;
      return (b.last ?? "").localeCompare(a.last ?? "") || a.project.name.localeCompare(b.project.name, "fr");
    });
  }, [rows, query, sort, status]);

  const filtering = query.trim().length > 0 || status !== "all" || sort !== "recent";

  return (
    <Screen withNav className="screen-wide">
      <TopBar
        trail={[
          { label: "Einnote", to: "/" },
          {
            label: "Espaces",
            icon: <LayoutGrid size={14} className="text-muted" aria-hidden />,
          },
        ]}
        right={
          <button
            type="button"
            onClick={() => setSheetOpen(true)}
            className="notion-btn-primary"
          >
            <FolderPlus size={14} aria-hidden />
            Nouvel espace
          </button>
        }
      />

      <div className="notion-pg">
        <header className="mb-4 flex flex-wrap items-end justify-between gap-3">
          <div>
            <div className="mb-2 flex h-12 w-12 items-center justify-center rounded-card bg-surface-2 text-accent">
              <LayoutGrid size={26} aria-hidden />
            </div>
            <h1 className="notion-h1">Espaces</h1>
          </div>
          <span className="text-[12.5px] text-muted">
            {projects.length} projet{projects.length > 1 ? "s" : ""} · {totalVaults} vault
            {totalVaults > 1 ? "s" : ""} · {totalFiches} fiche{totalFiches > 1 ? "s" : ""}
          </span>
        </header>

        {/* Une indication, une fois, puis le silence : la page se contente de
            montrer la hiérarchie réelle. L’explication complète est dans
            Apprendre, et nulle part ailleurs. */}
        <Hint
          hintId="spaces-hierarchie"
          href="/learn/x-1"
          hrefLabel="La leçon"
          className="mb-4"
        >
          Un projet contient des vaults — des catégories ; chaque vault range les
          notes de cette partie du sujet.
        </Hint>

        {rows.length === 0 ? (
          <EmptyState
            icon={LayoutGrid}
            title="Aucun projet"
            description="Créez un projet : il délimite un travail, puis se découpe en vaults."
            action={
              <button type="button" className="notion-btn-primary" onClick={() => setSheetOpen(true)}>
                <FolderPlus size={15} /> Créer un projet
              </button>
            }
          />
        ) : (
          <>
            <div className="mb-3 flex flex-wrap items-center gap-2" role="search">
              <div className="relative min-w-0 flex-1 sm:max-w-[260px]">
                <Search
                  size={15}
                  aria-hidden
                  className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted"
                />
                <input
                  type="search"
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  aria-label="Rechercher un projet"
                  placeholder="Rechercher un projet"
                  className="field h-9 pl-8 pr-8 text-[13px]"
                />
                {query && (
                  <button
                    type="button"
                    onClick={() => setQuery("")}
                    aria-label="Effacer la recherche"
                    className="absolute right-1 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-rect text-muted hover:bg-surface-2 hover:text-ink"
                  >
                    <X size={13} />
                  </button>
                )}
              </div>

              <label className="sr-only" htmlFor="spaces-sort">
                Trier les projets
              </label>
              <select
                id="spaces-sort"
                value={sort}
                onChange={(event) => setSort(event.target.value as typeof sort)}
                className="field field-fit h-9 w-auto min-w-[162px] pr-7 text-[12.5px]"
              >
                <option value="recent">Modifié récemment</option>
                <option value="name">Nom A → Z</option>
                <option value="notes">Nombre de notes</option>
                <option value="due">À revoir d’abord</option>
              </select>

              <span className="ml-auto text-[12px] tabular-nums text-muted" aria-live="polite">
                {visibleRows.length} sur {rows.length} projet{rows.length > 1 ? "s" : ""}
              </span>
              {filtering && (
                <button
                  type="button"
                  onClick={() => {
                    setQuery("");
                    setSort("recent");
                    setStatus("all");
                  }}
                  className="text-[12px] font-semibold text-accent hover:underline"
                >
                  Réinitialiser
                </button>
              )}
            </div>

            <div className="notion-views mb-4" role="group" aria-label="Filtrer les projets">
              {([
                { id: "all", label: "Tous" },
                { id: "due", label: "À réviser" },
                { id: "active", label: "Actifs" },
                { id: "empty", label: "Vides" },
              ] as const).map((chip) => (
                <button
                  key={chip.id}
                  type="button"
                  onClick={() => setStatus(chip.id)}
                  aria-pressed={status === chip.id}
                  data-active={status === chip.id}
                  className="notion-view-tab"
                >
                  {chip.label}
                </button>
              ))}
            </div>

            {visibleRows.length === 0 ? (
              <p className="mt-4 rounded-rect border border-dashed border-line-strong px-4 py-8 text-center text-[13.5px] text-muted">
                Aucun projet ne correspond à ces filtres.
              </p>
            ) : (
              <div>
                <DataTable label="Tableau des espaces">
                  <thead>
                    <tr>
                      <th>Nom</th>
                      <th>Coffres</th>
                      <th>Notes</th>
                      <th>Fiches</th>
                      <th>À revoir</th>
                      <th className="text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {visibleRows.map((row) => (
                      <tr key={row.project.id}>
                        <td data-cell="row">
                          <button
                            type="button"
                            onClick={() => navigate(`/spaces/${row.project.id}`)}
                            aria-label={`Ouvrir le projet ${row.project.name}`}
                            className="flex w-full items-center gap-2.5 text-left"
                          >
                            <Folder size={16} className="shrink-0 text-accent" aria-hidden />
                            <span className="min-w-0">
                              <span className="block truncate font-medium text-ink hover:underline">
                                {row.project.name}
                              </span>
                              <span className="block truncate text-[12px] text-muted">
                                {row.project.description || (row.last ? `Modifié ${timeAgo(row.last)}` : "Sans description")}
                              </span>
                            </span>
                          </button>
                        </td>
                        <td data-label="Coffres">
                          <span
                            className="notion-tag"
                            data-tone={row.vaultCount > 0 ? "accent" : "muted"}
                          >
                            {row.vaultCount} vault{row.vaultCount > 1 ? "s" : ""}
                          </span>
                        </td>
                        <td data-label="Notes" className="tabular-nums text-muted">
                          {row.noteCount} note{row.noteCount > 1 ? "s" : ""}
                        </td>
                        <td data-label="Fiches" className="tabular-nums text-muted">
                          {row.ficheCount} fiche{row.ficheCount > 1 ? "s" : ""}
                        </td>
                        <td data-label="À revoir">
                          {row.due > 0 ? (
                            <span className="notion-tag font-semibold" data-tone="accent">
                              {row.due} à revoir
                            </span>
                          ) : (
                            <span className="text-[12.5px] text-muted">À jour</span>
                          )}
                        </td>
                        <td data-label="Actions" className="text-right">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => navigate(`/spaces/${row.project.id}/graph`)}
                              aria-label={`Graphe du projet ${row.project.name}`}
                              className="notion-btn min-h-[28px] px-2 py-0.5 text-[12px] text-muted"
                            >
                              <Waypoints size={14} aria-hidden />
                              Graphe
                            </button>
                            <button
                              type="button"
                              onClick={() => setRenameId(row.project.id)}
                              aria-label={`Renommer le projet ${row.project.name}`}
                              className="notion-btn min-h-[28px] px-2 py-0.5 text-muted"
                            >
                              <Pencil size={14} aria-hidden />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </DataTable>
              </div>
            )}
          </>
        )}
      </div>

      <ProjectSheet open={sheetOpen} onClose={closeSheet} />
      <ProjectSheet
        open={Boolean(renameId)}
        onClose={() => setRenameId(null)}
        projectId={renameId ?? undefined}
      />
    </Screen>
  );
}
