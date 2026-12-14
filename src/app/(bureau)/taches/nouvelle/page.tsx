import type { Metadata } from 'next';
import Link from 'next/link';
import { FormulaireTache } from '@/components/taches/FormulaireTache';
import { exigerBureau } from '@/lib/membres/courant';
import { aujourdhuiParis } from '@/lib/taches/dates';
import { lireMembresActifs } from '@/lib/taches/lecture';

export const metadata: Metadata = { title: 'Nouvelle tâche' };

export default async function NouvelleTache({ searchParams }: PageProps<'/taches/nouvelle'>) {
  const moi = await exigerBureau();
  const { retour } = await searchParams;
  const vers = retour === '/taches' ? '/taches' : '/';
  const membres = await lireMembresActifs();
  return (
    <div className="contenu contenu-formulaire">
      <Link href={vers} className="retour lg:hidden">‹ {vers === '/' ? 'Accueil' : 'Tâches'}</Link>
      <h1 className="titre-page">Nouvelle tâche</h1>
      <FormulaireTache membres={membres} moi={moi.id} aujourdhui={aujourdhuiParis()} retour={vers} />
    </div>
  );
}
