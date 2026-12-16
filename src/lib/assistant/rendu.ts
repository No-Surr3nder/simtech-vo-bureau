import type { Source } from './types';

/** Un morceau de ligne : du texte (en gras ou non) ou un renvoi numéroté vers une source. */
export type Morceau = { sorte: 'texte'; texte: string; gras: boolean } | { sorte: 'renvoi'; numero: number; source: Source };
export type Bloc = { sorte: 'paragraphe'; morceaux: Morceau[] } | { sorte: 'liste'; elements: Morceau[][] };

const RENVOI = /\[(S\d{1,3})\]/g;

/**
 * Les sources dans l'ordre où la réponse les cite, numérotées 1, 2, 3… Une source jamais citée
 * n'est pas montrée ; un renvoi vers une source inconnue est retiré.
 */
export function sourcesCitees(texte: string, sources: Source[]): Source[] {
  const parId = new Map(sources.map((s) => [s.id, s]));
  const vues: Source[] = [];
  for (const m of texte.matchAll(RENVOI)) {
    const s = parId.get(m[1]);
    if (s && !vues.includes(s)) vues.push(s);
  }
  return vues;
}

function morceaux(ligne: string, numeros: Map<string, number>, parId: Map<string, Source>): Morceau[] {
  const sortie: Morceau[] = [];
  // Le gras « **…** » d'abord, puis les renvois dans chaque morceau.
  ligne.split(/(\*\*[^*]+\*\*)/g).forEach((bout) => {
    if (!bout) return;
    const gras = bout.startsWith('**') && bout.endsWith('**') && bout.length > 4;
    const texte = gras ? bout.slice(2, -2) : bout;
    let i = 0;
    for (const m of texte.matchAll(RENVOI)) {
      const source = parId.get(m[1]);
      // Une espace insécable avant le renvoi : il ne part jamais seul à la ligne. Un renvoi inconnu disparaît, son espace aussi.
      const avant = texte.slice(i, m.index).replace(/\s+$/, source && m.index! > 0 ? '\u00a0' : '');
      if (avant) sortie.push({ sorte: 'texte', texte: avant, gras });
      if (source) sortie.push({ sorte: 'renvoi', numero: numeros.get(m[1])!, source });
      i = m.index! + m[0].length;
    }
    if (i < texte.length) sortie.push({ sorte: 'texte', texte: texte.slice(i), gras });
  });
  return sortie;
}

/** La réponse en blocs : paragraphes et listes à puces, gras et renvois. Jamais de HTML. */
export function blocsDeReponse(texte: string, sources: Source[]): Bloc[] {
  const citees = sourcesCitees(texte, sources);
  const numeros = new Map(citees.map((s, i) => [s.id, i + 1]));
  const parId = new Map(sources.map((s) => [s.id, s]));
  const blocs: Bloc[] = [];
  for (const paquet of texte.replace(/\r\n?/g, '\n').split(/\n{2,}/)) {
    const lignes = paquet.split('\n').map((l) => l.trim()).filter(Boolean);
    // Une phrase suivie de puces (« Ce qui reste : » puis « - … ») : un paragraphe, puis une liste.
    let texteEnCours: string[] = [];
    let puces: string[] = [];
    const fermerTexte = () => {
      if (texteEnCours.length) blocs.push({ sorte: 'paragraphe', morceaux: texteEnCours.flatMap((l, i) => [...(i ? [{ sorte: 'texte' as const, texte: ' ', gras: false }] : []), ...morceaux(l.replace(/^#+\s*/, ''), numeros, parId)]) });
      texteEnCours = [];
    };
    const fermerPuces = () => {
      if (puces.length) blocs.push({ sorte: 'liste', elements: puces.map((l) => morceaux(l, numeros, parId)) });
      puces = [];
    };
    for (const l of lignes) {
      const puce = /^[-*•]\s+(.*)$/.exec(l);
      if (puce) { fermerTexte(); puces.push(puce[1]); } else { fermerPuces(); texteEnCours.push(l); }
    }
    fermerTexte();
    fermerPuces();
  }
  return blocs;
}
