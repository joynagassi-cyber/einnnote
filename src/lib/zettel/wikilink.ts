import type { ZettelCard } from "@/types";

/** Texte tapé après un `[[` encore ouvert, juste avant le curseur. */
export function openLinkQuery(text: string, caret: number): string | null {
  const m = text.slice(0, caret).match(/\[\[([^[\]\n]*)$/);
  return m ? m[1] : null;
}

/** Remplace le `[[…` ouvert avant le curseur, sans toucher à la suite. */
export function insertLink(text: string, caret: number, card: Pick<ZettelCard, "code" | "title">) {
  const head = text.slice(0, caret).replace(/\[\[[^[\]\n]*$/, `[[${card.code} ${card.title}]] `);
  return { text: head + text.slice(caret), caret: head.length };
}

/** Prochain identifiant libre : jamais deux fiches avec le même code. */
export function nextZettelCode(cards: Pick<ZettelCard, "code" | "vaultId">[], vaultId: string): string {
  const used = new Set(cards.filter((c) => c.vaultId === vaultId).map((c) => c.code));
  for (let i = 0; ; i += 1) {
    const code = `#1${String.fromCharCode(65 + (Math.floor(i / 9) % 26))}${(i % 9) + 1}${i >= 234 ? `.${Math.floor(i / 234)}` : ""}`;
    if (!used.has(code)) return code;
  }
}

export const wordCount = (text: string) => text.trim().split(/\s+/).filter(Boolean).length;
