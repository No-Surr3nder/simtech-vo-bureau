/**
 * Le brouillon de réponse proposé par l'assistant : ce qui se calcule sans réseau, côté écran comme
 * côté serveur.
 */

const FORMULE = 'Bien cordialement,';

/** La signature du modèle de réponse : tout ce qui suit « Bien cordialement, ». */
export function signatureDuModele(modele: string): string {
  const i = modele.lastIndexOf(FORMULE);
  return i < 0 ? '' : modele.slice(i + FORMULE.length).replace(/^\s*\n/, '').trimEnd();
}

/**
 * Le brouillon complet : le texte de l'assistant (de « Bonjour » à « Bien cordialement, ») et la
 * signature de la personne. Si l'assistant a oublié la formule de fin, on l'ajoute.
 */
export function assemblerBrouillon(texteIA: string, modele: string): string {
  let corps = texteIA.replace(/\r\n?/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
  if (!corps) return modele;
  if (!corps.endsWith(FORMULE)) corps = `${corps}\n\n${FORMULE}`;
  const signature = signatureDuModele(modele);
  return signature ? `${corps}\n${signature}` : corps;
}

const A_COMPLETER = /\[à compléter[^\]]*\]/gi;

/** Les passages que l'assistant n'a pas pu remplir : la réponse ne part pas tant qu'il en reste. */
export function passagesACompleter(texte: string): string[] {
  return [...texte.matchAll(A_COMPLETER)].map((m) => m[0]);
}
