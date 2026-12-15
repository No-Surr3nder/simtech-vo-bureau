export const SORTES_DOCUMENT = ['statuts', 'compte_rendu', 'attestation', 'assurance', 'banque', 'autre'] as const;
export type SorteDocument = (typeof SORTES_DOCUMENT)[number];

/** Le titre de chaque rayon de la page Documents, dans l'ordre. */
export const RAYONS: Record<SorteDocument, string> = {
  statuts: 'Statuts et règlement', compte_rendu: 'Comptes rendus', attestation: 'Attestations',
  assurance: 'Assurance', banque: 'Banque', autre: 'Autres documents',
};
export const LIBELLES_SORTE_DOCUMENT: Record<SorteDocument, string> = {
  statuts: 'Statuts', compte_rendu: 'Compte rendu', attestation: 'Attestation', assurance: 'Assurance', banque: 'Banque', autre: 'Autre',
};

export interface Document {
  id: string;
  titre: string;
  sorte: SorteDocument;
  le: string | null;
  nomFichier: string;
  typeMime: string | null;
  taille: number;
  ajouteLe: string;
}

/** 20 Mo par document (réglé sur le tiroir). */
export const TAILLE_MAX_DOCUMENT = 20 * 1024 * 1024;
