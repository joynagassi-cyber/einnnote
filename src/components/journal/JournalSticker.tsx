import type { SVGProps } from "react";
import type { JournalStickerKind } from "@/stores/useJournalStore";
import { Sticker } from "trazo-stickers/scribble";
import type { StickerDef } from "trazo-stickers/core";
import { bananaCatSunglassesDef } from "trazo-stickers/catalog/cats";
import { doubleHeartsDef, partyPopperDef, sparkleFourDef } from "trazo-stickers/catalog/hearts";
import { flowerYellowDef, sleepyFoxDef } from "trazo-stickers/catalog/nature";
import { JOURNAL_STICKERS } from "@/components/journal/journalStickers";

const CRAYON_STICKERS: Partial<Record<JournalStickerKind, StickerDef>> = {
  "trazo-party": partyPopperDef,
  "trazo-glitter": sparkleFourDef,
  "trazo-heart": doubleHeartsDef,
  "trazo-cat": bananaCatSunglassesDef,
  "trazo-flower": flowerYellowDef,
  "trazo-sleepy": sleepyFoxDef,
};

const stickerLabel = (kind: JournalStickerKind) =>
  JOURNAL_STICKERS.find((item) => item.id === kind)?.label ?? "Autocollant";

export function JournalSticker({
  kind,
  ...props
}: SVGProps<SVGSVGElement> & { kind: JournalStickerKind }) {
  const label = stickerLabel(kind);
  const crayonDef = CRAYON_STICKERS[kind];
  if (crayonDef) {
    return <Sticker def={crayonDef} size={96} title={label} {...props} />;
  }
  return (
    <svg
      viewBox="0 0 96 96"
      fill="none"
      role="img"
      aria-label={label}
      {...props}
    >
      {kind === "confetti" && (
        <>
          <path d="m18 28 8-8 7 7-8 8z" fill="#fb7185" />
          <path d="m66 17 8 3-3 9-8-3z" fill="#fbbf24" />
          <path d="m72 61 10-2 2 9-10 2z" fill="#38bdf8" />
          <path d="m19 67 3-10 8 3-3 10z" fill="#a78bfa" />
          <path d="m43 12 3 8m-4-4 8 1M47 73l3 9m-5-4 9 1M13 46l8 1m-4-5-1 9m59-34 2 7m-4-4 7 1" stroke="#f59e0b" strokeWidth="3" strokeLinecap="round" />
          <circle cx="48" cy="46" r="12" fill="#fde68a" />
          <path d="m44 42 4 4 6-7m-6 17v3" stroke="#b45309" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
        </>
      )}
      {kind === "glitter" && (
        <>
          <path d="M48 10 54 37 81 44 54 51 48 79 41 51 15 44 41 37z" fill="#facc15" stroke="#eab308" strokeWidth="2" strokeLinejoin="round" />
          <path d="m73 57 3 10 10 3-10 3-3 10-3-10-10-3 10-3z" fill="#c4b5fd" />
          <path d="m24 15 3 8 8 3-8 3-3 8-3-8-8-3 8-3z" fill="#f9a8d4" />
          <circle cx="23" cy="63" r="3" fill="#38bdf8" /><circle cx="72" cy="23" r="3" fill="#fb7185" />
        </>
      )}
      {kind === "heart" && (
        <>
          <path d="M48 78 19 51C1 31 27 11 45 30l3 4 4-4c18-19 44 1 25 21z" fill="#fb7185" stroke="#e11d48" strokeWidth="3" strokeLinejoin="round" />
          <path d="M26 34c2-6 9-9 15-5m-8 27c6 7 13 13 19 18" stroke="#fff1f2" strokeWidth="4" strokeLinecap="round" />
          <path d="m18 16 2 6 6 2-6 2-2 6-2-6-6-2 6-2zM77 49l2 5 5 2-5 2-2 5-2-5-5-2 5-2z" fill="#fbbf24" />
        </>
      )}
      {kind === "smile" && (
        <>
          <path d="M48 11c21 0 37 16 37 37S69 85 48 85 11 69 11 48 27 11 48 11" fill="#fde047" stroke="#f59e0b" strokeWidth="3" />
          <path d="M31 42v5m34-5v5M31 57c5 11 29 15 37-1" stroke="#713f12" strokeWidth="4" strokeLinecap="round" />
          <path d="M48 62c3 0 6 1 8 3-3 4-7 6-11 4" fill="#fb7185" />
          <path d="m17 21 2 5 5 2-5 2-2 5-2-5-5-2 5-2z" fill="#c084fc" />
        </>
      )}
      {kind === "party" && (
        <>
          <path d="m27 67 18-49 26 39-44 10Z" fill="#a78bfa" stroke="#7c3aed" strokeWidth="3" strokeLinejoin="round" />
          <path d="m36 43 17 10m-22 4 30 1" stroke="#fef3c7" strokeWidth="5" strokeLinecap="round" />
          <circle cx="45" cy="15" r="5" fill="#fb7185" /><path d="m74 64 9 4-8 4m-52-8-7 7 9 2" stroke="#f59e0b" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M40 72c5 8 15 9 21 2" stroke="#fb7185" strokeWidth="4" strokeLinecap="round" />
        </>
      )}
      {kind === "rainbow" && (
        <>
          <path d="M15 68a33 33 0 0 1 66 0" stroke="#fb7185" strokeWidth="9" strokeLinecap="round" />
          <path d="M24 68a24 24 0 0 1 48 0" stroke="#fbbf24" strokeWidth="8" strokeLinecap="round" />
          <path d="M33 68a15 15 0 0 1 30 0" stroke="#34d399" strokeWidth="8" strokeLinecap="round" />
          <path d="M42 68a6 6 0 0 1 12 0" stroke="#60a5fa" strokeWidth="7" strokeLinecap="round" />
          <path d="M14 72c6-7 13-7 19 0m30 0c6-7 13-7 19 0" fill="#fff" stroke="#cbd5e1" strokeWidth="2" />
          <path d="m47 14 2 6 6 2-6 2-2 6-2-6-6-2 6-2z" fill="#facc15" />
        </>
      )}
      {kind === "flower" && (
        <>
          <path d="M48 24c-5-17 14-22 19-9 3 8-3 14-11 20 17-5 24 13 11 19-8 3-14-3-19-11 5 17-13 24-19 11-3-8 3-14 11-19-17 5-24-13-11-19 8-3 14 3 19 8Z" fill="#f9a8d4" stroke="#db2777" strokeWidth="2" strokeLinejoin="round" />
          <circle cx="48" cy="48" r="11" fill="#fde047" stroke="#f59e0b" strokeWidth="2" />
          <path d="M48 59v17m0-7c-7-7-13-5-15-2m15-2c7-7 13-5 15-2" stroke="#16a34a" strokeWidth="4" strokeLinecap="round" />
        </>
      )}
      {kind === "sleepy" && (
        <>
          <path d="M48 15 77 66H19z" fill="#93c5fd" stroke="#3b82f6" strokeWidth="3" strokeLinejoin="round" />
          <path d="M38 46c2 3 5 3 7 0m7 0c2 3 5 3 7 0m-18 10c6 6 15 6 21 0" stroke="#1e3a8a" strokeWidth="3" strokeLinecap="round" />
          <path d="M62 22h17l-17 12h17M69 40h12l-12 9h12" stroke="#a78bfa" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
          <path d="m24 71 2 5 5 2-5 2-2 5-2-5-5-2 5-2z" fill="#fbbf24" />
        </>
      )}
    </svg>
  );
}
