import { useEffect, useMemo, useState } from "react";
import { useParams, useSearchParams } from "react-router-dom";
import {
  ArrowRight,
  Folder,
  Waypoints,
  SquarePen,
  Pencil,
  Plus,
  Layers,
  Trash2,
} from "lucide-react";
import { AppBar, EmptyState, Screen, Sheet } from "@/components/Layout";
import { TopBar } from "@/components/TopBar";
import { Hint } from "@/components/Hint";
import { ProjectSheet } from "@/components/spaces/ProjectSheet";
import { VaultSheet } from "@/components/spaces/VaultSheet";
import { useContentStore } from "@/stores/useContentStore";
import { useToast } from "@/stores/useToast";
import { METHODS } from "@/lib/methods";
import { timeAgo } from "@/lib/time";
import { cn } from "@/lib/utils";
import { DataTable } from "@/components/ui/data-table";
import { useViewNavigate } from "@/lib/useViewNavigate";

/**
 * Un projet ouvert : **ses vaults**, puis ses notes.
 *
 * C'est le deuxième niveau de la hiérarchie, et il n'existait pas sous cette
 * forme : « Projets » montrait une liste plate, « Vaults » une liste plate
 * aussi, et le lien entre les deux n'était visible nulle part. Ici on voit,
 * dans l'ordre : le projet, les vaults qu'il contient, les notes qui n'ont pas
 * besoin de vault.
 */
