import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { FormulaireDecharge } from '@/components/asso/FormulaireDecharge';
import { lireDecharge } from '@/lib/asso/lecture';
import { exigerBureau } from '@/lib/membres/courant';

export const metadata: Metadata = { title: 'Corriger la décharge' };

export default async function CorrigerDecharge() {
  const moi = await exigerBureau();
  if (!moi.estAdmin) redirect('/reglages/asso#decharge');
  const decharge = await lireDecharge();
  if (!decharge) redirect('/reglages/asso');
  return (
    <div className="contenu contenu-formulaire">
      <Link href="/reglages/asso#decharge" className="retour">‹ L’asso</Link>
      <h1 className="titre-page">Corriger la décharge</h1>
      <FormulaireDecharge articles={decharge.articles} encadre={decharge.encadre ?? ''} />
    </div>
  );
}
