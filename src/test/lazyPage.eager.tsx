import { createElement, type ComponentType } from "react";

/**
 * Remplaçant de `@/lib/lazyPage` pour la suite de tests.
 *
 * En production un écran se charge à la demande : `React.lazy` suspend son
 * premier rendu et la page arrive un tick plus tard. C’est ce qu’on veut dans
 * l’application — mais les tests écrivent `render(<App />)` puis lisent le DOM
 * immédiatement (titre de l’onglet, focus, contenu). Le découpage ne doit pas
 * changer ce qu’ils vérifient : on charge donc les modules **de façon
 * synchrone**, via `import.meta.glob` en mode `eager`, résolu au moment où le
 * fichier de test est transformé.
 *
 * Alias posé dans `vitest.config.ts` ; le code de production est inchangé.
 */

type Module = Record<string, unknown>;

/* Les pages, et les gros composants que l’on découpe aussi (le cœur de
   l’éditeur). La clé est le nom de fichier sans extension. */
/* On cite `NoteEditor.tsx` nommément : un glob `editor/*.tsx` attraperait
   `NoteEditorLazy.tsx`, qui appelle `lazyNamed` au chargement du module —
   c’est-à-dire avant que la table ci-dessous n’existe (cycle d’import). */
const modules = import.meta.glob<Module>(
  [
    "../pages/*.tsx",
    "../components/editor/NoteEditor.tsx",
    "../components/note/*.tsx",
  ],
  { eager: true },
);

/* La table est construite **à la demande**, pas au chargement du module :
   `Editor.tsx` importe `NoteEditorLazy.tsx`, qui appelle `lazyNamed` dès son
   évaluation. Si la table se construisait d’abord, ce serait un cycle
   d’import et `byName` serait encore dans sa zone morte. */
function lookup(name: string): Module | undefined {
  for (const [chemin, module] of Object.entries(modules)) {
    if (chemin.split("/").pop()!.replace(/\.tsx$/, "") === name) return module;
  }
  return undefined;
}

/**
 * `exportName` permet de cibler un export **nommé** — `NoteEditor` n’exporte
 * pas de `default`. Sans nom, on prend le `default` comme le fait `React.lazy`.
 */
export function lazyPage<P extends object>(
  name: string,
  // Le chargeur réel n’est pas utilisé ici : le module est déjà là.
  _loader: () => Promise<unknown>,
  exportName?: string,
): ComponentType<P> {
  /* La résolution est **différée au premier rendu** : `Editor.tsx` importe
     `NoteEditorLazy.tsx`, qui appelle `lazyNamed` dès son évaluation. Si on
     lisait `modules` ici, ce serait un cycle d’import — le glob n’aurait pas
     fini de s’évaluer. Au rendu, tout est là. */
  let resolved: ComponentType<P> | null = null;

  function Eager(props: P) {
    if (!resolved) {
      const module = lookup(name);
      const loaded = module
        ? ((exportName ? module[exportName] : module.default) as
            | ComponentType<P>
            | undefined)
        : undefined;

      if (!loaded) {
        /* Un écran inconnu doit se voir tout de suite : sans ce garde-fou, un
           renommage de page ferait passer les tests avec un écran vide. */
        throw new Error(
          `lazyPage (test) : module introuvable « ${name}${exportName ? `#${exportName}` : ""} »`,
        );
      }
      resolved = loaded;
    }
    return createElement(resolved, props as never);
  }

  Eager.displayName = `Eager(${name})`;
  return Eager as unknown as ComponentType<P>;
}

/**
 * Variante pour un composant exporté nommé. En test, le module est déjà là :
 * on le résout tout de suite, comme `lazyPage`.
 */
export function lazyNamed<P extends object>(
  name: string,
  _loader: () => Promise<Record<string, unknown>>,
  exportName: string,
): ComponentType<P> {
  return lazyPage<P>(name, _loader, exportName);
}
