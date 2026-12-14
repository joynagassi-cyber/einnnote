import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { DataTable } from "@/components/ui/data-table";
import { useScrollLock } from "@/lib/useScrollLock";

/**
 * Les conventions « web » tenues par le produit, vérifiées là où elles
 * cassent en silence. Chaque bloc cite le guide Modern Web Guidance dont il
 * applique la recommandation.
 */
afterEach(cleanup);

function Locked({ count }: { count: number }) {
  useScrollLock(count > 0);
  useScrollLock(count > 1);
  return <p>couches : {count}</p>;
}

describe("Verrou de défilement compté", () => {
  it("ne relâche le document que quand la dernière couche se ferme", () => {
    const { rerender } = render(<Locked count={1} />);
    expect(document.body.style.overflow).toBe("hidden");

    /* Une seconde couche par-dessus : le verrou reste. */
    rerender(<Locked count={2} />);
    expect(document.body.style.overflow).toBe("hidden");

    /* La seconde se ferme : la première est encore ouverte, on ne défile
       toujours pas. */
    rerender(<Locked count={1} />);
    expect(document.body.style.overflow).toBe("hidden");

    rerender(<Locked count={0} />);
    expect(document.body.style.overflow).toBe("");
  });

  it("compense la barre de défilement pour éviter le saut horizontal", () => {
    /* jsdom ne réserve aucune place à une barre de défilement : on en simule
       une de 17 px pour vérifier la compensation, puis on la retire. */
    Object.defineProperty(document.documentElement, "clientWidth", {
      configurable: true,
      value: window.innerWidth - 17,
    });
    try {
      const { unmount } = render(<Locked count={1} />);
      expect(document.body.style.paddingRight).toBe("17px");
      unmount();
      expect(document.body.style.paddingRight).toBe("");
    } finally {
      Object.defineProperty(document.documentElement, "clientWidth", {
        configurable: true,
        value: window.innerWidth,
      });
    }
  });
});

describe("Cadre de tableau (« Responsive tables »)", () => {
  it("expose une région focalisable, nommée, et un tableau sémantique", () => {
    render(
      <DataTable label="Tableau des tests">
        <thead>
          <tr>
            <th>Nom</th>
            <th>Notes</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td data-cell="row">Projet</td>
            <td data-label="Notes">3</td>
          </tr>
        </tbody>
      </DataTable>,
    );

    const region = screen.getByRole("region", { name: "Tableau des tests" });
    expect(region.getAttribute("tabindex")).toBe("0");
    expect(region.querySelector("table")).toBeTruthy();
    /* Le tableau garde ses en-têtes réels : c’est le CSS qui empile. */
    expect(screen.getByRole("table")).toBeTruthy();
    expect(region.querySelector("thead th")).toBeTruthy();
  });
});

