# Modern Web Guidance — inventaire des skills applicables à Einnote

> Document de travail, à relire avec l'équipe. Rien n'a encore été modifié dans
> l'interface : ce fichier est le diagnostic + le plan.

## 1. Ce qui a été installé

| Élément | Détail |
| --- | --- |
| Skill | **Modern Web Guidance** (`GoogleChrome/modern-web-guidance`) |
| Commande | `npx -y modern-web-guidance@latest install --agent '*' -y` |
| Emplacement | `.agents/skills/modern-web-guidance/` (+ liens `.claude/`, `agent/`, `skills-lock.json`) |
| Version verrouillée | commit `583b65a74d801452949eee62242c1e432b804b1e`, hash de contenu `43dcfbde…0fbd` |
| Catalogue | **214 guides** répartis en 17 catégories |
| Coût disque | ~2,6 Mo (les guides sont des `.md` locaux, le CLI fonctionne hors ligne une fois en cache) |

Le skill se pilote par CLI :

```bash
npx -y modern-web-guidance@latest list --categories          # catalogue par thème
npx -y modern-web-guidance@latest search "responsive table"  # 2–5 mots anglais, 1 capacité à la fois
npx -y modern-web-guidance@latest retrieve "<id1>,<id2>"     # guide(s) complet(s)
npx -y modern-web-guidance@latest legacy-scan src --json     # détection de motifs obsolètes
```

