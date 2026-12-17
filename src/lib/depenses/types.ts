export const CATEGORIES_DEPENSE = ['materiel', 'fournitures', 'assurance', 'abonnements', 'communication', 'banque', 'telecom', 'honoraires',
  'location', 'deplacements', 'receptions', 'autre'] as const;
export type CategorieDepense = (typeof CATEGORIES_DEPENSE)[number];
export const LIBELLES_DEPENSE: Record<CategorieDepense, string> = {
  materiel: 'Matériel', fournitures: 'Fournitures de bureau', assurance: 'Assurance', abonnements: 'Abonnements, logiciels, site',
  communication: 'Communication, impression', banque: 'Frais bancaires', telecom: 'Téléphone, poste', honoraires: 'Honoraires (comptable…)',
  location: 'Location (salle, véhicule)', deplacements: 'Déplacements', receptions: 'Réceptions', autre: 'Autre',
};

export const MOYENS_PAIEMENT = ['carte', 'virement', 'prelevement', 'cheque', 'especes'] as const;
export type MoyenPaiement = (typeof MOYENS_PAIEMENT)[number];
export const LIBELLES_MOYEN: Record<MoyenPaiement, string> = { carte: 'Carte', virement: 'Virement', prelevement: 'Prélèvement', cheque: 'Chèque', especes: 'Espèces' };

/** Une dépense payée par l'asso, avec la facture du fournisseur (tiroir « depenses ») ou la raison de son absence. */
export interface Depense {
  id: string;
  fournisseur: string;
  objet: string;
  categorie: CategorieDepense;
  montant: number;
  le: string;
  reference: string | null;
  justificatif: string | null;
  sansJustificatif: string | null;
  payeeLe: string | null;
  moyen: MoyenPaiement | null;
  note: string | null;
  creePar: { id: string; prenom: string };
}

/** 20 Mo : la limite du tiroir ; une photo est réduite sur l'appareil. */
export const TAILLE_MAX_FACTURE = 20 * 1024 * 1024;
