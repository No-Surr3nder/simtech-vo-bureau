import type { ClientFige } from '@/lib/devis/types';
import type { LigneFacture } from '@/lib/factures/types';
import type { Personne } from '@/lib/taches/types';

export type StatutAvoir = 'premier_avis' | 'valide' | 'envoye';
export const LIBELLES_STATUT_AVOIR: Record<StatutAvoir, string> = { premier_avis: '1 avis sur 2', valide: 'Validé', envoye: 'Envoyé' };

export type EnvoiAvoir = 'mail' | 'chorus' | 'autre';

/** Un avoir : il annule une facture validée, en entier, avec son motif. */
export interface Avoir {
  id: string;
  facture: string;
  factureNumero: string | null;
  factureEmiseLe: string | null;
  factureObjet: string;
  dossier: string;
  numero: string | null;
  statut: StatutAvoir;
  motif: string;
  total: number;
  emisLe: string | null;
  clientFige: ClientFige | null;
  avis1: Personne & { le: string };
  avis2: (Personne & { le: string }) | null;
  pdfChemin: string | null;
  pdfEmpreinte: string | null;
  envoyeLe: string | null;
  envoyePar: EnvoiAvoir | null;
  envoyeA: string | null;
  creeLe: string;
  majLe: string;
  /** Les lignes de la facture annulée : l'avoir les reprend, en négatif. */
  lignes: LigneFacture[];
}

/** L'avoir d'une facture, en bref : pour la page de la facture. */
export interface AvoirResume { id: string; numero: string | null; statut: StatutAvoir }

/** Un avoir qui attend quelque chose (second avis, envoi), pour l'accueil. */
export interface AvoirEnCours {
  id: string;
  numero: string | null;
  statut: StatutAvoir;
  factureNumero: string | null;
  motif: string;
  client: string;
  responsable: string | null;
  binome?: string | null;
  avis1Par: string;
  avis1Prenom: string | null;
}
