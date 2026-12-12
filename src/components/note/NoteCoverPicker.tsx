import { useState, type ReactNode } from "react";
import { Check, Link, Trash2, Upload } from "lucide-react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Sheet } from "@/components/Layout";
import { WALLS, wallUrl } from "@/lib/walls";
import { processImageFile, validateCoverUrl } from "@/lib/imageStore";
import { useIsDesktop } from "@/lib/useMediaQuery";
import { cn } from "@/lib/utils";
import type { NoteCover } from "@/types";
import { submitsOnEnter } from "@/lib/keyboard";

/**
 * Nuances de couverture issues uniquement des jetons CSS du thème actif :
 * aucune couleur écrite en dur.
 */
export const COVER_COLOR_TOKENS: { id: string; label: string; css: string }[] = [
  {
    id: "v10-pastel",
    label: "Pastel aquarelle",
    css: "radial-gradient(120% 140% at 15% 0%, #f3d9b1, transparent 60%), radial-gradient(100% 160% at 90% 20%, #a9d3c9, transparent 65%), #d9cdea",
  },
  { id: "accent", label: "Couleur d’accent", css: "var(--accent)" },
  { id: "accent-soft", label: "Accent doux", css: "var(--accent-soft)" },
  { id: "surface-2", label: "Surface neutre", css: "var(--surface-2)" },
  { id: "highlight", label: "Surlignage chaud", css: "var(--highlight)" },
  { id: "danger-soft", label: "Terre douce", css: "var(--danger-soft)" },
  { id: "tint", label: "Voile profond", css: "var(--tint)" },
  { id: "mix-accent", label: "Brume d’accent", css: "color-mix(in srgb, var(--accent) 35%, var(--surface))" },
  { id: "mix-ink", label: "Encre atténuée", css: "color-mix(in srgb, var(--ink) 18%, var(--surface))" },
  { id: "mix-gold", label: "Papier doré", css: "color-mix(in srgb, var(--highlight) 55%, var(--surface))" },
  { id: "mix-rose", label: "Argile claire", css: "color-mix(in srgb, var(--danger) 24%, var(--surface))" },
];

export function coverBackgroundStyle(cover: NoteCover): {
  background?: string;
  src?: string;
} {
  if (cover.kind === "color") {
    const token = COVER_COLOR_TOKENS.find((c) => c.id === cover.value);
    return { background: token?.css ?? "var(--accent-soft)" };
  }
  if (cover.kind === "wall") {
    return { src: wallUrl(cover.value) };
  }
  if (cover.kind === "image" || cover.kind === "url") {
    return { src: cover.value };
  }
  return {};
}

export function NoteCoverPicker({
  cover,
  open,
  onOpenChange,
  onChange,
  trigger,
}: {
  cover?: NoteCover;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onChange: (cover: NoteCover | undefined) => void;
  trigger: ReactNode;
}) {
  const desktop = useIsDesktop();
  const body = (
    <NoteCoverPickerBody
      cover={cover}
      onSelect={(next) => {
        onChange(next);
        onOpenChange(false);
      }}
      onRemove={() => {
        onChange(undefined);
        onOpenChange(false);
      }}
    />
  );

  if (!desktop) {
    return (
      <>
        {trigger}
        <Sheet
          open={open}
          onClose={() => onOpenChange(false)}
          title="Couverture de la note"
        >
          {body}
        </Sheet>
      </>
    );
  }

  return (
    <Popover open={open} onOpenChange={onOpenChange}>
      <PopoverTrigger asChild>{trigger}</PopoverTrigger>
      <PopoverContent align="start" className="w-[360px] p-3">
        {body}
      </PopoverContent>
    </Popover>
  );
}

