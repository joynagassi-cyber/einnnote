import {
  useMemo,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type ReactNode,
} from "react";
import { emojis } from "@domternal/extension-emoji";
import { Search, Shuffle, Trash2, Upload } from "lucide-react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Sheet } from "@/components/Layout";
import { IconGridShared } from "@/components/note/IconGridShared";
import { emojiLabelFr } from "@/components/note/emojiLabelsFr";
import { EINNOTE_ICONS } from "@/lib/editor/domternal/icons";
import { processImageFile } from "@/lib/imageStore";
import { useIsDesktop } from "@/lib/useMediaQuery";
import { cn } from "@/lib/utils";
import type { NoteIcon } from "@/types";

const RECENT_EMOJI_KEY = "engram.emoji.recent";

const ICON_COLORS = [
  { value: "", label: "Encre" },
  { value: "#8b5cf6", label: "Violet" },
  { value: "#2f80ed", label: "Bleu" },
  { value: "#10a36b", label: "Vert" },
  { value: "#d98e00", label: "Ambre" },
  { value: "#e0525a", label: "Rouge" },
] as const;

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
  initialTab,
}: {
  icon?: NoteIcon;
  initialTab?: "lucide" | "emoji" | "image";
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onChange: (icon: NoteIcon | undefined) => void;
  trigger: ReactNode;
}) {
  const desktop = useIsDesktop();
  const content = (
    <NoteIconPickerBody
      icon={icon}
      initialTab={initialTab}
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
      <PopoverContent
        align="start"
        sideOffset={6}
        className="w-[348px] max-w-[94vw] p-2.5"
        aria-label="Choisir une icône ou un emoji"
      >
        {content}
      </PopoverContent>
    </Popover>
  );
}

const EMOJI_GRID_COLS = 9;

