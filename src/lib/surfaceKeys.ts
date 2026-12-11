import type { KeyboardEvent } from "react";
import { isTypingTarget } from "@/lib/useDesktopShortcuts";

/**
 * Les touches d’une surface ouverte restent à cette surface.
 *
 * La page écoute ses raccourcis sur `document` et sur `window` : `n` crée une
 * note, `/` ouvre la recherche de la bibliothèque, `g` puis une lettre change
 * d’écran, Échap replie le panneau des questions. Depuis un bouton d’une
 * palette ou d’une barre de recherche, ces touches faisaient autre chose que
 * ce que la personne était en train de faire. Et une surface qui se referme
 * sur Échap disparaît avant que la touche n’arrive à la page — qui la
 * prenait pour elle : une touche, deux effets.
 *
 * Deux règles, selon la surface :
 *
 * - **modale** (`aria-modal`) : aucune touche ne la quitte. Le reste de la
 *   page est hors d’atteinte, ses raccourcis aussi.
 * - **non modale** (barre de recherche) : Échap et les touches **nues** —
 *   sans Ctrl, ⌘ ni Alt — restent dans la surface, sauf dans un champ de
 *   saisie, où l’on écrit. Les raccourcis avec modificateur (Ctrl+K…) restent
 *   globaux, comme depuis n’importe quel bouton de la page.
 *
 * Dans les deux cas, Échap pendant une composition (saisie japonaise,
 * chinoise…) annule la composition : il ne referme pas la surface.
 */

/** Échap, ou une touche nue hors d’un champ de saisie. */
export function isPageShortcut(event: KeyboardEvent<HTMLElement>): boolean {
  if (event.key === "Escape") return true;
  if (event.metaKey || event.ctrlKey || event.altKey) return false;
  return !isTypingTarget(event.target);
}

/** Échap ferme (`close`), sauf en cours de composition. */
function escapeCloses(event: KeyboardEvent<HTMLElement>, close: () => void): void {
  if (event.key !== "Escape" || event.nativeEvent.isComposing) return;
  event.preventDefault();
  close();
}

/** Surface non modale : les raccourcis de la page restent dedans, Échap ferme. */
export function surfaceKeys(event: KeyboardEvent<HTMLElement>, close: () => void): void {
  if (!isPageShortcut(event)) return;
  event.stopPropagation();
  escapeCloses(event, close);
}

/** Dialogue modal : ses touches restent dedans, Échap ferme, Tab tourne. */
export function modalKeys(event: KeyboardEvent<HTMLElement>, close: () => void): void {
  event.stopPropagation();
  escapeCloses(event, close);
  if (event.key === "Tab") keepTabInside(event);
}

/** Ce que Tab et Maj+Tab atteignent, dans l'ordre du document. */
const FOCUSABLE = "a[href], button, input, textarea, select, [tabindex]";

/**
 * Les éléments que Tab atteint vraiment, dans l'ordre où il les parcourt. Un
 * bouton désactivé, ou retiré du parcours (`tabindex="-1"`, comme une grille
 * dont une seule cellule est atteignable), n'en fait pas partie — le compter
 * comme dernier arrêt laisserait Tab sortir du dialogue.
 */
function tabStops(root: HTMLElement): HTMLElement[] {
  return Array.from(root.querySelectorAll<HTMLElement>(FOCUSABLE)).filter(
    (element) => element.tabIndex >= 0 && !("disabled" in element && element.disabled),
  );
}

/**
 * Tab et Maj+Tab tournent dans le dialogue : au dernier élément, Tab revient
 * au premier ; au premier, Maj+Tab au dernier. Sans cela, le focus passe
 * derrière le voile, sur une page qu'on ne voit plus.
 */
function keepTabInside(event: KeyboardEvent<HTMLElement>): void {
  const items = tabStops(event.currentTarget);
  if (items.length === 0) return;
  const first = items[0];
  const last = items[items.length - 1];
  const current = document.activeElement;
  if (!event.currentTarget.contains(current)) {
    /* Le focus n'est pas encore entré, ou il en est sorti : on le ramène. */
    event.preventDefault();
    (event.shiftKey ? last : first).focus();
  } else if (event.shiftKey && current === first) {
    event.preventDefault();
    last.focus();
  } else if (!event.shiftKey && current === last) {
    event.preventDefault();
    first.focus();
  }
}
