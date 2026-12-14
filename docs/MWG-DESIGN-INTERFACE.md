# Modern Web Guidance — design d'interface d'Einnote

Relevé des 214 guides de la skill Modern Web Guidance, filtrés sur ce qui touche
le **design d'interface** (mise en page, composants, couleurs, mouvement,
accessibilité visuelle), croisés avec le code d'Einnote.

Légende : **✅ appliqué**, **🟡 partiel**, **❌ à faire**, **➖ non pertinent**.

---

## 1. Déjà en place (ne rien refaire)

| Guide MWG | État | Où c'est |
| --- | --- | --- |
| `respect-os-text-scale` | ✅ | `<meta name="text-scale">`, `--note-size` en `rem` |
| `improve-text-layout-and-legibility` | ✅ | `text-wrap: balance` / `pretty` |
| `visually-stable-font-fallbacks` | ✅ | `@font-face` `Literata Fallback`, `Inter Fallback` |
| `ime-safe-enter-submit` | ✅ | `src/lib/keyboard.ts` (`submitsOnEnter`) |
| `same-document-transitions` | ✅ | `withViewTransition`, `useViewNavigate` |
| `defer-rendering-heavy-content` | ✅ | `content-visibility: auto` sur les fiches |
| `skeleton` | ✅ | squelette de démarrage + `RouteFallback` + `EditorSkeleton` |
| `responsive-table` | ✅ | `DataTable` |
| `scrollability-affordance-hints` | ✅ | masque à défilement sur `.notion-views` |
| `browser-ui-theming` | ✅ | `accent-color`, `::selection`, barres de défilement |
| `color` (Forced Colors) | ✅ | `@media (forced-colors: active)` |
| `dark-mode` | ✅ | `color-scheme`, jetons, `layout.tsx` écoute les préférences |
| `prefers-contrast` / `prefers-reduced-transparency` | ✅ | lus dans `useAppStore.ts` |
| `install-web-app` | ✅ | manifeste + service worker |
| `target sizes` (WCAG 2.5.8 via `accessibility`) | ✅ | `@media (pointer: coarse) { min-block-size: 24px }` |
| `natural-interactions` (focus visible) | ✅ | `:focus-visible` partout |

## 2. Gisements restants, par ordre de valeur

### A. Mouvement : la règle globale est contraire au guide — **✅ corrigé (lot I)**

`src/index.css` applique :

```css
@media (prefers-reduced-motion: reduce) {
  *, *::before, *::after { animation-duration: 0.01ms !important; transition-duration: 0.01ms !important; }
}
```

Le guide `motion` dit textuellement : **« DO NOT globally apply
`animation-duration: 0.01ms;` as it can cause certain animations to become
_more_ jarring. »** et demande de couper les mouvements spatiaux au cas par
cas, en gardant les transitions de couleur.

Conséquence concrète : une personne qui demande moins de mouvement reçoit
actuellement **toutes** les transitions (même le changement de couleur d'un
bouton) mais en 0,01 ms — ce qui supprime le retour visuel utile sans pour
autant supprimer le mouvement. C'est l'inverse de ce qu'on veut.

Note : le projet a déjà la bonne pratique sur certains cas — `[data-motion="reduced"]`
(préférence in-app, `useAppStore.ts:263`) coupe déjà le pulse des squelettes et
`.editor-skeleton > i` ; `@keyframes overlay-fade-in` / `overlay-window-in` /
`overlay-sheet-in` sont annulés sous `prefers-reduced-motion: reduce`. Ce sont
les deux voies à généraliser.

