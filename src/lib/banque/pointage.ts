import type { LigneBanque, MouvementGarde } from './types';

const JOUR = 86_400_000;
const ecartJours = (a: string, b: string) => Math.abs(Date.parse(`${a}T12:00:00Z`) - Date.parse(`${b}T12:00:00Z`)) / JOUR;
const centimes = (n: number) => Math.round(n * 100) / 100 + 0;

/**
 * Depuis quand relever la banque : le départ de la compta, sans remonter à plus de 400 jours (le relevé du soir
 * relit tout depuis là ; les mouvements déjà gardés ne changent pas).
 */
export function depuisReleve(debut: string, aujourdhui: string): string {
  const limite = new Date(Date.parse(`${aujourdhui}T12:00:00Z`) - 400 * JOUR).toISOString().slice(0, 10);
  return debut > limite ? debut : limite;
}

/** Les écritures de banque qui peuvent aller avec un mouvement : même sens, même montant, les plus proches d'abord. */
export function candidats(mouvement: Pick<MouvementGarde, 'montant' | 'le'>, libres: LigneBanque[], max = 3): LigneBanque[] {
  return libres
    .filter((l) => Math.abs(l.montant - mouvement.montant) < 0.005)
    .sort((a, b) => ecartJours(a.le, mouvement.le) - ecartJours(b.le, mouvement.le) || a.numero - b.numero)
    .slice(0, max);
}

export interface EtatRapprochement {
  /** Le solde chez Qonto (null : banque pas branchée ou pas lue). */
  banque: number | null;
  /** Le solde du compte 512 en compta. */
  compta: number;
  /** Les mouvements de la banque pas encore en compta (somme, nombre). */
  mouvementsLibres: { total: number; nombre: number };
  /** Les écritures de banque pas encore passées à la banque (somme, nombre). */
  ecrituresLibres: { total: number; nombre: number };
  /** Ce qui reste inexpliqué : 0 quand tout tombe juste. null sans solde de la banque. */
  ecart: number | null;
}

/**
 * L'état de rapprochement : solde de la banque = solde en compta + mouvements pas encore en compta − écritures
 * pas encore à la banque. Un écart vient d'un solde de départ faux, d'un mouvement non relevé, ou d'une erreur.
 */
export function etatRapprochement(banque: number | null, compta: number, mouvements: MouvementGarde[], libres: LigneBanque[]): EtatRapprochement {
  const sansEcriture = mouvements.filter((m) => !m.ligne);
  const mouvementsLibres = { total: centimes(sansEcriture.reduce((t, m) => t + m.montant, 0)), nombre: sansEcriture.length };
  const ecrituresLibres = { total: centimes(libres.reduce((t, l) => t + l.montant, 0)), nombre: libres.length };
  const ecart = banque === null ? null : centimes(banque - (compta + mouvementsLibres.total - ecrituresLibres.total));
  return { banque, compta: centimes(compta), mouvementsLibres, ecrituresLibres, ecart };
}
