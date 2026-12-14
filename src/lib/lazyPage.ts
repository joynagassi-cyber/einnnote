import { lazy, type ComponentType } from "react";

/**
 * Charge un écran à la demande.
 *
 * Sans découpage, ouvrir la bibliothèque téléchargeait aussi l’éditeur, la
 * carte mentale, les graphiques et les réglages — un seul fichier de plus de
 * 2,6 Mo. Chaque route devient son propre morceau : on ne paie que l’écran
 * qu’on ouvre.
 *
 * `name` ne sert qu’au remplaçant de test (voir `src/test/lazyPage.eager.tsx`) :
 * la suite rend `<App />` de façon synchrone, or un `lazy` suspend son premier
 * rendu. En production, ce paramètre est ignoré.
 */
export function lazyPage<P extends object>(
  _name: string,
  loader: () => Promise<{ default: ComponentType<P> }>,
): ComponentType<P> {
  return lazy(loader) as unknown as ComponentType<P>;
}
