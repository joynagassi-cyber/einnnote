/**
 * Enregistrement du service worker.
 *
 * Volontairement discret : aucun bandeau, aucune invite. L’application
 * fonctionne sans lui ; il ajoute l’ouverture hors ligne et l’installation.
 *
 * Deux précautions :
 *  - **jamais en développement** — un worker qui garde d’anciens modules rend
 *    le rechargement à chaud incompréhensible ;
 *  - **jamais dans un aperçu embarqué** (`?preview=1` / iframe), où un cache
 *    partagé entre plusieurs versions induit en erreur.
 */
export function registerServiceWorker(): void {
  if (typeof navigator === "undefined" || !("serviceWorker" in navigator)) return;
  if (!import.meta.env.PROD) return;

  /* Un aperçu vit dans une iframe : pas de worker. */
  if (window.self !== window.top) return;

  window.addEventListener("load", () => {
    navigator.serviceWorker.register("/sw.js").catch(() => {
      /* Échec silencieux : l’application reste utilisable en ligne. */
    });
  });
}
