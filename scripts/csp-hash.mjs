/**
 * Renseigne la politique CSP de `index.html` : calcule l’empreinte des
 * scripts en ligne et remplace le marqueur `__CSP__`.
 *
 *   node scripts/csp-hash.mjs
 *
 * Pourquoi un script plutôt qu’une valeur écrite à la main : la CSP pose
 * `script-src 'self'` sans `'unsafe-inline'`, et le document compte deux
 * scripts en ligne — le thème appliqué avant le premier rendu, et le retrait
 * du squelette de démarrage. La moindre retouche de ces scripts invalide
 * l’empreinte : sans ce recalcul, plus rien ne s’exécute dans le document.
 *
 * Le script tourne avant `vite build` (voir `package.json`), et il est
 * idempotent : on remplace la balise CSP existante, on ne l’empile pas.
 */
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";

const CHEMIN = "index.html";
const MARQUEUR = "__CSP__";
const DEBUT = '    <meta http-equiv="Content-Security-Policy" content="';
const FIN = '" />';

/** Empreinte `sha256-…` d’un script en ligne, selon la spécification CSP. */
function empreinte(contenu) {
  return `'sha256-${createHash("sha256").update(contenu, "utf8").digest("base64")}'`;
}

/**
 * Extrait le contenu de chaque `<script>` **sans attribut `src`**.
 * Un script qui charge un fichier externe (`src=…`) ne demande pas
 * d’empreinte : il est déjà couvert par `'self'`.
 */
function scriptsEnLigne(html) {
  const resultat = [];
  const motif = /<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/gi;
  let m;
  while ((m = motif.exec(html)) !== null) {
    const contenu = m[1];
    if (contenu.trim().length > 0) resultat.push(contenu);
  }
  return resultat;
}

function politique(html) {
  const inline = scriptsEnLigne(html);
  /* Si le document ne contient plus de script en ligne, la directive n’a plus
     besoin d’empreinte — mais elle reste sans `'unsafe-inline'`. */
  const scripts = ["'self'", ...inline.map(empreinte)];

  return [
    "default-src 'self'",
    `script-src ${scripts.join(" ")}`,
    /* Styles en ligne assumés : `style={{…}}` en JSX et variables de thème. */
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    "font-src 'self' data: https://fonts.gstatic.com",
    "img-src 'self' data: blob: https:",
    /* Le cloud est optionnel : l’hôte Supabase est inconnu du HTML statique. */
    "connect-src 'self' https://*.supabase.co wss://*.supabase.co",
    "media-src 'self' blob:",
    "worker-src 'self' blob:",
    "manifest-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-src 'none'",
  ].join("; ");
}

const html = readFileSync(CHEMIN, "utf8");
const valeur = politique(html);

const debut = html.indexOf(DEBUT);
if (debut === -1) {
  if (html.includes(MARQUEUR)) {
    /* La balise existe mais pas sous la forme attendue : on préfère échouer
       bruyamment plutôt que produire un document sans CSP. */
    throw new Error("CSP : balise trouvée mais forme inattendue dans index.html");
  }
  console.log("CSP : aucune balise <meta> à renseigner, rien à faire.");
  process.exit(0);
}

const fin = html.indexOf(FIN, debut);
if (fin === -1) throw new Error("CSP : balise <meta> non fermée dans index.html");

const suivant = `${html.slice(0, debut + DEBUT.length)}${valeur}${html.slice(fin)}`;
writeFileSync(CHEMIN, suivant, "utf8");

const nombre = scriptsEnLigne(suivant).length;
console.log(`CSP : ${nombre} script(s) en ligne empreinté(s), index.html mis à jour.`);
