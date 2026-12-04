import { useMemo, useState, type ReactNode } from "react";
import { emojis } from "@domternal/extension-emoji";
import {
  MagnifyingGlass,
  Shuffle,
  Trash,
  UploadSimple,
} from "@phosphor-icons/react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Sheet } from "@/components/Layout";
import { IconGridShared } from "@/components/note/IconGridShared";
import { processImageFile } from "@/lib/imageStore";
import { useIsDesktop } from "@/lib/useMediaQuery";
import { cn } from "@/lib/utils";
import type { NoteIcon } from "@/types";

const RECENT_EMOJI_KEY = "engram.emoji.recent";

const GROUP_LABELS_FR: Record<string, string> = {
  "Smileys & Emotion": "Visages",
  "People & Body": "Gestes et personnes",
  "Animals & Nature": "Nature",
  "Food & Drink": "Cuisine",
  "Travel & Places": "Lieux et voyages",
  Activities: "Activités",
  Objects: "Objets",
  Symbols: "Symboles",
  Flags: "Drapeaux",
};

const SKIN_TONES = [
  { id: "", label: "Teinte neutre", sample: "👋" },
  { id: "\u{1F3FB}", label: "Teinte claire", sample: "👋🏻" },
  { id: "\u{1F3FC}", label: "Teinte moyenne-claire", sample: "👋🏼" },
  { id: "\u{1F3FD}", label: "Teinte moyenne", sample: "👋🏽" },
  { id: "\u{1F3FE}", label: "Teinte mate", sample: "👋🏾" },
  { id: "\u{1F3FF}", label: "Teinte foncée", sample: "👋🏿" },
] as const;

interface EmojiItem {
  emoji: string;
  name: string;
  shortcodes: string[];
  tags: string[];
  group?: string;
}

const ALL_EMOJIS = (emojis as EmojiItem[]).filter((item) => item.emoji);

function readRecentEmojis(): string[] {
  try {
    const raw = localStorage.getItem(RECENT_EMOJI_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x) => typeof x === "string") : [];
  } catch {
    return [];
  }
}

function pushRecentEmoji(value: string) {
  try {
    const next = [value, ...readRecentEmojis().filter((item) => item !== value)].slice(0, 16);
    localStorage.setItem(RECENT_EMOJI_KEY, JSON.stringify(next));
  } catch {
    /* ignore */
  }
}

function applyTone(emoji: string, tone: string, group?: string): string {
  if (!tone || group !== "People & Body") return emoji;
  if (/[\u{1F3FB}-\u{1F3FF}]/u.test(emoji)) return emoji;
  return `${emoji}${tone}`;
}

export function NoteIconPicker({
  icon,
  open,
  onOpenChange,
  onChange,
  trigger,
}: {
  icon?: NoteIcon;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onChange: (icon: NoteIcon | undefined) => void;
  trigger: ReactNode;
}) {
  const desktop = useIsDesktop();
  const content = (
    <NoteIconPickerBody
      icon={icon}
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
          title="Icône de la note"
        >
          {content}
        </Sheet>
      </>
    );
  }

  return (
    <Popover open={open} onOpenChange={onOpenChange}>
      <PopoverTrigger asChild>{trigger}</PopoverTrigger>
      <PopoverContent align="start" className="w-[340px] p-3">
        {content}
      </PopoverContent>
    </Popover>
  );
}