function NoteIconPickerBody({
  icon,
  initialTab,
  onSelect,
  onRemove,
}: {
  icon?: NoteIcon;
  initialTab?: "lucide" | "emoji" | "image";
  onSelect: (icon: NoteIcon) => void;
  onRemove: () => void;
}) {
  const tabForIcon = initialTab ?? (
    icon?.kind === "lucide" || icon?.kind === "phosphor"
      ? "lucide"
      : icon?.kind === "image"
        ? "image"
        : "emoji"
  );
  const [tab, setTab] = useState<"lucide" | "emoji" | "image">(tabForIcon);
  const [iconColor, setIconColor] = useState<string>(icon?.color ?? "");
  const [query, setQuery] = useState("");
  const [tone, setTone] = useState("");
  const [recent, setRecent] = useState<string[]>(() => readRecentEmojis());
  const [emojiFocusIdx, setEmojiFocusIdx] = useState(0);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const gridWrapRef = useRef<HTMLDivElement>(null);

  const filteredEmojis = useMemo(() => {
    const q = query.trim().toLowerCase();
    return q
      ? ALL_EMOJIS.filter(
          (item) =>
            emojiLabelFr(item.name).toLowerCase().includes(q) ||
            item.name.toLowerCase().includes(q) ||
            item.shortcodes.some((s) => s.toLowerCase().includes(q)) ||
            item.tags.some((t) => t.toLowerCase().includes(q)) ||
            (GROUP_LABELS_FR[item.group ?? ""] ?? "").toLowerCase().includes(q),
        )
      : ALL_EMOJIS;
  }, [query]);

  const groupedEmojis = useMemo(() => {
    const groups = new Map<string, EmojiItem[]>();
    for (const item of filteredEmojis) {
      const label = GROUP_LABELS_FR[item.group ?? ""] ?? "Autres";
      groups.set(label, [...(groups.get(label) ?? []), item]);
    }
    return [...groups.entries()];
  }, [filteredEmojis]);

  const recentEntries = useMemo(
    () =>
      !query.trim() && recent.length > 0
        ? recent.map((value) => {
            const match = ALL_EMOJIS.find((e) => e.emoji === value);
            return {
              key: `recent-${value}`,
              value,
              label: match ? emojiLabelFr(match.name) : `Emoji ${value}`,
            };
          })
        : [],
    [query, recent],
  );

  const flatButtons = useMemo(() => {
    const all: { key: string; value: string; label: string }[] = [...recentEntries];
    for (const [, items] of groupedEmojis) {
      for (const item of items) {
        const value = applyTone(item.emoji, tone, item.group);
        all.push({
          key: `${item.name}-${value}`,
          value,
          label: emojiLabelFr(item.name),
        });
      }
    }
    return all;
  }, [recentEntries, groupedEmojis, tone]);

  const indexMap = useMemo(() => {
    const map = new Map<string, number>();
    flatButtons.forEach((entry, idx) => map.set(entry.key, idx));
    return map;
  }, [flatButtons]);

  const handleEmojiGridKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    const total = flatButtons.length;
    if (total === 0) return;
    let next = emojiFocusIdx;
    if (event.key === "ArrowRight") next = Math.min(total - 1, emojiFocusIdx + 1);
    else if (event.key === "ArrowLeft") next = Math.max(0, emojiFocusIdx - 1);
    else if (event.key === "ArrowDown") next = Math.min(total - 1, emojiFocusIdx + EMOJI_GRID_COLS);
    else if (event.key === "ArrowUp") next = Math.max(0, emojiFocusIdx - EMOJI_GRID_COLS);
    else if (event.key === "Home") next = 0;
    else if (event.key === "End") next = total - 1;
    else return;

    event.preventDefault();
    setEmojiFocusIdx(next);
    const btn = gridWrapRef.current?.querySelectorAll<HTMLButtonElement>('[data-emoji-cell="true"]')[next];
    btn?.focus();
  };

  const pickEmoji = (emoji: string) => {
    pushRecentEmoji(emoji);
    setRecent(readRecentEmojis());
    onSelect({ kind: "emoji", value: emoji });
  };

  const pickRandom = () => {
    if (tab === "lucide") {
      const candidate = EINNOTE_ICONS[Math.floor(Math.random() * EINNOTE_ICONS.length)];
      if (candidate) {
        onSelect({
          kind: "lucide",
          value: candidate.name,
          ...(iconColor ? { color: iconColor } : {}),
        });
      }
      return;
    }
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
      <Tabs value={tab} onValueChange={(v) => setTab(v as typeof tab)}>
        <div className="flex items-center gap-1 border-b border-line pb-1.5">
          <TabsList className="h-8 bg-transparent p-0">
            <TabsTrigger
              value="lucide"
              className="h-8 rounded-none border-b-2 border-transparent px-2.5 text-[13px] data-[state=active]:border-ink data-[state=active]:bg-transparent data-[state=active]:shadow-none"
            >
              Icônes
            </TabsTrigger>
            <TabsTrigger
              value="emoji"
              className="h-8 rounded-none border-b-2 border-transparent px-2.5 text-[13px] data-[state=active]:border-ink data-[state=active]:bg-transparent data-[state=active]:shadow-none"
            >
              Emoji
            </TabsTrigger>
            <TabsTrigger
              value="image"
              className="h-8 rounded-none border-b-2 border-transparent px-2.5 text-[13px] data-[state=active]:border-ink data-[state=active]:bg-transparent data-[state=active]:shadow-none"
            >
              Importer
            </TabsTrigger>
          </TabsList>

          <span className="flex-1" />

          {tab !== "image" && (
            <button
              type="button"
              onClick={pickRandom}
              aria-label="Au hasard"
              title="Au hasard"
              className="icon-btn h-7 w-7"
            >
              <Shuffle size={14} strokeWidth={1.75} aria-hidden />
            </button>
          )}
          {icon && (
            <button
              type="button"
              onClick={onRemove}
              className="flex h-7 items-center gap-1 rounded-md px-2 text-[12px] text-muted hover:bg-surface-2 hover:text-danger"
            >
              <Trash2 size={13} strokeWidth={1.75} aria-hidden />
              Retirer
            </button>
          )}
        </div>

        {tab !== "image" && (
          <div className="relative mt-2">
            <Search
              size={14}
              strokeWidth={1.75}
              className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-muted"
              aria-hidden
            />
            <input
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setEmojiFocusIdx(0);
              }}
              placeholder="Rechercher…"
              aria-label="Rechercher une icône ou un emoji"
              className="field h-8 pl-8 text-[13px]"
            />
          </div>
        )}

        <TabsContent value="lucide" className="mt-2 flex flex-col gap-2">
          <div
            role="group"
            aria-label="Couleur de l’icône"
            className="flex items-center gap-2 px-1 py-0.5"
          >
            {ICON_COLORS.map((c) => (
              <button
                key={c.label}
                type="button"
                aria-label={c.label}
                title={c.label}
                aria-pressed={iconColor === c.value}
                onClick={() => setIconColor(c.value)}
                style={{ backgroundColor: c.value || "var(--ink)" }}
                className={cn(
                  "h-[18px] w-[18px] rounded-full transition-shadow",
                  iconColor === c.value && "ring-2 ring-accent ring-offset-2 ring-offset-surface",
                )}
              />
            ))}
          </div>

          <IconGridShared
            columns={8}
            externalQuery={query}
            color={iconColor || undefined}
            selected={
              icon?.kind === "lucide" || icon?.kind === "phosphor" ? icon.value : undefined
            }
            onSelect={(value) =>
              onSelect({
                kind: "lucide",
                value,
                ...(iconColor ? { color: iconColor } : {}),
              })
            }
          />
        </TabsContent>

        <TabsContent value="emoji" className="mt-2 flex flex-col gap-2">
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
                  "flex h-8 w-8 items-center justify-center rounded-md text-[15px]",
                  tone === item.id ? "bg-accent-soft ring-1 ring-accent" : "hover:bg-surface-2",
                )}
              >
                {item.sample}
              </button>
            ))}
          </div>

          <div
            ref={gridWrapRef}
            role="grid"
            aria-label="Catalogue d’emojis"
            onKeyDown={handleEmojiGridKeyDown}
            className="max-h-56 overflow-y-auto pr-1"
          >
            {recentEntries.length > 0 && (
              <div className="mb-2" role="rowgroup" aria-label="Récents">
                <p className="mb-1 text-[11.5px] font-medium text-muted">Récents</p>
                <div className="grid grid-cols-9 gap-1" role="row">
                  {recentEntries.map((entry) => {
                    const idx = indexMap.get(entry.key) ?? 0;
                    const active = icon?.kind === "emoji" && icon.value === entry.value;
                    return (
                      <div key={entry.key} role="gridcell" aria-selected={active}>
                        <button
                          type="button"
                          data-emoji-cell="true"
                          tabIndex={idx === emojiFocusIdx ? 0 : -1}
                          onFocus={() => setEmojiFocusIdx(idx)}
                          onClick={() => pickEmoji(entry.value)}
                          aria-label={entry.label}
                          aria-pressed={active}
                          className={cn(
                            "flex h-9 w-9 max-md:h-11 max-md:w-11 items-center justify-center rounded-md text-[18px] hover:bg-surface-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent",
                            active && "bg-accent-soft ring-1 ring-accent",
                          )}
                        >
                          {entry.value}
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {groupedEmojis.map(([groupName, items]) => (
              <div key={groupName} className="mb-2" role="rowgroup" aria-label={groupName}>
                <p className="mb-1 text-[11.5px] font-medium text-muted">{groupName}</p>
                <div className="grid grid-cols-9 gap-1" role="row">
                  {items.map((item) => {
                    const value = applyTone(item.emoji, tone, item.group);
                    const key = `${item.name}-${value}`;
                    const idx = indexMap.get(key) ?? 0;
                    const active = icon?.kind === "emoji" && icon.value === value;
                    const label = emojiLabelFr(item.name);
                    return (
                      <div key={key} role="gridcell" aria-selected={active}>
                        <button
                          type="button"
                          data-emoji-cell="true"
                          tabIndex={idx === emojiFocusIdx ? 0 : -1}
                          onFocus={() => setEmojiFocusIdx(idx)}
                          onClick={() => pickEmoji(value)}
                          aria-label={label}
                          aria-pressed={active}
                          className={cn(
                            "flex h-9 w-9 max-md:h-11 max-md:w-11 items-center justify-center rounded-md text-[18px] hover:bg-surface-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent",
                            active && "bg-accent-soft ring-1 ring-accent",
                          )}
                        >
                          {value}
                        </button>
                      </div>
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

        <TabsContent value="image" className="mt-2.5 flex flex-col gap-2.5">
          <p className="text-[12.5px] leading-[18px] text-muted">
            Importez une image carrée. Elle est recadrée dans le navigateur en 128 × 128 px
            et ajoutée à cet élément. Si la synchronisation cloud est activée, elle suit la
            synchronisation de vos données.
          </p>
          <label className="flex cursor-pointer flex-col items-center justify-center gap-1.5 rounded-xl border border-dashed border-line bg-surface-2/50 p-5 text-center transition-colors hover:border-accent">
            <Upload size={22} strokeWidth={1.75} className="text-accent-ink" aria-hidden />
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
