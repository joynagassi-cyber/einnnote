import { useMemo, useState } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import {
  Image as ImageIcon,
  Link,
  Sparkles,
  X,
} from "lucide-react";
import { Screen, Sheet } from "@/components/Layout";
import { TopBar } from "@/components/TopBar";
import { useContentStore } from "@/stores/useContentStore";
import { useToast } from "@/stores/useToast";
import { cn } from "@/lib/utils";
import { ZETTEL_TEMPLATES } from "@/lib/templates/notes";
import { titleFromTemplate } from "@/lib/templates/apply";

export default function ZettelForm() {
  const { id = "" } = useParams();
  const [params] = useSearchParams();
  const editId = params.get("edit");
  const navigate = useNavigate();
  const toast = useToast((s) => s.show);

  const vault = useContentStore((s) => s.vaults.find((v) => v.id === id));
  const allCards = useContentStore((s) => s.zettel);
  const addZettelCard = useContentStore((s) => s.addZettelCard);
  const updateZettelCard = useContentStore((s) => s.updateZettelCard);

  const vaultCards = useMemo(
    () => allCards.filter((c) => c.vaultId === id),
    [allCards, id],
  );
  const editing = editId ? allCards.find((c) => c.id === editId) : undefined;

  const [title, setTitle] = useState(editing?.title ?? "");
  const [body, setBody] = useState(editing?.body ?? "");
  const [source, setSource] = useState(editing?.source ?? "");
  const [link, setLink] = useState("");
  const [showLink, setShowLink] = useState(false);
  const [image, setImage] = useState(editing?.image ?? false);
  const [refs, setRefs] = useState<string[]>(editing?.refs ?? []);
  const [refsOpen, setRefsOpen] = useState(false);
  const [mentionQuery, setMentionQuery] = useState<string | null>(null);
  const [mentionCursor, setMentionCursor] = useState(0);

  const wordCount = useMemo(() => {
    const clean = body.trim();
    return clean ? clean.split(/\s+/).length : 0;
  }, [body]);

  const backlinks = useMemo(() => {
    if (!editing) return [];
    return vaultCards.filter(
      (c) => c.id !== editing.id && c.refs.includes(editing.code),
    );
  }, [editing, vaultCards]);

  const mentionMatches = useMemo(() => {
    if (mentionQuery === null) return [];
    const q = mentionQuery.trim().toLowerCase();
    return vaultCards
      .filter(
        (c) =>
          c.id !== editing?.id &&
          (!q || c.title.toLowerCase().includes(q) || c.code.toLowerCase().includes(q)),
      )
      .slice(0, 6);
  }, [mentionQuery, vaultCards, editing?.id]);

  const insertCardMention = (code: string, titleText: string) => {
    const replaced = body.replace(/\[\[[^[\]\n]*$/, `[[${code} ${titleText}]] `);
    setBody(replaced);
    if (!refs.includes(code)) setRefs((list) => [...list, code]);
    setMentionQuery(null);
    setMentionCursor(0);
  };

  const nextCode = useMemo(() => {
    if (editing) return editing.code;
    const nextIndex = vaultCards.length + 1;
    const letter = String.fromCharCode(65 + Math.min(25, Math.ceil(nextIndex / 9) - 1));
    const number = nextIndex % 9 === 0 ? 9 : nextIndex % 9;
    return `#1${letter}${nextIndex <= 9 ? "" : number}`;
  }, [editing, vaultCards.length]);

  const canSave = title.trim().length > 0 && body.trim().length > 0;

  const save = () => {
    if (!canSave) return;
    const finalSource = [source.trim(), link.trim()].filter(Boolean).join(" — ");
    const finalRefs = refs;

    if (editing) {
      updateZettelCard(editing.id, {
        title: title.trim(),
        body: body.trim(),
        source: finalSource,
        refs: finalRefs,
        image,
      });
      toast("Carte mise à jour", "accent");
      navigate(`/vault/${id}/fiches?card=${encodeURIComponent(editing.code)}`, { replace: true });
      return;
    } else {
      const created = addZettelCard({
        vaultId: id,
        title: title.trim(),
        body: body.trim(),
        source: finalSource,
        refs: finalRefs,
      });
      toast("Carte ajoutée au vault", "accent");
      navigate(`/vault/${id}/fiches?card=${encodeURIComponent(created.code)}`, { replace: true });
      return;
    }
    navigate(`/vault/${id}/fiches`, { replace: true });
  };

  if (!vault) {
    return (
      <Screen className="px-5">
        <p className="mt-10 text-center text-muted">Vault introuvable.</p>
      </Screen>
    );
  }

  return (
    <Screen>
      <TopBar
        backTo={() => navigate(`/vault/${id}/fiches`)}
        trail={[
          { label: "Einnote", to: "/" },
          { label: vault.name, to: `/vault/${id}` },
          { label: editing ? editing.code : nextCode },
        ]}
        right={
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => navigate(`/vault/${id}/fiches`)}
              className="notion-btn"
            >
              Annuler
            </button>
            <button
              type="button"
              onClick={save}
              disabled={!canSave}
              className="notion-btn-primary disabled:opacity-40"
            >
              Enregistrer
            </button>
          </div>
        }
      />

      <div className="notion-pg-note">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <h1 className="font-serif text-[18px] font-semibold text-ink">
            {editing ? "Modifier la carte" : "Nouvelle carte"}
          </h1>
          <button
            type="button"
            onClick={() => navigate(`/vault/${id}`)}
            className="notion-btn text-[12.5px] text-accent"
          >
            Voir dans le graphe
          </button>
        </div>

        {/* Modèles Zettelkasten conservés et stylisés Notion */}
        {!editing && (
          <div className="mb-5">
            <p className="flex items-center gap-1.5 text-[12.5px] font-semibold text-muted">
              <Sparkles size={13} className="text-accent" aria-hidden />
              Partir d’un modèle
            </p>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {ZETTEL_TEMPLATES.map((template) => {
                const active = title === titleFromTemplate(template.title);
                return (
                  <button
                    key={template.id}
                    type="button"
                    aria-pressed={active}
                    title={template.intent}
                    onClick={() => {
                      setTitle(titleFromTemplate(template.title));
                      setBody(template.body);
                      if (template.source) setSource(template.source);
                      setRefs(template.refs);
                      toast(`Modèle « ${template.name} » chargé`);
                    }}
                    className={cn(
                      "notion-btn text-[12.5px]",
                      active && "border-accent bg-accent-soft text-accent-ink",
                    )}
                  >
                    {template.name}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Corps façon page Notion + table de propriétés */}
        <div>
          <label htmlFor="zettel-title" className="sr-only">
            Titre de l’idée
          </label>
          <input
            id="zettel-title"
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            placeholder="Une idée, en quelques mots"
            className="notion-h1 w-full border-0 bg-transparent outline-none focus:outline-none focus-visible:outline-none placeholder:text-muted/50"
          />

          <dl className="notion-props mt-3">
            <dt className="text-muted">Identifiant</dt>
            <dd>
              <span className="notion-tag font-mono" data-tone="accent">{nextCode}</span>
            </dd>
            <dt className="text-muted">Coffre</dt>
            <dd>
              <span className="notion-tag" data-tone="muted">Vault {vault.name}</span>
            </dd>
            <dt className="text-muted">
              <label htmlFor="zettel-source">Source ou référence</label>
            </dt>
            <dd>
              <input
                id="zettel-source"
                value={source}
                onChange={(event) => setSource(event.target.value)}
                placeholder="Auteur, ouvrage, page"
                className="w-full border-0 bg-transparent text-[13.5px] text-ink outline-none focus:outline-none focus-visible:outline-none placeholder:text-muted/60"
              />
            </dd>
          </dl>

          {showLink && (
            <input
              value={link}
              onChange={(event) => setLink(event.target.value)}
              placeholder="https://…"
              inputMode="url"
              aria-label="Lien"
              className="field-line mt-3 text-[14px]"
            />
          )}

          <div className="mt-5 flex items-center justify-between gap-2">
            <label htmlFor="zettel-body" className="text-[12.5px] font-medium text-muted">
              Dans vos propres mots
            </label>
            <span
              aria-live="polite"
              className={cn(
                "text-[12px] font-medium",
                wordCount > 150 ? "text-danger" : "text-muted",
              )}
            >
              {wordCount} mot{wordCount > 1 ? "s" : ""} sur 150
              {wordCount > 150 ? " — une idée par fiche conseillée" : ""}
            </span>
          </div>
          <div className="relative mt-1.5">
            <textarea
              id="zettel-body"
              value={body}
              onChange={(event) => {
                const nextVal = event.target.value;
                setBody(nextVal);
                const match = nextVal.match(/\[\[([^[\]\n]*)$/);
                if (match) {
                  setMentionQuery(match[1]);
                  setMentionCursor(0);
                } else {
                  setMentionQuery(null);
                }
              }}
              onKeyDown={(event) => {
                if (mentionQuery === null) return;
                const total = mentionMatches.length + (mentionQuery.trim() ? 1 : 0);
                if (total === 0) return;
                if (event.key === "ArrowDown") {
                  event.preventDefault();
                  setMentionCursor((c) => (c + 1) % total);
                } else if (event.key === "ArrowUp") {
                  event.preventDefault();
                  setMentionCursor((c) => (c - 1 + total) % total);
                } else if (event.key === "Enter") {
                  event.preventDefault();
                  if (mentionCursor < mentionMatches.length) {
                    const chosen = mentionMatches[mentionCursor];
                    insertCardMention(chosen.code, chosen.title);
                  } else if (mentionQuery.trim()) {
                    const created = addZettelCard({
                      vaultId: id,
                      title: mentionQuery.trim(),
                      body: "À compléter.",
                      source: vault.name,
                      refs: [],
                    });
                    insertCardMention(created.code, created.title);
                    toast(`Fiche « ${created.title} » créée`, "accent");
                  }
                } else if (event.key === "Escape") {
                  event.preventDefault();
                  setMentionQuery(null);
                }
              }}
              rows={7}
              placeholder="Reformulez l’idée sans copier la source. Tapez [[ pour lier une fiche."
              className="note-text w-full resize-none border-0 bg-transparent py-1 text-ink outline-none focus:outline-none focus-visible:outline-none placeholder:text-muted/60"
            />
            {mentionQuery !== null && (
              <div
                role="listbox"
                aria-label="Fiches à lier"
                className="mt-1 rounded-card border border-line bg-surface p-1.5"
              >
                {mentionMatches.map((card, idx) => (
                  <button
                    key={card.id}
                    type="button"
                    role="option"
                    aria-selected={idx === mentionCursor}
                    onClick={() => insertCardMention(card.code, card.title)}
                    className={cn(
                      "notion-list-row min-h-[32px] py-1 text-[13px]",
                      idx === mentionCursor && "bg-accent-soft text-accent-ink",
                    )}
                  >
                    <span className="font-mono text-[12px] font-semibold text-accent">
                      {card.code}
                    </span>
                    <span className="truncate">{card.title}</span>
                  </button>
                ))}
                {mentionQuery.trim() && (
                  <button
                    type="button"
                    role="option"
                    aria-selected={mentionCursor === mentionMatches.length}
                    onClick={() => {
                      const created = addZettelCard({
                        vaultId: id,
                        title: mentionQuery.trim(),
                        body: "À compléter.",
                        source: vault.name,
                        refs: [],
                      });
                      insertCardMention(created.code, created.title);
                      toast(`Fiche « ${created.title} » créée`, "accent");
                    }}
                    className={cn(
                      "notion-list-row min-h-[32px] py-1 text-[13px] font-medium",
                      mentionCursor === mentionMatches.length &&
                        "bg-accent-soft text-accent-ink",
                    )}
                  >
                    Créer la fiche « {mentionQuery.trim()} »
                  </button>
                )}
              </div>
            )}
          </div>

          <div className="mt-5 flex flex-wrap gap-2 border-t border-line pt-4">
            <button
              type="button"
              onClick={() => setImage((value) => !value)}
              aria-pressed={image}
              className={cn(
                "notion-btn",
                image && "border-accent bg-accent-soft text-accent-ink",
              )}
            >
              <ImageIcon size={15} /> Image
            </button>
            <button
              type="button"
              onClick={() => setShowLink((value) => !value)}
              aria-pressed={showLink}
              className={cn(
                "notion-btn",
                showLink && "border-accent bg-accent-soft text-accent-ink",
              )}
            >
              <Link size={15} /> Lien
            </button>
            <button
              type="button"
              onClick={() => setRefsOpen(true)}
              className="notion-btn"
            >
              <Link size={15} /> Référence
            </button>
          </div>

          {image && (
            <div className="mt-3 flex h-24 items-center justify-center rounded-card border border-dashed border-line-strong text-[13px] text-muted">
              Image jointe (prototype)
            </div>
          )}

          {refs.length > 0 && (
            <div className="mt-5 border-t border-line pt-4">
              <h2 className="mb-2 text-[12.5px] font-semibold text-muted">
                Références sortantes
              </h2>
              <div className="flex flex-wrap gap-1.5">
                {refs.map((ref) => {
                  const target = vaultCards.find((c) => c.code === ref);
                  return (
                    <span key={ref} className="notion-tag" data-tone="accent">
                      Voir {ref}
                      {target ? ` · ${target.title}` : ""}
                      <button
                        type="button"
                        aria-label={`Retirer la référence ${ref}`}
                        onClick={() => setRefs((list) => list.filter((r) => r !== ref))}
                      >
                        <X size={12} />
                      </button>
                    </span>
                  );
                })}
              </div>
            </div>
          )}

          {backlinks.length > 0 && (
            <div className="mt-5 border-t border-line pt-4">
              <h2 className="mb-2 text-[12.5px] font-semibold text-muted">
                Cité par ({backlinks.length})
              </h2>
              <ul className="notion-list">
                {backlinks.map((sourceCard) => (
                  <li key={sourceCard.id}>
                    <button
                      type="button"
                      onClick={() => navigate(`/vault/${id}/new?edit=${sourceCard.id}`)}
                      className="notion-list-row"
                    >
                      <span className="notion-tag font-mono" data-tone="muted">
                        {sourceCard.code}
                      </span>
                      <span className="truncate text-[13.5px] text-ink">{sourceCard.title}</span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>

        <p className="mt-6 text-[13px] leading-[20px] text-muted">
          Une carte, une seule idée, écrite avec vos mots. Notez toujours la
          source : sans elle, la carte n’est qu’une rumeur.
        </p>
      </div>

      <Sheet
        open={refsOpen}
        onClose={() => setRefsOpen(false)}
        title="Relier à une carte"
      >
        <p className="mb-3 text-[14px] leading-[21px] text-muted">
          Les références sont manuelles, comme chez Luhmann. Choisissez la carte
          que cette idée éclaire.
        </p>
        <div className="flex flex-col gap-2">
          {vaultCards
            .filter((card) => card.id !== editing?.id)
            .map((card) => {
              const active = refs.includes(card.code);
              return (
                <button
                  key={card.id}
                  type="button"
                  onClick={() =>
                    setRefs((list) =>
                      active
                        ? list.filter((r) => r !== card.code)
                        : [...list, card.code],
                    )
                  }
                  className={cn(
                    "row",
                    active && "border-accent bg-accent-soft",
                  )}
                >
                  <span className="w-12 shrink-0 text-[13px] font-semibold text-accent">
                    {card.code}
                  </span>
                  <span className="min-w-0 flex-1 truncate font-serif text-[16px] font-semibold">
                    {card.title}
                  </span>
                  {active && (
                    <span className="text-[13px] font-semibold text-accent-ink">
                      Liée
                    </span>
                  )}
                </button>
              );
            })}
        </div>
        <button
          type="button"
          className="btn-primary mt-4 w-full"
          onClick={() => setRefsOpen(false)}
        >
          Terminé
        </button>
      </Sheet>
    </Screen>
  );
}