export default function ProjectSpace() {
  const { id = "" } = useParams();
  const navigate = useViewNavigate();
  const toast = useToast((s) => s.show);

  const projects = useContentStore((s) => s.projects);
  const vaults = useContentStore((s) => s.vaults);
  const zettel = useContentStore((s) => s.zettel);
  const notes = useContentStore((s) => s.notes);
  const deleteVault = useContentStore((s) => s.deleteVault);
  const deleteProject = useContentStore((s) => s.deleteProject);

  const [params, setParams] = useSearchParams();
  const [vaultSheet, setVaultSheet] = useState(params.get("new") === "1");
  const [renameOpen, setRenameOpen] = useState(false);
  const [editVault, setEditVault] = useState<string | null>(null);
  const [confirmVault, setConfirmVault] = useState<string | null>(null);
  const [confirmProject, setConfirmProject] = useState(false);

  const project = projects.find((entry) => entry.id === id);

  useEffect(() => {
    if (params.get("new") === "1") setVaultSheet(true);
  }, [params]);

  const closeVaultSheet = () => {
    setVaultSheet(false);
    if (params.get("new")) {
      const next = new URLSearchParams(params);
      next.delete("new");
      setParams(next, { replace: true });
    }
  };

  /* Un vault = une catégorie : on compte donc ses **notes** d’abord, ses
     fiches ensuite, et on garde les méthodes employées pour que la carte dise
     ce qu’elle contient sans avoir à l’ouvrir. */
  const rows = useMemo(() => {
    return vaults
      .filter((vault) => vault.projectId === id)
      .map((vault) => {
        const owned = zettel
          .filter((card) => card.vaultId === vault.id)
          .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
        const ownNotes = notes
          .filter((note) => note.vaultId === vault.id && !note.deletedAt)
          .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
        const methods = [...new Set(ownNotes.map((note) => METHODS[note.method].label))];
        return {
          vault,
          count: owned.length,
          noteCount: ownNotes.length,
          methods,
          last: [owned[0]?.updatedAt, ownNotes[0]?.updatedAt]
            .filter(Boolean)
            .sort()
            .pop(),
          sample: owned.slice(0, 3).map((card) => card.title),
        };
      })
      .sort((a, b) => (b.last ?? "").localeCompare(a.last ?? ""));
  }, [vaults, zettel, notes, id]);

  const ownNotes = useMemo(
    () =>
      notes
        .filter((note) => note.projectId === id && !note.deletedAt)
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)),
    [notes, id],
  );

  /* Les notes rangées dans une catégorie s’affichent **dans** le vault : les
     répéter ici ferait deux fois le même contenu, avec deux chemins pour y
     aller. Cette section ne garde donc que les notes encore sans catégorie. */
  const looseNotes = useMemo(
    () => ownNotes.filter((note) => !note.vaultId),
    [ownNotes],
  );

  if (!project) {
    return (
      <Screen className="px-5">
        <AppBar back onBack={() => navigate("/spaces")} title="Projet" />
        <EmptyState
          icon={Folder}
          title="Projet introuvable"
          description="Ce projet a peut-être été supprimé. La liste des projets reste accessible."
          action={
            <button type="button" className="btn-primary" onClick={() => navigate("/spaces")}>
              Voir les projets
            </button>
          }
        />
      </Screen>
    );
  }

  const target = rows.find((row) => row.vault.id === confirmVault);
  const ficheCount = rows.reduce((sum, row) => sum + row.count, 0);

  return (
    <Screen withNav className="screen-wide">
      <TopBar
        backTo="/spaces"
        trail={[
          { label: "Einnote", to: "/" },
          { label: "Espaces", to: "/spaces" },
          { label: project.name },
        ]}
        right={
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setRenameOpen(true)}
              aria-label={`Renommer le projet ${project.name}`}
              className="notion-btn min-h-[28px] px-2 text-muted"
            >
              <Pencil size={14} aria-hidden />
            </button>
            <button
              type="button"
              onClick={() => navigate(`/spaces/${project.id}/graph`)}
              className="notion-btn"
            >
              <Waypoints size={14} aria-hidden />
              Graphe
            </button>
          </div>
        }
      />

      <div className="notion-pg">
        <header className="mb-5">
          <div className="mb-2 flex h-12 w-12 items-center justify-center rounded-card bg-surface-2 text-accent">
            <Folder size={26} aria-hidden />
          </div>
          <h1 className="notion-h1">{project.name}</h1>
          <p className="mt-1 text-[13.5px] leading-[20px] text-muted">
            {project.description || "Sans description"} · {rows.length} vault
            {rows.length > 1 ? "s" : ""} · {ficheCount} fiche{ficheCount > 1 ? "s" : ""} ·{" "}
            {ownNotes.length} note{ownNotes.length > 1 ? "s" : ""}
          </p>
        </header>

        {/* ------------------------------------------------ vaults */}
        <section className="mt-2">
          <div className="flex items-baseline justify-between gap-3 border-b border-line pb-2">
            <h2 className="flex items-center gap-2 text-[14px] font-semibold text-ink">
              <Layers size={16} className="text-accent" aria-hidden />
              Vaults
              <span className="notion-tag text-[11.5px]" data-tone="muted">{rows.length}</span>
            </h2>
          </div>
          <Hint
            hintId="projet-vault-categorie"
            href="/learn/x-1"
            hrefLabel="La leçon"
            className="mt-3"
          >
            Un vault est une catégorie du projet : une partie de son sujet.
          </Hint>

          {rows.length === 0 ? (
            <div className="mt-3">
              <EmptyState
                icon={Layers}
                title="Aucun vault dans ce projet"
                description="Ce projet n’a pas encore de catégorie."
                action={
                  <button type="button" className="notion-btn-primary" onClick={() => setVaultSheet(true)}>
                    <Plus size={15} /> Créer le premier vault
                  </button>
                }
              />
            </div>
          ) : (
            <div className="mt-3">
              <DataTable label="Tableau des coffres">
                <thead>
                  <tr>
                    <th>Coffre</th>
                    <th>Notes</th>
                    <th>Fiches</th>
                    <th>Modifié</th>
                    <th className="text-right">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row) => (
                    <tr key={row.vault.id}>
                      <td data-cell="row">
                        <button
                          type="button"
                          onClick={() => navigate(`/vault/${row.vault.id}`)}
                          aria-label={`Ouvrir le vault ${row.vault.name}`}
                          className="flex w-full items-center gap-2.5 text-left"
                        >
                          <Layers size={16} className="shrink-0 text-accent" aria-hidden />
                          <span className="min-w-0">
                            <span className="block truncate font-medium text-ink hover:underline">
                              {row.vault.name}
                            </span>
                            <span className="block truncate text-[12px] text-muted">
                              {row.vault.note || "Sans description"}
                            </span>
                          </span>
                        </button>
                      </td>
                      <td data-label="Notes">
                        <span
                          className="notion-tag"
                          data-tone={row.noteCount > 0 ? "accent" : "muted"}
                        >
                          {row.noteCount} note{row.noteCount > 1 ? "s" : ""}
                        </span>
                      </td>
                      <td data-label="Fiches" className="tabular-nums text-muted">
                        {row.count} fiche{row.count > 1 ? "s" : ""}
                      </td>
                      <td data-label="Modifié" className="text-[12.5px] text-muted">
                        {row.last ? timeAgo(row.last) : "—"}
                      </td>
                      <td data-label="Actions" className="text-right">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => navigate(`/new?vault=${row.vault.id}`)}
                            aria-label={`Écrire une note dans ${row.vault.name}`}
                            className="notion-btn min-h-[28px] px-2 py-0.5 text-[12px] text-accent"
                          >
                            <Plus size={13} aria-hidden />
                            Nouvelle note
                          </button>
                          <button
                            type="button"
                            onClick={() => navigate(`/vault/${row.vault.id}/graph`)}
                            aria-label={`Graphe du vault ${row.vault.name}`}
                            className="notion-btn min-h-[28px] px-2 py-0.5 text-muted"
                          >
                            <Waypoints size={14} aria-hidden />
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditVault(row.vault.id)}
                            aria-label={`Renommer le vault ${row.vault.name}`}
                            className="notion-btn min-h-[28px] px-2 py-0.5 text-muted"
                          >
                            <Pencil size={14} aria-hidden />
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmVault(row.vault.id)}
                            aria-label={`Supprimer le vault ${row.vault.name}`}
                            className="notion-btn min-h-[28px] px-2 py-0.5 text-muted"
                          >
                            <Trash2 size={14} aria-hidden />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </DataTable>
            </div>
          )}
        </section>

        {/* ------------------------------------------------ notes */}
        <section className="mt-7 border-t border-line pt-5">
          <div className="flex items-baseline justify-between gap-3">
            <h2 className="flex items-center gap-2 text-[14px] font-semibold text-ink">
              <SquarePen size={16} className="text-accent" aria-hidden />
              Notes sans catégorie
              <span className="notion-tag text-[11.5px]" data-tone="muted">{looseNotes.length}</span>
            </h2>
            <button
              type="button"
              onClick={() => navigate(`/new?project=${project.id}`)}
              className="notion-btn text-[12.5px] text-accent"
            >
              <Plus size={13} aria-hidden />
              Nouvelle note
            </button>
          </div>

          {looseNotes.length === 0 ? (
            <p className="mt-2 text-[12.5px] leading-[18px] text-muted">
              {ownNotes.length > 0
                ? `Les ${ownNotes.length} notes du projet sont rangées dans un vault.`
                : "Aucune note hors catégorie."}
            </p>
          ) : (
            <>
              <ul className="notion-list mt-2">
                {looseNotes.slice(0, 6).map((note) => {
                  const Icon = METHODS[note.method]?.icon ?? SquarePen;
                  return (
                    <li key={note.id}>
                      <button
                        type="button"
                        onClick={() => navigate(`/note/${note.id}`)}
                        className="notion-list-row"
                      >
                        <Icon size={15} className="shrink-0 text-accent" aria-hidden />
                        <span className="min-w-0 flex-1 truncate text-[13.5px] font-medium text-ink">
                          {note.title}
                        </span>
                        <span className="notion-tag" data-tone="muted">
                          {METHODS[note.method]?.label ?? "Note"}
                        </span>
                        <span className="hidden text-[12px] text-muted sm:inline">
                          {timeAgo(note.updatedAt)}
                        </span>
                        <ArrowRight size={13} className="shrink-0 text-muted" aria-hidden />
                      </button>
                    </li>
                  );
                })}
              </ul>
              {looseNotes.length > 6 && (
                <button
                  type="button"
                  onClick={() => navigate(`/?project=${project.id}`)}
                  className="mt-2 text-[12.5px] font-semibold text-accent hover:underline"
                >
                  Voir les {looseNotes.length} notes hors catégorie
                </button>
              )}
            </>
          )}
        </section>

        {/* ------------------------------------------------ zone sensible */}
        <section className="mt-7 flex items-center justify-between gap-3 border-t border-line pt-4">
          <p className="text-[12px] leading-[17px] text-muted">
            Un projet qui contient des notes ou des vaults ne peut pas être supprimé.
          </p>
          <button
            type="button"
            onClick={() => setConfirmProject(true)}
            aria-label="Supprimer le projet"
            className="notion-btn shrink-0 text-danger"
          >
            <Trash2 size={14} aria-hidden />
            Supprimer
          </button>
        </section>
      </div>

      <VaultSheet open={vaultSheet} onClose={closeVaultSheet} projectId={project.id} />
      <VaultSheet
        open={Boolean(editVault)}
        onClose={() => setEditVault(null)}
        projectId={project.id}
        vaultId={editVault ?? undefined}
      />
      <ProjectSheet
        open={renameOpen}
        onClose={() => setRenameOpen(false)}
        projectId={project.id}
      />

      <Sheet
        open={Boolean(target)}
        onClose={() => setConfirmVault(null)}
        title="Supprimer ce vault ?"
      >
        <p className="text-[15px] leading-[22px] text-muted">
          « {target?.vault.name} » contient {target?.noteCount ?? 0} note
          {(target?.noteCount ?? 0) > 1 ? "s" : ""} et {target?.count ?? 0} fiche
          {(target?.count ?? 0) > 1 ? "s" : ""}.{" "}
          {(target?.count ?? 0) > 0 || (target?.noteCount ?? 0) > 0
            ? "Un vault qui contient encore quelque chose ne peut pas être supprimé : déplacez ou supprimez d’abord."
            : "Cette action est définitive."}
        </p>
        <div className="mt-4 flex gap-2">
          <button type="button" className="btn-secondary flex-1" onClick={() => setConfirmVault(null)}>
            Annuler
          </button>
          <button
            type="button"
            className="btn-danger flex-1"
            onClick={() => {
              if (!target) return;
              const result = deleteVault(target.vault.id);
              toast(result.ok ? "Vault supprimé" : (result.reason ?? "Suppression impossible"));
              setConfirmVault(null);
            }}
          >
            Supprimer
          </button>
        </div>
      </Sheet>

      <Sheet
        open={confirmProject}
        onClose={() => setConfirmProject(false)}
        title="Supprimer ce projet ?"
      >
        <p className="text-[15px] leading-[22px] text-muted">
          « {project.name} » contient {rows.length} vault{rows.length > 1 ? "s" : ""} et{" "}
          {ownNotes.length} note{ownNotes.length > 1 ? "s" : ""}. Un projet qui contient des
          notes ou des vaults ne peut pas être supprimé.
        </p>
        <div className="mt-4 flex gap-2">
          <button
            type="button"
            className="btn-secondary flex-1"
            onClick={() => setConfirmProject(false)}
          >
            Annuler
          </button>
          <button
            type="button"
            className="btn-danger flex-1"
            onClick={() => {
              const result = deleteProject(project.id);
              if (result.ok) {
                toast("Projet supprimé");
                navigate("/spaces");
              } else {
                toast(result.reason ?? "Suppression impossible");
                setConfirmProject(false);
              }
            }}
          >
            Supprimer
          </button>
        </div>
      </Sheet>
    </Screen>
  );
}
