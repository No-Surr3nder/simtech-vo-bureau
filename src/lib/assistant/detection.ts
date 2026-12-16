import { sansAccent } from '@/lib/recherche/texte';

/** Les débuts de phrase qui demandent quelque chose plutôt qu'ils ne cherchent un mot. */
const DEBUTS = [
  'ou en est', 'ou en sont', 'ou est', 'ou sont', 'quand', 'combien', 'qui ', 'quel', 'quelle', 'quels', 'quelles', 'comment', 'pourquoi',
  'est-ce', 'est ce', 'qu\'est', 'qu’est', 'que ', 'quoi', 'y a-t-il', 'y a t il', 'a-t-on', 'a t on', 'ai-je', 'dois-je', 'peux-tu', 'peux tu',
  'resume', 'explique', 'liste', 'montre', 'donne', 'dis-moi', 'dis moi', 'trouve-moi', 'prepare', 'redige', 'ecris', 'fais',
  'qu\'avait', 'qu’avait', 'qu\'a', 'qu’a', 'rappelle',
];

/**
 * La saisie ressemble-t-elle à une question ou à une demande ? Alors « Demander à l'assistant »
 * passe en tête des propositions ; sinon il reste disponible, en bas.
 */
export function ressembleAUneQuestion(saisie: string): boolean {
  const t = sansAccent(saisie.trim()).replace(/\s+/g, ' ');
  if (t.length < 3) return false;
  if (t.endsWith('?')) return true;
  if (DEBUTS.some((d) => t.startsWith(d))) return true;
  // Une phrase de cinq mots ou plus : c'est rarement un nom à chercher.
  return t.split(' ').length >= 5;
}
