export const SORTES = ['dossier', 'devis', 'facture', 'avoir', 'mail', 'client', 'contact', 'tache', 'evenement', 'message', 'discussion', 'membre'] as const;
export type Sorte = (typeof SORTES)[number];

/** Une trouvaille de la base, telle que la renvoie rechercher(). */
export interface Trouvaille { sorte: Sorte; id: string; titre: string; extrait: string | null; lien: string; le: string | null }

export const TITRES_GROUPE: Record<Sorte | 'aller', string> = {
  aller: 'Aller à',
  dossier: 'Dossiers',
  devis: 'Devis',
  facture: 'Factures',
  avoir: 'Avoirs',
  mail: 'Courrier',
  client: 'Clients',
  contact: 'Répertoire',
  tache: 'Tâches',
  evenement: 'Agenda',
  message: 'Messages',
  discussion: 'Discussions',
  membre: 'Membres',
};
