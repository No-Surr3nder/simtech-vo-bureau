import type { Metadata } from 'next';
import Link from 'next/link';
import { BoutonNouveau, TitreSection } from '@/components/Elements';
import { LigneDepense } from '@/components/depenses/LigneDepense';
import { euros } from '@/lib/devis/calcul';
import { totauxDepenses } from '@/lib/depenses/format';
import { lireDepenses } from '@/lib/depenses/lecture';
import { exigerBureau } from '@/lib/membres/courant';
import { aujourdhuiParis } from '@/lib/taches/dates';

export const metadata: Metadata = { title: 'Dépenses' };

/** Les dépenses payées par l'asso : celles à payer d'abord, puis les autres, les plus récentes en haut. */
export default async function Depenses() {
  await exigerBureau();
  const aujourdhui = aujourdhuiParis();
  const depenses = await lireDepenses();
  const annee = aujourdhui.slice(0, 4);
  const totaux = totauxDepenses(depenses, annee);
  const aPayer = depenses.filter((d) => !d.payeeLe);
  const payees = depenses.filter((d) => d.payeeLe);
  return (
    <div className="contenu contenu-etroit">
      <Link href="/argent" className="retour lg:hidden">‹ Argent</Link>
      <div className="flex items-end justify-between gap-4">
        <h1 className="titre-page">Dépenses</h1>
        <BoutonNouveau href="/depenses/nouvelle" principal>Nouvelle dépense</BoutonNouveau>
      </div>
      <div className="carte chiffres-frais mt-5">
        <div><b>{euros(totaux.total)}</b><span>dépensés en {annee}</span></div>
        <div><b>{euros(totaux.aPayer)}</b><span>à payer</span></div>
      </div>
      {aPayer.length > 0 && (
        <>
          <TitreSection>À payer</TitreSection>
          <ul className="liste">{aPayer.map((d) => <LigneDepense key={d.id} depense={d} aujourdhui={aujourdhui} />)}</ul>
        </>
      )}
      {payees.length > 0 && (
        <>
          <TitreSection>Payées</TitreSection>
          <ul className="liste">{payees.map((d) => <LigneDepense key={d.id} depense={d} aujourdhui={aujourdhui} />)}</ul>
        </>
      )}
      {depenses.length === 0 && (
        <div className="carte mt-6 p-5">
          <p className="font-semibold">Aucune dépense.</p>
          <p className="mt-1 text-doux">L’assurance, le matériel, les abonnements : ce que l’asso paie, avec la facture. Payé de ta poche ? C’est une note de frais (Mes frais).</p>
        </div>
      )}
    </div>
  );
}
