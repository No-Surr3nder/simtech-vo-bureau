import type { Metadata } from 'next';
import { TitreSection } from '@/components/Elements';
import { CompteVide, EnteteCompta } from '@/components/compta/EnteteCompta';
import { LignePoste, LigneTotal } from '@/components/compta/Montants';
import { contexteCompta } from '@/lib/compta/contexte';
import { balance, compteDeResultat } from '@/lib/compta/etats';
import { euros } from '@/lib/devis/calcul';

export const metadata: Metadata = { title: 'Résultat · Compta' };

/** Le compte de résultat : ce que l'asso a gagné (produits), dépensé (charges), et la différence. */
export default async function Resultat({ searchParams }: PageProps<'/compta/resultat'>) {
  const { annee } = await searchParams;
  const { exercices, exercice, plan, lignes } = await contexteCompta(annee);
  if (!exercice) return <div className="contenu contenu-etroit"><EnteteCompta vue="resultat" exercice={null} exercices={[]} /><CompteVide /></div>;
  const r = compteDeResultat(balance(lignes, plan));
  return (
    <div className="contenu contenu-etroit">
      <EnteteCompta vue="resultat" exercice={exercice} exercices={exercices} />
      <div className="carte resultat-final mt-5">
        <span>{r.resultat >= 0 ? 'Excédent' : 'Déficit'} {exercice.closLe ? '' : 'à ce jour'}</span>
        <b className={r.resultat >= 0 ? 'text-[var(--vert)]' : 'text-[var(--rouge)]'}>{euros(r.resultat)}</b>
      </div>
      <TitreSection>Produits</TitreSection>
      <ul className="liste">
        {r.produits.map((p) => <LignePoste key={p.compte} poste={p} annee={exercice.annee} />)}
        {r.produits.length === 0 && <li className="rang-compta text-doux">Aucun produit.</li>}
        <LigneTotal libelle="Total des produits" montant={r.totalProduits} />
      </ul>
      <TitreSection>Charges</TitreSection>
      <ul className="liste">
        {r.charges.map((p) => <LignePoste key={p.compte} poste={p} annee={exercice.annee} />)}
        {r.charges.length === 0 && <li className="rang-compta text-doux">Aucune charge.</li>}
        <LigneTotal libelle="Total des charges" montant={r.totalCharges} />
      </ul>
    </div>
  );
}
