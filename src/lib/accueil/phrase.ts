/**
 * Un « point à régler » : la forme unique que chaque espace fournira (dossiers, messages,
 * argent…). L'accueil, les pastilles, les notifications et le résumé du lundi liront tous
 * cette même liste, pour ne jamais se contredire.
 */
export interface PointARegler {
  id: string;
  titre: string;
  detail?: string;
  /** moi : c'est à la personne connectée ; a_prendre : personne ne s'en occupe ; autres : on attend quelqu'un d'autre. */
  pour: 'moi' | 'a_prendre' | 'autres';
  echeance?: string;
  /** Où le régler, quand ce n'est pas la page de son espace. */
  lien?: string;
}

const NOMBRES = ['zéro', 'une', 'deux', 'trois', 'quatre', 'cinq', 'six', 'sept', 'huit', 'neuf', 'dix', 'onze', 'douze'];

/** « une », « deux »… jusqu'à douze, puis en chiffres. Au féminin : « une chose ». */
export function nombreEnLettres(n: number): string {
  return n >= 0 && n < NOMBRES.length ? NOMBRES[n] : String(n);
}

const majuscule = (texte: string) => texte.charAt(0).toUpperCase() + texte.slice(1);

/** La phrase d'accueil : un fait, jamais une opinion. */
export function phraseAccueil(points: PointARegler[]): { principal: string; suite?: string } {
  if (points.length === 0) return { principal: 'Rien à régler aujourd’hui.' };

  const total = points.length;
  const principal = `${majuscule(nombreEnLettres(total))} ${total > 1 ? 'choses' : 'chose'} à régler.`;
  const pourMoi = points.filter((p) => p.pour === 'moi').length;
  const aPrendre = points.filter((p) => p.pour === 'a_prendre').length;

  const morceaux: string[] = [];
  if (pourMoi > 0) morceaux.push(`${nombreEnLettres(pourMoi)} pour toi`);
  if (aPrendre > 0) morceaux.push(`${nombreEnLettres(aPrendre)} à prendre`);
  if (morceaux.length === 0) return { principal, suite: 'Rien pour toi.' };
  if (morceaux.length === 1 && pourMoi === total) {
    return { principal, suite: total === 1 ? 'Pour toi.' : 'Toutes pour toi.' };
  }
  return { principal, suite: `${majuscule(morceaux.join(', '))}.` };
}
