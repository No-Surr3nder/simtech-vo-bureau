import { duree, libelleZone, zonePour } from '@/lib/deplacement/calcul';
import type { Zone } from '@/lib/deplacement/types';

/** Le forfait de déplacement d'un trajet : la ligne du catalogue voté (« DEPL-Z3 ») et ce qu'on en dit. */
export function forfaitDeplacement(km: number, zones: Zone[], depart: string): { code: string; zone: Zone; resume: string; precision: string } {
  const zone = zonePour(km, zones);
  return {
    code: `DEPL-Z${zone.numero}`,
    zone,
    resume: `zone ${zone.numero}, ${libelleZone(zone, zones)}`,
    precision: `${Math.round(km)} km de ${depart} par la route`,
  };
}

/** « 254 km de Melun · 2 h 36 de route · zone 3 ». */
export function resumeTrajet(km: number, minutes: number | null, zones: Zone[], depart: string): string {
  const { zone } = forfaitDeplacement(km, zones, depart);
  return [`${Math.round(km)} km de ${depart}`, minutes !== null ? `${duree(minutes)} de route` : null, `zone ${zone.numero}`].filter(Boolean).join(' · ');
}

const estDeplacement = (code: string | null) => Boolean(code?.startsWith('DEPL-'));

/**
 * Met la ligne de déplacement du devis à jour : la même zone est gardée telle quelle (quantité,
 * précision) ; une autre zone remplace l'ancienne à sa place ; sans ligne, elle s'ajoute à la fin.
 */
export function avecDeplacement<T extends { code: string | null }>(lignes: T[], nouvelle: T): T[] {
  const i = lignes.findIndex((l) => estDeplacement(l.code));
  if (i === -1) return [...lignes, nouvelle];
  if (lignes[i].code === nouvelle.code) return lignes;
  return [...lignes.slice(0, i), nouvelle, ...lignes.slice(i + 1).filter((l) => !estDeplacement(l.code))];
}

/** Ce que le devis dit de la formation : les dates (agenda) et le lieu (devis, sinon agenda). */
export function texteFormationDevis(dates: string | null, lieu: string | null): string | null {
  if (dates) return [dates, lieu].filter(Boolean).join(' · ');
  return lieu ? `${lieu} · dates à convenir ensemble` : null;
}
