/** Un compte Qonto, lu en lecture seule. */
export interface Compte { id: string; nom: string; iban: string; solde: number; soldeDisponible: number; majLe: string | null }

/** Un mouvement du compte (réglé). Un crédit est positif, un débit négatif. */
export interface Mouvement { id: string; montant: number; libelle: string; reference: string | null; note: string | null; le: string }

/** Une facture envoyée qui attend son paiement. */
export interface FactureAEncaisser {
  id: string; numero: string; client: string; total: number; dossier: string;
  envoyeeLe: string | null; echeance: string | null;
}

/** Un virement reçu qui semble payer une facture : par sa référence, ou seulement par son montant. */
export interface Rapprochement { facture: string; mouvement: Mouvement; certitude: 'reference' | 'montant' }

export type Banque =
  | { etat: 'non_branchee' }
  | { etat: 'erreur'; message: string }
  | { etat: 'ok'; comptes: Compte[]; mouvements: Mouvement[]; luLe: string };
