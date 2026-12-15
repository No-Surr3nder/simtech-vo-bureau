import type { Metadata } from 'next';
import Link from 'next/link';
import { TitreSection } from '@/components/Elements';
import { LigneFrais } from '@/components/frais/LigneFrais';
import { euros } from '@/lib/devis/calcul';
import { lireFrais, traiteLesFrais } from '@/lib/frais/lecture';
import { exigerBureau } from '@/lib/membres/courant';
import { aujourdhuiParis } from '@/lib/taches/dates';

export const metadata: Metadata = { title: 'Argent' };

/** Argent : pour l'instant, les frais des membres et des formateurs (la banque arrive à l'étape 5). */
export default async function Argent() {
  const moi = await exigerBureau();
  const aujourdhui = aujourdhuiParis();
  const [frais, traite] = await Promise.all([lireFrais(), traiteLesFrais()]);
  const aRembourser = frais.filter((f) => f.etat === 'envoye');
  const total = aRembourser.reduce((t, f) => t + f.montant, 0);
  const traites = frais.filter((f) => f.etat !== 'envoye').slice(0, 15);
  return (
    <div className="contenu contenu-etroit">
      <div className="flex items-end justify-between gap-4">
        <h1 className="titre-page">Argent</h1>
        <Link href="/frais" className="bouton bouton-secondaire">Mes frais</Link>
      </div>
      <TitreSection>À rembourser {aRembourser.length > 0 && <span className="sous-titre">{euros(total)} · {traite ? 'à toi de jouer' : 'le trésorier est prévenu'}</span>}</TitreSection>
      {aRembourser.length > 0
        ? <ul className="liste">{aRembourser.map((f) => <LigneFrais key={f.id} frais={f} aujourdhui={aujourdhui} avecPrenom moi={moi.id} />)}</ul>
        : <p className="carte p-4 text-doux">Rien à rembourser. Les frais envoyés par les membres et les formateurs arrivent ici.</p>}
      {traites.length > 0 && (
        <>
          <TitreSection>Traités récemment</TitreSection>
          <ul className="liste">{traites.map((f) => <LigneFrais key={f.id} frais={f} aujourdhui={aujourdhui} avecPrenom moi={moi.id} />)}</ul>
        </>
      )}
      <p className="mt-8 text-sm text-doux">La banque, les factures à encaisser et le budget arrivent ici à l’étape 5.</p>
    </div>
  );
}
