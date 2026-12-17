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

/** Un mouvement relevé pour être gardé en compta : sans IBAN ni notes. */
export interface MouvementReleve { id: string; compte: string; le: string; montant: number; libelle: string; reference: string | null }

export type Releve =
  | { etat: 'non_branchee' }
  | { etat: 'erreur'; message: string }
  | { etat: 'ok'; mouvements: MouvementReleve[] };

/** Un mouvement gardé, et l'écriture de banque qui lui correspond (s'il est rapproché). */
export interface MouvementGarde {
  id: string; le: string; montant: number; libelle: string; reference: string | null;
  auto: boolean; ligne: string | null;
  ecriture: { id: string; numero: number; exercice: number; libelle: string; le: string; pieceRef: string | null; source: string } | null;
}

/** Une ligne de banque (512) de la compta qui n'a pas encore son mouvement. Montant : débit moins crédit. */
export interface LigneBanque { id: string; ecriture: string; numero: number; exercice: number; le: string; libelle: string; montant: number; pieceRef: string | null }

/** L'état du dernier relevé. */
export interface EtatReleve { releveLe: string | null; ajoutes: number; erreur: string | null; majLe: string }

/** Ce qu'on peut passer en compta depuis un mouvement sans pièce. */
export const NATURES_ENTREE = ['don', 'cotisation', 'subvention', 'recette'] as const;
export type NatureMouvement = (typeof NATURES_ENTREE)[number] | 'frais_bancaires';
export const LIBELLES_NATURE: Record<NatureMouvement, string> = {
  don: 'Un don', cotisation: 'Une cotisation', subvention: 'Une subvention', recette: 'Une autre recette', frais_bancaires: 'Des frais bancaires',
};
