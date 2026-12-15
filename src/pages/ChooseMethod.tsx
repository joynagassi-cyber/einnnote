import { useState } from "react";
import { useSearchParams } from "react-router-dom";
import {
  ArrowRight,
  FilePlus,
  SquarePen,
  Sparkles,
} from "lucide-react";
import { Screen, Sheet } from "@/components/Layout";
import { TopBar } from "@/components/TopBar";
import {
  MindmapTemplateGallery,
  NoteTemplateGallery,
  ZettelTemplateGallery,
} from "@/components/TemplateGallery";
import { EFFORT_DOTS, METHODS, METHOD_ORDER } from "@/lib/methods";
import { useContentStore } from "@/stores/useContentStore";
import { useToast } from "@/stores/useToast";
import { useAppStore } from "@/stores/useAppStore";
import { cn } from "@/lib/utils";
import type { Method } from "@/types";
import { MINDMAP_TEMPLATES, type MindmapTemplate } from "@/lib/templates/mindmaps";
import {
  ZETTEL_TEMPLATES,
  noteTemplatesFor,
  type NoteTemplate,
  type ZettelTemplate,
} from "@/lib/templates/notes";
import {
  mindmapFromTemplate,
  noteFromTemplate,
  zettelFromTemplate,
} from "@/lib/templates/apply";
import { useViewNavigate } from "@/lib/useViewNavigate";

/**
 * Choix de la méthode, puis du modèle.
 *
 * Une page blanche est le pire point de départ : elle demande de connaître la
 * méthode avant de l’avoir pratiquée. On propose donc 6 modèles par méthode
 * (14 pour la carte mentale), chacun rattaché à un cas d’usage réel, et une
 * sortie « page blanche » pour ceux qui savent déjà ce qu’ils font.
 *
 * Un modèle se choisit **avant** la création : il remplit le contenu, il ne le
 * remplace pas plus tard. Tout reste éditable ensuite — c’est le principe du
 * remix.
 */
