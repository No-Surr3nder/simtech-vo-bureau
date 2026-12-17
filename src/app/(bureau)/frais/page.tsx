import type { Metadata } from 'next';
import Link from 'next/link';
import { BoutonNouveau, TitreSection } from '@/components/Elements';
import { LigneFrais } from '@/components/frais/LigneFrais';
import { euros } from '@/lib/devis/calcul';
import { totauxAnnee } from '@/lib/frais/format';
import { lireFrais } from '@/lib/frais/lecture';
import { exigerMembre } from '@/lib/membres/courant';
import { estDuBureau } from '@/lib/roles';
import { aujourdhuiParis } from '@/lib/taches/dates';

export const metadata: Metadata = { title: 'Mes frais' };

/** Mes frais : ce que j'ai avancé, ce qui est remboursé, ce qui attend. */
export default async function MesFrais() {
  const moi = await exigerMembre();
  const aujourdhui = aujourdhuiParis();
  const frais = (await lireFrais()).filter((f) => f.membre.id === moi.id);
  const annee = aujourdhui.slice(0, 4);
  const totaux = totauxAnnee(frais, moi.id, annee);
  const enAttente = frais.filter((f) => f.etat === 'envoye');
  const traites = frais.filter((f) => f.etat !== 'envoye').slice(0, 20);
  return (
    <div className="contenu contenu-etroit">
      {estDuBureau(moi.role) && <Link href="/argent" className="retour lg:hidden">‹ Argent</Link>}
      <div className="flex items-end justify-between gap-4">
        <h1 className="titre-page">Mes frais</h1>
        <BoutonNouveau href="/frais/nouveau" principal>Nouveau frais</BoutonNouveau>
      </div>
      <div className="carte chiffres-frais mt-5">
        <div><b>{euros(totaux.rembourse)}</b><span>remboursés en {annee}</span></div>
        <div><b>{euros(totaux.enAttente)}</b><span>en attente</span></div>
        {totaux.dons > 0 && <div><b>{euros(totaux.dons)}</b><span>laissés à l’asso</span></div>}
      </div>
      {enAttente.length > 0 && (
        <>
          <TitreSection>En attente</TitreSection>
          <ul className="liste">{enAttente.map((f) => <LigneFrais key={f.id} frais={f} aujourdhui={aujourdhui} moi={moi.id} />)}</ul>
        </>
      )}
      {traites.length > 0 && (
        <>
          <TitreSection>Traités</TitreSection>
          <ul className="liste">{traites.map((f) => <LigneFrais key={f.id} frais={f} aujourdhui={aujourdhui} moi={moi.id} />)}</ul>
        </>
      )}
      {frais.length === 0 && (
        <div className="carte mt-6 p-5">
          <p className="font-semibold">Aucun frais.</p>
          <p className="mt-1 text-doux">Un péage, un plein, un repas pour l’asso ? Prends le ticket en photo : le trésorier est prévenu, et tu sais quand c’est remboursé.</p>
        </div>
      )}
    </div>
  );
}
