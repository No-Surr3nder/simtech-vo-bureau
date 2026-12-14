import type { ClientFige, LigneSaisie } from '@/lib/devis/types';
import type { Personne } from '@/lib/taches/types';

export type StatutFacture = 'brouillon' | 'premier_avis' | 'validee' | 'envoyee' | 'payee' | 'annulee';
export const LIBELLES_STATUT_FACTURE: Record<StatutFacture, string> = {
  brouillon: 'Brouillon', premier_avis: '1 avis sur 2', validee: 'Validée', envoyee: 'Envoyée', payee: 'Payée', annulee: 'Annulée',
};
export const estFactureModifiable = (statut: StatutFacture) => statut === 'brouillon' || statut === 'premier_avis';

export type EnvoiFacture = 'mail' | 'chorus' | 'autre';

/** Une ligne de facture : comme celle du devis, mais le prix est toujours écrit (repris du devis). */
export type LigneFacture = Omit<LigneSaisie, 'prixSaisi'> & { ordre: number };

export interface Facture {
  id: string;
  dossier: string;
  devis: string | null;
  devisNumero: string | null;
  numero: string | null;
  statut: StatutFacture;
  objet: string;
  prestationDu: string | null;
  prestationAu: string | null;
  engagement: string | null;
  codeService: string | null;
  mentions: string | null;
  emisLe: string | null;
  echeance: string | null;
  total: number | null;
  creePar: Personne | null;
  creeLe: string;
  majLe: string;
  avis1: (Personne & { le: string }) | null;
  avis2: (Personne & { le: string }) | null;
  pdfChemin: string | null;
  pdfEmpreinte: string | null;
  envoyeeLe: string | null;
  envoyeePar: EnvoiFacture | null;
  envoyeeA: string | null;
  payeeLe: string | null;
  paiement: string | null;
  clientFige: ClientFige | null;
  lignes: LigneFacture[];
}

export interface FactureResume {
  id: string;
  dossier: string;
  numero: string | null;
  statut: StatutFacture;
  objet: string;
  total: number | null;
  echeance: string | null;
  majLe: string;
}

/** Une facture qui attend quelque chose (second avis, envoi, paiement), pour l'accueil. */
export interface FactureEnCours {
  id: string;
  numero: string | null;
  statut: StatutFacture;
  objet: string;
  client: string;
  responsable: string | null;
  binome?: string | null;
  avis1Par: string | null;
  avis1Prenom: string | null;
  echeance: string | null;
}
