'use client';

import { useState } from 'react';
import { APPARENCES, type Apparence } from '@/lib/apparence/apparence';
import { appliquerApparence } from '@/lib/apparence/appliquer';

const LIBELLES: Record<Apparence, string> = { auto: 'Automatique', clair: 'Clair', sombre: 'Sombre' };

/** Réglages › Apparence : appliqué tout de suite, retenu sur cet appareil. */
export function ChoixApparence({ initiale }: { initiale: Apparence }) {
  const [choix, setChoix] = useState<Apparence>(initiale);

  const choisir = (a: Apparence) => {
    setChoix(a);
    appliquerApparence(a);
  };

  return (
    <div>
      <div className="segment" role="group" aria-label="Apparence">
        {APPARENCES.map((a) => (
          <button key={a} type="button" aria-pressed={choix === a} onClick={() => choisir(a)}>{LIBELLES[a]}</button>
        ))}
      </div>
      <p className="aide mt-2">
        {choix === 'auto' ? 'Clair le jour, sombre le soir : comme ton appareil.' : `Toujours ${LIBELLES[choix].toLowerCase()}, quel que soit le réglage de ton appareil.`} Retenu sur cet appareil.
      </p>
    </div>
  );
}
