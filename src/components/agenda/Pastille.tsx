import { LIBELLES_SORTE, type SorteEvenement } from '@/lib/agenda/types';

/** La petite étiquette de couleur : Réunion, Formation, Absence, Échéance, ou À confirmer. */
export function Pastille({ sorte, aConfirmer = false }: { sorte: SorteEvenement | 'echeance'; aConfirmer?: boolean }) {
  return <span className={`pastille pastille-${aConfirmer ? 'a-confirmer' : sorte}`}>{aConfirmer ? 'À confirmer' : LIBELLES_SORTE[sorte]}</span>;
}
