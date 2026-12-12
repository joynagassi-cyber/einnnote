import { useEffect } from "react";

/**
 * Empêche le document de défiler derrière une couche modale.
 *
 * Le geste qui pose problème n’est pas la molette : c’est le **défilement
 * en chaîne** — un doigt qui continue sur le voile fait défiler la page en
 * dessous sur mobile, et la position du document saute à la fermeture. On
 * gèle donc le document, et on compense la disparition de la barre de
 * défilement pour que rien ne se décale horizontalement.
 *
 * **Compteur, pas booléen.** Deux couches ouvertes en même temps (la palette
 * de commandes par-dessus une fiche) doivent relâcher le verrou seulement
 * quand la dernière se ferme — sinon fermer la palette rend la page
 * défilante sous la fiche encore ouverte.
 *
 * Les feuilles Radix gèrent déjà ce verrou de leur côté ; ce hook est pour
 * les couches maison (`Overlay`, palette, sélecteur d’icône).
 *
 * Voir « Prevent page scroll under modal dialog » (Modern Web Guidance).
 */

let locks = 0;
let previousOverflow = "";
let previousPadding = "";

function acquire() {
  locks += 1;
  if (locks > 1) return;

  const { body, documentElement } = document;
  const scrollbar = window.innerWidth - documentElement.clientWidth;
  previousOverflow = body.style.overflow;
  previousPadding = body.style.paddingRight;
  body.style.overflow = "hidden";
  if (scrollbar > 0) body.style.paddingRight = `${scrollbar}px`;
}

function release() {
  locks = Math.max(0, locks - 1);
  if (locks > 0) return;

  const { body } = document;
  body.style.overflow = previousOverflow;
  body.style.paddingRight = previousPadding;
}

/** Verrouille le défilement du document tant que `active` est vrai. */
export function useScrollLock(active: boolean) {
  useEffect(() => {
    if (!active) return;
    acquire();
    return release;
  }, [active]);
}
