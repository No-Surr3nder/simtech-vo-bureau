import { euros } from '@/lib/devis/calcul';

/** Lit un montant tapé, éventuellement négatif : « 1 250,40 », « -80 », « −80,00 € ». null s'il n'est pas lisible. */
export function lireMontantSigne(texte: string): number | null {
  const propre = texte.trim().replace(/[\s\u00a0\u202f€]/g, '').replace('−', '-').replace(',', '.');
  if (!/^-?\d{1,8}(\.\d{1,2})?$/.test(propre)) return null;
  return Number(propre);
}

/** « 1 200,00 € » ; zéro s'écrit « — » dans un tableau. */
export const montantOuTiret = (n: number) => (n === 0 ? '—' : euros(n));

/** Un solde lu comme un comptable : « 1 200,00 € D » (débiteur) ou « C » (créditeur). */
export const soldeSens = (n: number) => (n === 0 ? 'soldé' : `${euros(Math.abs(n))} ${n > 0 ? 'D' : 'C'}`);

/** « 10 mars » depuis « 2026-03-10 ». */
export function jourCourt(iso: string): string {
  return new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short', timeZone: 'UTC' }).format(new Date(`${iso}T12:00:00Z`));
}

export const CLASSES: Record<string, string> = {
  '1': 'Fonds propres', '2': 'Immobilisations', '3': 'Stocks', '4': 'Tiers', '5': 'Banque et caisse', '6': 'Charges', '7': 'Produits',
};
