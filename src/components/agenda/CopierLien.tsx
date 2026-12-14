'use client';

import { useState } from 'react';

/** Copie le lien du calendrier (pour Google Agenda ou Outlook). */
export function CopierLien({ lien }: { lien: string }) {
  const [copie, setCopie] = useState(false);
  return (
    <button type="button" className="bouton bouton-secondaire" onClick={async () => {
      try {
        await navigator.clipboard.writeText(lien);
        setCopie(true);
        setTimeout(() => setCopie(false), 3000);
      } catch {
        window.prompt('Copie ce lien :', lien);
      }
    }}>
      {copie ? 'Lien copié ✓' : 'Copier le lien'}
    </button>
  );
}
