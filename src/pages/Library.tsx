import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import {
  ArrowRight,
  Books,
  CaretRight,
  Eye,
  Faders,
  ListBullets,
  MagnifyingGlass,
  NotePencil,
  Plus,
  SquaresFour,
  Table,
  X,
} from "@phosphor-icons/react";
import { EmptyState, Screen, Sheet } from "@/components/Layout";
import { TopBar } from "@/components/TopBar";
import { NoteIconView } from "@/components/note/NoteIconView";
import { useContentStore, noteText } from "@/stores/useContentStore";
import { useLibraryFilters } from "@/stores/useLibraryFilters";
import { useAppStore } from "@/stores/useAppStore";
import { BackupReminder } from "@/components/StorageGuard";
import { ReviewReminder } from "@/components/ReviewReminder";
import { NotePreview } from "@/components/NotePreview";
import { ProjectsSheet } from "@/components/ProjectSwitcher";
import { DisplayMenu } from "@/components/DisplayMenu";
import {
  columnsFor,
  gridStyle,
  groupItems,
  sortItems,
  type DisplayFields,
} from "@/lib/display";
import { useSurfacePrefs } from "@/stores/useDisplayStore";
import { useIsDesktop } from "@/lib/useMediaQuery";
import { FOCUS_SEARCH_EVENT } from "@/lib/useDesktopShortcuts";
import { estimateMinutes } from "@/lib/scheduler";
import { dueReviewCount } from "@/lib/review";
import { METHODS, METHOD_ORDER } from "@/lib/methods";
import { timeAgo } from "@/lib/time";
import { cn } from "@/lib/utils";
import {
  ACTIVITY_LABELS,
  DEFAULT_FILTERS,
  REVIEW_LABELS,
  SCOPE_LABELS,
  STATUS_LABELS,
  activeChips,
  activeFilterCount,
  collectionsOf,
  countNotes,
  facetCounts,
  filterNotes,
  hasConstraints,
  noteStats,
  tagsOf,
  toggleValue,
  type ActivityFilter,
  type LibraryFilters,
  type LibrarySource,
  type ReviewFilter,
  type SearchScope,
} from "@/lib/libraryFilters";
import type { Method, Note, NoteStatus } from "@/types";

