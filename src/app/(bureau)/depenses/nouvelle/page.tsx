import type { Metadata } from 'next';
import Link from 'next/link';
import { FormulaireDepense } from '@/components/depenses/FormulaireDepense';
import { lireFournisseurs } from '@/lib/depenses/lecture';
import { exigerBureau } from '@/lib/membres/courant';
import { aujourdhuiParis } from '@/lib/taches/dates';

export const metadata: Metadata = { title: 'Nouvelle dépense' };

export default async function NouvelleDepense() {
  await exigerBureau();
  const fournisseurs = await lireFournisseurs();
  return (
    <div className="contenu contenu-formulaire">
      <Link href="/depenses" className="retour">‹ Dépenses</Link>
      <h1 className="titre-page mt-3">Nouvelle dépense</h1>
      <p className="mt-1 text-doux">Ce que l’asso paie, avec la facture. Payé de ta poche ? <Link href="/frais/nouveau" className="lien-detail">Fais une note de frais</Link>.</p>
      <FormulaireDepense aujourdhui={aujourdhuiParis()} fournisseurs={fournisseurs} />
    </div>
  );
}
