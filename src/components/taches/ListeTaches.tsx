'use client';

import { useState } from 'react';
import { usePathname } from 'next/navigation';
import { groupesListe, type VueListe } from '@/lib/taches/tri';
import type { Tache } from '@/lib/taches/types';
import { LigneTache } from './LigneTache';

const VUES: { cle: VueListe; libelle: string }[] = [
  { cle: 'toutes', libelle: 'Toutes' },
  { cle: 'miennes', libelle: 'Les miennes' },
  { cle: 'a_prendre', libelle: 'À prendre' },
];

export function ListeTaches({ taches, moi, aujourdhui, bureau }: { taches: Tache[]; moi: string; aujourdhui: string; bureau: boolean }) {
  const [vue, setVue] = useState<VueListe>('toutes');
  const [voirFinies, setVoirFinies] = useState(false);
  const chemin = usePathname();
  const g = groupesListe(taches, moi, vue);
  const ligne = (t: Tache) => (
    <LigneTache key={t.id} tache={t} moi={moi} aujourdhui={aujourdhui} bureau={bureau} selectionnee={chemin === `/taches/${t.id}`} />
  );
  const groupe = (titre: string, liste: Tache[]) =>
    liste.length > 0 && (
      <section>
        <h2 className="titre-groupe">{titre}<small>{liste.length}</small></h2>
        <ul className="liste">{liste.map(ligne)}</ul>
      </section>
    );
  const rien = !g.pourToi.length && !g.aPrendre.length && !g.autres.length && !g.finies.length;

  return (
    <>
      {bureau && (
        <div className="segment mt-3" role="group" aria-label="Quelles tâches">
          {VUES.map((v) => (
            <button key={v.cle} type="button" aria-pressed={vue === v.cle} onClick={() => setVue(v.cle)}>{v.libelle}</button>
          ))}
        </div>
      )}
      {groupe('Pour toi', g.pourToi)}
      {groupe('À prendre', g.aPrendre)}
      {groupe('Chez les autres', g.autres)}
      {g.finies.length > 0 && (
        <section>
          <h2 className="titre-groupe">
            Fini cette semaine
            <button type="button" className="lien-discret" aria-expanded={voirFinies} onClick={() => setVoirFinies(!voirFinies)}>
              {g.finies.length} · {voirFinies ? 'masquer' : 'afficher'}
            </button>
          </h2>
          {voirFinies && <ul className="liste">{g.finies.map(ligne)}</ul>}
        </section>
      )}
      {rien && (
        <p className="carte mt-5 p-4 text-doux">
          {vue === 'a_prendre' ? 'Rien à prendre : tout a un responsable.' : 'Aucune tâche pour l’instant.'}
        </p>
      )}
    </>
  );
}
