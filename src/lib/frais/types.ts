export const CATEGORIES_FRAIS = ['carburant', 'peage', 'repas', 'hebergement', 'transport', 'autre'] as const;
export type CategorieFrais = (typeof CATEGORIES_FRAIS)[number];
export const LIBELLES_FRAIS: Record<CategorieFrais, string> = {
  carburant: 'Carburant', peage: 'Péage', repas: 'Repas', hebergement: 'Hébergement', transport: 'Transport', autre: 'Autre',
};

/** « don » : le membre ne demande pas de remboursement, il laisse le frais à l'asso. */
export type EtatFrais = 'envoye' | 'rembourse' | 'refuse' | 'don';

/** Un frais avancé, avec son justificatif (photo ou PDF dans le tiroir « justificatifs »), ou la raison de son absence. */
export interface Frais {
  id: string;
  membre: { id: string; prenom: string };
  montant: number;
  categorie: CategorieFrais;
  le: string;
  session: { id: string; titre: string } | null;
  note: string | null;
  justificatif: string | null;
  /** Pourquoi il n'y a pas de justificatif (ticket perdu, péage sans ticket…). */
  sansJustificatif: string | null;
  etat: EtatFrais;
  envoyeLe: string;
  traitePar: string | null;
  remboursele: string | null;
  motifRefus: string | null;
}

/** 10 Mo : la limite du tiroir ; une photo est réduite avant l'envoi (bien moins). */
export const TAILLE_MAX_JUSTIFICATIF = 10 * 1024 * 1024;
