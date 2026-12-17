import type { Metadata } from 'next';
import Link from 'next/link';
import { FormulaireDepense, type DepenseInitiale } from '@/components/depenses/FormulaireDepense';
import { lireFournisseurs } from '@/lib/depenses/lecture';
import { exigerBureau } from '@/lib/membres/courant';
import { aujourdhuiParis } from '@/lib/taches/dates';

export const metadata: Metadata = { title: 'Nouvelle dépense' };

/** Préremplie depuis un mouvement de la banque (Compta › Banque) : ?objet=…&montant=12.5&le=2026-03-15. */
function lireInitiale(q: Record<string, string | string[] | undefined>, aujourdhui: string): DepenseInitiale | undefined {
  const texte = (v: string | string[] | undefined) => (typeof v === 'string' ? v : '');
  const montant = Number(texte(q.montant));
  const le = texte(q.le);
  if (!(montant > 0 && montant < 1_000_000) || !/^\d{4}-\d{2}-\d{2}$/.test(le) || le > aujourdhui) return undefined;
  return { objet: texte(q.objet).trim().slice(0, 200), montant: Math.round(montant * 100) / 100, le };
}

export default async function NouvelleDepense({ searchParams }: PageProps<'/depenses/nouvelle'>) {
  await exigerBureau();
  const aujourdhui = aujourdhuiParis();
  const [fournisseurs, q] = await Promise.all([lireFournisseurs(), searchParams]);
  const initiale = lireInitiale(q, aujourdhui);
  return (
    <div className="contenu contenu-formulaire">
      <Link href={initiale ? '/compta/banque' : '/depenses'} className="retour">‹ {initiale ? 'Banque' : 'Dépenses'}</Link>
      <h1 className="titre-page mt-3">Nouvelle dépense</h1>
      <p className="mt-1 text-doux">{initiale
        ? 'Préremplie depuis la banque : ajoute le fournisseur et la facture. Elle se rapprochera toute seule du mouvement.'
        : <>Ce que l’asso paie, avec la facture. Payé de ta poche ? <Link href="/frais/nouveau" className="lien-detail">Fais une note de frais</Link>.</>}</p>
      <FormulaireDepense aujourdhui={aujourdhui} fournisseurs={fournisseurs} initiale={initiale} />
    </div>
  );
}
