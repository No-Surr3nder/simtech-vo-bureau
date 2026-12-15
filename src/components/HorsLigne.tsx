'use client';

import { useEffect, useSyncExternalStore } from 'react';
import { toutOublier } from '@/lib/supports/hors-ligne';

/** Enregistre le service de l'appli (notifications, sessions hors ligne). Sans effet s'il l'est déjà. */
export function EnregistrerService() {
  useEffect(() => {
    if (!('serviceWorker' in navigator)) return;
    navigator.serviceWorker.register('/sw.js', { scope: '/', updateViaCache: 'none' }).catch(() => {
      // Navigation privée ou navigateur trop ancien : l'appli marche sans.
    });
  }, []);
  return null;
}

/** Sur la page de connexion : efface ce que la session précédente avait gardé sur l'appareil. */
export function OublierHorsLigne() {
  useEffect(() => {
    void toutOublier().catch(() => {});
  }, []);
  return null;
}

const abonnerReseau = (ecouteur: () => void) => {
  window.addEventListener('online', ecouteur);
  window.addEventListener('offline', ecouteur);
  return () => {
    window.removeEventListener('online', ecouteur);
    window.removeEventListener('offline', ecouteur);
  };
};

/** « Pas de réseau » : la page affichée est la copie gardée sur ce téléphone. */
export function BandeauHorsLigne() {
  const enLigne = useSyncExternalStore(abonnerReseau, () => navigator.onLine, () => true);
  if (enLigne) return null;
  return <p className="bandeau-hors-ligne" role="status">Pas de réseau : tu vois la version gardée sur ce téléphone.</p>;
}
