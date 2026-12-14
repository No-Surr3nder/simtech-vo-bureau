'use client';

import { useState } from 'react';
import { usePathname } from 'next/navigation';
import { compteurs, dossiersDeLaVue, type VueDossiers } from '@/lib/dossiers/format';
import type { Dossier } from '@/lib/dossiers/types';
import { LigneDossier } from './LigneDossier';

const VUES: { cle: VueDossiers; libelle: string }[] = [
  { cle: 'tous', libelle: 'Tous' },
  { cle: 'miens', libelle: 'Les miens' },
  { cle: 'a_prendre', libelle: 'À prendre' },
  { cle: 'finis', libelle: 'Finis' },
];

const VIDES: Record<VueDossiers, string> = {
  tous: 'Aucun dossier en cours. Une demande arrive ? Ouvre un dossier : il suivra l’affaire jusqu’au paiement.',
  miens: 'Aucun dossier pour toi en ce moment.',
  a_prendre: 'Rien à prendre : chaque dossier a son responsable.',
  finis: 'Aucun dossier clos ces trois derniers mois.',
};

export function ListeDossiers({ dossiers, moi, aujourdhui }: { dossiers: Dossier[]; moi: string; aujourdhui: string }) {
  const [vue, setVue] = useState<VueDossiers>('tous');
  const chemin = usePathname();
  const nombres = compteurs(dossiers, moi);
  const liste = dossiersDeLaVue(dossiers, moi, vue);
  return (
    <>
      <div className="segment segment-defilant mt-3" role="group" aria-label="Quels dossiers">
        {VUES.map((v) => (
          <button key={v.cle} type="button" aria-pressed={vue === v.cle} onClick={() => setVue(v.cle)}>
            {v.libelle}{v.cle !== 'finis' && nombres[v.cle] > 0 && <span className="compte">{nombres[v.cle]}</span>}
          </button>
        ))}
      </div>
      {liste.length > 0
        ? <ul className="liste mt-4">{liste.map((d) => <LigneDossier key={d.id} dossier={d} moi={moi} aujourdhui={aujourdhui} selectionnee={chemin === `/dossiers/${d.id}`} />)}</ul>
        : <p className="carte mt-4 p-4 text-doux">{VIDES[vue]}</p>}
    </>
  );
}