export default function ChooseMethod() {
  const navigate = useViewNavigate();
  const [params] = useSearchParams();
  const createNote = useContentStore((s) => s.createNote);
  const addZettelCard = useContentStore((s) => s.addZettelCard);
  const activeProjectId = useAppStore((s) => s.activeProjectId) ?? undefined;
  const toast = useToast((s) => s.show);
  const [method, setMethod] = useState<Method | null>(null);

  /* On peut créer une note **dans une catégorie** : la note naît alors rangée,
     au lieu de naître libre puis d’être déplacée à la main. */
  const vaultId = params.get("vault") ?? undefined;
  const vault = useContentStore((s) => s.vaults.find((v) => v.id === vaultId));
  const projectId =
    vault?.projectId ?? params.get("project") ?? activeProjectId;

  const openWith = (note: { id: string; method: Method; mindmapId?: string; vaultId?: string }) => {
    /* Le tableau blanc a une planche **et** du texte : il s’ouvre donc sur la
       note, pas sur la carte. La carte d’une carte mentale reste son ouverture
       naturelle. */
    if (note.method === "mindmap" && note.mindmapId)
      navigate(`/mindmap/${note.mindmapId}`, { replace: true });
    else if (note.method === "zettelkasten" && note.vaultId)
      navigate(`/vault/${note.vaultId}/fiches`, { replace: true });
    else navigate(`/note/${note.id}`, { replace: true });
  };

  const blank = (target: Method) => {
    const note = createNote(target, {
      projectId,
      vaultId,

      title:
        target === "cornell"
          ? "Nouvelle note Cornell"
          : target === "mindmap"
            ? "Nouvelle carte mentale"
            : "Note sans titre",
    });
    setMethod(null);
    if (target === "zettelkasten") toast("Vault ouvert : ajoutez une carte", "accent");
    openWith(note);
  };

  const fromNoteTemplate = (template: NoteTemplate) => {
    const seed = noteFromTemplate(template);
    const note = createNote(template.method, {
      projectId,
      vaultId,
      title: seed.title,
      collection: seed.collection,
      blocks: seed.blocks,
    });
    setMethod(null);
    toast(`Modèle « ${template.name} » prêt`, "accent");
    openWith(note);
  };

  const fromMindmapTemplate = (template: MindmapTemplate) => {
    const note = createNote("mindmap", {
      projectId,
      vaultId,
      title: template.name,
      mindmap: mindmapFromTemplate(template),
    });
    setMethod(null);
    toast(`Modèle « ${template.name} » prêt`, "accent");
    openWith(note);
  };

  const fromZettelTemplate = (template: ZettelTemplate) => {
    const note = createNote("zettelkasten", {
      projectId,
      vaultId,
      title: template.name,
    });
    if (note.vaultId) {
      const seed = zettelFromTemplate(template);
      addZettelCard({ vaultId: note.vaultId, ...seed });
    }
    setMethod(null);
    toast("Première fiche créée", "accent");
    openWith(note);
  };

  /* Le tableau blanc écrit comme un plan : il propose donc les mêmes modèles
     de texte. Sa planche, elle, naît vierge — remplir un canevas à la main est
     justement le geste qu’on vient y faire. */
  const noteTemplates =
    method === "outline" || method === "cornell" || method === "whiteboard"
      ? noteTemplatesFor(method === "whiteboard" ? "outline" : method)
      : [];

  return (
    <Screen className="screen-wide">
      <TopBar
        backTo={vaultId ? `/vault/${vaultId}` : "/"}
        trail={[
          { label: "Einnote", to: "/" },
          ...(vault ? [{ label: vault.name, to: `/vault/${vault.id}` }] : []),
          { label: "Nouvelle note" },
        ]}
      />

      <div className="notion-pg">
        <header className="mb-6">
          <div className="mb-2 flex h-12 w-12 items-center justify-center rounded-card bg-surface-2 text-accent">
            <SquarePen size={26} aria-hidden />
          </div>
          {vault ? (
            <>
              <p className="text-[12.5px] font-medium text-muted">
                Nouvelle note dans le vault{" "}
                <span className="text-ink">« {vault.name} »</span>
              </p>
              <h1 className="notion-h1 mt-1">
                Comment voulez-vous l’écrire ?
              </h1>
              <p className="mt-1.5 text-[14.5px] leading-[22px] text-muted">
                La note sera rangée dans cette catégorie.
              </p>
            </>
          ) : (
            <>
              <h1 className="notion-h1">
                Que voulez-vous faire ?
              </h1>
              <p className="mt-1.5 text-[14.5px] leading-[22px] text-muted">
                Choisissez une méthode.
              </p>
            </>
          )}
        </header>

        <div className="notion-list divide-y divide-line border-y border-line">
          {METHOD_ORDER.map((id) => {
            const meta = METHODS[id];
            const Icon = meta.icon;
            const selected = id === "cornell";
            return (
              <button
                key={id}
                type="button"
                onClick={() => setMethod(id)}
                className="flex w-full items-center gap-3.5 px-2.5 py-3.5 text-left transition-colors hover:bg-surface-2"
              >
                <span
                  className={cn(
                    "flex h-10 w-10 shrink-0 items-center justify-center rounded-rect",
                    selected ? "bg-accent-soft text-accent" : "bg-surface-2 text-ink",
                  )}
                  aria-hidden="true"
                >
                  <Icon size={20} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex flex-wrap items-center gap-2">
                    <span className="font-serif text-[17px] font-semibold text-ink">
                      {meta.label}
                    </span>
                    {meta.recommended && (
                      <span className="notion-tag" data-tone="accent">
                        {meta.recommended}
                      </span>
                    )}
                    <span className="inline-flex items-center gap-1 text-[11.5px] text-muted">
                      {meta.effortLabel}
                      <span className="flex items-center gap-0.5" aria-hidden="true">
                        {EFFORT_DOTS(meta.effort).map((filled, index) => (
                          <span
                            key={index}
                            className={cn(
                              "h-[5px] w-[5px] rounded-full",
                              filled ? "bg-accent" : "bg-line-strong",
                            )}
                          />
                        ))}
                      </span>
                      <span className="sr-only">effort {meta.effort} sur 4</span>
                    </span>
                  </span>
                  <span className="mt-0.5 block text-[13.5px] text-muted">
                    {meta.tagline}
                  </span>
                  <span className="mt-1 inline-flex items-center gap-1 text-[12px] font-medium text-accent">
                    <Sparkles size={12} aria-hidden />
                    {id === "mindmap"
                      ? `${MINDMAP_TEMPLATES.length} modèles de carte`
                      : id === "zettelkasten"
                        ? `${ZETTEL_TEMPLATES.length} modèles de fiche`
                        : id === "whiteboard"
                          ? "Texte et planche, sans modèle imposé"
                          : "6 modèles prêts à l’emploi"}
                  </span>
                </span>
                <ArrowRight size={16} className="shrink-0 text-muted" aria-hidden />
              </button>
            );
          })}
        </div>

        <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => blank("outline")}
            className="notion-btn"
          >
            Je lis simplement, sans prendre de note
          </button>

          <button
            type="button"
            onClick={() => navigate("/learn/c-2")}
            className="text-[13px] font-medium text-accent underline-offset-4 hover:underline"
          >
            Comment choisir ? Voir le cours
          </button>
        </div>

        <Sheet
          open={method !== null}
          onClose={() => setMethod(null)}
          size="wide"
          title={
            method
              ? `${METHODS[method].label} — ${
                  noteTemplates.length ||
                  (method === "mindmap" ? MINDMAP_TEMPLATES.length : ZETTEL_TEMPLATES.length)
                } modèles`
              : "Modèles"
          }
        >
          <p className="mb-3 text-[13.5px] leading-[20px] text-muted">
            Chaque modèle vient d’une méthode qui existe. Choisissez par usage, pas
            par style : tout se réécrit ensuite.
          </p>

          {method === "mindmap" && (
            <MindmapTemplateGallery
              templates={MINDMAP_TEMPLATES}
              onPick={fromMindmapTemplate}
            />
          )}

          {method === "zettelkasten" && (
            <ZettelTemplateGallery
              templates={ZETTEL_TEMPLATES}
              onPick={fromZettelTemplate}
            />
          )}

          {(method === "outline" ||
            method === "cornell" ||
            method === "whiteboard") && (
            <NoteTemplateGallery templates={noteTemplates} onPick={fromNoteTemplate} />
          )}

          <button
            type="button"
            onClick={() => method && blank(method)}
            className="notion-btn mt-4 w-full justify-center py-2.5 text-muted"
          >
            <FilePlus size={15} aria-hidden />
            Partir d’une page blanche
          </button>
        </Sheet>
      </div>
    </Screen>
  );
}
