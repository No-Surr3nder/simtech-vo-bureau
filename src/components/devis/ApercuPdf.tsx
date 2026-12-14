'use client';

import { useSyncExternalStore } from 'react';

/** Grand écran : on montre le PDF à côté. Sur téléphone, il s'ouvre à part (et ne se charge pas pour rien). */
const MEDIA = '(min-width: 1280px)';
const abonner = (rappel: () => void) => {
  const m = window.matchMedia(MEDIA);
  m.addEventListener('change', rappel);
  return () => m.removeEventListener('change', rappel);
};
export const useGrandEcran = () => useSyncExternalStore(abonner, () => window.matchMedia(MEDIA).matches, () => false);

/** L'aperçu du PDF, à droite sur grand écran. */
export function ApercuPdf({ pdf, version, note }: { pdf: string; version: string; note?: string }) {
  const grandEcran = useGrandEcran();
  return (
    <aside className="devis-apercu" aria-label="Aperçu du PDF">
      <div className="apercu-barre">
        <span>Aperçu du PDF{note ? ` · ${note}` : ''}</span>
        <a href={pdf} target="_blank" rel="noopener" className="font-semibold text-encre">Ouvrir ↗</a>
      </div>
      {grandEcran && <iframe key={version} src={`${pdf}#toolbar=0&navpanes=0&view=FitH`} title="Aperçu du devis en PDF" className="apercu-pdf" />}
    </aside>
  );
}
