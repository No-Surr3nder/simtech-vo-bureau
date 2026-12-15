/*
 * Service du Bureau SimTech-VO, sur l'appareil.
 * 1. Les notifications : il les affiche et, quand on en touche une, ouvre la bonne page du Bureau.
 * 2. Le hors-ligne des sessions : la liste et la fiche des sessions déjà ouvertes, et les supports que
 *    la personne a choisi de garder sur ce téléphone, s'ouvrent sans réseau. Rien d'autre n'est gardé.
 *    La page de connexion efface tout (déconnexion, changement de compte).
 */
const LIEN_INTERNE = /^\/[a-z0-9/_-]*$/;
const lienSur = (lien) => (typeof lien === 'string' && LIEN_INTERNE.test(lien) && !lien.startsWith('//') ? lien : '/');

const CACHE_PAGES = 'bureau-pages-v1';
const CACHE_STATIQUE = 'bureau-statique-v1';
const CACHE_SUPPORTS = 'bureau-supports-v1';
const CACHES = [CACHE_PAGES, CACHE_STATIQUE, CACHE_SUPPORTS];
const PAGES_HORS_LIGNE = /^\/sessions(\/[0-9a-f-]{36})?$/;
const MAX_STATIQUE = 300;

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (evenement) => evenement.waitUntil((async () => {
  // Les anciennes versions des caches s'effacent.
  for (const nom of await caches.keys()) if (nom.startsWith('bureau-') && !CACHES.includes(nom)) await caches.delete(nom);
  await self.clients.claim();
})()));

const pageHorsLigne = (titre, texte) => new Response(
  `<!doctype html><html lang="fr"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${titre}</title>`
  + '<body style="font:16px/1.5 -apple-system,sans-serif;padding:32px 20px;max-width:520px;margin:auto;color:#1d1d1f">'
  + `<h1 style="font-size:24px">${titre}</h1><p>${texte}</p><p><a href="/sessions">Mes sessions</a></p></body></html>`,
  { status: 503, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' } },
);

// Une page de session : le réseau d'abord (6 s au plus), la copie gardée sinon.
async function reseauDAbord(requete, cle) {
  const cache = await caches.open(CACHE_PAGES);
  try {
    const reponse = await Promise.race([
      fetch(requete),
      new Promise((_, refus) => setTimeout(() => refus(new Error('lent')), 6000)),
    ]);
    if (reponse.ok && reponse.type === 'basic' && !reponse.redirected) await cache.put(cle, reponse.clone());
    return reponse;
  } catch {
    return (await cache.match(cle)) || pageHorsLigne('Pas de réseau', 'Cette page n’a pas encore été ouverte sur ce téléphone. Elle sera disponible hors ligne après une première visite.');
  }
}

// Les fichiers de l'appli (scripts, styles, polices) : leur nom change à chaque version, on les garde.
async function cacheDAbord(requete) {
  const cache = await caches.open(CACHE_STATIQUE);
  const gardee = await cache.match(requete);
  if (gardee) return gardee;
  const reponse = await fetch(requete);
  if (reponse.ok && reponse.type === 'basic') {
    await cache.put(requete, reponse.clone());
    const cles = await cache.keys();
    for (const cle of cles.slice(0, Math.max(0, cles.length - MAX_STATIQUE))) await cache.delete(cle);
  }
  return reponse;
}

self.addEventListener('fetch', (evenement) => {
  const requete = evenement.request;
  if (requete.method !== 'GET') return;
  const url = new URL(requete.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith('/hors-ligne/supports/')) {
    evenement.respondWith((async () => (await (await caches.open(CACHE_SUPPORTS)).match(url.pathname))
      || pageHorsLigne('Pas encore sur ce téléphone', 'Ouvre la session avec du réseau, puis touche « Garder sur ce téléphone ».'))());
    return;
  }
  if (url.pathname.startsWith('/_next/static/')) {
    evenement.respondWith(cacheDAbord(requete));
    return;
  }
  if (requete.mode === 'navigate' && PAGES_HORS_LIGNE.test(url.pathname)) {
    evenement.respondWith(reseauDAbord(requete, url.pathname));
  }
});

self.addEventListener('push', (evenement) => {
  let donnees = {};
  try {
    donnees = evenement.data ? evenement.data.json() : {};
  } catch {
    donnees = { corps: evenement.data ? evenement.data.text() : '' };
  }
  const etiquette = typeof donnees.etiquette === 'string' ? donnees.etiquette : undefined;
  evenement.waitUntil(self.registration.showNotification(donnees.titre || 'Bureau SimTech-VO', {
    body: donnees.corps || '',
    // Même étiquette : la notification remplace la précédente (une seule par discussion), et sonne.
    tag: etiquette,
    renotify: Boolean(etiquette),
    icon: '/icone-192.png',
    badge: '/badge-96.png',
    lang: 'fr',
    data: { lien: lienSur(donnees.lien) },
  }));
});

self.addEventListener('notificationclick', (evenement) => {
  evenement.notification.close();
  const cible = new URL(lienSur(evenement.notification.data && evenement.notification.data.lien), self.location.origin).href;
  evenement.waitUntil((async () => {
    const fenetres = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    const ouverte = fenetres.find((f) => new URL(f.url).origin === self.location.origin);
    if (ouverte) {
      await ouverte.focus();
      if ('navigate' in ouverte) {
        try {
          await ouverte.navigate(cible);
          return;
        } catch {
          // Fenêtre pas encore suivie par ce service : on en ouvre une.
        }
      } else {
        return;
      }
    }
    await self.clients.openWindow(cible);
  })());
});
