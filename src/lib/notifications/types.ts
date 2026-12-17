export const CATEGORIES = ['dossiers', 'courrier', 'taches', 'agenda', 'messages', 'frais'] as const;
export type Categorie = (typeof CATEGORIES)[number];

export const LIBELLES_CATEGORIE: Record<Categorie, string> = { dossiers: 'Dossiers', courrier: 'Courrier', taches: 'Tâches', agenda: 'Agenda', messages: 'Messages', frais: 'Frais' };

/** Ce qui sonne sur tes appareils, par sorte de notification. */
export const DETAILS_CATEGORIE: Record<Categorie, string> = {
  dossiers: 'Un dossier pour toi, à prendre, passé, une note laissée',
  courrier: 'Un mail de ton dossier, ou que personne n’a pris',
  taches: 'Une tâche pour toi, à prendre, finie, un mot laissé',
  agenda: 'Réunion ou formation ajoutée, déplacée, annulée ; rappel la veille',
  messages: 'Un message dans tes discussions',
  frais: 'Un frais à rembourser (trésorier, administrateurs), ou le tien remboursé',
};

export interface Notification {
  id: string;
  categorie: Categorie;
  titre: string;
  texte: string | null;
  lien: string;
  /** Plusieurs messages d'une même discussion tiennent dans une seule notification. */
  nombre: number;
  /** Dernière mise à jour. */
  le: string;
  lue: boolean;
}

export interface Preferences {
  telephone: Record<Categorie, boolean>;
  /** Rien ne sonne de 21 h à 7 h, ni le dimanche. */
  heuresCalmes: boolean;
}

export const PREFERENCES_PAR_DEFAUT: Preferences = { telephone: { dossiers: true, courrier: true, taches: true, agenda: true, messages: true, frais: true }, heuresCalmes: true };

export interface Appareil { endpoint: string; nom: string; le: string }
