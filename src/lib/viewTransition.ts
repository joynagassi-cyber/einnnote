/**
 * Changements d’état animés avec l’API View Transitions, en amélioration
 * progressive.
 *
 * Le navigateur prend une photo de l’écran, laisse la mise à jour se faire,
 * puis fond l’ancienne image vers la nouvelle. Rien à dessiner nous-mêmes :
 * c’est la couche supérieure qui anime, même par-dessus un `z-index` élevé.
 *
 * Trois garde-fous, tirés du guide « Same document transitions » :
 *
 * 1. **Repli sans animation.** Un navigateur sans l’API exécute simplement la
 *    mise à jour — le site reste utilisable, il va juste plus vite.
 * 2. **`prefers-reduced-motion`.** Une personne qui a demandé moins de
 *    mouvement n’en reçoit pas.
 * 3. **Une seule transition à la fois.** Deux `startViewTransition`
 *    simultanées lèvent une erreur ; on laisse la nouvelle mise à jour
 *    écraser la précédente sans animation plutôt que de casser la navigation.
 *
 * Le focus n’est **pas** géré ici : chaque écran sait où il doit atterrir
 * (`RouteAccessibility` s’en charge après la navigation).
 */

type ViewTransitionDocument = Document & {
  startViewTransition?: (callback: () => void) => { finished: Promise<void> };
};

let running = false;

/** Vrai si le navigateur sait animer et si l’utilisateur accepte le mouvement. */
export function canTransitionViews(): boolean {
  if (typeof document === "undefined") return false;
  const supported = typeof (document as ViewTransitionDocument).startViewTransition === "function";
  if (!supported) return false;
  /* `matchMedia` manque dans certains environnements de test : on suppose
     alors que le mouvement est accepté. */
  if (typeof window.matchMedia !== "function") return true;
  return !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/**
 * Exécute `update` dans une transition de vue quand c’est possible, et
 * directement sinon.
 */
export function withViewTransition(update: () => void): void {
  const doc = document as ViewTransitionDocument;
  if (!canTransitionViews() || running || !doc.startViewTransition) {
    update();
    return;
  }

  running = true;
  try {
    const transition = doc.startViewTransition(() => update());
    void transition.finished.finally(() => {
      running = false;
    });
  } catch {
    /* Une transition refusée par le navigateur ne doit pas empêcher la mise
       à jour : on la refait sans animation. */
    running = false;
    update();
  }
}
