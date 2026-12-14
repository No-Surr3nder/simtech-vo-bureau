import { surligner } from '@/lib/recherche/texte';

/** Le texte, avec les mots cherchés en gras (accents compris). */
export function Surligne({ texte, q }: { texte: string; q: string }) {
  return <>{surligner(texte, q).map((m, i) => (m.trouve ? <mark key={i}>{m.texte}</mark> : <span key={i}>{m.texte}</span>))}</>;
}