**À faire** : supprimer la règle globale `*`, puis :
- `@media (prefers-reduced-motion: no-preference)` autour des animations
  **décoratives** (pulse des squelettes, rotation d'un chargement) ;
- `animation: none` ciblé pour les mouvements spatiaux (transitions de vue,
  glissement du tiroir, rebond de carte) — les `[data-motion="reduced"]` déjà
  en place servent de modèle ;
- conserver les transitions de couleur/fond.

### B. `@starting-style` + `transition-behavior: allow-discrete` — **✅ fait (lot J)**

Aucune occurrence. Les menus, tiroirs et la palette de commandes apparaissent
d'un coup (pas d'animation d'entrée native). Le guide `motion` et
`animate-element-entry-exit` recommandent cette paire sur `popover`/`dialog`.
C'est le meilleur rapport effet/effort pour « lécher » les transitions
d'ouverture des `Overlay` et de `Palette`.

### C. `field-sizing: content` — **✅ fait (lot K)**

Aucune occurrence. Les `textarea` de l'éditeur, des fiches et du tableau
blanc ont une taille fixe ; le champ de titre (`NoteHeader.tsx:257`,
`Editor.tsx:686`, `w-full` sur une seule ligne) tronque ou fait défiler les
titres longs. `field-sizing: content` (guide
`form-fields-automatically-fit-contents`) les laisse grandir avec le contenu
et supprime les barres de défilement internes.

### D. `anchor-positioning` / `position-area` — **✅ fait (lot N)**

Aucune occurrence. Les popovers de `DisplayMenu`, `TopBar` et `Palette` sont
positionnés au calcul (classes/TopBar). Le guide `css-layout` et
`declarative-dialog-popover-control` proposent `anchor-name` +
`position-anchor` pour coller un panneau à son déclencheur sans JS.
Amélioration réelle mais coût moyen (il faut garder le fallback).

### E. `appearance: base-select` — **✅ fait (lot L)**

Aucune occurrence ; les `<select>` natifs (9 fichiers) gardent l'apparence du
système. `branded-select-styling` propose `appearance: base-select` pour
styler le bouton et le listbox natifs. Chromium seulement : à traiter comme une
amélioration progressive.

### F. Mouvement « physics-based easing » — **✅ fait (lot M)**

Aucune occurrence de courbe `linear()`. Le guide `physics-based-easing` donne
des courbes `linear()` pour un ressenti plus naturel sur les bascules (menus,
cartes). Purement esthétique.

### G. `@property` pour animer les variables — **✅**

9 déclarations `@property … <color>` dans `src/index.css` (lignes 20–52) pour
animer `--primary`, `--accent`, `--on-accent`, `--tint`… en 0,8 s quand le
thème change. Le guide `tabs` le demande pour `--fade-start`/`--fade-end` ;
le mécanisme est donc déjà là, il reste à l'utiliser pour les fondus
d'onglets si on en ajoute.

### H. Guides d'interface déjà couverts par Radix/shadcn — **➖**

`dialog`, `menu`, `tooltip`, `popover`, `tabs`, `accordion`, `carousel`,
`hovercard`, `context-menu` : les composants Radix présents gèrent déjà le
focus, l'ARIA et le clavier. Les guides MWG portent surtout sur les versions
**natives** (`<dialog>`, `popover`), qui restent une migration à part.

---

## 3. Guides non pertinents pour Einnote

- **Agents IA / WebMCP** : `language-model`, `summarizer`, `translator`,
  `webmcp`, `agentic-forms`, `agentic-javascript-tools` — hors périmètre.
- **Formulaires marchands / authentification** : `autofill-address-form`,
  `autofill-payment-form`, `autofill-sign-in-form`, `autofill-sign-up-form`,
  `sms-otp-form` — Einnote n'a ni paiement ni mot de passe.
- **Web Components** : `custom-elements`, `shadow-dom`,
  `form-associated-custom-elements`, `accessible-web-components` — l'app est
  React, pas de Web Components.
- **3D / WebGL** : `apply-webgl-shaders`, `interactive-content-in-3d-scenes`,
  `large-scene-rendering` — la carte mentale est en DOM/SVG.
- **Calendriers non grégoriens**, `support-global-calendar-systems` — l'app
  est française, grégorienne.
- **Publicité / analytics** : `batch-analytics-events`, `full-session-analytics`,
  `flicker-free-client-side-ab-testing` — aucun analytics.

## 4. Ordre suggéré

| # | Lot | Guide(s) | Effort | Effet visible |
| --- | --- | --- | --- | --- |
| 1 | Corriger la règle `reduced-motion` globale | `motion` | S | Accessibilité réelle |
| 2 | `@starting-style` sur overlays/palette | `motion`, `animate-element-entry-exit` | S | Entrée des panneaux fluide |
| 3 | `field-sizing: content` sur titre + zones de texte | `form-fields-automatically-fit-contents` | S | Titres longs sans barre interne |
| 4 | `anchor-name` + `position-area` sur les popovers | `css-layout`, `declarative-dialog-popover-control` | M | Panneaux collés au déclencheur |
| 5 | `appearance: base-select` sur les `<select>` | `branded-select-styling` | M | Listes accordées à la marque |
| 6 | `linear()` pour les bascules (guide `physics-based-easing`, disponible dans la liste MWG) | `motion` | S | Ressenti plus naturel |
