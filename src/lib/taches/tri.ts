import type { PointARegler } from '@/lib/accueil/phrase';
import type { Tache } from './types';

/** Les plus urgentes d'abord ; sans date à la fin ; à date égale, la plus ancienne. */
export function parEcheance(a: Tache, b: Tache): number {
  if (a.echeance !== b.echeance) {
    if (!a.echeance) return 1;
    if (!b.echeance) return -1;
    return a.echeance < b.echeance ? -1 : 1;
  }
  return a.creeLe < b.creeLe ? -1 : a.creeLe > b.creeLe ? 1 : 0;
}

const ouvertes = (taches: Tache[]) => taches.filter((t) => t.etat !== 'fini').sort(parEcheance);

export interface GroupesAccueil { pourToi: Tache[]; aPrendre: Tache[]; enAttente: Tache[] }

/**
 * Pour l'accueil : ce qui est à toi, ce que personne n'a pris, et ce que tu as confié
 * à quelqu'un d'autre (on ne montre pas les tâches des autres qui ne te regardent pas).
 */
export function groupesAccueil(taches: Tache[], moi: string): GroupesAccueil {
  const liste = ouvertes(taches);
  return {
    pourToi: liste.filter((t) => t.responsable?.id === moi),
    aPrendre: liste.filter((t) => !t.responsable),
    enAttente: liste.filter((t) => t.responsable && t.responsable.id !== moi && t.creePar?.id === moi),
  };
}

export type VueListe = 'toutes' | 'miennes' | 'a_prendre';
export interface GroupesListe { pourToi: Tache[]; aPrendre: Tache[]; autres: Tache[]; finies: Tache[] }

/** Pour la page Tâches : tout, rangé ; les finies récentes à la fin, les plus récentes d'abord. */
export function groupesListe(taches: Tache[], moi: string, vue: VueListe): GroupesListe {
  const liste = ouvertes(taches);
  const finies = taches
    .filter((t) => t.etat === 'fini' && (vue !== 'miennes' || t.responsable?.id === moi))
    .sort((a, b) => ((a.finiLe ?? '') < (b.finiLe ?? '') ? 1 : -1));
  return {
    pourToi: vue === 'a_prendre' ? [] : liste.filter((t) => t.responsable?.id === moi),
    aPrendre: vue === 'miennes' ? [] : liste.filter((t) => !t.responsable),
    autres: vue === 'toutes' ? liste.filter((t) => t.responsable && t.responsable.id !== moi) : [],
    finies: vue === 'a_prendre' ? [] : finies,
  };
}

/** Les points à régler venus des tâches : la même liste nourrit la phrase d'accueil. */
export function pointsDesTaches(groupes: GroupesAccueil): PointARegler[] {
  const point = (t: Tache, pour: PointARegler['pour']): PointARegler => ({ id: `tache:${t.id}`, titre: t.titre, pour, echeance: t.echeance ?? undefined });
  return [
    ...groupes.pourToi.map((t) => point(t, 'moi')),
    ...groupes.aPrendre.map((t) => point(t, 'a_prendre')),
    ...groupes.enAttente.map((t) => point(t, 'autres')),
  ];
}
