import { useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import {
  ArrowsClockwise,
  ArrowRight,
  Cards,
  Graph,
  NotePencil,
  PencilSimple,
  Plus,
  Stack,
} from "@phosphor-icons/react";
import { AppBar, EmptyState, Screen } from "@/components/Layout";
import { TopBar } from "@/components/TopBar";
import { VaultSheet } from "@/components/spaces/VaultSheet";
import { useContentStore } from "@/stores/useContentStore";
import { METHODS } from "@/lib/methods";
import { timeAgo } from "@/lib/time";
import type { Note } from "@/types";

/**
 * Un vault ouvert — **une catégorie du projet, et ses notes**.
 *
 * Avant, cette adresse montrait la pile Zettelkasten, avec des codes (#1A),
 * des renvois et un bouton « Graphe » : la page racontait une méthode de
 * graphe, pas une catégorie. Or un vault, c’est « Superposition quantique »
 * dans le projet « Ordinateur quantique » : un titre, une intention, et
 * dedans les notes écrites sur cette partie du sujet.
 *
 * L’ordre de la page suit cet usage : les notes d’abord, ce qu’on vient lire
 * et écrire ; les fiches de révision ensuite, parce qu’elles servent à
 * réviser, pas à ranger ; le graphe enfin, en action secondaire.
 */
export default function VaultSpace() {
  const { id = "" } = useParams();
  const navigate = useNavigate();
  const [editOpen, setEditOpen] = useState(false);

  const vault = useContentStore((s) => s.vaults.find((v) => v.id === id));
  const project = useContentStore((s) =>
    s.projects.find((p) => p.id === vault?.projectId),
  );
  const allNotes = useContentStore((s) => s.notes);
  const allCards = useContentStore((s) => s.zettel);

  const notes = useMemo(
    () =>
      allNotes
        .filter((note) => note.vaultId === id && !note.deletedAt)
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)),
    [allNotes, id],
  );
  const fiches = useMemo(
    () =>
      allCards
        .filter((card) => card.vaultId === id)
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)),
    [allCards, id],
  );

  /* Date de naissance : celle du vault, sinon la plus ancienne trace écrite
     dans la catégorie (les vaults créés avant l’ajout du champ n’en ont pas). */
  const created = useMemo(() => {
    const stamps = [
      vault?.createdAt,
      ...notes.map((note) => note.createdAt),
      ...fiches.map((card) => card.createdAt),
    ].filter(Boolean) as string[];
    return stamps.sort()[0];
  }, [vault?.createdAt, notes, fiches]);

  const methods = useMemo(() => {
    const seen = new Map<string, string>();
    for (const note of notes) seen.set(note.method, METHODS[note.method].label);
    return [...seen.values()];
  }, [notes]);

  if (!vault) {
    return (
      <Screen className="px-5">
        <AppBar back onBack={() => navigate("/spaces")} title="Vault" />
        <EmptyState
          icon={Stack}
          title="Vault introuvable"
          description="Cette catégorie a peut-être été supprimée. Les projets restent accessibles."
          action={
            <button type="button" className="btn-primary" onClick={() => navigate("/spaces")}>
              Voir les projets
            </button>
          }
        />
      </Screen>
    );
  }

  const openNote = (note: Note) => {
    if (note.method === "mindmap" && note.mindmapId) {
      navigate(`/mindmap/${note.mindmapId}`);
      return;
    }
    /* Une note Zettelkasten n’a pas de corps à elle : sa matière, ce sont les
       fiches du vault. On l’ouvre donc là où elle s’écrit. */
    if (note.method === "zettelkasten") {
      navigate(`/vault/${id}/fiches`);
      return;
    }
    navigate(`/note/${note.id}`);
  };

  return (
    <Screen withNav className="screen-wide">
      <TopBar
        backTo={project ? `/spaces/${project.id}` : "/spaces"}
        trail={[
          { label: "Einnote", to: "/" },
          { label: "Espaces", to: "/spaces" },
          ...(project ? [{ label: project.name, to: `/spaces/${project.id}` }] : []),
          { label: vault.name },
        ]}
        right={
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setEditOpen(true)}
              aria-label={`Renommer le vault ${vault.name}`}
              className="notion-btn min-h-[28px] px-2 text-muted"
            >
              <PencilSimple size={14} aria-hidden />
            </button>
            <button
              type="button"
              onClick={() => navigate(`/vault/${id}/graph`)}
              aria-label={`Graphe du vault ${vault.name}`}
              className="notion-btn"
            >
              <Graph size={14} weight="duotone" aria-hidden />
              Graphe
            </button>
          </div>
        }
      />

      <div className="notion-pg">
        {/* ------------------------------------------------ en-tête */}
        <header className="mb-6">
          {project && (
            <p className="mb-2 flex items-center gap-1.5 text-[12.5px] font-medium text-muted">
              <span className="truncate">{project.name}</span>
              <ArrowRight size={12} aria-hidden />
              <span className="text-ink">Catégorie</span>
            </p>
          )}
          <h1 className="notion-h1">{vault.name}</h1>
          <p className="mt-1.5 text-[14px] leading-[20px] text-muted">
            {vault.note || "Aucune description — dites à quoi sert cette catégorie."}
          </p>
          <p className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-[12.5px] text-muted">
            {created && <span>Créée le {formatDate(created)}</span>}
            <span aria-hidden>·</span>
            <span>
              {notes.length} note{notes.length > 1 ? "s" : ""}
            </span>
            <span aria-hidden>·</span>
            <span>
              {fiches.length} fiche{fiches.length > 1 ? "s" : ""}
            </span>
            {methods.length > 0 && (
              <>
                <span aria-hidden>·</span>
                <span>{methods.join(" · ")}</span>
              </>
            )}
          </p>

          <div className="mt-4 flex flex-wrap items-center gap-2">
            <button
              type="button"
              className="notion-btn-primary"
              onClick={() => navigate(`/new?vault=${id}`)}
            >
              <Plus size={14} weight="bold" aria-hidden />
              Nouvelle note
            </button>
            <button
              type="button"
              className="notion-btn"
              onClick={() => navigate(`/vault/${id}/fiches`)}
            >
              <Cards size={14} weight="duotone" aria-hidden />
              Fiches
              <span className="text-muted">{fiches.length}</span>
            </button>
            <button
              type="button"
              className="notion-btn"
              onClick={() => navigate(`/review/session?scope=vault&id=${id}&mode=all`)}
            >
              <ArrowsClockwise size={14} weight="duotone" aria-hidden />
              Réviser
            </button>
          </div>
        </header>

        {/* ------------------------------------------------ notes */}
        <section className="mt-6 border-t border-line pt-5">
          <h2 className="flex items-baseline gap-2 text-[14px] font-semibold text-ink">
            <NotePencil size={16} weight="duotone" className="text-accent" aria-hidden />
            Notes
            <span className="notion-tag text-[11.5px]" data-tone="muted">{notes.length}</span>
          </h2>
          <p className="mt-1 text-[12.5px] leading-[18px] text-muted">
            Chaque note traite un concept de cette catégorie. Elle garde sa méthode —
            plan, Cornell, carte mentale — et reste révisable.
          </p>

          {notes.length === 0 ? (
            <div className="mt-3">
              <EmptyState
                icon={NotePencil}
                title="Aucune note dans cette catégorie"
                description="Écrivez la première note de ce vault."
                action={
                  <button
                    type="button"
                    className="notion-btn-primary"
                    onClick={() => navigate(`/new?vault=${id}`)}
                  >
                    <Plus size={15} weight="bold" /> Écrire la première note
                  </button>
                }
              />
            </div>
          ) : (
            <ul className="notion-list mt-3">
              {notes.map((note) => {
                const meta = METHODS[note.method];
                const Icon = meta.icon;
                return (
                  <li key={note.id}>
                    <button
                      type="button"
                      onClick={() => openNote(note)}
                      className="notion-list-row"
                    >
                      <Icon size={16} weight="duotone" className="shrink-0 text-accent" aria-hidden />
                      <span className="min-w-0 flex-1 truncate font-medium text-[14px] text-ink">
                        {note.title}
                      </span>
                      <span className="notion-tag" data-tone="muted">{meta.label}</span>
                      <span className="hidden text-[12px] text-muted sm:inline">
                        {timeAgo(note.updatedAt)}
                      </span>
                      <ArrowRight size={14} className="shrink-0 text-muted" aria-hidden />
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        {/* ------------------------------------------------ fiches */}
        <section className="mt-7 border-t border-line pt-5">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <h2 className="flex items-baseline gap-2 text-[14px] font-semibold text-ink">
                <Cards size={16} weight="duotone" className="text-accent" aria-hidden />
                Fiches de révision
                <span className="notion-tag text-[11.5px]" data-tone="muted">{fiches.length}</span>
              </h2>
              <p className="mt-1 text-[12.5px] leading-[18px] text-muted">
                Une idée par fiche, avec sa source : c’est ce qui part en révision et
                ce que le graphe relie.
              </p>
            </div>
            <button
              type="button"
              className="notion-btn shrink-0"
              onClick={() => navigate(`/vault/${id}/fiches`)}
            >
              Ouvrir
              <ArrowRight size={13} aria-hidden />
            </button>
          </div>

          {fiches.length === 0 ? (
            <p className="mt-2 text-[12.5px] leading-[18px] text-muted">
              Aucune fiche. Elles se créent depuis la page Fiches, ou en écrivant une
              note Zettelkasten dans cette catégorie.
            </p>
          ) : (
            <ul className="notion-list mt-3">
              {fiches.slice(0, 4).map((card) => (
                <li key={card.id}>
                  <button
                    type="button"
                    onClick={() => navigate(`/vault/${id}/fiches?card=${encodeURIComponent(card.code)}`)}
                    className="notion-list-row"
                  >
                    <span className="notion-tag shrink-0 font-mono" data-tone="accent">
                      {card.code}
                    </span>
                    <span className="min-w-0 flex-1 truncate text-[13.5px] text-ink">{card.title}</span>
                    <span className="hidden shrink-0 text-[11.5px] text-muted sm:block">
                      {card.refs.length} renvoi{card.refs.length > 1 ? "s" : ""}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
          {fiches.length > 4 && (
            <button
              type="button"
              onClick={() => navigate(`/vault/${id}/fiches`)}
              className="mt-2 text-[12.5px] font-semibold text-accent hover:underline"
            >
              Voir les {fiches.length} fiches
            </button>
          )}
        </section>
      </div>

      <VaultSheet
        open={editOpen}
        onClose={() => setEditOpen(false)}
        projectId={vault.projectId ?? ""}
        vaultId={vault.id}
      />
    </Screen>
  );
}

function formatDate(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleDateString("fr", { day: "numeric", month: "long", year: "numeric" });
}
