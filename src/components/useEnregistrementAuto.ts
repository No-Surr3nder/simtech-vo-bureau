'use client';

import { useEffect, useRef } from 'react';

/**
 * Une saisie ne se perd jamais : enregistrée toute seule 1,5 s après la dernière frappe (`auto`), et
 * dans tous les cas en quittant l'écran (onglet, lien, retour) ou en fermant l'appli.
 */
export function useEnregistrementAuto(p: {
  modifie: boolean;
  /** Enregistrer après une pause (un brouillon) ; sinon seulement en quittant. */
  auto: boolean;
  enCours: boolean;
  /** Ce qui identifie la saisie : une nouvelle frappe relance l'attente. */
  empreinte: string;
  /** L'enregistrement de l'écran (avec son « Enregistrement… »). */
  enregistrer: () => void;
  /** L'enregistrement en quittant : sans écran, le serveur reçoit la saisie. */
  quitter: () => void;
}) {
  const enregistrer = useRef(p.enregistrer);
  const quitter = useRef<(() => void) | null>(null);
  useEffect(() => {
    enregistrer.current = p.enregistrer;
    quitter.current = p.modifie ? p.quitter : null;
  });

  useEffect(() => {
    if (!p.auto || !p.modifie || p.enCours) return;
    const minuterie = setTimeout(() => enregistrer.current(), 1500);
    return () => clearTimeout(minuterie);
  }, [p.auto, p.modifie, p.enCours, p.empreinte]);

  useEffect(() => {
    const partir = () => {
      const q = quitter.current;
      quitter.current = null;
      q?.();
    };
    const cache = () => { if (document.visibilityState === 'hidden') partir(); };
    window.addEventListener('pagehide', partir);
    document.addEventListener('visibilitychange', cache);
    return () => {
      window.removeEventListener('pagehide', partir);
      document.removeEventListener('visibilitychange', cache);
      partir();
    };
  }, []);
}
