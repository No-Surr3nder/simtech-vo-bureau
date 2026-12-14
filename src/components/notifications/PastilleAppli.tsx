'use client';

import { useEffect } from 'react';

/** Le nombre de nouveautés sur l'icône du Bureau (écran d'accueil du téléphone, Dock du Mac). */
export function PastilleAppli({ nombre }: { nombre: number }) {
  useEffect(() => {
    const n = navigator as Navigator & { setAppBadge?: (n?: number) => Promise<void>; clearAppBadge?: () => Promise<void> };
    if (!n.setAppBadge) return;
    (nombre > 0 ? n.setAppBadge(nombre) : n.clearAppBadge?.())?.catch(() => {});
  }, [nombre]);
  return null;
}
