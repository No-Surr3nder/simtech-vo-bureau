import type { Metadata } from 'next';
import Link from 'next/link';
import { FormulaireTache } from '@/components/taches/FormulaireTache';
import { lireNomDossier } from '@/lib/dossiers/lecture';
import { exigerBureau } from '@/lib/membres/courant';
import { aujourdhuiParis } from '@/lib/taches/dates';
import { z } from 'zod';
import { lireMembresActifs } from '@/lib/taches/lecture';

export const metadata: Metadata = { title: 'Nouvelle tâche' };

export default async function NouvelleTache({ searchParams }: PageProps<'/taches/nouvelle'>) {
  const moi = await exigerBureau();
  const { retour, dossier: idDossier } = await searchParams;
  const vers = retour === '/taches' ? '/taches' : '/';
  const [membres, dossier] = await Promise.all([
    lireMembresActifs(),
    typeof idDossier === 'string' && z.uuid().safeParse(idDossier).success ? lireNomDossier(idDossier) : Promise.resolve(null),
  ]);
  return (
    <div className="contenu contenu-formulaire">
      <Link href={dossier ? `/dossiers/${dossier.id}` : vers} className="retour lg:hidden">‹ {dossier ? 'Le dossier' : vers === '/' ? 'Accueil' : 'Tâches'}</Link>
      <h1 className="titre-page">Nouvelle tâche</h1>
      <FormulaireTache membres={membres} moi={moi.id} aujourdhui={aujourdhuiParis()} retour={vers} dossier={dossier} />
    </div>
  );
}
