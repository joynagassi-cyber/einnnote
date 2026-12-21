import {
  Star,
  Clock3,
  Folder,
  Layers,
  Sun,
  Moon,
  Bell,
  Ellipsis,
  ChevronDown,
  Files,
  Feather,
} from "lucide-react";
import { colors } from "@/components/AtelierRail";
import { effectiveMode } from "@/stores/useAppStore";
import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import {
  ArrowRight,
  ChevronRight,
  SlidersHorizontal,
  List,
  Search,
  SquarePen,
  Plus,
  LayoutGrid,
  Table2,
  X,
} from "lucide-react";
import { EmptyState, Screen, Sheet } from "@/components/Layout";

import { NoteIconView } from "@/components/note/NoteIconView";
import { useContentStore, noteText } from "@/stores/useContentStore";
import { useLibraryFilters } from "@/stores/useLibraryFilters";
import { useAppStore } from "@/stores/useAppStore";
import { BackupReminder } from "@/components/StorageGuard";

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
  const [tab, select] = useState(0);
  const [stars, star] = useState<string[]>(() =>
    JSON.parse(
      localStorage.getItem("atelier-stars") || '["n-lecture","n-philo"]',
    ),
  );
  const [alerts, notify] = useState(false);
  const dark = useAppStore((s) => effectiveMode(s.settings) === "dark");
  const filtered = useMemo(
    () =>
      filterNotes(source, filters).filter(
        (n) =>
          tab === 0 ||
          (tab === 1
            ? stars.includes(n.id)
            : Date.now() - Date.parse(n.updatedAt) < 7 * 86400000),
      ),
    [source, filters, tab, stars],
  );
  const resultCount = useMemo(
    () => countNotes(source, filters),
    [source, filters],
  );

  const statsById = useMemo(() => {
    const map = new Map<string, ReturnType<typeof noteStats>>();
    for (const note of live) map.set(note.id, noteStats(note, source));
    return map;
  }, [live, source]);

  const due = useMemo(
    () =>
      dueReviewCount({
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
  /* Affichage : le menu écrit ici, l’écran obéit (vue, colonnes, groupes, tri). */
  const { prefs: display, set: setDisplay } = useSurfacePrefs("library");
  const desktop = useIsDesktop();
  const fields: DisplayFields<Note> = useMemo(
    () => ({
      title: { label: "Titre", value: (note) => note.title },
      recent: {
        label: "Modifié",
        value: (n) => -Date.parse(n.updatedAt),
        type: "number",
      },
      updated: {
        label: "Modifié",
        value: (n) => -Date.parse(n.updatedAt),
        type: "number",
      },
      created: {
        label: "Créé",
        value: (n) => -Date.parse(n.createdAt),
        type: "number",
      },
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
      const nodes =
        mindmaps.find((m) => m.noteId === note.id)?.nodes.length ?? 0;
      parts.push(`${nodes} nœud${nodes > 1 ? "s" : ""}`);
    } else if (note.method === "zettelkasten") {
      const vault = vaults.find((v) => v.id === note.vaultId);
      const count = zettel.filter((c) => c.vaultId === note.vaultId).length;
      if (vault) parts.push(`vault ${vault.name}`);
      parts.push(`${count} carte${count > 1 ? "s" : ""}`);
    } else if (stats && stats.questions > 0) {
      parts.push(
        `${stats.questions} question${stats.questions > 1 ? "s" : ""}`,
      );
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

  const active = projects.find((p) => p.id === activeProjectId);
  return (
    <Screen withNav className="screen-wide studio">
      <div className="desk">
        <div className="studio-top">
          <Feather className="mobile-brand" />
          <label className="find">
            <Search size={18} />
            <input
              type="search"
              ref={searchRef}
              aria-label="Rechercher dans les notes"
              placeholder="Rechercher une note…"
              value={filters.query}
              onChange={(e) =>
                setFilters((f) => ({ ...f, query: e.target.value }))
              }
            />
            <kbd>Ctrl K</kbd>
          </label>
          <button
            title="Changer de thème"
            onClick={() => useAppStore.getState().toggleTheme()}
          >
            {dark ? <Sun /> : <Moon />}
          </button>
          <button
            title="Notifications"
            className={due ? "ringing" : ""}
            onClick={() => notify(true)}
          >
            <Bell />
          </button>
          <i />
          <button
            className="profile"
            title="Mon espace"
            onClick={() => navigate("/settings")}
          />
        </div>
        <Sheet
          open={alerts}
          onClose={() => notify(false)}
          title="Notifications"
        >
          <button className="notion-btn" onClick={() => navigate("/review")}>
            {due
              ? `${due} cartes à réviser · ${estimateMinutes(due)} min`
              : "Révisions à jour"}{" "}
            <ArrowRight size={16} />
          </button>
          <BackupReminder compact refreshKey={notes.length} />
        </Sheet>
        <div className="landscape">
          <h1>Bibliothèque</h1>
          <button
            className="a-count"
            onClick={() => setProjectsOpen(true)}
            data-testid="library-count"
          >
            {live.length} note{live.length !== 1 ? "s" : ""} <span>·</span>{" "}
            {active?.name || `${projects.length} projets`}{" "}
            <ChevronDown size={14} />
          </button>
          <div className="hero-actions">
            <button onClick={() => navigate("/new")}>
              <Plus size={18} />
              Nouvelle note
            </button>
            <button onClick={() => navigate("/review")}>
              <Layers size={17} />
              Réviser {due > 0 && <b>{due}</b>}
            </button>
          </div>
        </div>
        <ProjectsSheet
          open={projectsOpen}
          onClose={() => setProjectsOpen(false)}
        />
        <div className="studio-shelf">
          <div className="folders">
            {["Toutes les notes", "Favoris", "Récentes"].map((name, i) => {
              const Icon = [Files, Star, Clock3][i];
              return (
                <button
                  key={name}
                  aria-pressed={i === tab}
                  onClick={() => select(i)}
                >
                  <Icon size={16} />
                  {name}
                </button>
              );
            })}
          </div>
          <div className="shelf-tools">
            <button onClick={() => setSheetOpen(true)}>
              <SlidersHorizontal size={15} />
              Filtres{activeCount > 0 && ` (${activeCount})`}
            </button>
            <div className="views">
              {(["grid", "list", "table"] as const).map((v, i) => {
                const Icon = [LayoutGrid, List, Table2][i];
                return (
                  <button
                    key={v}
                    aria-pressed={display.view === v}
                    title={["Galerie", "Liste", "Tableau"][i]}
                    onClick={() => setDisplay({ view: v })}
                  >
                    <Icon size={16} />
                  </button>
                );
              })}
            </div>
            <DisplayMenu
              surface="library"
              label="Tri"
              views={[
                {
                  value: "grid",
                  label: "Grille",
                  hint: "Vignettes côte à côte",
                },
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
        <div>
          {active && (
            <button
              className="notion-tag"
              onClick={() => setActiveProject(null)}
            >
              {active.name}
              <X size={13} />
            </button>
          )}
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
                  <X size={11} aria-hidden="true" />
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
              <section
                key={section.key}
                className="mt-4"
                aria-label={section.label || undefined}
              >
                {section.label && (
                  <h2 className="mb-2 flex items-center gap-2 text-[12px] font-semibold text-muted">
                    {section.label}
                    <span
                      className="notion-tag text-[11px] tabular-nums"
                      data-tone="muted"
                    >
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
                                  <NoteIconView
                                    icon={note.icon}
                                    method={note.method}
                                    size={15}
                                  />
                                  <span className="truncate">{note.title}</span>
                                </button>
                              </td>
                              <td>
                                <span
                                  className="notion-tag"
                                  data-tone={
                                    note.method === "cornell"
                                      ? "accent"
                                      : "muted"
                                  }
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
                        ? "folio pb-4"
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
                      if (display.view === "grid") {
                        const index = projects.findIndex(
                          (p) => p.id === note.projectId,
                        );
                        const Icon = METHODS[note.method].icon;
                        const art: Record<string, number> = {
                          "n-lecture": 0,
                          "n-tableau": 1,
                          "n-contrats": 2,
                          "n-langues": 8,
                          "n-philo": 6,
                          "n-quantique": 4,
                          "n-memoire": 3,
                          "n-systeme": 5,
                          "n-atelier-wb": 7,
                          "n-plan": 0,
                          "n-algo": 7,
                        };
                        const pos =
                          art[note.id] ??
                          {
                            cornell: 0,
                            mindmap: 5,
                            outline: 8,
                            whiteboard: 1,
                            zettelkasten: 7,
                          }[note.method];
                        const liked = stars.includes(note.id);
                        return (
                          <li key={note.id} className="folio-card">
                            <button
                              className="folio-body"
                              onClick={() => openNote(note)}
                              aria-label={`Ouvrir « ${note.title} »`}
                            >
                              <span className={"method badge-" + note.method}>
                                <Icon size={14} />
                                {METHODS[note.method].label}
                              </span>
                              <strong>{note.title || "Sans titre"}</strong>
                              <span className="blurb">
                                {note.summary || preview(note)}
                              </span>
                              <i
                                className="study"
                                style={{
                                  backgroundPosition: `${(pos % 3) * 50}% ${Math.floor(pos / 3) * 50}%`,
                                }}
                              />
                              <span className="folio-foot">
                                <Folder size={14} color={colors[index % 8]} />
                                <span>
                                  {projects[index]?.name.replace(
                                    "Thèse — ",
                                    "",
                                  ) || "Sans projet"}
                                </span>
                                <Clock3 size={13} />
                                {timeAgo(note.updatedAt)}
                              </span>
                            </button>
                            <div className="quick">
                              <button
                                title={
                                  liked
                                    ? "Retirer des favoris"
                                    : "Ajouter aux favoris"
                                }
                                aria-pressed={liked}
                                onClick={() => {
                                  const next = liked
                                    ? stars.filter((id) => id !== note.id)
                                    : [...stars, note.id];
                                  star(next);
                                  localStorage.setItem(
                                    "atelier-stars",
                                    JSON.stringify(next),
                                  );
                                }}
                              >
                                <Star
                                  size={17}
                                  fill={liked ? "#edb34d" : "none"}
                                  color={liked ? "#e6a83c" : "currentColor"}
                                />
                              </button>
                              <button
                                title={`Aperçu de « ${note.title} »`}
                                onClick={() => setPeek(note)}
                              >
                                <Ellipsis size={19} />
                              </button>
                            </div>
                          </li>
                        );
                      }
                      return (
                        <li key={note.id}>
                          <button
                            className="notion-list-row"
                            onClick={() => openNote(note)}
                          >
                            <NoteIconView
                              icon={note.icon}
                              method={note.method}
                              size={16}
                            />
                            <span className="min-w-0 flex-1 truncate font-medium text-[14px] text-ink">
                              {note.title}
                            </span>
                            <span
                              className="notion-tag shrink-0"
                              data-tone={
                                note.method === "cornell" ? "accent" : "muted"
                              }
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
                            <ChevronRight
                              size={13}
                              className="shrink-0 text-muted"
                              aria-hidden
                            />
                          </button>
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
              icon={SquarePen}
              title={
                tab === 1 && !constrained
                  ? "Aucun favori"
                  : constrained
                    ? "Aucune note ne correspond"
                    : "Aucune note ici"
              }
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

        <BackupReminder compact refreshKey={notes.length + zettel.length} />
      </div>
      <FilterSheet
        open={sheetOpen}
        onClose={() => setSheetOpen(false)}
        source={source}
        filters={filters}
        onChange={setFilters}
        resultCount={resultCount}
      />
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
                  navigate(
                    `/review/session?scope=note&id=${target.id}&mode=all`,
                  );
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
        tags: current.tags.includes(tag)
          ? current.tags
          : [...current.tags, tag],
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
        <button
          type="button"
          onClick={onClose}
          className="btn-primary h-12 flex-[1.6]"
        >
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
        {hint && (
          <span className="text-[12px] font-normal text-muted">{hint}</span>
        )}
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
        active
          ? "border-transparent bg-ink text-bg"
          : "border-line bg-surface text-ink",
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
