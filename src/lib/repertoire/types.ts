/** Les rangements du répertoire. « client » : la personne est rattachée à une fiche client. */
export const CATEGORIES = ['client', 'pompier', 'partenaire', 'fabricant', 'fournisseur', 'institution', 'presse', 'autre'] as const;
export type Categorie = (typeof CATEGORIES)[number];

export const LIBELLES_CATEGORIE: Record<Categorie, { une: string; groupe: string; exemple: string }> = {
  client: { une: 'Client', groupe: 'Clients', exemple: 'Rattachée à la fiche d’un client' },
  pompier: { une: 'Pompier', groupe: 'Pompiers', exemple: 'Un collègue d’un SDIS qui n’est pas client' },
  partenaire: { une: 'Partenaire', groupe: 'Partenaires', exemple: 'Une association, un club, un formateur ami' },
  fabricant: { une: 'Marque', groupe: 'Marques', exemple: 'Un fabricant ou un distributeur de ventilateurs' },
  fournisseur: { une: 'Fournisseur', groupe: 'Fournisseurs', exemple: 'Matériel, impression, transport' },
  institution: { une: 'Institution', groupe: 'Institutions', exemple: 'École, ministère, mairie, préfecture' },
  presse: { une: 'Presse', groupe: 'Presse', exemple: 'Un journaliste, une revue' },
  autre: { une: 'Autre', groupe: 'Autres', exemple: 'Tout le reste' },
};

/** Une personne du répertoire. */
export interface Personne {
  id: string;
  categorie: Categorie;
  /** Sa fiche client, si elle est rattachée à un client. */
  client: { id: string; nom: string } | null;
  /** Hors client : sa structure (marque, école, SDIS non client…). */
  organisme: string | null;
  prenom: string | null;
  nom: string;
  grade: string | null;
  fonction: string | null;
  email: string | null;
  telephone: string | null;
  note: string | null;
  majLe: string;
}

/** Un mail échangé avec la personne (de contact@, ou de ma boîte). */
export interface Echange { id: string; sortant: boolean; objet: string; le: string; lien: string }

export const LONGUEURS = { prenom: 60, nom: 80, grade: 60, fonction: 120, organisme: 120, email: 200, telephone: 30, note: 500 } as const;
