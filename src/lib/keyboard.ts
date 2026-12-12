/**
 * Garde IME pour les raccourcis `Entrée`.
 *
 * Un utilisateur qui écrit en japonais, chinois ou coréen confirme une
 * composition avec `Entrée`. Sans garde, un champ qui déclenche une action sur
 * `Entrée` envoie ou valide le texte **au milieu** de la conversion : la
 * phrase part cassée, parfois deux fois.
 *
 * Safari a longtemps livré `compositionend` avant le `keydown` de confirmation
 * (WebKit 165004) : `isComposing` y vaut alors `false` sur cette frappe. Le
 * pendant est `keyCode === 229` (VK_PROCESSKEY), que le navigateur rapporte
 * pendant toute composition — d’où les deux vérifications.
 *
 * Les deux formes sont acceptées : un `KeyboardEvent` natif (propriétés
 * directes) et l’événement synthétique de React (`isComposing` et `keyCode`
 * vivent alors sur `nativeEvent`).
 *
 * Voir « IME-safe enter-to-submit » (Modern Web Guidance).
 */

/** Ce dont la garde a besoin, quel que soit l’événement d’origine. */
export type KeyEventLike = {
  key: string;
  shiftKey?: boolean;
  isComposing?: boolean;
  keyCode?: number;
  nativeEvent?: { isComposing?: boolean; keyCode?: number };
};

export function isImeComposing(event: KeyEventLike): boolean {
  const composing = event.isComposing ?? event.nativeEvent?.isComposing ?? false;
  const processKey = event.keyCode ?? event.nativeEvent?.keyCode;
  return composing || processKey === 229;
}

/**
 * Vrai si cette frappe `Entrée` doit déclencher l’action du champ :
 * la touche est `Entrée`, aucune composition n’est en cours, et — si on la
 * précise — la touche `Maj` est dans l’état attendu.
 *
 * ```tsx
 * onKeyDown={(event) => {
 *   if (submitsOnEnter(event)) {
 *     event.preventDefault();
 *     submit();
 *   }
 * }}
 * ```
 */
export function submitsOnEnter(
  event: KeyEventLike,
  options: { shift?: boolean } = {},
): boolean {
  if (event.key !== "Enter") return false;
  if (isImeComposing(event)) return false;
  if (options.shift !== undefined && Boolean(event.shiftKey) !== options.shift) return false;
  return true;
}
