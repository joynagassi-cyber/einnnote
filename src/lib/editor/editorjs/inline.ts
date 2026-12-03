import { escapeHtml, sanitizeHtml } from "@/lib/editor/blocks";

/**
 * Le HTML en ligne d’un bloc.
 *
 * Editor.js stocke déjà du HTML dans `data.text` : il n’y a plus de Delta à
 * traduire. On garde néanmoins une passe de normalisation, pour trois raisons :
 *
 * 1. **Stabilité** — `<b>` et `<strong>` doivent produire le même bloc après
 *    deux enregistrements ;
 * 2. **Sûreté** — une sauvegarde importée ne doit pas faire entrer de balise
 *    active ;
 * 3. **Décorations** — les pastilles `[[note]]` et `#étiquette` sont posées
 *    dans le DOM par l’éditeur ; elles ne doivent pas polluer le texte stocké.
 */

export interface InlinePiece {
  text: string;
  formats: Record<string, unknown>;
}

const ENTITIES: Record<string, string> = {
  "&amp;": "&",
  "&lt;": "<",
  "&gt;": ">",
  "&quot;": '"',
  "&#39;": "'",
  "&apos;": "'",
  "&nbsp;": " ",
};

export function unescapeHtml(text: string): string {
  return text.replace(
    /&(?:amp|lt|gt|quot|#39|apos|nbsp);/g,
    (entity) => ENTITIES[entity] ?? entity,
  );
}

/** Le texte brut d’un fragment HTML — export, recherche et compte de mots. */
export function htmlToText(html: string): string {
  return unescapeHtml(
    html
      .replace(/<br\s*\/?>/gi, " ")
      .replace(/<[^>]+>/g, ""),
  ).trim();
}

const TAG_FORMAT: Record<string, { name: string; value: unknown }> = {
  strong: { name: "bold", value: true },
  b: { name: "bold", value: true },
  em: { name: "italic", value: true },
  i: { name: "italic", value: true },
  u: { name: "underline", value: true },
  s: { name: "strike", value: true },
  strike: { name: "strike", value: true },
  del: { name: "strike", value: true },
  code: { name: "code", value: true },
  sup: { name: "script", value: "super" },
  sub: { name: "script", value: "sub" },
  mark: { name: "background", value: true },
  a: { name: "link", value: true },
};

/** Couleurs : le navigateur rend du `rgb()`, on garde de l’hexa. */
function toHexColor(value: unknown): string | undefined {
  if (typeof value !== "string" || value === "") return undefined;
  const rgb = value.match(/^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/i);
  if (!rgb) return value;
  return `#${rgb
    .slice(1, 4)
    .map((part) => Number(part).toString(16).padStart(2, "0"))
    .join("")}`;
}

/**
 * Lit le HTML d’un bloc et rend des fragments.
 *
 * On ne cherche pas à être un navigateur : on reconnaît **nos** balises. Une
 * balise inconnue est retirée, son texte reste. Les `<span>` de décoration
 * (renvois, étiquettes) sont ignorés : le texte est déjà la source de vérité.
 */
export function parseInline(html: string): InlinePiece[] {
  const pieces: InlinePiece[] = [];
  const stack: { name: string; value: unknown }[] = [];
  const pattern = /<(\/?)([a-zA-Z0-9]+)([^>]*?)(\/?)>/g;
  let cursor = 0;

  const pushText = (raw: string) => {
    if (!raw) return;
    const text = unescapeHtml(raw);
    if (!text) return;
    const formats: Record<string, unknown> = {};
    for (const entry of stack) formats[entry.name] = entry.value;
    pieces.push({ text, formats });
  };

  let match: RegExpExecArray | null;
  while ((match = pattern.exec(html)) !== null) {
    pushText(html.slice(cursor, match.index));
    cursor = match.index + match[0].length;

    const [tag, closing, name, attrs, selfClosing] = match;
    const lower = name.toLowerCase();

    /* Un bloc reste une ligne : un saut interne devient une espace, sinon
       le bloc se couperait en deux au rechargement. */
    if (lower === "br") {
      pushText(" ");
      continue;
    }

    if (lower === "span" || lower === "font") {
      if (closing === "/") {
        for (let at = stack.length - 1; at >= 0; at -= 1) {
          if (stack[at].name === "color") {
            stack.splice(at, 1);
            break;
          }
        }
        continue;
      }
      const fromStyle = attrs.match(/style\s*=\s*"[^"]*color\s*:\s*([^;"]+)/i)?.[1];
      const fromAttr = attrs.match(/\scolor\s*=\s*"([^"]*)"/i)?.[1];
      const raw = fromStyle ?? fromAttr;
      stack.push({
        name: "color",
        value: raw ? toHexColor(unescapeHtml(raw.trim())) : undefined,
      });
      continue;
    }

    const format = TAG_FORMAT[lower];
    if (!format) continue;

    if (closing === "/") {
      for (let at = stack.length - 1; at >= 0; at -= 1) {
        if (stack[at].name === format.name) {
          stack.splice(at, 1);
          break;
        }
      }
      continue;
    }

    if (selfClosing === "/" && tag.endsWith("/>")) continue;

    let value: unknown = format.value;
    if (lower === "mark") {
      const color = attrs.match(/data-color="([^"]*)"/i)?.[1];
      value = color ? toHexColor(unescapeHtml(color)) : "var(--highlight)";
    }
    if (lower === "a") {
      const href = attrs.match(/href="([^"]*)"/i)?.[1];
      if (!href) continue;
      value = unescapeHtml(href);
    }
    stack.push({ name: format.name, value });
  }

  pushText(html.slice(cursor));
  return pieces;
}

