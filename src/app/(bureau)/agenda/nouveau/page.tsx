import type { Metadata } from 'next';
import Link from 'next/link';
import { FormulaireEvenement } from '@/components/agenda/FormulaireEvenement';
import { SORTES, type SorteEvenement } from '@/lib/agenda/types';
import { lireLieuDuDossier } from '@/lib/devis/lecture';
import { lireDossiers } from '@/lib/dossiers/lecture';
import { nomDossier } from '@/lib/dossiers/format';
import { exigerBureau } from '@/lib/membres/courant';
import { aujourdhuiParis } from '@/lib/taches/dates';
import { lireMembresActifs } from '@/lib/taches/lecture';

export const metadata: Metadata = { title: 'Nouvel événement' };

export default async function NouvelEvenement({ searchParams }: PageProps<'/agenda/nouveau'>) {
  const moi = await exigerBureau();
  const { sorte, dossier } = await searchParams;
  const initiale = SORTES.includes(sorte as SorteEvenement) ? (sorte as SorteEvenement) : 'reunion';
  const [membres, dossiers] = await Promise.all([lireMembresActifs(), lireDossiers()]);
  const ouverts = dossiers.filter((d) => !d.closLe);
  const choisi = ouverts.find((d) => d.id === dossier);
  const lieu = choisi && initiale === 'formation' ? await lireLieuDuDossier(choisi.id) : null;
  return (
    <div className="contenu contenu-formulaire">
      <Link href="/agenda" className="retour lg:hidden">‹ Agenda</Link>
      <h1 className="titre-page">Nouvel événement</h1>
      <FormulaireEvenement membres={membres} moi={moi.id} aujourdhui={aujourdhuiParis()} sorteInitiale={initiale}
        dossiers={ouverts.map((d) => ({ id: d.id, nom: d.client ? `${d.client.nom} · ${d.titre}` : d.titre }))}
        dossierInitial={choisi?.id} titreInitial={choisi && initiale === 'formation' ? `Formation · ${nomDossier(choisi)}` : undefined}
        lieuInitial={lieu ?? undefined} />
    </div>
  );
}