function NoteCoverPickerBody({
  cover,
  onSelect,
  onRemove,
}: {
  cover?: NoteCover;
  onSelect: (cover: NoteCover) => void;
  onRemove: () => void;
}) {
  const [tab, setTab] = useState<"color" | "wall" | "image" | "url">(
    cover?.kind ?? "wall",
  );
  const [urlInput, setUrlInput] = useState(cover?.kind === "url" ? cover.value : "");
  const [urlError, setUrlError] = useState<string | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);

  const handleUpload = async (file: File | undefined) => {
    if (!file) return;
    setUploadError(null);
    setUploading(true);
    try {
      const result = await processImageFile(file, "cover");
      onSelect({ kind: "image", value: result.dataUrl, y: cover?.y ?? 50 });
    } catch (error) {
      setUploadError(error instanceof Error ? error.message : "Import impossible.");
    } finally {
      setUploading(false);
    }
  };

  const submitUrl = () => {
    const check = validateCoverUrl(urlInput);
    if (check.ok === false) {
      setUrlError(check.error);
      return;
    }
    setUrlError(null);
    onSelect({ kind: "url", value: check.url, y: cover?.y ?? 50 });
  };

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[13px] font-semibold text-ink">Couverture de la page</span>
        {cover && (
          <button
            type="button"
            onClick={onRemove}
            className="flex items-center gap-1 rounded-md px-2 py-1 text-[12px] text-muted hover:bg-surface-2 hover:text-danger"
          >
            <Trash2 size={13} strokeWidth={1.75} aria-hidden />
            Retirer
          </button>
        )}
      </div>

      <Tabs value={tab} onValueChange={(v) => setTab(v as typeof tab)}>
        <TabsList className="grid w-full grid-cols-4">
          <TabsTrigger value="color">Couleurs</TabsTrigger>
          <TabsTrigger value="wall">Fonds</TabsTrigger>
          <TabsTrigger value="image">Importer</TabsTrigger>
          <TabsTrigger value="url">Lien</TabsTrigger>
        </TabsList>

        <TabsContent value="color" className="mt-2.5">
          <div className="grid grid-cols-5 gap-2">
            {COVER_COLOR_TOKENS.map((item) => {
              const active = cover?.kind === "color" && cover.value === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  aria-label={item.label}
                  aria-pressed={active}
                  title={item.label}
                  onClick={() => onSelect({ kind: "color", value: item.id, y: cover?.y ?? 50 })}
                  style={{ background: item.css }}
                  className={cn(
                    "relative flex h-11 items-center justify-center rounded-lg border transition-transform focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent",
                    active ? "border-accent ring-2 ring-accent" : "border-line",
                  )}
                >
                  {active && (
                    <span className="flex h-5 w-5 items-center justify-center rounded-full bg-surface text-ink">
                      <Check size={12} strokeWidth={2.2} aria-hidden />
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </TabsContent>

        <TabsContent value="wall" className="mt-2.5">
          <p className="mb-2 text-[12px] text-muted">
            24 fonds Einnote locaux, chargés sans réseau externe.
          </p>
          <div className="grid max-h-56 grid-cols-3 gap-1.5 overflow-y-auto pr-1">
            {WALLS.map((wall) => {
              const active = cover?.kind === "wall" && cover.value === wall.id;
              return (
                <button
                  key={wall.id}
                  type="button"
                  aria-label={`Fond ${wall.label}`}
                  aria-pressed={active}
                  onClick={() => onSelect({ kind: "wall", value: wall.id, y: cover?.y ?? 50 })}
                  className={cn(
                    "group relative h-14 overflow-hidden rounded-lg border text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent",
                    active ? "border-accent ring-2 ring-accent" : "border-line",
                  )}
                >
                  <img
                    src={wallUrl(wall.id)}
                    alt=""
                    aria-hidden="true"
                    className="h-full w-full object-cover"
                  />
                  <span className="absolute inset-x-0 bottom-0 truncate bg-surface/85 px-1.5 py-0.5 text-[10.5px] font-medium text-ink">
                    {wall.label}
                  </span>
                  {active && (
                    <span className="absolute right-1 top-1 flex h-4 w-4 items-center justify-center rounded-full bg-accent text-on-accent">
                      <Check size={12} strokeWidth={2.2} aria-hidden />
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </TabsContent>

        <TabsContent value="image" className="mt-2.5 flex flex-col gap-2">
          <p className="text-[12.5px] leading-[18px] text-muted">
            Largeur plafonnée à 1600 px et compressée sous 300 Ko sur cet appareil.
          </p>
          <label className="flex cursor-pointer flex-col items-center justify-center gap-1.5 rounded-xl border border-dashed border-line bg-surface-2/50 p-5 text-center transition-colors hover:border-accent">
            <Upload size={22} strokeWidth={1.75} className="text-accent-ink" aria-hidden />
            <span className="text-[13px] font-medium text-ink">
              {uploading ? "Compression en cours…" : "Importer une image"}
            </span>
            <input
              type="file"
              accept="image/*"
              className="sr-only"
              onChange={(e) => void handleUpload(e.target.files?.[0])}
            />
          </label>
          {uploadError && (
            <p role="alert" className="text-[12.5px] text-danger">
              {uploadError}
            </p>
          )}
        </TabsContent>

        <TabsContent value="url" className="mt-2.5 flex flex-col gap-2">
          <label htmlFor="cover-url-input" className="text-[12.5px] font-medium text-ink">
            Adresse de l’image (https://)
          </label>
          <div className="flex gap-1.5">
            <div className="relative flex-1">
              <Link
                size={14}
                strokeWidth={1.75}
                className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-muted"
                aria-hidden
              />
              <input
                id="cover-url-input"
                type="url"
                value={urlInput}
                onChange={(e) => {
                  setUrlInput(e.target.value);
                  setUrlError(null);
                }}
                onKeyDown={(e) => {
                  if (submitsOnEnter(e)) {
                    e.preventDefault();
                    submitUrl();
                  }
                }}
                placeholder="https://exemple.org/image.jpg"
                className="field h-9 pl-8 text-[13px]"
              />
            </div>
            <button
              type="button"
              onClick={submitUrl}
              className="h-9 rounded-rect bg-accent px-3 text-[13px] font-semibold text-on-accent"
            >
              Appliquer
            </button>
          </div>
          {urlError && (
            <p role="alert" className="text-[12.5px] text-danger">
              {urlError}
            </p>
          )}
          <p className="text-[11.5px] leading-[17px] text-muted">
            Le navigateur télécharge cette image uniquement pour l’afficher ici.
            Pour un usage hors ligne garanti, préférez « Fonds » ou « Importer ».
          </p>
        </TabsContent>
      </Tabs>
    </div>
  );
}