function NoteIconPickerBody({
  icon,
  onSelect,
  onRemove,
}: {
  icon?: NoteIcon;
  onSelect: (icon: NoteIcon) => void;
  onRemove: () => void;
}) {
  const [tab, setTab] = useState<"emoji" | "phosphor" | "image">(
    icon?.kind === "phosphor" ? "phosphor" : icon?.kind === "image" ? "image" : "emoji",
  );
  const [query, setQuery] = useState("");
  const [tone, setTone] = useState("");
  const [recent, setRecent] = useState<string[]>(() => readRecentEmojis());
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);

  const filteredEmojis = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = q
      ? ALL_EMOJIS.filter(
          (item) =>
            item.name.toLowerCase().includes(q) ||
            item.shortcodes.some((s) => s.toLowerCase().includes(q)) ||
            item.tags.some((t) => t.toLowerCase().includes(q)) ||
            (GROUP_LABELS_FR[item.group ?? ""] ?? "").toLowerCase().includes(q),
        )
      : ALL_EMOJIS.slice(0, 140);
    return list;
  }, [query]);

  const groupedEmojis = useMemo(() => {
    const groups = new Map<string, EmojiItem[]>();
    for (const item of filteredEmojis) {
      const label = GROUP_LABELS_FR[item.group ?? ""] ?? "Autres";
      groups.set(label, [...(groups.get(label) ?? []), item]);
    }
    return [...groups.entries()];
  }, [filteredEmojis]);

  const pickEmoji = (emoji: string) => {
    pushRecentEmoji(emoji);
    setRecent(readRecentEmojis());
    onSelect({ kind: "emoji", value: emoji });
  };

  const pickRandom = () => {
    const candidate = ALL_EMOJIS[Math.floor(Math.random() * ALL_EMOJIS.length)];
    if (candidate) {
      pickEmoji(applyTone(candidate.emoji, tone, candidate.group));
    }
  };

  const handleUpload = async (file: File | undefined) => {
    if (!file) return;
    setUploadError(null);
    setUploading(true);
    try {
      const result = await processImageFile(file, "icon");
      onSelect({ kind: "image", value: result.dataUrl });
    } catch (error) {
      setUploadError(error instanceof Error ? error.message : "Import impossible.");
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[13px] font-semibold text-ink">Icône de la page</span>
        {icon && (
          <button
            type="button"
            onClick={onRemove}
            className="flex items-center gap-1 rounded-md px-2 py-1 text-[12px] text-muted hover:bg-surface-2 hover:text-danger"
          >
            <Trash size={13} aria-hidden />
            Retirer
          </button>
        )}
      </div>

      <Tabs value={tab} onValueChange={(v) => setTab(v as typeof tab)}>
        <TabsList className="grid w-full grid-cols-3">
          <TabsTrigger value="emoji">Emoji</TabsTrigger>
          <TabsTrigger value="phosphor">Icônes</TabsTrigger>
          <TabsTrigger value="image">Importer</TabsTrigger>
        </TabsList>

        <TabsContent value="emoji" className="mt-2.5 flex flex-col gap-2">
          <div className="flex items-center gap-1.5">
            <div className="relative flex-1">
              <MagnifyingGlass
                size={14}
                className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-muted"
                aria-hidden
              />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Rechercher un emoji…"
                aria-label="Rechercher un emoji"
                className="field h-8 pl-8 text-[13px]"
              />
            </div>
            <button
              type="button"
              onClick={pickRandom}
              aria-label="Choisir un emoji au hasard"
              title="Au hasard"
              className="icon-btn h-8 w-8 shrink-0 border border-line"
            >
              <Shuffle size={14} aria-hidden />
            </button>
          </div>

          <div
            role="radiogroup"
            aria-label="Teinte de peau des emojis"
            className="flex items-center gap-1"
          >
            {SKIN_TONES.map((item) => (
              <button
                key={item.label}
                type="button"
                role="radio"
                aria-checked={tone === item.id}
                aria-label={item.label}
                title={item.label}
                onClick={() => setTone(item.id)}
                className={cn(
                  "flex h-7 w-7 items-center justify-center rounded-md text-[15px]",
                  tone === item.id ? "bg-accent-soft ring-1 ring-accent" : "hover:bg-surface-2",
                )}
              >
                {item.sample}
              </button>
            ))}
          </div>

          <div className="max-h-56 overflow-y-auto pr-1">
            {!query.trim() && recent.length > 0 && (
              <div className="mb-2">
                <p className="mb-1 text-[11.5px] font-medium text-muted">Récents</p>
                <div className="grid grid-cols-8 gap-1">
                  {recent.map((value) => (
                    <button
                      key={value}
                      type="button"
                      onClick={() => pickEmoji(value)}
                      aria-label={`Emoji ${value}`}
                      aria-pressed={icon?.kind === "emoji" && icon.value === value}
                      className={cn(
                        "flex h-8 w-8 items-center justify-center rounded-md text-[18px] hover:bg-surface-2",
                        icon?.kind === "emoji" && icon.value === value && "bg-accent-soft",
                      )}
                    >
                      {value}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {groupedEmojis.map(([groupName, items]) => (
              <div key={groupName} className="mb-2">
                <p className="mb-1 text-[11.5px] font-medium text-muted">{groupName}</p>
                <div className="grid grid-cols-8 gap-1">
                  {items.map((item) => {
                    const value = applyTone(item.emoji, tone, item.group);
                    const active = icon?.kind === "emoji" && icon.value === value;
                    return (
                      <button
                        key={`${item.name}-${value}`}
                        type="button"
                        onClick={() => pickEmoji(value)}
                        aria-label={item.name.replace(/_/g, " ")}
                        aria-pressed={active}
                        className={cn(
                          "flex h-8 w-8 items-center justify-center rounded-md text-[18px] hover:bg-surface-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent",
                          active && "bg-accent-soft ring-1 ring-accent",
                        )}
                      >
                        {value}
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
            {groupedEmojis.length === 0 && (
              <p className="py-6 text-center text-[13px] text-muted">
                Aucun emoji trouvé pour « {query} ».
              </p>
            )}
          </div>
        </TabsContent>

        <TabsContent value="phosphor" className="mt-2.5">
          <IconGridShared
            selected={icon?.kind === "phosphor" ? icon.value : undefined}
            onSelect={(value) => onSelect({ kind: "phosphor", value })}
          />
        </TabsContent>

        <TabsContent value="image" className="mt-2.5 flex flex-col gap-2.5">
          <p className="text-[12.5px] leading-[18px] text-muted">
            Importez une image carrée. Elle est recadrée localement en 128 × 128 px
            et ne quitte pas cet appareil.
          </p>
          <label className="flex cursor-pointer flex-col items-center justify-center gap-1.5 rounded-xl border border-dashed border-line bg-surface-2/50 p-5 text-center transition-colors hover:border-accent">
            <UploadSimple size={22} className="text-accent-ink" aria-hidden />
            <span className="text-[13px] font-medium text-ink">
              {uploading ? "Traitement en cours…" : "Choisir une image"}
            </span>
            <span className="text-[11.5px] text-muted">PNG, JPEG ou WebP</span>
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
      </Tabs>
    </div>
  );
}
