import type { Personne } from '@/lib/taches/types';

export const ETAPES = ['demande', 'devis', 'formation', 'facture', 'paye'] as const;
export type Etape = (typeof ETAPES)[number];
export const LIBELLES_ETAPE: Record<Etape, string> = { demande: 'Demande', devis: 'Devis', formation: 'Formation', facture: 'Facture', paye: 'Payé' };

export type SorteDossier = 'affaire' | 'projet';
export type Issue = 'termine' | 'sans_suite';

/** Ce qu'on montre d'un client dans une liste ou un dossier. */
export interface ClientResume {
  id: string;
  nom: string;
  service: string | null;
  ville: string | null;
  /** SDIS, collectivité : factures sur Chorus Pro. */
  personnePublique: boolean;
  /** La grille votée ne vaut que pour les SDIS qui ont déjà la VO ; null : on ne sait pas. */
  voEnPlace: boolean | null;
}

export interface Client extends ClientResume {
  adresse: string | null;
  codePostal: string | null;
  siret: string | null;
  note: string | null;
}

export interface Contact {
  id: string;
  client: string;
  prenom: string | null;
  nom: string;
  /** Capitaine, Commandant… facultatif. */
  grade: string | null;
  fonction: string | null;
  email: string | null;
  telephone: string | null;
}

/** La prochaine formation du dossier, s'il y en a une à l'agenda. */
export interface FormationDossier { id: string; jour: string; heureDebut: string | null; lieu: string | null; annule: boolean }

export interface Dossier {
  id: string;
  sorte: SorteDossier;
  titre: string;
  client: ClientResume | null;
  responsable: Personne | null;
  /** Le second membre qui suit le dossier : mêmes droits, mêmes alertes (absence, maladie). */
  binome: Personne | null;
  etape: Etape | null;
  etapeLe: string;
  note: string | null;
  closLe: string | null;
  issue: Issue | null;
  creePar: Personne | null;
  creeLe: string;
  majLe: string;
  formation: FormationDossier | null;
  taches: { total: number; finies: number };
}
