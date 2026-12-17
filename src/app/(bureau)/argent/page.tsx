import type { Metadata } from 'next';
import Link from 'next/link';
import { TitreSection } from '@/components/Elements';
import { AEncaisser } from '@/components/argent/AEncaisser';
import { Mouvements, Solde } from '@/components/argent/Banque';
import { LigneFrais } from '@/components/frais/LigneFrais';
import { lireBanque, lireFacturesAEncaisser } from '@/lib/banque/lecture';
import { rapprocher } from '@/lib/banque/rapprochement';
import { euros } from '@/lib/devis/calcul';
import { lireFrais, traiteLesFrais } from '@/lib/frais/lecture';
import { exigerBureau } from '@/lib/membres/courant';
import { aujourdhuiParis } from '@/lib/taches/dates';
import { RetourPlus } from '@/components/RetourPlus';

export const metadata: Metadata = { title: 'Argent' };

/** Argent : le solde, ce qui doit rentrer (factures), ce qui doit sortir (frais), et les derniers mouvements. */
export default async function Argent() {
  const moi = await exigerBureau();
  const aujourdhui = aujourdhuiParis();
  const [banque, factures, frais, traite] = await Promise.all([lireBanque(), lireFacturesAEncaisser(), lireFrais(), traiteLesFrais()]);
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

      <AEncaisser factures={factures} rapprochements={rapprochements} aujourdhui={aujourdhui} />

      <TitreSection>À rembourser {aRembourser.length > 0 && <span className="sous-titre">{euros(totalFrais)} · {traite ? 'à toi de jouer' : 'trésorier et administrateurs sont prévenus'}</span>}</TitreSection>
      {aRembourser.length > 0
        ? <ul className="liste">{aRembourser.map((f) => <LigneFrais key={f.id} frais={f} aujourdhui={aujourdhui} avecPrenom moi={moi.id} />)}</ul>
        : <p className="carte p-4 text-doux">Rien à rembourser. Les frais envoyés par les membres et les formateurs arrivent ici.</p>}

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
