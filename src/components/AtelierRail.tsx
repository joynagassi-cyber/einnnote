import { useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import {
  Feather,
  PanelLeft,
  Library,
  Network,
  Layers,
  CalendarDays,
  ChartNoAxesColumn,
  GraduationCap,
  Folder,
  Plus,
  Trash2,
  Settings,
  FolderTree,
  Boxes,
  Ellipsis,
  NotebookPen,
} from "lucide-react";
import { useAppStore } from "@/stores/useAppStore";
import { useContentStore } from "@/stores/useContentStore";
import { dueReviewCount } from "@/lib/review";
import { ProjectsSheet } from "./ProjectSwitcher";
import { Sheet } from "./Layout";
export const colors = [
  "#699c81",
  "#839bd7",
  "#cf955a",
  "#a48acc",
  "#dc8580",
  "#6faeb7",
  "#c49e60",
  "#719c96",
];
export function AtelierRail({
  compact,
  toggle,
  tree,
}: {
  compact: boolean;
  toggle: () => void;
  tree: () => void;
}) {
  const nav = useNavigate(),
    path = useLocation().pathname;
  const active = useAppStore((s) => s.activeProjectId),
    set = useAppStore((s) => s.setActiveProject);
  const projects = useContentStore((s) => s.projects),
    due = useContentStore((s) => dueReviewCount(s));
  const vaults = useContentStore((s) => s.vaults),
    cards = useContentStore((s) => s.zettel);
  const [zettel, openVaults] = useState(false);
  const [all, show] = useState(false),
    [add, create] = useState(false),
    [name, rename] = useState("");
  const link = (url: string, label: string, Icon: typeof Library) => (
    <button
      key={url}
      title={label}
      className="a-link"
      data-on={path === url && (url !== "/" || !active)}
      onClick={() => {
        if (url === "/") set(null);
        nav(url);
      }}
    >
      <Icon />
      {!compact && (
        <>
          <span>{label}</span>
          {url === "/review" && due > 0 && <b>{due}</b>}
        </>
      )}
    </button>
  );
  return (
    <aside className={"rail atelier " + (compact ? "mini" : "")}>
      <div className="a-brand">
        {!compact && (
          <button
            onClick={() => {
              set(null);
              nav("/");
            }}
          >
            <Feather size={31} strokeWidth={1.8} />
            Einnote
          </button>
        )}
        <button title="Basculer la barre latérale" onClick={toggle}>
          <PanelLeft size={18} />
        </button>
      </div>
      <div className="a-scroll">
        <div className="a-label">{!compact && "Espace de travail"}</div>
        {link("/", "Bibliothèque", Library)}
        {link("/journals", "Journaux", NotebookPen)}
        <button
          className="a-link"
          data-on={path.startsWith("/vault/")}
          title="Zettelkasten"
          onClick={() => openVaults(true)}
        >
          <Network />
          {!compact && "Zettelkasten"}
        </button>
        {link("/review", "Révisions", Layers)}
        {link("/calendar", "Calendrier", CalendarDays)}
        {link("/stats", "Statistiques", ChartNoAxesColumn)}
        {link("/learn", "Apprendre", GraduationCap)}
        <div className="a-label">
          {!compact && <button onClick={() => nav("/spaces")}>Projets</button>}
          <button title="Nouveau projet" onClick={() => create(true)}>
            <Plus size={17} />
          </button>
        </div>
        {compact
          ? link("/spaces", "Projets", Boxes)
          : projects.slice(0, 5).map((p, i) => (
              <button
                className="a-link"
                data-on={active === p.id && path === "/"}
                key={p.id}
                title={p.name}
                onClick={() => {
                  set(p.id);
                  nav("/");
                }}
              >
                <Folder color={colors[i]} fill={colors[i] + "33"} />
                <span>{p.name.replace("Thèse — ", "")}</span>
              </button>
            ))}
        {!compact && (
          <button className="a-link more" onClick={() => show(true)}>
            <Ellipsis />
            Tous les projets
          </button>
        )}
      </div>
      <div className="a-bottom">
        <button title="Arborescence complète" onClick={tree} className="a-link">
          <FolderTree />
          {!compact && "Arborescence"}
        </button>
        {link("/settings/trash", "Corbeille", Trash2)}
        {link("/settings", "Paramètres", Settings)}
      </div>
      <Sheet
        open={zettel}
        onClose={() => openVaults(false)}
        title="Zettelkasten"
        subtitle="Choisissez une collection de fiches."
      >
        {vaults.map((v) => (
          <button
            key={v.id}
            className="a-link"
            onClick={() => {
              openVaults(false);
              nav(`/vault/${v.id}/fiches`);
            }}
          >
            <Layers />
            <span>{v.name}</span>
            <b>{cards.filter((c) => c.vaultId === v.id).length}</b>
          </button>
        ))}
        <button
          className="notion-btn mt-4"
          onClick={() => {
            openVaults(false);
            nav("/spaces");
          }}
        >
          Gérer les espaces
        </button>
      </Sheet>
      <ProjectsSheet
        open={all}
        onClose={() => {
          show(false);
          nav("/");
        }}
      />
      <Sheet open={add} title="Nouveau projet" onClose={() => create(false)}>
        <form
          className="flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (!name.trim()) return;
            set(useContentStore.getState().createProject(name.trim()).id);
            rename("");
            create(false);
            nav("/");
          }}
        >
          <input
            autoFocus
            required
            className="min-w-0 flex-1 rounded-lg border border-line bg-bg p-2"
            placeholder="Nom du projet"
            value={name}
            onChange={(e) => rename(e.target.value)}
          />
          <button className="btn-primary">Créer</button>
        </form>
      </Sheet>
    </aside>
  );
}
