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

const texte = (v: string | string[] | undefined, max: number) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : undefined);

export default async function NouvelEvenement({ searchParams }: PageProps<'/agenda/nouveau'>) {
  const moi = await exigerBureau();
  const { sorte, dossier, titre, jour } = await searchParams;
  const jourPropose = typeof jour === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(jour) ? jour : undefined;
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
        dossierInitial={choisi?.id} titreInitial={texte(titre, 160) ?? (choisi && initiale === 'formation' ? `Formation · ${nomDossier(choisi)}` : undefined)} jourInitial={jourPropose}
        lieuInitial={lieu ?? undefined} />
    </div>
  );
}
