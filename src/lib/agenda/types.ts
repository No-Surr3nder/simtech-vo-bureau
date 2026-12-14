import type { Personne } from '@/lib/taches/types';

export const SORTES = ['reunion', 'formation', 'absence'] as const;
export type SorteEvenement = (typeof SORTES)[number];
export const LIBELLES_SORTE: Record<SorteEvenement | 'echeance', string> = {
  reunion: 'Réunion', formation: 'Formation', absence: 'Absence', echeance: 'Échéance',
};

/** Un événement de l'agenda. Jours et heures de Paris (« 2026-12-18 », « 20:30 »). */
export interface Evenement {
  id: string;
  sorte: SorteEvenement;
  titre: string;
  jour: string;
  jourFin: string | null;
  heureDebut: string | null;
  heureFin: string | null;
  lieu: string | null;
  note: string | null;
  aConfirmer: boolean;
  /** Pour une absence : la personne absente. */
  membre: Personne | null;
  creePar: Personne | null;
  annule: boolean;
  /** Formation : le point du lieu, le trajet depuis le départ (IGN) et les frais réels. */
  point: { lon: number; lat: number } | null;
  trajet: { km: number; minutes: number } | null;
  peages: number | null;
  voitures: number;
  nuitees: number;
  /** Le dossier auquel appartient l'événement (une formation, surtout). */
  dossier: string | null;
}

export interface Presence { evenement: string; membre: string; vient: boolean }