const FORMAT_ORDER = [
  "link",
  "color",
  "bold",
  "italic",
  "underline",
  "strike",
  "code",
  "background",
  "script",
];

function formatRank(name: string): number {
  const at = FORMAT_ORDER.indexOf(name);
  return at === -1 ? FORMAT_ORDER.length : at;
}

function openTag(name: string, value: unknown): string {
  switch (name) {
    case "bold":
      return "<strong>";
    case "italic":
      return "<em>";
    case "underline":
      return "<u>";
    case "strike":
      return "<s>";
    case "code":
      return "<code>";
    case "script":
      return value === "sub" ? "<sub>" : "<sup>";
    case "background":
      return `<mark data-color="${escapeHtml(
        String(toHexColor(value) ?? "var(--highlight)"),
      )}">`;
    case "link":
      return `<a href="${escapeHtml(String(value))}">`;
    case "color":
      return value
        ? `<span style="color: ${escapeHtml(String(toHexColor(value) ?? value))}">`
        : "";
    default:
      return "";
  }
}

function closeTag(name: string, value?: unknown): string {
  switch (name) {
    case "bold":
      return "</strong>";
    case "italic":
      return "</em>";
    case "underline":
      return "</u>";
    case "strike":
      return "</s>";
    case "code":
      return "</code>";
    case "script":
      return value === "sub" ? "</sub>" : "</sup>";
    case "background":
      return "</mark>";
    case "link":
      return "</a>";
    case "color":
      return value ? "</span>" : "";
    default:
      return "";
  }
}

function orderedFormats(attributes: Record<string, unknown> = {}): [string, unknown][] {
  return Object.entries(attributes)
    .filter(([, value]) => value !== null && value !== undefined && value !== false)
    .filter(([name]) => FORMAT_ORDER.includes(name))
    .sort(([a], [b]) => formatRank(a) - formatRank(b));
}

export function inlineToHtml(pieces: InlinePiece[]): string {
  return pieces
    .map((piece) => {
      if (!piece.text) return "";
      const formats = orderedFormats(piece.formats);
      const open = formats.map(([name, value]) => openTag(name, value)).join("");
      const close = [...formats]
        .reverse()
        .map(([name, value]) => closeTag(name, value))
        .join("");
      return open + escapeHtml(piece.text) + close;
    })
    .join("");
}

/** HTML normalisé, prêt à entrer dans un bloc ou à en sortir. */
export function normalizeInlineHtml(html: string): string {
  return inlineToHtml(parseInline(sanitizeHtml(html ?? "")));
}

/**
 * Le texte d’un bloc, sans mise en forme.
 *
 * On garde les espaces significatives et on ne coupe pas les mots : c’est ce
 * qui permet aux décalages de recherche de rester justes.
 */
export function blockText(html: string): string {
  return unescapeHtml(
    (html ?? "")
      .replace(/<br\s*\/?>/gi, " ")
      .replace(/<[^>]+>/g, ""),
  );
}