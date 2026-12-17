/** Une ligne d'écriture, avec son écriture (numéro, journal, date, pièce). */
export interface LigneCompta {
  id: string;
  ecriture: string;
  numero: number;
  journal: string;
  le: string;
  libelleEcriture: string;
  pieceRef: string | null;
  pieceLe: string | null;
  source: string;
  /** L'écriture a été annulée par une contre-passation. */
  annulee: boolean;
  /** L'écriture est elle-même une contre-passation. */
  contrepassation: boolean;
  /** Le jour où l'écriture a été passée (date de validation), à Paris. */
  valideLe: string;
  ordre: number;
  compte: string;
  tiers: string | null;
  tiersLibelle: string | null;
  libelle: string | null;
  debit: number;
  credit: number;
  lettre: string | null;
  lettreLe: string | null;
}

export interface Exercice { annee: number; debut: string; fin: string; closLe: string | null; dernierNumero: number }

/** Les écritures groupées : une écriture et ses lignes. */
export interface Ecriture {
  id: string;
  numero: number;
  journal: string;
  le: string;
  libelle: string;
  pieceRef: string | null;
  annulee: boolean;
  contrepassation: boolean;
  lignes: LigneCompta[];
}

export interface SoldeCompte { compte: string; libelle: string; debit: number; credit: number; solde: number }
export interface Poste { compte: string; libelle: string; montant: number }

export const JOURNAUX: Record<string, string> = { VE: 'Ventes', AC: 'Achats', BQ: 'Banque', OD: 'Opérations diverses', AN: 'À nouveaux' };
