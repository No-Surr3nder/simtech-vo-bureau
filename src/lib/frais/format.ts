import type { PointARegler } from '@/lib/accueil/phrase';
import { euros } from '@/lib/devis/calcul';
import { LIBELLES_FRAIS, type Frais } from './types';

/** « 42,50 € · Péage ». */
export const libelleFrais = (f: Pick<Frais, 'montant' | 'categorie'>) => `${euros(f.montant)} · ${LIBELLES_FRAIS[f.categorie]}`;

/** Lit un montant tapé au téléphone : « 42,5 », « 42.50 », « 42,50 € ». null s'il n'est pas lisible. */
export function lireMontant(texte: string): number | null {
  const propre = texte.trim().replace(/\s|€/g, '').replace(',', '.');
  if (!/^\d{1,4}(\.\d{1,2})?$/.test(propre)) return null;
  const n = Number(propre);
  return n > 0 && n <= 5000 ? n : null;
}

/** Les totaux de l'année d'une personne : ce qui est remboursé, ce qui attend, ce qu'elle a laissé à l'asso. */
export function totauxAnnee(frais: Frais[], membre: string, annee: string): { rembourse: number; enAttente: number; dons: number } {
  const siens = frais.filter((f) => f.membre.id === membre && f.le.startsWith(annee));
  const somme = (liste: Frais[]) => Math.round(liste.reduce((t, f) => t + f.montant, 0) * 100) / 100;
  return {
    rembourse: somme(siens.filter((f) => f.etat === 'rembourse')), enAttente: somme(siens.filter((f) => f.etat === 'envoye')),
    dons: somme(siens.filter((f) => f.etat === 'don')),
  };
}

/** « En attente », « Remboursé le 12 déc. », « Non remboursé », « Don à l'asso ». */
export function etatFrais(f: Pick<Frais, 'etat' | 'remboursele'>): string {
  if (f.etat === 'envoye') return 'En attente';
  if (f.etat === 'refuse') return 'Non remboursé';
  if (f.etat === 'don') return 'Don à l’asso';
  if (!f.remboursele) return 'Remboursé';
  const le = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short', timeZone: 'UTC' }).format(new Date(`${f.remboursele}T12:00:00Z`));
  return `Remboursé le ${le}`;
}

/**
 * Pour le trésorier (ou un administrateur) : un point par personne qui attend un remboursement,
 * avec le total. Jamais ses propres frais (un autre les traite).
 */
export function pointsDesFrais(frais: Frais[], moi: string, traiteLesFrais: boolean): PointARegler[] {
  if (!traiteLesFrais) return [];
  const parPersonne = new Map<string, Frais[]>();
  for (const f of frais) {
    if (f.etat !== 'envoye' || f.membre.id === moi) continue;
    parPersonne.set(f.membre.id, [...(parPersonne.get(f.membre.id) ?? []), f]);
  }
  return [...parPersonne.values()].map((liste) => {
    const total = liste.reduce((t, f) => t + f.montant, 0);
    const premier = liste.reduce((a, b) => (a.envoyeLe < b.envoyeLe ? a : b));
    return {
      id: `frais:${premier.membre.id}`,
      titre: `Rembourser ${premier.membre.prenom}`,
      detail: `${euros(total)} · ${liste.length > 1 ? `${liste.length} frais` : LIBELLES_FRAIS[premier.categorie]}`,
      pour: 'moi' as const,
      lien: liste.length === 1 ? `/frais/${premier.id}` : '/argent',
    };
  });
}
