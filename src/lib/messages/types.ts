import type { Personne } from '@/lib/taches/types';

export interface Message { id: string; fil: string; auteur: Personne; texte: string; le: string }

export interface Fil {
  id: string;
  titre: string;
  general: boolean;
  /** Les personnes de la discussion (vide pour « Général » : tout le bureau). */
  membres: Personne[];
  dernier: Message | null;
  nonLus: number;
}
