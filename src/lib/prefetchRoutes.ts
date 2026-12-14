/**
 * Précharge le morceau d'un écran avant qu'on l'ouvre.
 *
 * Chaque route est découpée (voir `src/lib/lazyPage.ts`). Sans préchargement,
 * cliquer sur « Révision » déclenche le téléchargement du morceau *au moment*
 * du clic : la navigation attend le réseau. En préchargeant dès qu'un pointeur
 * s'arrête sur un lien ou qu'un élément reçoit le focus clavier, le morceau
 * est déjà là et la navigation est instantanée.
 *
 * Choix de mise en œuvre :
 *  - **Au survol et au focus**, jamais au chargement de la page : on ne paie
 *    que ce que l'utilisateur montre qu'il veut.
 *  - **Une seule fois par route** : un `Set` évite de relancer un `import()`
 *    déjà résolu (le navigateur le déduplique, mais pas nos appels).
 *  - **Silencieux** : un échec de préchargement n'est pas une erreur visible ;
 *    le clic fera le travail normalement.
 *  - **Aucune dépendance au routeur** : la carte route → chargeur est
 *    construite par `App.tsx`, qui possède déjà les `import()`. Pas de copie
 *    à maintenir.
 */

type Loader = () => Promise<unknown>;

const loaders = new Map<string, Loader>();
const started = new Set<string>();

/**
 * Déclare les chargeurs connus. Appelé une fois par `App.tsx`.
 * Les clés sont des chemins de route (préfixe), les valeurs des `import()`.
 */
export function registerRouteLoaders(entries: Record<string, Loader>): void {
  for (const [route, loader] of Object.entries(entries)) {
    loaders.set(route, loader);
  }
}

/**
 * Vrai si `route` décrit `path`.
 *
 * Les clés peuvent contenir des segments dynamiques (`/spaces/:id/graph`) :
 * `:param` accepte exactement un segment. Sinon la route doit préfixer le
 * chemin sur une frontière de segment — `/review` correspond à `/review` et
 * `/review/session`, pas à `/reviewer`.
 */
function routeMatches(route: string, path: string): boolean {
  const expected = route.split("/").filter(Boolean);
  const actual = path.split("/").filter(Boolean);

  if (route === "/") return actual.length === 0;
  /* Une route sans paramètre peut aussi être un simple préfixe (chemin plus
     long que la route) : on compare alors les `expected.length` premiers
     segments. Une route paramétrée exige la longueur exacte. */
  const hasParam = expected.some((segment) => segment.startsWith(":"));
  if (hasParam && actual.length !== expected.length) return false;
  if (!hasParam && actual.length < expected.length) return false;

  return expected.every((segment, index) =>
    segment.startsWith(":") ? (actual[index] ?? "").length > 0 : segment === actual[index],
  );
}

/** La route correspondant à un chemin : la plus spécifique (la plus longue). */
function matchRoute(path: string): string | null {
  let best: string | null = null;
  for (const route of loaders.keys()) {
    if (routeMatches(route, path) && (best === null || route.length > best.length)) {
      best = route;
    }
  }
  return best;
}

/**
 * Précharge le morceau de l'écran qui correspond à `path`.
 * Ne fait rien si la route est inconnue, déjà chargée ou déjà demandée.
 */
export function prefetchRoute(path: string): void {
  /* On ne garde que le chemin : les paramètres et l'ancre ne changent pas l'écran. */
  const clean = path.split(/[?#]/)[0];
  const route = matchRoute(clean);
  if (!route || started.has(route)) return;
  const loader = loaders.get(route);
  if (!loader) return;

  started.add(route);
  void loader().catch(() => {
    /* Un échec ne doit rien casser : on oublie seulement la tentative pour
       qu'un second survol puisse réessayer. */
    started.delete(route);
  });
}

/** Hors production, remet la carte à zéro (utile aux tests). */
export function resetRouteLoaders(): void {
  loaders.clear();
  started.clear();
}
