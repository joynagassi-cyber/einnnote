import type { JournalStickerKind } from "@/stores/useJournalStore";

export const JOURNAL_STICKERS = [
  { id: "confetti", label: "Confettis" },
  { id: "glitter", label: "Paillettes" },
  { id: "heart", label: "Cœur tendre" },
  { id: "smile", label: "Petit sourire" },
  { id: "party", label: "Fête surprise" },
  { id: "rainbow", label: "Arc-en-ciel" },
  { id: "flower", label: "Fleur pop" },
  { id: "sleepy", label: "Dodo rigolo" },
  { id: "trazo-party", label: "Popper crayonné" },
  { id: "trazo-glitter", label: "Étoile crayonnée" },
  { id: "trazo-heart", label: "Cœur crayonné" },
  { id: "trazo-cat", label: "Chat à lunettes" },
  { id: "trazo-flower", label: "Marguerite" },
  { id: "trazo-sleepy", label: "Renard somnolent" },
] as const satisfies readonly { id: JournalStickerKind; label: string }[];
