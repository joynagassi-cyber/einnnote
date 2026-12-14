import { createElement, type ComponentType } from "react";

/**
 * Remplaçant de `@/lib/lazyPage` pour la suite de tests.
 *
 * En production un écran se charge à la demande : `React.lazy` suspend son
 * premier rendu et la page arrive un tick plus tard. C’est ce qu’on veut dans
 * l’application — mais les tests écrivent `render(<App />)` puis lisent le DOM
 * immédiatement (titre de l’onglet, focus, contenu). Le découpage ne doit pas
 * changer ce qu’ils vérifient : on charge donc les pages **de façon
 * synchrone**, via `import.meta.glob` en mode `eager`, qui est résolu au
 * moment où le fichier de test est transformé.
 *
 * Alias posé dans `vitest.config.ts` ; le code de production est inchangé.
 */
const pages = import.meta.glob<{ default: ComponentType<never> }>("../pages/*.tsx", {
  eager: true,
});

export function lazyPage<P extends object>(
  name: string,
  // Le chargeur réel n’est pas utilisé ici : le module est déjà là.
  _loader: () => Promise<{ default: ComponentType<P> }>,
): ComponentType<P> {
  const entry = pages[`../pages/${name}.tsx`];

  if (!entry?.default) {
    /* Un écran inconnu doit se voir tout de suite : sans ce garde-fou, un
       renommage de page ferait passer les tests avec un écran vide. */
    const Missing = () => {
      throw new Error(`lazyPage (test) : page introuvable « ${name} »`);
    };
    return Missing;
  }

  const Loaded = entry.default as unknown as ComponentType<P>;
  const Eager = (props: P) => createElement(Loaded, props as never);
  Eager.displayName = `Eager(${name})`;
  return Eager as unknown as ComponentType<P>;
}
