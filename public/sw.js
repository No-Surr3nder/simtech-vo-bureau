/*
 * Service de notifications du Bureau SimTech-VO.
 * Il ne garde rien en cache : il affiche les notifications envoyées par le Bureau et, quand on
 * en touche une, ouvre la bonne page. Les liens restent dans le Bureau.
 */
const LIEN_INTERNE = /^\/[a-z0-9/_-]*$/;
const lienSur = (lien) => (typeof lien === 'string' && LIEN_INTERNE.test(lien) && !lien.startsWith('//') ? lien : '/');

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (evenement) => evenement.waitUntil(self.clients.claim()));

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
