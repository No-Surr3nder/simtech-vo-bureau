import { COOKIE_APPARENCE, COULEUR_BARRE, type Apparence } from './apparence';

/** Dans le navigateur : retient le choix sur cet appareil et l'applique tout de suite. */
export function appliquerApparence(a: Apparence): void {
  const racine = document.documentElement;
  const securise = location.protocol === 'https:' ? '; secure' : '';
  if (a === 'auto') {
    document.cookie = `${COOKIE_APPARENCE}=; path=/; max-age=0; samesite=lax${securise}`;
    racine.removeAttribute('data-theme');
  } else {
    document.cookie = `${COOKIE_APPARENCE}=${a}; path=/; max-age=63072000; samesite=lax${securise}`;
    racine.setAttribute('data-theme', a);
  }
  // La barre du téléphone suit : la couleur choisie, ou celle de l'appareil.
  const sombre = a === 'sombre' || (a === 'auto' && matchMedia('(prefers-color-scheme: dark)').matches);
  document.querySelectorAll('meta[name="theme-color"]').forEach((m) => {
    m.setAttribute('content', sombre ? COULEUR_BARRE.sombre : COULEUR_BARRE.clair);
    m.removeAttribute('media');
  });
}
