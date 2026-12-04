/**
 * Traitement et validation locale des images d’icône et de couverture.
 *
 * - Icône importée : recadrage carré ≤ 128 × 128 px
 * - Couverture importée : largeur max 1600 px, taille max 300 Ko
 * - Lien externe de couverture : `https:` uniquement (aucun chargement http/script)
 */

export const MAX_ICON_PX = 128;
export const MAX_COVER_WIDTH = 1600;
export const MAX_COVER_BYTES = 300 * 1024;
export const MAX_ICON_BYTES = 64 * 1024;

export type UrlValidation =
  | { ok: true; url: string }
  | { ok: false; error: string };

export function validateCoverUrl(raw: string): UrlValidation {
  const trimmed = raw.trim();
  if (!trimmed) {
    return { ok: false, error: "Saisissez une adresse web commençant par https://." };
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "https:") {
      return {
        ok: false,
        error: "Seules les adresses sécurisées (https://) sont acceptées.",
      };
    }
    return { ok: true, url: parsed.toString() };
  } catch {
    return { ok: false, error: "Adresse web invalide." };
  }
}

export function estimateDataUrlBytes(dataUrl: string): number {
  const comma = dataUrl.indexOf(",");
  if (comma === -1) return 0;
  const base64 = dataUrl.slice(comma + 1);
  return Math.ceil((base64.length * 3) / 4);
}

function readAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ""));
    reader.onerror = () => reject(new Error("Impossible de lire ce fichier image."));
    reader.readAsDataURL(file);
  });
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("Format d’image non pris en charge."));
    img.src = src;
  });
}

/**
 * Redimensionne et compresse une image locale en WebP (repli JPEG) pour
 * respecter le quota localStorage et la limite cloud JSONB.
 */
export async function processImageFile(
  file: File,
  kind: "icon" | "cover",
): Promise<{ dataUrl: string; bytes: number }> {
  if (!file.type.startsWith("image/")) {
    throw new Error("Choisissez un fichier image (PNG, JPEG ou WebP).");
  }
  const sourceUrl = await readAsDataUrl(file);
  const img = await loadImage(sourceUrl);
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("Traitement d’image indisponible dans ce navigateur.");
  }

  if (kind === "icon") {
    const side = Math.min(MAX_ICON_PX, Math.max(img.naturalWidth, img.naturalHeight) || MAX_ICON_PX);
    canvas.width = side;
    canvas.height = side;
    const minDim = Math.min(img.naturalWidth, img.naturalHeight) || side;
    const sx = (img.naturalWidth - minDim) / 2;
    const sy = (img.naturalHeight - minDim) / 2;
    ctx.drawImage(img, sx, sy, minDim, minDim, 0, 0, side, side);
  } else {
    const scale =
      img.naturalWidth > MAX_COVER_WIDTH ? MAX_COVER_WIDTH / img.naturalWidth : 1;
    canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  }

  const maxBytes = kind === "icon" ? MAX_ICON_BYTES : MAX_COVER_BYTES;
  const qualities = [0.85, 0.72, 0.58, 0.44];
  let best = "";
  for (const mime of ["image/webp", "image/jpeg"]) {
    for (const q of qualities) {
      const candidate = canvas.toDataURL(mime, q);
      if (!candidate.startsWith(`data:${mime}`)) continue;
      best = candidate;
      const bytes = estimateDataUrlBytes(candidate);
      if (bytes <= maxBytes) {
        return { dataUrl: candidate, bytes };
      }
    }
  }

  const finalBytes = estimateDataUrlBytes(best || sourceUrl);
  if (finalBytes > maxBytes) {
    throw new Error(
      kind === "icon"
        ? "L’icône dépasse 64 Ko après compression."
        : "La couverture dépasse 300 Ko après compression.",
    );
  }
  return { dataUrl: best || sourceUrl, bytes: finalBytes };
}
