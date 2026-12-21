/**
 * Le mouvement est-il coupé ?
 *
 * Deux sources, et une seule décision : le réglage de l’application
 * (`data-motion="reduced"` sur `<html>`) ou la préférence système. Les
 * animations CSS sont traitées par la feuille de style, au cas par cas
 * (guide Modern Web Guidance « motion ») ; celles pilotées en JavaScript
 * (défilements lisses, glisser-déposer, GSAP, Framer Motion) doivent poser
 * la question elles-mêmes — un réglage qui ne s’applique pas est un mensonge.
 *
 * Module sans dépendance React : les pages qui ne veulent qu’un défilement
 * sec n’embarquent pas Framer Motion pour autant.
 */
export function prefersReducedMotion(): boolean {
  if (typeof document === "undefined") return false;
  if (document.documentElement.dataset.motion === "reduced") return true;
  if (typeof window === "undefined" || !window.matchMedia) return false;
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/** Comportement de défilement à passer à `scrollIntoView` / `scrollTo`. */
export function smoothScrollBlock(): ScrollBehavior {
  return prefersReducedMotion() ? "auto" : "smooth";
}
