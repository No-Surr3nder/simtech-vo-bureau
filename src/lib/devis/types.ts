import type { Personne } from '@/lib/taches/types';

export const UNITES = ['stagiaire_jour', 'seance', 'session', 'nuit_formateur', 'an', 'jour', 'forfait'] as const;
export type Unite = (typeof UNITES)[number];

/** Le mot de l'unité, au singulier et au pluriel : « 1 séance », « 2 nuitées ». */
export const LIBELLES_UNITE: Record<Unite, [string, string]> = {
  stagiaire_jour: ['stagiaire·jour', 'stagiaires·jours'],
  seance: ['séance', 'séances'],
  session: ['session', 'sessions'],
  nuit_formateur: ['nuitée', 'nuitées'],
  an: ['an', 'ans'],
  jour: ['jour', 'jours'],
  forfait: ['forfait', 'forfaits'],
};

export type StatutDevis = 'brouillon' | 'premier_avis' | 'valide' | 'envoye' | 'accepte' | 'refuse' | 'annule';
export const LIBELLES_STATUT: Record<StatutDevis, string> = {
  brouillon: 'Brouillon', premier_avis: '1 avis sur 2', valide: 'Validé', envoye: 'Envoyé', accepte: 'Accepté', refuse: 'Refusé', annule: 'Annulé',
};

/** Une prestation du catalogue voté. prix null : pas encore voté. */
export interface Prestation {
  code: string;
  libelle: string;
  unite: Unite;
  prix: number | null;
  conditions: string | null;
  voteLe: string | null;
  ordre: number;
  actif: boolean;
}

/** Une ligne telle qu'on l'édite, et telle qu'on l'envoie à la base. */
export interface LigneSaisie {
  /** Code du catalogue ; null pour une ligne libre. */
  code: string | null;
  libelle: string;
  detail: string;
  unite: Unite;
  stagiaires: number | null;
  jours: number | null;
  quantite: number;
  /** Prix tapé à la main (sur devis) plutôt que celui du catalogue. */
  prixSaisi: boolean;
  prix: number | null;
}

export interface LigneDevis extends LigneSaisie { ordre: number }

export interface Devis {
  id: string;
  dossier: string;
  numero: string | null;
  statut: StatutDevis;
  objet: string;
  validiteJours: number;
  annexeDecharge: boolean;
  mentions: string | null;
  emisLe: string | null;
  total: number | null;
  creePar: Personne | null;
  creeLe: string;
  majLe: string;
  lignes: LigneDevis[];
}

/** Ce qu'on montre d'un devis dans un dossier ou sur la fiche du client. */
export interface DevisResume {
  id: string;
  dossier: string;
  numero: string | null;
  statut: StatutDevis;
  objet: string;
  total: number | null;
  majLe: string;
}

/** Un devis tant qu'il n'est pas validé par deux membres : on peut encore le changer. */
export const estModifiable = (statut: StatutDevis) => statut === 'brouillon' || statut === 'premier_avis';
