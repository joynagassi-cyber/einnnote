/*
 * Service worker de Einnote.
 *
 * Objectif unique : que l’application **s’ouvre** hors ligne. Les données
 * vivent déjà dans le navigateur (IndexedDB / localStorage), il ne manquait
 * que les fichiers de l’interface.
 *
 * Stratégie, volontairement simple à auditer :
 *  - navigation  → réseau d’abord, cache en secours (une note modifiée ne doit
 *    jamais être servie depuis une coquille périmée) ;
 *  - fichiers datés `/assets/…` → cache d’abord, ils sont immuables ;
 *  - le reste (icônes, manifeste) → cache d’abord, réseau en secours.
 *
 * Ce qu’il ne fait **pas**, exprès : aucune donnée applicative ne transite ici,
 * aucun `fetch` ne modifie une note, et une nouvelle version attend sagement
 * que les onglets ouverts se ferment (`skipWaiting` seulement à la demande).
 */

const CACHE = "einnote-v1";
const COQUILLE = ["/", "/manifest.webmanifest", "/icons/icon-192.png", "/icons/icon-512.png"];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      /* Une ressource manquante ne doit pas annuler l’installation entière. */
      .then((cache) => Promise.allSettled(COQUILLE.map((url) => cache.add(url))))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((noms) =>
        Promise.all(noms.filter((nom) => nom !== CACHE).map((nom) => caches.delete(nom))),
      )
      .then(() => self.clients.claim()),
  );
});

/* Réponses opaques exclues du cache : elles ne se vérifient pas et gonflent
   le stockage sans servir. */
const cacheable = (response) => response && response.ok && response.type !== "opaque";

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  /* Navigation : le réseau fait foi, le cache évite la page blanche. */
  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (cacheable(response)) {
            const copie = response.clone();
            caches.open(CACHE).then((cache) => cache.put("/", copie));
          }
          return response;
        })
        .catch(async () => {
          const cache = await caches.open(CACHE);
          return (await cache.match("/")) ?? (await cache.match(request)) ?? Response.error();
        }),
    );
    return;
  }

  /* Fichiers de build : nom haché, contenu immuable. */
  if (url.pathname.startsWith("/assets/")) {
    event.respondWith(
      caches.match(request).then(
        (cached) =>
          cached ??
          fetch(request).then((response) => {
            if (cacheable(response)) {
              const copie = response.clone();
              caches.open(CACHE).then((cache) => cache.put(request, copie));
            }
            return response;
          }),
      ),
    );
    return;
  }

  /* Icônes, manifeste, polices locales. */
  event.respondWith(
    caches.match(request).then(
      (cached) =>
        cached ??
        fetch(request).then((response) => {
          if (cacheable(response)) {
            const copie = response.clone();
            caches.open(CACHE).then((cache) => cache.put(request, copie));
          }
          return response;
        }),
    ),
  );
});