Il a été installé avec `--telemetry=false` (aucune remontée d'usage) ; on peut
figer ça pour toute l'équipe avec un `.mwgrc` :

```json
{ "telemetry": false }
```

## 2. État des lieux mesuré sur Einnote

Chiffres relevés dans le dépôt au moment de l'audit :

| Mesure | Valeur | Lecture |
| --- | --- | --- |
| `legacy-scan` | 35 constats / 2 guides seulement | le corpus n'en couvre qu'environ 20 % : le scan n'est **pas** un audit complet |
| `src/index.css` | 4 002 lignes | feuille unique très dense, candidat `@layer` / `@scope` / tokens |
| `<dialog>` ou `popover` natif | **0** | tout passe par Radix / React (portail maison `Overlay.tsx`) |
| `startViewTransition` | **0** | aucun enchaînement animé entre écrans |
| `<table>` | 7 fichiers, **0** `caption` / wrapper `role="region"` | accessibilité et responsive à revoir |
| Grade de focus | global sur `:focus-visible` + 42 anneaux Tailwind | plutôt sain, mais `outline-none` utilisé 116 fois |
| `prefers-reduced-motion` | 10 blocs | bon réflexe déjà présent |
| `JSON.parse(JSON.stringify(x))` | 10 occurrences (dont 9 `MindMap.tsx`) | copies profondes à remplacer |
| `[...x].sort()` / `.reverse()` | 13 occurrences (scan initial) | copies avant tri → `toSorted()` / `toReversed()` ; mon `grep` manuel en rate une partie, le scan fait foi |
| `keydown` + `Enter` dans un champ | 23 | **7** seulement testent `isComposing` |
| Manifest PWA | **absent** (`public/` = `favicon.ico`, `robots.txt`) | installation sur mobile impossible |
| `content-visibility` | **0** | listes longues rendues d'un coup |
| `dangerouslySetInnerHTML` | 3 fichiers | couvert par DOMPurify (`lib/editor/blocks.ts`) — à garder |

## 3. Les skills à utiliser, par chantier

Chaque ligne « guide » se récupère avec `retrieve "<id>"`. Priorité : **P0** =
gain visible et rapide, **P1** = structurel, **P2** = confort.

### P0 — Corrections qui se voient tout de suite

| Skill / guide | Où ça mord dans Einnote | Effort |
| --- | --- | --- |
| `ime-safe-enter-submit` | 16 champs sur 23 déclenchent une action sur `Enter` sans `isComposing` : `FindReplace` (chercher/remplacer), renommage de carnet `DesktopRail`, édition des questions, création de journal, palette `⌘K`, `InsertPromptDialog`… Un utilisateur en IME (japonais, chinois, coréen) valide une composition et envoie son texte au milieu. Correctif : `if (e.isComposing \|\| e.keyCode === 229) return;` | 0,5 j |
| `responsive-table` | 7 tableaux sans `caption`, sans wrapper `role="region" tabindex="0"`, sans en-têtes collants ; `ui/table.tsx` n'enveloppe que dans `overflow-auto`. Sur mobile, les colonnes s'écrasent au lieu de passer en cartes empilées. | 1 j |
| `browser-ui-theming` | `<html lang="fr">` + `color-scheme` déjà posés (bon point). Reste : `::selection`, `scrollbar-color` (seul le rail l'a), `accent-color` limité aux sliders, champs texte non stylés par le thème. | 0,5 j |
| `content-first-noise-reduction` | Audit des barres persistantes : `TopBar`, `DesktopRail` (15 entrées), `editor-bar` collante (deux rangées + « Tous les outils »). À vérifier : masquage au défilement, densité, ce qui pourrait passer en popover. | 1 j |

### P1 — Structure et sensation de qualité

| Skill / guide | Où ça mord | Effort |
| --- | --- | --- |
| `same-document-transitions` / `faster-spa-view-transitions` | Aucune transition entre `/spaces`, une note, la carte mentale. React Router 6 est déjà là : `startViewTransition` + `useNavigate` donne des changements d'écran continus sans librairie. **Attention** : l'API n'est pas Baseline partout → fallback obligatoire (le guide impose `document.startViewTransition` feature-detecté). | 2 j |
| `dark-mode` / `dark-mode-toggle` | `data-theme` + 9 accents déjà gérés, `resolvedTheme("system")` respecte l'OS (bon). Manque : `color-scheme` déclaré côté `index.html` (`<meta name="color-scheme">`), `light-dark()` non utilisé (les 200 lignes de variables sombres pourraient se réduire), et bascule non testée en Forced Colors. | 2 j |
| `dark-mode` → Forced Colors Mode | Contrastes en `forced-colors: active` jamais traités (11 accents × clair/sombre). | 1 j |
| `typography` + `improve-text-layout-and-legibility` | Notes en `17px` fondées sur `--note-size` en **px** (le guide demande des unités relatives pour respecter le zoom système → `respect-os-text-scale`). Manque `text-wrap: balance/pretty` sur titres et chapô ; pas de `font-size-adjust`. | 1 j |
| `visually-stable-font-fallbacks` | Inter et Literata sont chargées depuis Google Fonts en dernière ressource (`display=swap` déjà là), mais aucune métrique de repli (`size-adjust`, `ascent-override`) → décalage visible au premier rendu. | 0,5 j |
| `defer-rendering-heavy-content` | Aucun `content-visibility`. `Library`, `Zettelkasten`, `Review`, `Stats` rendent tout d'un coup. Le guide impose `contain-intrinsic-size` **et** une vérification clavier sur les blocs hors écran. | 1,5 j |
| `skeleton` | Le composant existe (`ui/skeleton.tsx`) mais n'est utilisé que par `ui/sidebar.tsx`. Aucun état de chargement pour la liste des notes, les graphes, les cartes. | 1 j |
| `dialog` / `platform-controls-dismiss-dialog` / `prevent-page-scroll-under-modal-dialog` | `Overlay.tsx` gère Échap et le focus, mais **le verrou de défilement du fond n'est pas posé** (aucun `overflow: hidden` sur `body`) et rien n'utilise `<dialog>` natif ni `popover` : on perd la couche supérieure et l'inertie native. Candidat : passer les feuilles en `<dialog>` + `showModal()` pour les cas simples, garder Radix là où il faut du non-modal. | 3 j |
| `viewport-aware-dropdowns` / `light-dismiss-a-dialog` | Les menus de `MoreToolsPopover`, `DisplayMenu`, palettes ne suivent pas les bords de l'écran ; le « clic extérieur » est réimplémenté à la main. | 1,5 j |
| `2d-panning` | `WhiteboardCanvas` / `BoardView` : le guide couvre le panoramique 2D au clavier et au tactile (inertie, `overscroll`, piège de geste). À confronter au code actuel. | 2 j |
| `sortable-table` | `Stats` affiche un tableau trié côté JS sans en-têtes cliquables ni `aria-sort`. | 0,5 j |
| `install-web-app` (PWA) | Aucun manifest ni service worker : Einnote ne s'installe pas. Cas d'usage d'un carnet de notes = usage mobile quotidien. | 1,5 j |
| `scrollability-affordance-hints` | Rangées d'onglets et listes horizontales sans ombre de bord : on ne voit pas qu'il reste du contenu. | 0,5 j |
| `icons` | Passer les icônes décoratives en `aria-hidden` + nom accessible unique : à revérifier sur les 42 boutons à anneau de focus. | 1 j |

### P2 — Finitions « léchées »

| Skill / guide | Usage dans Einnote |
| --- | --- |
| `animate-element-entry-exit`, `animate-to-from-top-layer` | Apparition des feuilles, des toasts, du panneau de questions — avec `@starting-style` et sans JS. |
| `animate-to-intrinsic-sizes` | Accordéons Domternal, `details`, panneaux repliables. |
| `scoped-component-transitions`, `group-element-transitions` | Cocher une case, déplacer un bloc, créer une question : faire bouger seulement le sous-arbre concerné. |
| `interactive-content-reveal`, `motion` | Réglage fin des courbes, `prefers-reduced-motion` (déjà 10 blocs à harmoniser). |
| `physics-based-easing` | Ressenti du glisser-déposer de blocs et de nœuds de carte. |
| `card`, `tabs`, `toolbar`, `accordion`, `switch`, `checkbox`, `progress-ring` | Passer les composants maison (`notion-btn`, `notion-tbl`, `editor-bar`) en revue contre ces guides pour l'ARIA et les états. |
| `state-aware-sticky-headers`, `shrinking-header-on-scroll` | `TopBar` + `editor-bar` collante : signaler l'état « collé ». |
| `scroll-position-aware-elements` | Bouton retour en haut des longues notes et du graphe. |
| `precise-text-alignment`, `single-line-overflow` | Alignement des libellés de la barre d'outils, troncature des titres de notes. |
| `copy-button`, `tooltip`, `context-menu` | Catalogue de notes : actions rapides accessibles. |
| `sanitize-untrusted-html` / `trusted-types` | Le collage de HTML passe par DOMPurify : documenter la politique et ajouter Trusted Types en `Content-Security-Policy` (déploiement Vercel). |
| `security`, `privacy` | `vercel.json` : CSP, `Referrer-Policy`, `Permissions-Policy` ; Supabase : clés `anon` uniquement côté client (déjà le cas). |
| `batch-analytics-events` | Si un jour de la télémétrie est ajoutée (`navigator.sendBeacon` + batching). |
| `translator`, `summarizer`, `language-detection` (built-in AI) | Hors périmètre pour l'instant : à garder en tête pour le résumé automatique d'une note, avec `LanguageModel` détecté avant emploi. |

## 4. Séquence recommandée

1. **Lot A — robustesse (≈ 2 j)** : `ime-safe-enter-submit` partout, `responsive-table`, `browser-ui-theming` (selection, scrollbars, champs), verrou de défilement sous modale.
2. **Lot B — lisibilité « propre » (≈ 3 j)** : `typography` + `respect-os-text-scale` (px → rem/em), `visually-stable-font-fallbacks`, `dark-mode` (`light-dark()` + Forced Colors), `icons`.
3. **Lot C — sensation de vitesse (≈ 3 j)** : `same-document-transitions` (avec fallback), `defer-rendering-heavy-content`, `skeleton`, `scrollability-affordance-hints`.
4. **Lot D — plateforme (≈ 4 j)** : `dialog` + `popover` natifs là où c'est pertinent, `viewport-aware-dropdowns`, `install-web-app` (PWA), `security`/`privacy` (CSP + Trusted Types).
5. **Lot E — polissage (au fil de l'eau)** : animations ciblées, `physics-based-easing`, micro-états.

## 5. Garde-fous

- **Ne pas casser les 861 tests** : chaque lot doit passer `npx vitest run` (suite complète ≈ 3 min) et `vite build`.
- **Pas d'adoption sans fallback** : `same-document-transitions`, `content-visibility`, `popover`, `light-dark()` et `corner-shape` ne sont pas Baseline partout. Les guides imposent des replis explicites — on les applique, on ne les suppose pas.
- **Politique de support** : à écrire noir sur blanc dans `AI_RULES.md` (par ex. « Baseline 2024+, repli léger ≤ 20 lignes, aucune dépendance ajoutée »), sinon chaque lot rouvrira le débat.
- **`legacy-scan` n'est pas un audit** : il ne couvre qu'environ 20 % des guides. Le reste se vérifie guide par guide.

## 6. Ancrage

Les recommandations ci-dessus s'appuient sur les guides récupérés pendant l'audit
(Modern Web Guidance) : `accessibility`, `css`, `performance`, `typography`,
`dark-mode`, `browser-ui-theming`, `content-first-noise-reduction`,
`defer-rendering-heavy-content`, `same-document-transitions`,
`ime-safe-enter-submit`, `scrollability-affordance-hints`, `skeleton`,
`responsive-table`.

---

## 7. État d'avancement (12/12/2026)

Les quatre lots sont appliqués, chacun avec sa suite verte et son commit.

| Lot | Commit | Contenu appliqué |
| --- | --- | --- |
| A — robustesse | `d743a8f` | saisie IME (`ime-safe-enter-submit`), tableau défilable nommé (`responsive-table`), `accent-color` + `::selection` (`browser-ui-theming`), verrou de défilement partagé |
| B — lisibilité | `4a978ff` | `text-scale` + `color-scheme` (`respect-os-text-scale`), `--note-size` en `rem`, interligne sans unité, `text-wrap: balance`/`pretty`, replis métriques (`visually-stable-font-fallbacks`), cibles tactiles 24 px (`accessibility`) |
| C — vitesse ressentie | `65200ed` | `withViewTransition` + `useViewNavigate` sur 38 écrans (`same-document-transitions`), `content-visibility` sur les fiches (`defer-rendering-heavy-content`), fondu de défilement des onglets (`scrollability-affordance-hints`), squelette de démarrage (`skeleton`) |
| D — plateforme + PWA | *(ce lot)* | manifeste + icônes + service worker, contraste forcé (`color`), échelle d'icônes unifiée |

### Écarts assumés

- **`light-dark()` non adopté.** La palette est déjà portée par des jetons qui
  suivent `data-theme`, et le réglage « teinte du papier » les écrit en style
  en ligne : `light-dark()` ne ferait que dupliquer la source de vérité, et
  serait écrasé. `color-scheme: light/dark` couvre déjà les surfaces rendues
  par le navigateur. Décision écrite dans `src/index.css`.
- **`dialog` / `popover` natifs non adoptés** pour l'instant : les
  `Overlay` et la palette de commandes gèrent déjà le focus, le retour de
  focus et le verrou de défilement ; les migrer demande un lot à part, avec
  les tests qui vont avec.
- **`install-web-app` verrouillé par le guide.** Modern Web Guidance réserve
  ce guide (API `navigator.install`, encore volatile) à une activation
  explicite. Le PWA livré est donc le standard multi-navigateur : manifeste,
  icônes, service worker — sans `navigator.install`.
- **`legacy-scan`** signalait 35 points (copies de tableaux, `structuredClone`) :
  ce sont des préférences de style, sans effet sur l'interface. Non traités.

### Vérification

`npx tsc -p tsconfig.app.json --noEmit` propre, `npx vitest run` →
**890 tests / 87 fichiers** au vert, `npx vite build` OK,
`dist/sw.js` et `dist/manifest.webmanifest` présents.

---

## 8. Lot E — découpage des écrans (fait le 14/12/2026)

Audit de départ : **un seul fichier JS de 2 633 ko (807 ko gzip)**, 30 pages
importées statiquement, aucun `lazy`. Ouvrir la bibliothèque téléchargeait
donc l'éditeur, la carte mentale, les graphiques et tous les réglages.

Ce qui a été fait :

- **30 routes passées en chargement à la demande** via `lazyPage()`
  (`src/lib/lazyPage.ts`), sauf `Library`, l'écran d'accueil, qui reste
  synchrone.
- **`<Suspense>` autour des routes** avec `RouteFallback` : un squelette
  `role="status"` aux couleurs du thème, animé sauf si le mouvement est
  réduit.
- **Couture de test** : `vitest.config.ts` alias `@/lib/lazyPage` vers
  `src/test/lazyPage.eager.tsx`, qui résout les pages de façon synchrone via
  `import.meta.glob(…, { eager: true })`.

Résultat mesuré (`pnpm build`) :

| | Avant | Après |
| --- | --- | --- |
| Entrée `assets/index-*.js` | 2 633 ko | **624 ko** |
| Éditeur | dans l'entrée | 1 200 ko, chargé à l'ouverture d'une note |
| Gzip de l'entrée | 807 ko | ≈ 190 ko |

Tests : 965 / 87 fichiers au vert (2 nouveaux sur le découpage).

### Ce qui reste, par ordre de valeur

1. **Le bundle de l'éditeur (1,2 Mo)** : TipTap/ProseMirror et Domternal y
   sont. Piste : découper ses sous-parties (carte mentale, collage, liens) et
   ne charger le cœur qu'après le premier rendu de la note.
2. **`dialog` et `popover` natifs** : les `Overlay` et la palette gèrent déjà
   focus, retour de focus et verrou de défilement ; migrer demande ses tests.
3. **Validation native des formulaires** (`:user-invalid`, `required`) :
   aucun formulaire n'utilise aujourd'hui les messages du navigateur.
4. ~~`prefers-contrast: more`~~ — **déjà couvert** : `useAppStore.ts:251` lit
   la préférence système et `Layout.tsx:396` écoute ses changements, de même
   que `prefers-reduced-transparency`. Mon audit précédent se trompait (il ne
   cherchait que dans le CSS).
5. **`search-hidden-content`** (`hidden="until-found"`) pour les sections
   repliées de la bibliothèque.
6. **CSP / Trusted Types** : rien en place, à décider.
7. **`legacy-scan`** (35 points : copies de tableaux, `structuredClone`) :
   style, sans effet sur l'interface.

## 9. Lot F — précharger l’écran vers lequel on va (14/12/2026)

Une fois les routes découpées (lot E), le clic sur « Révision » déclenchait le
téléchargement du morceau **au moment du clic** : la navigation attendait le
réseau.

- `src/lib/prefetchRoutes.ts` : carte route → chargeur, déclarée par une seule
  fonction `registerRouteLoaders`, posée dans `App.tsx` (jamais une seconde
  liste à maintenir). `prefetchRoute(path)` retient la correspondance la plus
  spécifique, ignore les segments `:param` dynamiques et les paramètres
  d’URL, et ne lance chaque chargeur qu’une fois.
- `DesktopRail` et la barre mobile (`Layout.tsx`) appellent `prefetchRoute`
  sur `onPointerEnter` et `onFocus` — jamais au chargement de la page : on ne
  paie que ce que l’utilisateur montre qu’il veut.
- Un échec de préchargement est silencieux : la route se charge normalement
  au clic.

Vérifié : 969 tests / 87 fichiers, `vite build` OK.

### Notes d’audit

- **Speculation Rules** (`improve-next-page-load-performance`) : non
  applicables ici — elles ne servent que les navigations entre documents, or
  Einnote est une SPA et ses liens sont des `<button>` avec `navigate()`, pas
  des `<a href>`. Le préchargement au survol en est l’équivalent utile.
- **`prefers-contrast` / `prefers-reduced-transparency`** : déjà lus (voir
  point 4 corrigé).
- **Le morceau `Editor` (1,2 Mo)** reste le plus gros poste : il est fait de
  Domternal/ProseMirror, de la coloration `lowlight` (déjà en mode `common`,
  36 langages) et du jeu d’emojis. Découper `BoardView`, la galerie ou la
  fiche ne retirerait presque rien — le coût réel est le cœur de l’éditeur.
  Piste suivante : charger le cœur de l’éditeur *après* le premier rendu de
  l’écran, avec un repli `RouteFallback` déjà en place.

---

## 10. Lot G — le cœur de l'éditeur après le premier rendu (14/12/2026)

Le morceau `Editor` (1,2 Mo) restait le plus gros poste après le lot E. Il est
fait de Domternal/ProseMirror, de la coloration `lowlight` (déjà en mode
`common`) et du jeu d'emojis.

- `NoteEditorLazy.tsx` : coquille typée qui charge `NoteEditor` par
  `lazyNamed()` (`lazyPage.ts`) — `NoteEditor` est un export **nommé**, pas de
  `default`, donc `React.lazy` ne peut pas l'attendre directement. Elle porte
  aussi `EditorSkeleton`, repli aux couleurs du thème, coupé si le mouvement
  est réduit.
- `Editor.tsx` n'importe plus `NoteEditor` qu'en type ; la fiche et le titre
  s'affichent tout de suite, le cartouche de texte arrive après.
- Couture de test : `lazyPage.eager.tsx` résout les modules **au premier
  rendu** (et non à l'évaluation) — `Editor.tsx` importe `NoteEditorLazy.tsx`,
  qui appelle `lazyNamed` au chargement : résoudre dans l'ordre de l'évaluation
  créait un cycle d'import (`byName`/`modules` en zone morte).
- `lazyNamed` accepte un export nommé ; le glob de test cite `NoteEditor.tsx`
  nommément pour ne pas s'auto-attraper.

Résultat (`pnpm build`) :

| Morceau | Avant | Après |
| --- | --- | --- |
| Page `Editor` | 1 201 ko (tout inclus) | 107 ko |
| Cœur `NoteEditor` | dans le morceau de la page | **512 ko, chargé après le premier rendu** |

Tests : 973 / 87 fichiers au vert (4 nouveaux), `tsc` propre, `vite build` OK.

### Ce qui reste après G

1. **Le morceau d'entrée (628 ko)** : React, le routeur, `lucide-react`
   (60 icônes importées), `date-fns`, `@supabase/supabase-js` (209 ko dans son
   propre morceau `dist-*`). Les icônes isolées sont déjà découpées par
   Rolldown ; le reste est le socle, difficile à réduire sans casser.
2. **`dialog` / `popover` natifs**, **validation native des formulaires**,
   **`hidden="until-found"`**, **CSP / Trusted Types** : inchangés.
3. **Le morceau `3d-card` (136 ko)** et le reste des composants d'interface :
   ils ne sont chargés que par les pages qui les utilisent (déjà découpés).

---

## 11. Lot H — politique de sécurité du contenu (14/12/2026)

Dernier point « sécurité » du plan. Le projet n’a pas de serveur à configurer :
la CSP vit donc dans une balise `<meta>` de `index.html`.

Volontairement **partielle** plutôt que cosmétique :

| Directive | Valeur | Pourquoi |
| --- | --- | --- |
| `default-src` | `'self'` | socle |
| `script-src` | `'self'` + 2 empreintes `sha256-…` | **pas** de `'unsafe-inline'` : seuls les deux scripts en ligne (thème, squelette) sont autorisés, par empreinte |
| `style-src` | `'self' 'unsafe-inline'` + Google Fonts | 129 `style={{…}}` en JSX et variables de thème écrites en ligne |
| `img-src` | `'self' data: blob: https:` | images collées, exports, couvertures |
| `connect-src` | `'self' https://*.supabase.co wss://…` | le cloud est optionnel, hôte inconnu du HTML statique |
| `object-src`, `base-uri`, `form-action`, `frame-src` | `'none'` / `'self'` | stricts |

- `scripts/csp-hash.mjs` recalcule les empreintes et remplace `__CSP__` ;
  branché en `prebuild` (`package.json`), idempotent.
- `frame-ancestors` n’a pas d’effet en `<meta>` : il reste à la charge de
  l’hébergeur, et c’est écrit dans le commentaire de la balise.
- **La CSP est retirée en développement** (`vite.config.ts`,
  `cspEnProductionSeulement`) : Vite y injecte un troisième script en ligne
  (préambule React Refresh) sans empreinte, que `script-src 'self'` bloquerait
  — le rechargement à chaud cesserait de marcher.

Vérifié : 978 tests / 87 fichiers, `tsc` propre, `vite build` OK, CSP présente
dans `dist/index.html` et absente du HTML de développement.

### Ce qui reste

1. **Styles en ligne** : durcir `style-src` demande de sortir les 129
   `style={{…}}` vers des classes — chantier à part, sans bénéfice visible.
2. **Trusted Types** : demanderait de réécrire les affectations `innerHTML`
   (déjà gardées par DOMPurify dans `lib/editor/blocks.ts`).
3. **Socle d’entrée (626 ko)** : React + routeur + icônes du rail ; difficile
   à réduire sans casser l’existant.
4. **`dialog` / `popover` natifs** et **validation native** : les formulaires
   sont des champs contrôlés (un seul `<form>` dans l’app), le gain est faible.

---

## 12. Lot I — mouvement réduit ciblé (14/12/2026)

Première suite de l’inventaire **design d’interface**
(`docs/MWG-DESIGN-INTERFACE.md`). Le guide `motion` interdit la règle
globale que la feuille appliquait :

> **DO NOT** globally apply `animation-duration: 0.01ms;` — certaines
> animations deviennent alors *plus* brutales, et l’on perd le retour des
> transitions de couleur.

### Ce qui a changé

| Avant | Après |
| --- | --- |
| `@media (prefers-reduced-motion: reduce) { *, *::before, *::after { animation-duration: 0.01ms !important; transition-duration: 0.01ms !important; } }` | Bloc **ciblé** : seuls les mouvements spatiaux et les animations persistantes sont coupés ; les fondus de couleur restent |
| `:root[data-motion="reduced"] *` idem | Même liste ciblée pour le réglage in-app |
| Défilement lisse JS (`Editor.tsx`, `Appearance.tsx`) toujours `"smooth"` | `smoothScrollBlock()` (`src/lib/motion.ts`) → `"auto"` si mouvement réduit |
| `prefersReducedMotion` vivait dans `lib/cards/motion.ts` (importe Framer Motion) | Déplacé dans `src/lib/motion.ts`, sans dépendance ; ré-exporté pour compatibilité |

Sélecteurs coupés sous mouvement réduit : `.route-fallback > i`,
`.editor-skeleton > i`, `.editor-menu-wide`, `.fab-menu`, `.nav-more-menu`,
`.animate-sheet-up`, `.flip-holo`, `.flip-inner` (transition), `.editor-bar`,
`.zettel-card-behind`, `.jcard`, `.jbook`, `.notion-bar-fill`.

Sélecteurs **conservés** : `.fab` (ombre), `.fan-dot` (fond), `.animate-in` /
`.animate-out` (fondu seulement, sans translation ni zoom), et
`.animate-spin` ralenti à 3 s au lieu d’être figé (guide `spinner`).

- L’arête animée du graphe pose son animation en ligne :
  `.react-flow__edge-path { animation: none !important }` la coupe sous
  mouvement réduit sans toucher au composant.
- Les blocs `prefers-reduced-motion` déjà écrits près de leur composant
  (`.skip-link`, `.rail`, `.editor-aside`, `.fiche-panel`, `.editor-menu`,
  `.hint-*`, `.overlay-*`, `.notion-views`, `::view-transition-*`) sont
  conservés tels quels.

Tests : 4 nouveaux dans `web-standards.test.tsx` (42 tests dans le fichier),
`tsc` propre, suite complète 87 fichiers / 982 tests au vert.

---

## 13. Lot J — entrée des couches par `@starting-style` (14/12/2026)

Guide : **`animate-element-entry-exit`** (Baseline 2024-08-06). Les couches
flottantes (scrim, fenêtre, feuille basse) et la palette de commandes
entraient par `@keyframes` : la valeur de départ était écrite dans
l’animation, et l’élément ne pouvait pas sortir autrement qu’en disparaissant.

### Ce qui a changé

| Élément | Avant | Après |
| --- | --- | --- |
| `.overlay-scrim` | `animation: overlay-fade-in 140ms` | `transition: opacity 140ms` + `@starting-style { opacity: 0 }` |
| `.overlay-window` | `animation: overlay-window-in` (scale dans `transform`) | `transition` sur `opacity` et **`scale`** (propriété individuelle) + `@starting-style { opacity: 0; scale: 0.98 }` |
| `.overlay-sheet` | `animation: overlay-sheet-in` | `transition` sur `opacity` et `translate` + `@starting-style { opacity: 0.6; translate: 0 14px }` |
| Palette (`.palette-panel`, `.palette-scrim`) | aucune entrée | même recette `@starting-style` |
| Panneau « Affichage et tri » (`.display-panel`, `.display-sheet`) | `animate-sheet-up` (`@keyframes`) | `@starting-style` + transition `opacity`/`translate` |

Points de conformité au guide :
- **`scale` et `translate`**, pas `transform` : l’échelle de la fenêtre se
  compose avec le `transform: translate(-50%, -50%)` inline qui la centre,
  au lieu de l’écraser.
- Les `@keyframes overlay-fade-in / overlay-window-in / overlay-sheet-in`
  (devenus inutiles) sont supprimés.
- Sous `prefers-reduced-motion: reduce` : le **fondu reste** (90 ms), le
  déplacement et l’échelle partent — `@starting-style` neutre correspondant.

Tests : 4 nouveaux dans `web-standards.test.tsx` (46 tests dans le fichier),
`tsc` propre, suite complète 87 fichiers / 986 tests au vert.

---

## 14. Lot K — champs qui s’ajustent au contenu (14/12/2026)

Guide : **`form-fields-automatically-fit-contents`** (Baseline 2026-06-16).
Simple amélioration progressive : sans support, le champ garde sa taille et
défile comme avant — aucun script de repli n’est chargé.

### Ce qui a changé

| Classe | Déclaration | Effet |
| --- | --- | --- |
| `.field-grow` | `field-sizing: content; height: auto; width: 100%; min-block-size: 2lh; max-block-size: 18lh` | une zone de texte grandit avec la saisie (jusqu’à 18 lignes), largeur fixe pour éviter les sauts horizontaux |
| `.field-fit` | `field-sizing: content; max-inline-size: 100%` | un `<select>` se dimensionne sur l’option active, borné à la largeur disponible |

- Le **`height: auto` est indispensable** : l’attribut `rows={2}` / `rows={3}` posait
  une hauteur explicite qui l’aurait emporté sur `field-sizing`.
- `min-block-size` et `max-block-size` bornent la croissance (guide : toujours
  poser un minimum et un maximum).
- Zones de texte équipées : synthèse Cornell et question (`Editor.tsx`),
  réponse de mémoire (`QuestionsPanel.tsx`), corps de fiche (`LinkTextarea.tsx`),
  blocs texte et citation (`Journals.tsx`), description d’objet
  (`WhiteboardCanvas.tsx`).
- `<select>` équipés : les 5 selects de propriétés déjà en `h-8`/`h-9 w-auto`
  (`NoteHeader.tsx`, `Fiche.tsx`) ; les selects à `flex: 1` du panneau
  d’affichage et les selects de largeur fixe restent tels quels (les
  adapter changerait leur mise en page).
- Le `max-w` global du guide n’est pas recopié en `50ch` : le titre de note et
  les zones de texte occupent toute la largeur de la colonne ; `max-inline-size:
  100%` suffit.

Vérifié : `tsc` propre, `vite build` OK (`field-sizing` bien émis dans le CSS),
suite complète 87 fichiers / 989 tests au vert.

---

## 15. Lot L — selects natifs accordés au thème (14/12/2026)

Guide : **`branded-select-styling`** (`appearance: base-select`, Chrome/Edge
135+, Safari 27, pas Firefox). Tout vit dans `@supports` : les navigateurs
sans support gardent leur `<select>` natif, aucune régression.

### Ce qui a changé

| Élément | Style |
| --- | --- |
| `select.field-fit` | `appearance: base-select` (bouton + liste), `inline-flex`, chevron `::picker-icon` qui pivote à l’ouverture |
| `select.field-fit::picker(select)` | liste en `--surface`, bordure `--line`, coins `--r-field`, ombre `--shadow-lift` |
| `select.field-fit option` | 32 px minimum, survol `--surface-2`, option cochée `--accent-soft` + `--accent-ink` |
| `option::checkmark` | couleur `--accent` |

- Aucun `<button>` / `<selectedcontent>` ajouté : le guide les qualifie
  d’optionnels et les parseurs stricts peuvent les rejeter ; on garde la
  structure `<select><option>` standard.
- Les `option` restent du texte lisible : les navigateurs sans base-select
  affichent une liste système normale.
- `prefers-reduced-motion` neutralise la rotation du chevron.
- Selects équipés : `NoteHeader.tsx` (projet, vault, statut), `Fiche.tsx`
  (vault, projet), `Spaces.tsx` (tri).

Tests : 3 nouveaux dans `web-standards.test.tsx` (52 tests dans le fichier),
`tsc` propre, `vite build` OK.

---

## 16. Lot M — courbes physiques avec `linear()` (14/12/2026)

Guide : **`physics-based-easing`**. Un `linear()` décrit une courbe à points
échantillonnés : ici un rappel élastique léger (dépassement à ~1.08, puis
retour au repos), plus vivant qu'un `ease-out` pour un appui ou un survol.

- Variable `--ease-spring` dans `:root`, **déclarée deux fois** : un
  `cubic-bezier(0.34, 1.56, 0.64, 1)` d'abord (repli), puis le `linear(...)`.
  Un navigateur qui ne connaît pas `linear()` ignore la seconde déclaration
  et garde la première. Durée toujours portée par la déclaration `transition`
  — `linear()` ne porte jamais de durée.
- Appliquée à `transform` seulement : `.fab` (appui, 260 ms) et `.jcard`
  (survol, 240 ms). Jamais à `opacity` : un rebond sur l'opacité paraît
  cassé.
- Mouvement réduit : `:root[data-motion="reduced"]` retire déjà la
  transition de `.fab` et `.jcard` ; en plus, une
  `@media (prefers-reduced-motion: reduce)` remplace `--ease-spring` par
  `linear(0, 1)` — la même durée, sans rebond.

Tests : 3 nouveaux dans `web-standards.test.tsx` (55 tests dans le fichier),
`tsc` propre, `vite build` OK.

---

## 17. Lot N — ancrage natif du panneau « Affichage et tri » (14/12/2026)

Guide : **`viewport-aware-dropdowns`** (`anchor-name`, `position-anchor`,
`position-area`, `position-try-fallbacks`). Support limité (Chrome/Edge 157,
Safari 27, pas Firefox) : tout est derrière `@supports (position-area: block-end)`.

- `.display-panel` porte désormais le repli en CSS (`top: calc(100% + 8px)`,
  `right: 0`) au lieu d'un `style` inline dans `DisplayMenu.tsx` — même rendu
  dans tous les navigateurs, et le repli reste lisible.
- Sous `@supports`, le bouton ouvert (`.display-trigger[aria-expanded="true"]`)
  devient l'ancre `--display-trigger` ; le panneau s'y accroche en
  `block-end span-inline-end` et se retourne aux bords (`flip-block`,
  `flip-inline`, `flip-block flip-inline`). Plus de calcul, plus de
  dépassement hors écran.
- Aucun `inset: auto` hors `@supports` : sans ancrage natif, le panneau garde
  exactement sa place actuelle (leçon du guide, repli préservé).
- Le tiroir mobile `.display-sheet` reste fixé en bas : hors périmètre.

Tests : 3 nouveaux dans `web-standards.test.tsx`, `tsc` propre, `vite build` OK.

