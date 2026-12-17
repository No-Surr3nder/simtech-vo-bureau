import type { Metadata } from 'next';
import Link from 'next/link';
import { TitreSection } from '@/components/Elements';
import { AEncaisser } from '@/components/argent/AEncaisser';
import { Mouvements, Solde } from '@/components/argent/Banque';
import { LigneDepense } from '@/components/depenses/LigneDepense';
import { LigneFrais } from '@/components/frais/LigneFrais';
import { compterARapprocher } from '@/lib/banque/garde';
import { lireBanque, lireFacturesAEncaisser } from '@/lib/banque/lecture';
import { rapprocher } from '@/lib/banque/rapprochement';
import { lireDebutCompta } from '@/lib/compta/lecture';
import { euros } from '@/lib/devis/calcul';
import { lireDepenses } from '@/lib/depenses/lecture';
import { lireFrais, traiteLesFrais } from '@/lib/frais/lecture';
import { exigerBureau } from '@/lib/membres/courant';
import { aujourdhuiParis } from '@/lib/taches/dates';
import { RetourPlus } from '@/components/RetourPlus';

export const metadata: Metadata = { title: 'Argent' };

/** Argent : le solde, ce qui doit rentrer (factures), ce qui doit sortir (frais), et les derniers mouvements. */
export default async function Argent() {
  const moi = await exigerBureau();
  const aujourdhui = aujourdhuiParis();
  const [banque, factures, frais, traite, depenses, aPointer] = await Promise.all([
    lireBanque(), lireFacturesAEncaisser(), lireFrais(), traiteLesFrais(), lireDepenses(50), lireDebutCompta().then(compterARapprocher),
  ]);
  const depensesAPayer = depenses.filter((d) => !d.payeeLe);
  const depensesMontrees = depensesAPayer.length > 0 ? depensesAPayer : depenses.slice(0, 3);
  const rapprochements = banque.etat === 'ok' ? rapprocher(banque.mouvements, factures) : [];
  const aRembourser = frais.filter((f) => f.etat === 'envoye');
  const totalFrais = aRembourser.reduce((t, f) => t + f.montant, 0);
  const traites = frais.filter((f) => f.etat !== 'envoye').slice(0, 10);
  return (
    <div className="contenu contenu-etroit">
      <RetourPlus />
      <div className="flex items-end justify-between gap-4">
        <h1 className="titre-page">Argent</h1>
        <div className="flex gap-2">
          <Link href="/compta" className="bouton bouton-secondaire">Compta</Link>
          <Link href="/frais" className="bouton bouton-secondaire">Mes frais</Link>
        </div>
      </div>
      <Solde banque={banque} admin={moi.estAdmin} />
      {aPointer > 0 && (
        <Link href="/compta/banque" className="carte rang-compta mt-3">
          <span className="min-w-0 flex-1"><b>{aPointer} mouvement{aPointer > 1 ? 's' : ''} à rapprocher</b> <span className="text-doux">· la banque face à la compta</span></span>
          <span aria-hidden className="text-[var(--chevron)]">›</span>
        </Link>
      )}

      <AEncaisser factures={factures} rapprochements={rapprochements} aujourdhui={aujourdhui} />

      <TitreSection>À rembourser {aRembourser.length > 0 && <span className="sous-titre">{euros(totalFrais)} · {traite ? 'à toi de jouer' : 'trésorier et administrateurs sont prévenus'}</span>}</TitreSection>
      {aRembourser.length > 0
        ? <ul className="liste">{aRembourser.map((f) => <LigneFrais key={f.id} frais={f} aujourdhui={aujourdhui} avecPrenom moi={moi.id} />)}</ul>
        : <p className="carte p-4 text-doux">Rien à rembourser. Les frais envoyés par les membres et les formateurs arrivent ici.</p>}

      <TitreSection lien={{ href: '/depenses', libelle: 'Toutes' }}>
        {depensesAPayer.length > 0 ? 'Dépenses à payer' : 'Dépenses'}
      </TitreSection>
      {depensesMontrees.length > 0
        ? <ul className="liste">{depensesMontrees.map((d) => <LigneDepense key={d.id} depense={d} aujourdhui={aujourdhui} />)}</ul>
        : <p className="carte p-4 text-doux">Aucune dépense. L’assurance, le matériel, un abonnement payés par l’asso : <Link href="/depenses/nouvelle" className="lien-detail">note-les avec la facture</Link>.</p>}

      <Mouvements banque={banque} aujourdhui={aujourdhui} />

      {traites.length > 0 && (
        <>
          <TitreSection>Frais traités récemment</TitreSection>
          <ul className="liste">{traites.map((f) => <LigneFrais key={f.id} frais={f} aujourdhui={aujourdhui} avecPrenom moi={moi.id} />)}</ul>
        </>
      )}
    </div>
  );
}
