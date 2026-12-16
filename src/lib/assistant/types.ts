/** Une source citée par l'assistant : un élément de l'appli que la personne peut ouvrir. */
export interface Source {
  /** « S1 », « S2 »… : l'assistant écrit [S1] dans sa réponse. */
  id: string;
  sorte: 'dossier' | 'devis' | 'facture' | 'avoir' | 'mail' | 'client' | 'contact' | 'tache' | 'evenement' | 'message' | 'discussion' | 'membre' | 'session' | 'point' | 'argent';
  titre: string;
  /** Une page de l'appli (toujours un chemin interne, jamais une adresse extérieure). */
  lien: string;
  detail?: string | null;
}

/** Ce que le serveur envoie pendant qu'il répond (une ligne JSON par évènement). */
export type EvenementAssistant =
  | { type: 'etape'; texte: string }
  | { type: 'texte'; texte: string }
  | { type: 'sources'; sources: Source[] }
  | { type: 'fin' }
  | { type: 'erreur'; texte: string };

/** Un échange déjà fait, renvoyé pour la question suivante (texte seulement). */
export interface Echange { question: string; reponse: string }

export const LIMITES_ASSISTANT = { question: 1000, reponse: 6000, historique: 6 } as const;
