export type CalloutTone = "info" | "tip" | "warning" | "important" | "note" | "neutral";

export const CALLOUT_TONES: { tone: CalloutTone; label: string; defaultIcon: string }[] = [
  { tone: "info", label: "Information", defaultIcon: "info" },
  { tone: "tip", label: "Astuce", defaultIcon: "lightbulb" },
  { tone: "important", label: "Important", defaultIcon: "sparkle" },
  { tone: "warning", label: "Attention", defaultIcon: "warning" },
  { tone: "note", label: "À retenir", defaultIcon: "bookmark" },
  { tone: "neutral", label: "Encadré neutre", defaultIcon: "quotes" },
];
