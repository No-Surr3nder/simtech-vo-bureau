import type { Metadata } from 'next';
import { TitreSection } from '@/components/Elements';
import { Icone } from '@/components/Icone';
import { CompteVide, EnteteCompta } from '@/components/compta/EnteteCompta';
import { LignePoste, LigneTotal } from '@/components/compta/Montants';
import { contexteCompta } from '@/lib/compta/contexte';
import { balance, bilan, compteDeResultat } from '@/lib/compta/etats';
import { lireAnterieur } from '@/lib/compta/lecture';

export const metadata: Metadata = { title: 'Bilan · Compta' };

/** Le bilan simplifié : ce que l'asso a (actif) et d'où ça vient (passif), au dernier jour connu de l'exercice. */
export default async function Bilan({ searchParams }: PageProps<'/compta/bilan'>) {
  const { annee } = await searchParams;
  const { exercices, exercice, plan, lignes } = await contexteCompta(annee);
  if (!exercice) return <div className="contenu contenu-etroit"><EnteteCompta vue="bilan" exercice={null} exercices={[]} /><CompteVide /></div>;
  const soldes = balance(lignes, plan);
  const anterieur = await lireAnterieur(exercice, exercices, lignes, plan);
  const b = bilan(soldes, compteDeResultat(soldes).resultat, anterieur);
  return (
    <div className="contenu contenu-etroit">
      <EnteteCompta vue="bilan" exercice={exercice} exercices={exercices} />
      <div className="deux-colonnes-bilan">
        <section>
          <TitreSection>Actif · ce que l’asso a</TitreSection>
          <ul className="liste">
            {b.actif.map((p) => <LignePoste key={p.compte} poste={p} annee={exercice.annee} />)}
            {b.actif.length === 0 && <li className="rang-compta text-doux">Rien à l’actif.</li>}
            <LigneTotal libelle="Total de l’actif" montant={b.totalActif} />
          </ul>
        </section>
        <section>
          <TitreSection>Passif · d’où ça vient</TitreSection>
          <ul className="liste">
            {b.passif.map((p) => <LignePoste key={`${p.compte}-${p.libelle}`} poste={p} annee={exercice.annee} />)}
            <LigneTotal libelle="Total du passif" montant={b.totalPassif} />
          </ul>
        </section>
      </div>
      <p className="mt-4 text-sm text-doux">
        Bilan simplifié établi par l’appli, à faire valider par le comptable.
        {anterieur ? ' Il reprend les exercices précédents, pas encore clos.' : ''}
      </p>
      <a href={`/compta/bilan-ag?annee=${exercice.annee}`} download className="bouton bouton-secondaire bouton-petit mt-4">
        <Icone nom="telecharger" className="size-4" />Rapport financier pour l’AG (PDF)
      </a>
    </div>
  );
}
