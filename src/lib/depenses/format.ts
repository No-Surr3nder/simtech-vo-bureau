import { euros } from '@/lib/devis/calcul';
import { LIBELLES_MOYEN, type Depense } from './types';

/** « 12,00 € · Hébergeur ». */
export const libelleDepense = (d: Pick<Depense, 'montant' | 'fournisseur'>) => `${euros(d.montant)} · ${d.fournisseur}`;

const jour = (iso: string) => new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short', timeZone: 'UTC' }).format(new Date(`${iso}T12:00:00Z`));

/** « Payée le 3 févr. · Carte » ou « À payer ». */
export function etatDepense(d: Pick<Depense, 'payeeLe' | 'moyen'>): string {
  if (!d.payeeLe) return 'À payer';
  return `Payée le ${jour(d.payeeLe)}${d.moyen ? ` · ${LIBELLES_MOYEN[d.moyen]}` : ''}`;
}

/** Les dépenses d'une année (date de la facture) : le total, et ce qui reste à payer. */
export function totauxDepenses(depenses: Depense[], annee: string): { total: number; aPayer: number } {
  const annuelles = depenses.filter((d) => d.le.startsWith(annee));
  const somme = (liste: Depense[]) => Math.round(liste.reduce((t, d) => t + d.montant, 0) * 100) / 100;
  return { total: somme(annuelles), aPayer: somme(depenses.filter((d) => !d.payeeLe)) };
}