export default function Library() {
  const navigate = useNavigate();
  const notes = useContentStore((s) => s.notes);
  const questions = useContentStore((s) => s.questions);
  const links = useContentStore((s) => s.links);
  const cards = useContentStore((s) => s.cards);
  const zettel = useContentStore((s) => s.zettel);
  const vaults = useContentStore((s) => s.vaults);
  const mindmaps = useContentStore((s) => s.mindmaps);
  const projects = useContentStore((s) => s.projects);
  const activeProjectId = useAppStore((s) => s.activeProjectId);
  const setActiveProject = useAppStore((s) => s.setActiveProject);

  const filters = useLibraryFilters((s) => s.filters);
  const setFilters = useLibraryFilters((s) => s.setFilters);
  const resetFilters = useLibraryFilters((s) => s.reset);
  const [sheetOpen, setSheetOpen] = useState(false);
  /* Aperçu d’une note depuis la grille, sans quitter la bibliothèque. */
  const [peek, setPeek] = useState<Note | null>(null);
  /* « / » en bureau : le curseur va directement dans la recherche. */
  const searchRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    const focusSearch = () => {
      searchRef.current?.focus();
      searchRef.current?.select();
    };
    document.addEventListener(FOCUS_SEARCH_EVENT, focusSearch);
    return () => document.removeEventListener(FOCUS_SEARCH_EVENT, focusSearch);
  }, []);
  const [projectsOpen, setProjectsOpen] = useState(false);
  /* `/‑?project=` : arriver depuis un projet filtre la bibliothèque sur lui.
     Le filtre vit dans le magasin, l’adresse ne fait que le poser. */
  const [search] = useSearchParams();
  useEffect(() => {
    const target = search.get("project");
    if (target) setActiveProject(target);
  }, [search, setActiveProject]);

  /* Le projet ouvert agit comme un périmètre, avant les filtres :
     les compteurs, les facettes et la recherche restent cohérents. */
  const scopedNotes = useMemo(
    () =>
      activeProjectId
        ? notes.filter((note) => note.projectId === activeProjectId)
        : notes,
    [notes, activeProjectId],
  );

  const source: LibrarySource = useMemo(
    () => ({
      notes: scopedNotes,
      questions,
      cards,
      mindmaps,
      zettel,
      vaults,
    }),
    [scopedNotes, questions, cards, mindmaps, zettel, vaults],
  );

  const live = useMemo(
    () => scopedNotes.filter((note) => !note.deletedAt),
    [scopedNotes],
  );
  const filtered = useMemo(() => filterNotes(source, filters), [source, filters]);
  const resultCount = useMemo(() => countNotes(source, filters), [source, filters]);

  const statsById = useMemo(() => {
    const map = new Map<string, ReturnType<typeof noteStats>>();
    for (const note of live) map.set(note.id, noteStats(note, source));
    return map;
  }, [live, source]);

  const due = useMemo(
    () => dueReviewCount({ notes, questions, links, cards, zettel, vaults, projects }),
    [notes, questions, links, cards, zettel, vaults, projects],
  );
  /* Affichage : le menu écrit ici, l’écran obéit (vue, colonnes, groupes, tri). */
  const { prefs: display, set: setDisplay } = useSurfacePrefs("library");
  const desktop = useIsDesktop();
  const fields: DisplayFields<Note> = useMemo(
    () => ({
      title: { label: "Titre", value: (note) => note.title },
      updated: { label: "Modifié", value: (note) => note.updatedAt, type: "date" },
      created: { label: "Créé", value: (note) => note.createdAt, type: "date" },
      method: { label: "Méthode", value: (note) => METHODS[note.method].label },
      status: { label: "Statut", value: (note) => STATUS_LABELS[note.status] },
      collection: {
        label: "Collection",
        value: (note) => note.collection || "Sans collection",
      },
      project: {
        label: "Projet",
        value: (note) =>
          projects.find((project) => project.id === note.projectId)?.name ??
          "Sans projet",
      },
      due: {
        label: "Cartes à revoir",
        value: (note) => statsById.get(note.id)?.due ?? 0,
        type: "number",
      },
      questions: {
        label: "Questions",
        value: (note) => statsById.get(note.id)?.questions ?? 0,
        type: "number",
      },
      nextDue: {
        label: "Prochaine échéance",
        value: (note) =>
          statsById.get(note.id)?.nextDue ?? "9999-12-31T00:00:00.000Z",
        type: "date",
      },
    }),
    [projects, statsById],
  );

  const ordered = useMemo(
    () => sortItems(filtered, fields, [display.sortBy, display.thenBy]),
    [filtered, fields, display.sortBy, display.thenBy],
  );
  const sections = useMemo(
    () => groupItems(ordered, fields, display.groupBy),
    [ordered, fields, display.groupBy],
  );

  const chips = activeChips(filters, (method) => METHODS[method].label);
  const activeCount = activeFilterCount(filters);
  const constrained = hasConstraints(filters);

  const detail = (note: Note) => {
    const stats = statsById.get(note.id);
    const parts: string[] = [];
    if (stats && stats.due > 0) parts.push(`${stats.due} à revoir`);
    if (note.method === "mindmap") {
      const nodes = mindmaps.find((m) => m.noteId === note.id)?.nodes.length ?? 0;
      parts.push(`${nodes} nœud${nodes > 1 ? "s" : ""}`);
    } else if (note.method === "zettelkasten") {
      const vault = vaults.find((v) => v.id === note.vaultId);
      const count = zettel.filter((c) => c.vaultId === note.vaultId).length;
      if (vault) parts.push(`vault ${vault.name}`);
      parts.push(`${count} carte${count > 1 ? "s" : ""}`);
    } else if (stats && stats.questions > 0) {
      parts.push(`${stats.questions} question${stats.questions > 1 ? "s" : ""}`);
    }
    if (note.method !== "zettelkasten") parts.push(timeAgo(note.updatedAt));
    return parts.join(" · ");
  };

  /* Aperçu du fichier : texte des blocs, sinon titres des nœuds / cartes */
  const preview = (note: Note) => {
    const text = noteText(note).replace(/\s+/g, " ").trim();
    if (text) return text;
    if (note.method === "mindmap") {
      const map = mindmaps.find((m) => m.noteId === note.id);
      const titles = (map?.nodes ?? []).slice(0, 4).map((node) => node.text);
      if (titles.length) return titles.join(" · ");
    }
    if (note.method === "zettelkasten") {
      const titles = zettel
        .filter((card) => card.vaultId === note.vaultId)
        .slice(0, 4)
        .map((card) => card.title);
      if (titles.length) return titles.join(" · ");
    }
    return "Note vide. Touchez pour écrire la première idée.";
  };

  const openNote = (note: Note) => {
    if (note.method === "mindmap" && note.mindmapId) {
      navigate(`/mindmap/${note.mindmapId}`);
    } else if (note.method === "zettelkasten" && note.vaultId) {
      navigate(`/vault/${note.vaultId}/fiches`);
    } else {
      navigate(`/note/${note.id}`);
    }
  };

  return (
    <Screen withNav className="screen-wide">
      <TopBar
        trail={[
          { label: "Einnote", to: "/" },
          {
            label: "Bibliothèque",
            icon: <Books size={14} weight="duotone" className="text-muted" aria-hidden />,
          },
        ]}
        right={
          <button
            type="button"
            onClick={() => navigate("/new")}
            className="notion-btn-primary"
          >
            <Plus size={14} weight="bold" aria-hidden />
            Nouvelle
          </button>
        }
      />

      <div className="mx-auto flex w-full max-w-[1160px] flex-1 items-start gap-8 px-4 py-6 sm:px-8 lg:py-9">
        <div className="min-w-0 flex-1">
          <header className="mb-5">
            <div className="mb-2 flex h-12 w-12 items-center justify-center rounded-card bg-surface-2 text-accent">
              <Books size={28} weight="duotone" aria-hidden />
            </div>
            <h1 className="notion-h1">Bibliothèque</h1>
            <p className="mt-1 text-[13.5px] text-muted" data-testid="library-count">
              {constrained
                ? `${filtered.length} sur ${live.length} note${live.length > 1 ? "s" : ""}`
                : `${live.length} note${live.length > 1 ? "s" : ""}`}
            </p>
          </header>

          {due > 0 ? (
            <section
              aria-label="Révisions du jour"
              className="notion-callout mb-5 justify-between"
            >
              <div className="min-w-0">
                <div className="text-[14.5px] font-semibold">
                  {due} carte{due > 1 ? "s" : ""} à revoir
                </div>
                <div className="mt-0.5 text-[13px] text-muted">
                  Environ {estimateMinutes(due)} minutes aujourd’hui
                </div>
              </div>
              <button
                type="button"
                onClick={() => navigate("/review")}
                className="notion-btn-primary shrink-0"
              >
                Commencer
              </button>
            </section>
          ) : (
            <section
              aria-label="Révisions du jour"
              className="notion-callout mb-5 justify-between"
            >
              <div>
                <div className="text-[14.5px] font-semibold">Tout est à jour</div>
                <div className="mt-0.5 text-[13px] text-muted">
                  Vos prochaines cartes reviennent bientôt.
                </div>
              </div>
              <ArrowRight size={17} className="shrink-0 text-muted" aria-hidden="true" />
            </section>
          )}

          <div className="mb-4 empty:hidden">
            <ReviewReminder />
            <BackupReminder compact refreshKey={notes.length + zettel.length} />
          </div>

          {/* Périmètre : tous les projets ou un seul */}
          {projects.length > 1 && (
            <div
              className="mb-3 flex flex-wrap items-center gap-1.5"
              role="group"
              aria-label="Projet"
            >
              <button
                type="button"
                onClick={() => setActiveProject(null)}
                aria-pressed={activeProjectId === null}
                className={cn(
                  "notion-btn text-[12.5px]",
                  activeProjectId === null && "border-accent bg-accent-soft text-accent-ink",
                )}
              >
                Tous les projets
              </button>
              {projects.map((project) => (
                <button
                  key={project.id}
                  type="button"
                  onClick={() => setActiveProject(project.id)}
                  aria-pressed={activeProjectId === project.id}
                  className={cn(
                    "notion-btn text-[12.5px]",
                    activeProjectId === project.id &&
                      "border-accent bg-accent-soft text-accent-ink",
                  )}
                >
                  {project.name}
                </button>
              ))}
              <button
                type="button"
                onClick={() => setProjectsOpen(true)}
                aria-label="Gérer les projets"
                className="notion-btn text-[12.5px] text-accent"
              >
                + Projet
              </button>
              <ProjectsSheet open={projectsOpen} onClose={() => setProjectsOpen(false)} />
            </div>
          )}

          {/* Barre de recherche Notion + onglets de vue */}
          <div className="mb-3 flex flex-col gap-2.5">
            <div className="relative">
              <MagnifyingGlass
                size={16}
                aria-hidden="true"
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted"
              />
              <input
                ref={searchRef}
                type="search"
                value={filters.query}
                onChange={(event) =>
                  setFilters((current) => ({ ...current, query: event.target.value }))
                }
                aria-label="Rechercher dans les notes"
                placeholder="Rechercher dans les notes"
                className="field h-9 pl-9 pr-9 text-[13.5px]"
              />
              {filters.query && (
                <button
                  type="button"
                  aria-label="Effacer la recherche"
                  onClick={() => setFilters((current) => ({ ...current, query: "" }))}
                  className="absolute right-1.5 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-rect text-muted hover:bg-surface-2 hover:text-ink"
                >
                  <X size={14} weight="bold" />
                </button>
              )}
            </div>

            <div className="notion-views justify-between">
              <div role="tablist" aria-label="Vue de la bibliothèque" className="flex items-center gap-1">
                <button
                  type="button"
                  role="tab"
                  aria-selected={display.view === "grid"}
                  onClick={() => setDisplay({ view: "grid" })}
                  className="notion-view-tab"
                >
                  <SquaresFour size={15} weight={display.view === "grid" ? "fill" : "regular"} aria-hidden />
                  Galerie
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={display.view === "table"}
                  onClick={() => setDisplay({ view: "table" })}
                  className="notion-view-tab"
                >
                  <Table size={15} weight={display.view === "table" ? "fill" : "regular"} aria-hidden />
                  Tableau
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={display.view === "list"}
                  onClick={() => setDisplay({ view: "list" })}
                  className="notion-view-tab"
                >
                  <ListBullets size={15} weight={display.view === "list" ? "fill" : "regular"} aria-hidden />
                  Liste
                </button>
              </div>

              <div className="flex items-center gap-1.5 pb-1">
                {!desktop && (
                  <button
                    type="button"
                    onClick={() => setSheetOpen(true)}
                    data-active={activeCount > 0}
                    aria-haspopup="dialog"
                    className={cn(
                      "notion-btn text-[12.5px]",
                      activeCount > 0 && "border-accent bg-accent-soft text-accent-ink",
                    )}
                  >
                    <Faders size={14} weight="bold" aria-hidden="true" />
                    Filtres
                    {activeCount > 0 && (
                      <span className="ml-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-accent px-1 text-[10.5px] font-bold leading-none text-on-accent">
                        {activeCount}
                      </span>
                    )}
                  </button>
                )}
                <DisplayMenu
                  surface="library"
                  views={[
                    { value: "grid", label: "Grille", hint: "Vignettes côte à côte" },
                    { value: "table", label: "Tableau", hint: "Base de données" },
                    { value: "list", label: "Liste", hint: "Une ligne par note" },
                  ]}
                  columns={{
                    min: 1,
                    max: 4,
                    fallback: 2,
                    autoHint: "Automatique : 2 sur téléphone, 3 en bureau.",
                  }}
                  groupOptions={[
                    { value: "project", label: "Projet" },
                    { value: "method", label: "Méthode" },
                    { value: "status", label: "Statut" },
                    { value: "collection", label: "Collection" },
                    { value: "due", label: "Cartes à revoir" },
                    { value: "questions", label: "Nombre de questions" },
                  ]}
                  sortOptions={[
                    { value: "updated", label: "Modifié récemment" },
                    { value: "created", label: "Date de création" },
                    { value: "title", label: "Titre A → Z" },
                    { value: "due", label: "Cartes à revoir" },
                    { value: "nextDue", label: "Prochaine échéance" },
                    { value: "questions", label: "Nombre de questions" },
                    { value: "method", label: "Méthode" },
                    { value: "collection", label: "Collection" },
                  ]}
                />
              </div>
            </div>
          </div>

          {chips.length > 0 && (
            <div className="mb-3 flex flex-wrap items-center gap-1.5">
              {chips.map((chip) => (
                <button
                  key={chip.key}
                  type="button"
                  aria-label={`Retirer le filtre ${chip.label}`}
                  onClick={() => setFilters((current) => chip.clear(current))}
                  className="notion-tag border border-accent/40 bg-accent-soft text-accent-ink hover:opacity-85"
                >
                  {chip.label}
                  <X size={11} weight="bold" aria-hidden="true" />
                </button>
              ))}
              <button
                type="button"
                onClick={resetFilters}
                className="px-2 py-1 text-[12px] font-medium text-muted underline-offset-2 hover:text-ink hover:underline"
              >
                Tout effacer
              </button>
            </div>
          )}

          {sections.map((section) => {
            const columns = columnsFor(display, {
              fallback: desktop ? 3 : 2,
              min: 1,
              max: 4,
            });
            return (
              <section key={section.key} className="mt-4" aria-label={section.label || undefined}>
                {section.label && (
                  <h2 className="mb-2 flex items-center gap-2 text-[12px] font-semibold uppercase tracking-wide text-muted">
                    {section.label}
                    <span className="notion-tag text-[11px] tabular-nums" data-tone="muted">
                      {section.items.length}
                    </span>
                  </h2>
                )}

                {display.view === "table" ? (
                  <div className="overflow-x-auto pb-4">
                    <table className="notion-tbl">
                      <thead>
                        <tr>
                          <th>Nom</th>
                          <th>Méthode</th>
                          <th>Collection</th>
                          <th>Révision</th>
                        </tr>
                      </thead>
                      <tbody>
                        {section.items.map((note) => {
                          const stats = statsById.get(note.id);
                          return (
                            <tr key={note.id}>
                              <td>
                                <button
                                  type="button"
                                  onClick={() => openNote(note)}
                                  aria-label={`Ouvrir « ${note.title} »`}
                                  className="flex w-full items-center gap-2 text-left font-medium text-ink hover:underline"
                                >
                                  <NoteIconView icon={note.icon} method={note.method} size={15} />
                                  <span className="truncate">{note.title}</span>
                                </button>
                              </td>
                              <td>
                                <span
                                  className="notion-tag"
                                  data-tone={note.method === "cornell" ? "accent" : "muted"}
                                >
                                  {METHODS[note.method].label}
                                </span>
                              </td>
                              <td className="text-muted">
                                {note.collection || "Sans collection"}
                              </td>
                              <td
                                className={cn(
                                  "text-[12.5px]",
                                  stats && stats.due > 0
                                    ? "font-semibold text-accent-ink"
                                    : "text-muted",
                                )}
                              >
                                {detail(note)}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <ul
                    className={cn(
                      display.view === "grid"
                        ? "notion-gal pb-4"
                        : "notion-list pb-4",
                    )}
                    style={
                      display.view === "grid" && display.columns !== "auto"
                        ? gridStyle(columns)
                        : undefined
                    }
                  >
                    {section.items.map((note) => {
                      const stats = statsById.get(note.id);
                      return (
                        <li
                          key={note.id}
                          className={cn(
                            "group/peek relative",
                            display.view === "grid" && "h-full",
                          )}
                        >
                          <button
                            type="button"
                            onClick={() => openNote(note)}
                            aria-label={`Ouvrir « ${note.title} »`}
                            className={cn(
                              display.view === "grid"
                                ? "notion-gal-card h-full w-full"
                                : "notion-list-row",
                            )}
                          >
                            {display.view === "list" ? (
                              <>
                                <NoteIconView icon={note.icon} method={note.method} size={16} />
                                <span className="min-w-0 flex-1 truncate font-medium text-[14px] text-ink">
                                  {note.title}
                                </span>
                                <span
                                  className="notion-tag shrink-0"
                                  data-tone={note.method === "cornell" ? "accent" : "muted"}
                                >
                                  {METHODS[note.method].label}
                                </span>
                                <span className="hidden truncate text-[12.5px] text-muted md:inline">
                                  {note.collection}
                                </span>
                                <span
                                  className={cn(
                                    "hidden shrink-0 text-[12px] sm:inline",
                                    stats && stats.due > 0
                                      ? "font-semibold text-accent-ink"
                                      : "text-muted",
                                  )}
                                >
                                  {detail(note)}
                                </span>
                                <CaretRight
                                  size={13}
                                  className="shrink-0 text-muted"
                                  aria-hidden
                                />
                              </>
                            ) : (
                              <>
                                <span className="notion-gal-thumb block w-full">
                                  <span className="line-clamp-4">{preview(note)}</span>
                                </span>

                                <span className="notion-gal-body">
                                  <span className="flex items-start gap-2">
                                    <span className="mt-0.5 shrink-0">
                                      <NoteIconView
                                        icon={note.icon}
                                        method={note.method}
                                        size={16}
                                      />
                                    </span>
                                    <span className="line-clamp-2 font-serif text-[15px] font-semibold leading-[20px] text-ink">
                                      {note.title}
                                    </span>
                                  </span>

                                  <span className="mt-auto flex flex-wrap items-center gap-1.5 pt-1">
                                    <span
                                      className="notion-tag"
                                      data-tone={note.method === "cornell" ? "accent" : "muted"}
                                    >
                                      {METHODS[note.method].label}
                                    </span>
                                    {note.collection && (
                                      <span className="truncate text-[11.5px] text-muted">
                                        {note.collection}
                                      </span>
                                    )}
                                  </span>

                                  <span
                                    className={cn(
                                      "truncate pr-16 text-[11.5px]",
                                      stats && stats.due > 0
                                        ? "font-semibold text-accent-ink"
                                        : "text-muted",
                                    )}
                                  >
                                    {detail(note)}
                                  </span>
                                </span>
                              </>
                            )}
                          </button>

                          {display.view === "grid" && (
                            <button
                              type="button"
                              onClick={() => setPeek(note)}
                              aria-label={`Aperçu de « ${note.title} »`}
                              className="notion-btn absolute bottom-2.5 right-2.5 z-10 min-h-[28px] px-2 py-0.5 text-[11.5px] transition-opacity focus-visible:opacity-100 md:opacity-0 md:group-hover/peek:opacity-100"
                            >
                              <Eye size={13} weight="duotone" aria-hidden />
                              Aperçu
                            </button>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                )}
              </section>
            );
          })}

          {filtered.length === 0 && (
            <EmptyState
              icon={NotePencil}
              title={constrained ? "Aucune note ne correspond" : "Aucune note ici"}
              description={
                constrained
                  ? "Élargissez un critère : méthode, collection, révision ou période."
                  : "Commencez une note : choisissez la méthode selon votre besoin."
              }
              action={
                <button
                  type="button"
                  className="notion-btn-primary"
                  onClick={() =>
                    constrained ? setFilters(DEFAULT_FILTERS) : navigate("/new")
                  }
                >
                  {constrained ? "Effacer les filtres" : "Nouvelle note"}
                </button>
              }
            />
          )}
        </div>

        {/* Bureau : colonne de filtres latérale discrète style Notion */}
        {desktop && (
          <aside
            className="library-filters border-l border-line pl-6"
            aria-label="Filtres"
          >
            <div className="flex items-baseline justify-between gap-2">
              <h2 className="text-[13px] font-semibold uppercase tracking-wide text-muted">
                Filtres
              </h2>
              {activeCount > 0 && (
                <button
                  type="button"
                  onClick={resetFilters}
                  className="text-[12px] font-semibold text-accent hover:underline"
                >
                  Effacer
                </button>
              )}
            </div>
            <p className="mb-4 mt-1 text-[12px] text-muted">
              {constrained
                ? `${filtered.length} sur ${live.length} note${live.length > 1 ? "s" : ""}`
                : `${live.length} note${live.length > 1 ? "s" : ""}`}
            </p>
            <FilterPanel
              source={source}
              filters={filters}
              onChange={setFilters}
            />
          </aside>
        )}
      </div>

      {!desktop && (
        <FilterSheet
          open={sheetOpen}
          onClose={() => setSheetOpen(false)}
          source={source}
          filters={filters}
          onChange={setFilters}
          resultCount={resultCount}
        />
      )}
    <Sheet
      open={peek !== null}
      onClose={() => setPeek(null)}
      title={peek ? peek.title : undefined}
      size="wide"
    >
      {peek && (
        <div>
          <p className="mb-3 flex flex-wrap items-center gap-x-2 gap-y-1 text-[12.5px] text-muted">
            <span className="rounded-full bg-accent-soft px-2 py-0.5 font-semibold text-accent-ink">
              {METHODS[peek.method].label}
            </span>
            <span>{peek.collection || "Sans collection"}</span>
            <span aria-hidden>·</span>
            <span>{detail(peek)}</span>
          </p>
          <div className="rounded-card border border-line bg-surface px-4 py-3.5">
            <NotePreview note={peek} />
          </div>
          <div className="mt-4 flex flex-col gap-2 sm:flex-row">
            <button
              type="button"
              className="btn-primary flex-1"
              onClick={() => {
                const target = peek;
                setPeek(null);
                openNote(target);
              }}
            >
              Ouvrir la note
            </button>
            <button
              type="button"
              className="btn-secondary flex-1"
              onClick={() => {
                const target = peek;
                setPeek(null);
                navigate(`/review/session?scope=note&id=${target.id}&mode=all`);
              }}
            >
              Réviser cette note
            </button>
          </div>
        </div>
      )}
    </Sheet>

    </Screen>
  );
}

/* ------------------------------------------------------------------ */
/* Panneau de filtres                                                  */
/* ------------------------------------------------------------------ */

/** Le corps des filtres, partagé par la colonne bureau et la feuille mobile. */
function FilterPanel({
  source,
  filters,
  onChange,
}: {
  source: LibrarySource;
  filters: LibraryFilters;
  onChange: (filters: LibraryFilters) => void;
}) {
  const collections = useMemo(() => collectionsOf(source), [source]);
  const tagList = useMemo(() => tagsOf(source), [source]);

  const methodCounts = useMemo(
    () =>
      facetCounts(source, filters, METHOD_ORDER, (current, method) => ({
        ...current,
        methods: current.methods.includes(method)
          ? current.methods
          : [...current.methods, method],
      })),
    [source, filters],
  );

  const collectionCounts = useMemo(
    () =>
      facetCounts(source, filters, collections, (current, collection) => ({
        ...current,
        collections: current.collections.includes(collection)
          ? current.collections
          : [...current.collections, collection],
      })),
    [source, filters, collections],
  );

  const tagCounts = useMemo(
    () =>
      facetCounts(source, filters, tagList, (current, tag) => ({
        ...current,
        tags: current.tags.includes(tag) ? current.tags : [...current.tags, tag],
      })),
    [source, filters, tagList],
  );

  const statusCounts = useMemo(
    () =>
      facetCounts(
        source,
        filters,
        Object.keys(STATUS_LABELS) as NoteStatus[],
        (current, status) => ({
          ...current,
          statuses: current.statuses.includes(status)
            ? current.statuses
            : [...current.statuses, status],
        }),
      ),
    [source, filters],
  );

  const reviewCounts = useMemo(
    () =>
      facetCounts(
        source,
        filters,
        Object.keys(REVIEW_LABELS) as ReviewFilter[],
        (current, review) => ({ ...current, review }),
      ),
    [source, filters],
  );

  const activityCounts = useMemo(
    () =>
      facetCounts(
        source,
        filters,
        Object.keys(ACTIVITY_LABELS) as ActivityFilter[],
        (current, activity) => ({ ...current, activity }),
      ),
    [source, filters],
  );

  const scopeCounts = useMemo(
    () =>
      facetCounts(
        source,
        filters,
        Object.keys(SCOPE_LABELS) as SearchScope[],
        (current, scope) => ({ ...current, scope }),
      ),
    [source, filters],
  );

  return (
    <div className="pb-2">
        <Group label="Méthode">
          {METHOD_ORDER.map((method) => (
            <Pill
              key={method}
              label={METHODS[method].label}
              count={methodCounts[method]}
              active={filters.methods.includes(method)}
              onClick={() =>
                onChange({
                  ...filters,
                  methods: toggleValue(filters.methods, method as Method),
                })
              }
            />
          ))}
        </Group>

        {collections.length > 0 && (
          <Group label="Collection">
            {collections.map((collection) => (
              <Pill
                key={collection}
                label={collection}
                count={collectionCounts[collection]}
                active={filters.collections.includes(collection)}
                onClick={() =>
                  onChange({
                    ...filters,
                    collections: toggleValue(filters.collections, collection),
                  })
                }
              />
            ))}
          </Group>
        )}

        {tagList.length > 0 && (
          <Group label="Étiquettes">
            {tagList.map((tag) => (
              <Pill
                key={tag}
                label={`#${tag}`}
                count={tagCounts[tag]}
                active={filters.tags.includes(tag)}
                onClick={() =>
                  onChange({ ...filters, tags: toggleValue(filters.tags, tag) })
                }
              />
            ))}
          </Group>
        )}

        <Group label="État de la note">
          {(Object.keys(STATUS_LABELS) as NoteStatus[]).map((status) => (
            <Pill
              key={status}
              label={STATUS_LABELS[status]}
              count={statusCounts[status]}
              active={filters.statuses.includes(status)}
              onClick={() =>
                onChange({
                  ...filters,
                  statuses: toggleValue(filters.statuses, status),
                })
              }
            />
          ))}
        </Group>

        <Group label="Révision" hint="Une seule option à la fois">
          {(Object.keys(REVIEW_LABELS) as ReviewFilter[]).map((review) => (
            <Pill
              key={review}
              label={REVIEW_LABELS[review]}
              count={reviewCounts[review]}
              active={filters.review === review}
              onClick={() => onChange({ ...filters, review })}
            />
          ))}
        </Group>

        <Group label="Dernière modification">
          {(Object.keys(ACTIVITY_LABELS) as ActivityFilter[]).map((activity) => (
            <Pill
              key={activity}
              label={ACTIVITY_LABELS[activity]}
              count={activityCounts[activity]}
              active={filters.activity === activity}
              onClick={() => onChange({ ...filters, activity })}
            />
          ))}
        </Group>

        <Group label="Chercher dans" hint="S’applique au texte saisi">
          {(Object.keys(SCOPE_LABELS) as SearchScope[]).map((scope) => (
            <Pill
              key={scope}
              label={SCOPE_LABELS[scope]}
              count={scopeCounts[scope]}
              active={filters.scope === scope}
              onClick={() => onChange({ ...filters, scope })}
            />
          ))}
        </Group>

      <p className="rounded-field bg-surface-2 px-3 py-2 text-[12.5px] leading-[18px] text-muted">
        Le tri et le regroupement se règlent dans « Affichage », à côté de la
        recherche : un seul endroit, donc aucun réglage concurrent.
      </p>
      {activeFilterCount(filters) > 0 && (
        <button
          type="button"
          onClick={() => onChange(DEFAULT_FILTERS)}
          className="mt-3 w-full rounded-field border border-line py-2.5 text-[13px] font-medium text-muted hover:border-line-strong"
        >
          Réinitialiser les filtres
        </button>
      )}
    </div>
  );
}

function FilterSheet({
  open,
  onClose,
  source,
  filters,
  onChange,
  resultCount,
}: {
  open: boolean;
  onClose: () => void;
  source: LibrarySource;
  filters: LibraryFilters;
  onChange: (filters: LibraryFilters) => void;
  resultCount: number;
}) {
  return (
    <Sheet open={open} onClose={onClose} title="Filtrer les notes">
      <FilterPanel source={source} filters={filters} onChange={onChange} />
      <div className="sticky bottom-0 -mx-5 mt-1 flex gap-2 border-t border-line bg-surface px-5 pb-1 pt-3">
        <button
          type="button"
          onClick={() => onChange(DEFAULT_FILTERS)}
          className="btn-secondary h-12 flex-1"
        >
          Réinitialiser
        </button>
        <button type="button" onClick={onClose} className="btn-primary h-12 flex-[1.6]">
          Voir {resultCount} note{resultCount > 1 ? "s" : ""}
        </button>
      </div>
    </Sheet>
  );
}

function Group({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <section className="mb-4">
      <h3 className="mb-2 flex items-baseline gap-2 text-[14px] font-semibold text-muted">
        {label}
        {hint && <span className="text-[12px] font-normal text-muted">{hint}</span>}
      </h3>
      <div className="flex flex-wrap gap-1.5">{children}</div>
    </section>
  );
}

function Pill({
  label,
  count,
  active,
  onClick,
}: {
  label: string;
  count?: number;
  active: boolean;
  onClick: () => void;
}) {
  const empty = count === 0 && !active;
  return (
    <button
      type="button"
      onClick={onClick}
      data-active={active}
      aria-pressed={active}
      disabled={empty}
      title={empty ? "Aucune note pour cette combinaison" : undefined}
      className={cn(
        "flex h-9 items-center gap-1.5 rounded-full border px-3 text-[13.5px] font-medium transition-colors",
        active ? "border-transparent bg-ink text-bg" : "border-line bg-surface text-ink",
        empty && "cursor-not-allowed opacity-40",
      )}
    >
      {label}
      {count !== undefined && (
        <span
          className={cn(
            "text-[11.5px] font-semibold tabular-nums",
            active ? "text-bg" : "text-muted",
          )}
        >
          {count}
        </span>
      )}
    </button>
  );
}