describe("Feuille de style : contrôles natifs et barres de défilement", () => {
  const css = fs.readFileSync(path.resolve(process.cwd(), "src/index.css"), "utf8");

  it("teinte les contrôles natifs avec l’accent du thème", () => {
    expect(css).toMatch(/html\s*\{\s*accent-color:\s*var\(--accent\)/);
    expect(css).toMatch(/::selection\s*\{[^}]*background:\s*var\(--accent-soft\)/);
  });

  it("donne une couleur de barre de défilement au moteur Gecko/Chromium", () => {
    expect(css).toMatch(/scrollbar-color:\s*color-mix\(\s*in srgb,\s*var\(--ink\)/);
  });

  it("garde les en-têtes de tableau en vue et empile les fiches sous 640 px", () => {
    expect(css).toMatch(/\.notion-tbl--stack thead th\s*\{\s*position:\s*sticky/);
    expect(css).toMatch(/\.notion-tbl--stack td\[data-label\]::before\s*\{\s*content:\s*attr\(data-label\)/);
  });
});

describe("Typographie et cibles (« Respect OS text scale », « Improve text layout »)", () => {
  const html = fs.readFileSync(path.resolve(process.cwd(), "index.html"), "utf8");
  const css = fs.readFileSync(path.resolve(process.cwd(), "src/index.css"), "utf8");

  it("opte pour l’agrandissement de texte du système et déclare les deux schémas", () => {
    expect(html).toMatch(/<meta name="text-scale" content="scale"\s*\/?>/);
    expect(html).toMatch(/<meta name="color-scheme" content="light dark"\s*\/?>/);
  });

  it("taille le texte des notes en rem et son interligne sans unité", () => {
    expect(css).toMatch(/--note-size:\s*1\.0625rem/);
    expect(css).toMatch(/--note-leading:\s*[\d.]+;/);
    expect(css).not.toMatch(/--note-leading:\s*\d+px/);
  });

  it("équilibre les titres et évite les mots orphelins", () => {
    expect(css).toMatch(/h1, h2, h3, h4\s*\{\s*text-wrap:\s*balance/);
    expect(css).toMatch(/text-wrap:\s*pretty/);
  });

  it("déclare des replis métriques pour les deux familles", () => {
    expect(css).toMatch(/@font-face\s*\{[^}]*font-family:\s*"Literata Fallback"[^}]*size-adjust/s);
    expect(css).toMatch(/@font-face\s*\{[^}]*font-family:\s*"Inter Fallback"[^}]*size-adjust/s);
  });

  it("remonte les cibles tactiles à 24 px sur pointeur grossier", () => {
    expect(css).toMatch(/@media \(pointer: coarse\)\s*\{[^@]*min-block-size:\s*24px/);
  });
});

describe("Transitions de vue (« Same document transitions »)", () => {
  /* `lib.dom` déclare désormais `startViewTransition` : on passe par une vue
     locale de `Document` pour installer un faux, et pour pouvoir l’effacer. */
  type DocTransition = { startViewTransition?: (cb: () => void) => { finished: Promise<void> } };
  const doc = document as unknown as DocTransition;

  it("n’appelle la mise à jour qu’une fois, avec ou sans l’API", async () => {
    const { withViewTransition } = await import("@/lib/viewTransition");
    let calls = 0;
    const original = doc.startViewTransition;
    try {
      /* Sans l’API : mise à jour directe, aucune erreur. */
      delete doc.startViewTransition;
      withViewTransition(() => (calls += 1));
      expect(calls).toBe(1);

      /* Avec l’API : le rappel est exécuté par le navigateur, une seule fois. */
      doc.startViewTransition = (cb) => {
        cb();
        return { finished: Promise.resolve() };
      };
      withViewTransition(() => (calls += 1));
      expect(calls).toBe(2);
    } finally {
      if (original) doc.startViewTransition = original;
      else delete doc.startViewTransition;
    }
  });

  it("feuille de style : fondu court, coupé si le mouvement est réduit", () => {
    const css = fs.readFileSync(path.resolve(process.cwd(), "src/index.css"), "utf8");
    expect(css).toContain("::view-transition-old(root)");
    expect(css).toMatch(
      /@media \(prefers-reduced-motion: reduce\)\s*\{[^@]*::view-transition-old\(root\)[^{]*\{[^}]*animation:\s*none/s,
    );
  });
});

describe("Rendu différé et indices de défilement", () => {
  const css = fs.readFileSync(path.resolve(process.cwd(), "src/index.css"), "utf8");

  it("diffère les fiches hors champ en réservant leur hauteur", () => {
    expect(css).toMatch(/\.notion-gal-card,\s*\.notion-list-row\s*\{[^}]*content-visibility:\s*auto/s);
    expect(css).toMatch(/contain-intrinsic-size:\s*auto\s+\d+px/);
  });

  it("fond les bords des onglets selon la position de défilement", () => {
    expect(css).toMatch(/animation-timeline:\s*scroll\(self inline\)/);
  });
});

describe("Squelette de chargement (« Skeleton loading pattern »)", () => {
  const html = fs.readFileSync(path.resolve(process.cwd(), "index.html"), "utf8");

  it("pose un squelette hors du flux de lecture, retiré au montage", () => {
    expect(html).toMatch(/id="boot-skeleton"[^>]*inert[^>]*aria-hidden="true"/);
    expect(html).toMatch(/root\.childElementCount > 0/);
    /* Un seul point de montage. */
    expect(html.match(/id="root"/g)).toHaveLength(1);
  });

  it("n’écrase plus les unités relatives au premier rendu", () => {
    expect(html).toMatch(/--note-size", settings\.fontSize \/ 16 \+ "rem"/);
    expect(html).not.toMatch(/--note-leading", ui\.noteLeading \+ "px"/);
  });
});

describe("Installation et vie hors ligne (manifeste + service worker)", () => {
  const racine = process.cwd();
  const manifeste = JSON.parse(
    fs.readFileSync(path.join(racine, "public/manifest.webmanifest"), "utf8"),
  );
  const html = fs.readFileSync(path.join(racine, "index.html"), "utf8");
  const sw = fs.readFileSync(path.join(racine, "public/sw.js"), "utf8");

  it("décrit une application installable", () => {
    expect(manifeste.name).toBeTruthy();
    expect(manifeste.short_name.length).toBeLessThanOrEqual(12);
    expect(manifeste.start_url).toBe("/");
    expect(["standalone", "minimal-ui", "fullscreen"]).toContain(manifeste.display);
    expect(manifeste.theme_color).toMatch(/^#[0-9a-f]{6}$/i);
    expect(manifeste.background_color).toMatch(/^#[0-9a-f]{6}$/i);
  });

  it("fournit les icônes 192 et 512, dont une maskable", () => {
    const tailles = manifeste.icons.map((icone: { sizes: string }) => icone.sizes);
    expect(tailles).toContain("192x192");
    expect(tailles).toContain("512x512");
    expect(manifeste.icons.some((icone: { purpose?: string }) => icone.purpose === "maskable")).toBe(
      true,
    );
    for (const icone of manifeste.icons as { src: string }[]) {
      expect(fs.existsSync(path.join(racine, "public", icone.src))).toBe(true);
    }
  });

  it("relie le manifeste au document et couvre iOS", () => {
    expect(html).toMatch(/<link rel="manifest" href="\/manifest\.webmanifest"/);
    expect(html).toMatch(/<link rel="apple-touch-icon"/);
    expect(html).toMatch(/apple-mobile-web-app-title" content="Einnote"/);
  });

  it("sert une coquille hors ligne sans jamais cacher une note", () => {
    /* Seules des ressources de l’application passent par le cache. */
    expect(sw).toContain('request.mode === "navigate"');
    expect(sw).toContain('url.origin !== self.location.origin');
    /* Une méthode d’écriture ne doit jamais être interceptée. */
    expect(sw).toMatch(/request\.method !== "GET"\) return/);
    /* La navigation privilégie le réseau : une coquille périmée ne masque
       pas une nouvelle version. */
    expect(sw).toContain("fetch(request)\n        .then");
  });

  it("ne s’enregistre qu’en production, hors aperçu embarqué", () => {
    const src = fs.readFileSync(path.join(racine, "src/lib/registerServiceWorker.ts"), "utf8");
    expect(src).toContain("import.meta.env.PROD");
    expect(src).toContain("window.self !== window.top");
  });
});

describe("Contraste forcé et cohérence des icônes", () => {
  const css = fs.readFileSync(path.resolve(process.cwd(), "src/index.css"), "utf8");

  it("remplace les jetons par les couleurs système en contraste forcé", () => {
    expect(css).toMatch(/@media \(forced-colors: active\)/);
    expect(css).toMatch(/--accent:\s*Highlight/);
    expect(css).toMatch(/--on-accent:\s*HighlightText/);
  });

  it("ne verrouille jamais les couleurs de l’auteur", () => {
    expect(css).not.toContain("forced-color-adjust: none");
  });

  it("n’utilise plus de tailles d’icône dérivées d’un point", () => {
    const tailles = [...css.matchAll(/size=\{(\d+)\}/g)];
    expect(tailles).toHaveLength(0);
  });
});

describe("Découpage des écrans (chargement à la demande)", () => {
  const app = fs.readFileSync(path.resolve(process.cwd(), "src/App.tsx"), "utf8");
  const css = fs.readFileSync(path.resolve(process.cwd(), "src/index.css"), "utf8");

  it("charge chaque page à la demande, sauf la bibliothèque", () => {
    const lazyCount = (app.match(/lazyPage\(/g) ?? []).length;
    expect(lazyCount).toBeGreaterThanOrEqual(20);
    /* L’écran d’accueil reste chargé d’emblée : c’est le seul qu’on puisse
       ouvrir sans rien attendre. */
    expect(app).toMatch(/^import Library from "@\/pages\/Library";$/m);
    /* Aucun import statique d’une autre page ne doit subsister. */
    const autres = app
      .split("\n")
      .filter((l) => /^import \w+ from "@\/pages\//.test(l) && !l.includes("/Library"));
    expect(autres).toEqual([]);
  });

  it("enveloppe les routes dans un Suspense avec un repli nommé", () => {
    expect(app).toContain("<Suspense fallback={<RouteFallback />}>");
    expect(app).toMatch(/function RouteFallback\(\)/);
    expect(app).toMatch(/role="status"/);
    expect(css).toContain(".route-fallback");
  });
});

describe("Préchargement des morceaux d’écran", () => {
  it("déclenche chaque chargeur une seule fois, et seulement pour une route connue", async () => {
    const { prefetchRoute, registerRouteLoaders, resetRouteLoaders } = await import(
      "@/lib/prefetchRoutes"
    );
    resetRouteLoaders();

    const appels: string[] = [];
    registerRouteLoaders({
      "/": () => {
        appels.push("/");
        return Promise.resolve({});
      },
      "/review": () => {
        appels.push("/review");
        return Promise.resolve({});
      },
      "/spaces": () => {
        appels.push("/spaces");
        return Promise.resolve({});
      },
    });

    /* Une route connue : le chargeur part. */
    prefetchRoute("/review");
    prefetchRoute("/review");
    expect(appels).toEqual(["/review"]);

    /* Les paramètres sont ignorés dans la correspondance. */
    prefetchRoute("/spaces/abc123?tab=notes");
    expect(appels).toContain("/spaces");

    /* Route inconnue : rien ne part, et rien ne lève. */
    prefetchRoute("/inexistant");
    expect(appels).not.toContain("/inexistant");

    /* La correspondance la plus longue gagne. */
    resetRouteLoaders();
    const longs: string[] = [];
    registerRouteLoaders({
      "/spaces": () => {
        longs.push("/spaces");
        return Promise.resolve({});
      },
      "/spaces/:id/graph": () => {
        longs.push("/graph");
        return Promise.resolve({});
      },
    });
    prefetchRoute("/spaces/xyz/graph");
    expect(longs).toEqual(["/graph"]);
    resetRouteLoaders();
  });

  it("raccorde le rail et la barre mobile au préchargeur", () => {
    const lire = (f: string) =>
      fs.readFileSync(path.resolve(process.cwd(), f), "utf8");
    const rail = lire("src/components/DesktopRail.tsx");
    const mobile = lire("src/components/Layout.tsx");
    for (const fichier of [rail, mobile]) {
      expect(fichier).toContain("prefetchRoute");
      expect(fichier).toMatch(/onPointerEnter=\{prefetch/);
      expect(fichier).toMatch(/onFocus=\{prefetch/);
    }
    /* La carte des routes vit dans App.tsx, seule source des import(). */
    const app = lire("src/App.tsx");
    expect(app).toContain("registerRouteLoaders(");
  });
});

describe("Cœur de l’éditeur chargé après le premier rendu (lot G)", () => {
  const lire = (f: string) => fs.readFileSync(path.resolve(process.cwd(), f), "utf8");

  it("isole NoteEditor derrière une coquille paresseuse", () => {
    const coquille = lire("src/components/editor/NoteEditorLazy.tsx");
    expect(coquille).toContain("lazyNamed");
    expect(coquille).toContain("Chargement de l’éditeur");
    expect(coquille).toMatch(/export function NoteEditorLazy/);
    expect(coquille).toMatch(/export function EditorSkeleton/);
  });

  it("la page Éditeur n’importe plus NoteEditor directement", () => {
    const page = lire("src/pages/Editor.tsx");
    expect(page).not.toMatch(/^import \{ NoteEditor \}/m);
    expect(page).toContain('from "@/components/editor/NoteEditorLazy"');
    /* Le type de la ref reste un import de type : il ne pèse rien à l’exécution. */
    expect(page).toMatch(/import type \{ NoteEditorHandle \}/);
  });

  it("lazyNamed construit le default attendu par React.lazy", () => {
    const src = lire("src/lib/lazyPage.ts");
    expect(src).toMatch(/export function lazyNamed/);
    expect(src).toContain("default: module[exportName]");
  });

  it("porte un repli de chargement aux couleurs du thème", () => {
    const css = lire("src/index.css");
    expect(css).toContain(".editor-skeleton");
    expect(css).toMatch(/\[data-motion="reduced"\] \.editor-skeleton/);
  });
});

describe("Politique de sécurité du contenu (CSP)", () => {
  const html = fs.readFileSync(path.resolve(process.cwd(), "index.html"), "utf8");
  const balise = html.match(
    /<meta http-equiv="Content-Security-Policy" content="([^"]*)"\s*\/>/,
  );

  it("déclare une CSP en <meta>, sans marqueur non résolu", () => {
    expect(balise).not.toBeNull();
    expect(html).not.toContain("__CSP__");
    expect(balise![1]).toContain("default-src 'self'");
  });

  it("durcit ce qui peut l’être, sans casser l’existant", () => {
    const p = balise![1];
    expect(p).toContain("object-src 'none'");
    expect(p).toContain("base-uri 'self'");
    expect(p).toContain("form-action 'self'");
    expect(p).toContain("frame-src 'none'");
    expect(p).toContain("style-src 'self' 'unsafe-inline'");
    expect(p).toContain("connect-src 'self' https://*.supabase.co");
  });

  it("empreinte chaque script en ligne, sans autoriser l’en ligne", () => {
    const p = balise![1];
    const scriptSrc = p.match(/script-src ([^;]+)/)?.[1] ?? "";
    expect(scriptSrc).not.toContain("'unsafe-inline'");
    expect(scriptSrc).toContain("'self'");

    const inline: string[] = [];
    const motif = /<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/gi;
    let m: RegExpExecArray | null;
    while ((m = motif.exec(html)) !== null) {
      if (m[1].trim()) inline.push(m[1]);
    }
    expect(inline.length).toBeGreaterThan(0);
    for (const contenu of inline) {
      const h = `'sha256-${crypto.createHash("sha256").update(contenu, "utf8").digest("base64")}'`;
      expect(scriptSrc).toContain(h);
    }
  });

  it("la retire en développement, où Vite ajoute un script en ligne sans empreinte", () => {
    const vite = fs.readFileSync(path.resolve(process.cwd(), "vite.config.ts"), "utf8");
    expect(vite).toContain("cspEnProductionSeulement");
    expect(vite).toMatch(/apply: "serve"/);
    expect(vite).toMatch(/Content-Security-Policy/);
  });

  it("le script de calcul existe et reste une commande du projet", () => {
    expect(fs.existsSync(path.resolve(process.cwd(), "scripts/csp-hash.mjs"))).toBe(true);
    const pkg = JSON.parse(
      fs.readFileSync(path.resolve(process.cwd(), "package.json"), "utf8"),
    ) as { scripts?: Record<string, string> };
    expect(pkg.scripts?.csp).toContain("csp-hash.mjs");
  });
});

describe("Mouvement réduit ciblé (guide « motion »)", () => {
  const css = fs.readFileSync(path.resolve(process.cwd(), "src/index.css"), "utf8");

  it("n’applique plus de neutralisation globale des animations", () => {
    /* Le guide l’interdit : `animation-duration: 0.01ms` sur `*` rend
       certaines animations plus brutales et supprime le retour des couleurs. */
    expect(css).not.toMatch(/@media \(prefers-reduced-motion: reduce\)\s*\{\s*\*,\s*\*::before,\s*\*::after/);
    expect(css).not.toMatch(/(animation|transition)-duration:\s*0[.,]01m?s/);
  });

  it("coupe les mouvements spatiaux au cas par cas", () => {
    expect(css).toMatch(/@media \(prefers-reduced-motion: reduce\)[^@]*\.flip-inner\s*\{\s*transition:\s*none/s);
    expect(css).toMatch(/\.react-flow__edge-path\s*\{\s*animation:\s*none !important/s);
    expect(css).toMatch(/@media \(prefers-reduced-motion: reduce\)[^@]*\.animate-in,[^@]*\.animate-out/s);
  });

  it("garde les transitions de couleur et de fond", () => {
    expect(css).toMatch(/\.fab\s*\{\s*transition:\s*box-shadow 160ms ease/);
    expect(css).toMatch(/\.fan-dot\s*\{\s*transition:\s*background-color 220ms ease/);
  });

  it("propose un défilement sec quand le mouvement est réduit", async () => {
    const { smoothScrollBlock, prefersReducedMotion } = await import("@/lib/motion");
    document.documentElement.dataset.motion = "full";
    expect(prefersReducedMotion()).toBe(false);
    expect(smoothScrollBlock()).toBe("smooth");
    document.documentElement.dataset.motion = "reduced";
    expect(prefersReducedMotion()).toBe(true);
    expect(smoothScrollBlock()).toBe("auto");
    delete document.documentElement.dataset.motion;

    const editor = fs.readFileSync(path.resolve(process.cwd(), "src/pages/Editor.tsx"), "utf8");
    expect(editor).toContain("smoothScrollBlock()");
    const appearance = fs.readFileSync(path.resolve(process.cwd(), "src/pages/Appearance.tsx"), "utf8");
    expect(appearance).toContain("smoothScrollBlock()");
    const fan = fs.readFileSync(
      path.resolve(process.cwd(), "src/components/ui/card-fan-carousel.tsx"),
      "utf8",
    );
    expect(fan).toContain('from "@/lib/motion"');
  });
});

describe("Entrée et sortie des couches (guide « animate element entry and exit »)", () => {
  const css = fs.readFileSync(path.resolve(process.cwd(), "src/index.css"), "utf8");

  it("anime les couches par @starting-style, pas par @keyframes", () => {
    expect(css).toMatch(/@starting-style\s*\{\s*\.overlay-scrim\s*\{\s*opacity:\s*0/);
    expect(css).toMatch(/@starting-style\s*\{\s*\.overlay-window\s*\{[^}]*opacity:\s*0[^}]*scale:\s*0\.98/s);
    expect(css).toMatch(/@starting-style\s*\{\s*\.overlay-sheet\s*\{[^}]*translate:\s*0 14px/s);
    expect(css).not.toContain("overlay-window-in");
    expect(css).not.toContain("overlay-sheet-in");
    expect(css).not.toContain("overlay-fade-in");
  });

  it("compose l’échelle avec le centrage inline (propriétés de transformation individuelles)", () => {
    expect(css).toMatch(/\.overlay-window\s*\{[^}]*\bscale:\s*1/s);
    expect(css).toMatch(/\.overlay-window\s*\{[^}]*\btransition:[^;]*\bscale\b/s);
  });

  it("garde l’entrée de la palette et du panneau d’affichage sans @keyframes", () => {
    expect(css).toMatch(/@starting-style\s*\{[^@]*\.palette-panel/s);
    expect(css).toMatch(/@starting-style\s*\{[^@]*\.display-panel,\s*\.display-sheet/s);
    const palette = fs.readFileSync(
      path.resolve(process.cwd(), "src/components/commands/Palette.tsx"),
      "utf8",
    );
    expect(palette).toContain("palette-panel");
    expect(palette).toContain("palette-scrim");
    const menu = fs.readFileSync(
      path.resolve(process.cwd(), "src/components/DisplayMenu.tsx"),
      "utf8",
    );
    expect(menu).not.toContain('display-panel animate-sheet-up');
  });

  it("sous mouvement réduit, le fondu reste et le déplacement part", () => {
    const bloc = css.slice(css.indexOf("@media (prefers-reduced-motion: reduce) {\n  .overlay-scrim,\n  .overlay-window,"), css.length);
    expect(bloc).toContain("transition-duration: 90ms");
    expect(bloc).toMatch(/\.overlay-window\s*\{\s*scale:\s*1/s);
    expect(bloc).toMatch(/\.overlay-sheet\s*\{\s*translate:\s*0 0/s);
  });
});

describe("Champs qui s’ajustent au contenu (guide « form fields automatically fit contents »)", () => {
  const css = fs.readFileSync(path.resolve(process.cwd(), "src/index.css"), "utf8");

  it("déclare field-sizing:content avec des bornes (pas de débordement)", () => {
    expect(css).toMatch(/\.field-grow\s*\{[^}]*field-sizing:\s*content/s);
    expect(css).toMatch(/\.field-grow\s*\{[^}]*height:\s*auto/s);
    expect(css).toMatch(/\.field-grow\s*\{[^}]*width:\s*100%/s);
    expect(css).toMatch(/\.field-grow\s*\{[^}]*min-block-size:\s*2lh/s);
    expect(css).toMatch(/\.field-grow\s*\{[^}]*max-block-size:\s*18lh/s);
    expect(css).toMatch(/\.field-fit\s*\{[^}]*field-sizing:\s*content/s);
    expect(css).toMatch(/\.field-fit\s*\{[^}]*max-inline-size:\s*100%/s);
  });

  it("l’applique aux zones de texte qui grandissent avec la saisie", () => {
    const fichiers = [
      "src/pages/Editor.tsx",
      "src/components/note/QuestionsPanel.tsx",
      "src/components/zettel/LinkTextarea.tsx",
      "src/pages/Journals.tsx",
      "src/components/canvas/WhiteboardCanvas.tsx",
    ];
    for (const f of fichiers) {
      const src = fs.readFileSync(path.resolve(process.cwd(), f), "utf8");
      expect(src, f).toContain("field-grow");
    }
  });

  it("l’applique aux selects existants sans casser leur largeur", () => {
    const fiche = fs.readFileSync(
      path.resolve(process.cwd(), "src/components/note/Fiche.tsx"),
      "utf8",
    );
    expect(fiche).toContain("field field-fit h-9 w-auto");
    const header = fs.readFileSync(
      path.resolve(process.cwd(), "src/components/note/NoteHeader.tsx"),
      "utf8",
    );
    expect(header).toContain("field field-fit h-8 w-auto");
  });
});

describe("Selects natifs accordés au thème (guide « branded select styling »)", () => {
  const css = fs.readFileSync(path.resolve(process.cwd(), "src/index.css"), "utf8");

  it("passe par appearance:base-select, toujours dans @supports", () => {
    expect(css).toMatch(/@supports \(appearance: base-select\)\s*\{/);
    expect(css).toMatch(/select\.field-fit,\s*select\.field-fit::picker\(select\)\s*\{\s*appearance:\s*base-select;/);
  });

  it("stylise la liste, l’icône et la coche avec les jetons du thème", () => {
    const bloc = css.slice(css.indexOf("@supports (appearance: base-select)"));
    expect(bloc).toMatch(/select\.field-fit::picker\(select\)\s*\{[^}]*background:\s*var\(--surface\)/s);
    expect(bloc).toMatch(/select\.field-fit::picker-icon\s*\{/);
    expect(bloc).toMatch(/select\.field-fit option::checkmark\s*\{/);
    expect(bloc).toMatch(/select\.field-fit:open::picker-icon\s*\{\s*transform:\s*rotate\(180deg\)/);
  });

  it("reste une amélioration progressive (aucun script, aucun select supprimé)", () => {
    const fichiers = [
      "src/components/note/Fiche.tsx",
      "src/components/note/NoteHeader.tsx",
      "src/pages/Spaces.tsx",
    ];
    for (const f of fichiers) {
      const src = fs.readFileSync(path.resolve(process.cwd(), f), "utf8");
      expect(src, f).toContain("<select");
      expect(src, f).toContain("field-fit");
    }
  });
});

describe("Courbes physiques (guide « physics based easing »)", () => {
  const css = fs.readFileSync(path.resolve(process.cwd(), "src/index.css"), "utf8");

  it("déclare un repli cubic-bezier avant la surcharge linear()", () => {
    const i = css.indexOf("--ease-spring: cubic-bezier");
    const j = css.indexOf("--ease-spring: linear(");
    expect(i).toBeGreaterThan(-1);
    expect(j).toBeGreaterThan(i);
  });

  it("applique la courbe à transform uniquement, jamais à opacity", () => {
    expect(css).toMatch(/transform 260ms var\(--ease-spring\)/);
    expect(css).toMatch(/transition: transform 240ms var\(--ease-spring\)/);
    expect(css).not.toMatch(/opacity[^;{}]*var\(--ease-spring\)/);
  });

  it("retombe sur transition: none en mouvement réduit", () => {
    expect(css).toMatch(/:root\[data-motion="reduced"\] \.jcard,[\s\S]*?transition: none;/);
    expect(css).toMatch(/:root\[data-motion="reduced"\] \.fab \{\s*transition: box-shadow 160ms ease;\s*\}/);
  });
});

describe("Ancrage CSS du panneau (guide « viewport-aware-dropdowns »)", () => {
  const css = fs.readFileSync(path.resolve(process.cwd(), "src/index.css"), "utf8");
  const tsx = fs.readFileSync(
    path.resolve(process.cwd(), "src/components/DisplayMenu.tsx"),
    "utf8",
  );

  it("relie le panneau à son déclencheur, uniquement sous @supports", () => {
    const bloc = css.slice(css.indexOf("@supports (position-area: block-end)"));
    expect(bloc).toContain("anchor-name: --display-trigger");
    expect(bloc).toContain("position-anchor: --display-trigger");
    expect(bloc).toContain("position-area: block-end span-inline-end");
    expect(bloc).toContain("position-try-fallbacks: flip-block, flip-inline");
    // Le nom d'ancre n'est posé que sur le bouton ouvert.
    expect(bloc).toContain('.display-trigger[aria-expanded="true"]');
  });

  it("garde le positionnement de repli hors @supports", () => {
    const avant = css.slice(css.indexOf(".display-panel {"), css.indexOf("@supports (position-area: block-end)"));
    expect(avant).toContain("top: calc(100% + 8px)");
    expect(avant).toContain("right: 0");
  });

  it("le déclencheur porte la classe d'ancre et le panneau n’a plus de style inline", () => {
    expect(tsx).toContain('display-trigger notion-btn');
    expect(tsx).not.toContain('style={{ right: 0, top: "calc(100% + 8px)" }}');
    expect(tsx).toContain('aria-expanded={open}');
  });
});
