/** Sans accents ni majuscules, comme la recherche de la base (« Écureuil » = « ecureuil »). */
export function sansAccent(texte: string): string {
  return texte.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
}

/** Les mots cherchés : deux lettres au moins, six mots au plus (comme la base). */
export function motsCherches(q: string): string[] {
  return sansAccent(q).split(/\s+/).filter((m) => m.length >= 2).slice(0, 6);
}

export interface Morceau { texte: string; trouve: boolean }

/** Découpe le texte pour mettre en gras les mots trouvés, accents compris (« zèbre » pour « zebre »). */
export function surligner(texte: string, q: string): Morceau[] {
  const mots = motsCherches(q);
  if (!texte || mots.length === 0) return texte ? [{ texte, trouve: false }] : [];
  // Texte simplifié, et pour chaque caractère simplifié, sa place dans le texte d'origine.
  let simple = '';
  const origine: number[] = [];
  Array.from(texte).reduce((position, caractere) => {
    const s = sansAccent(caractere);
    for (let i = 0; i < s.length; i += 1) origine.push(position);
    simple += s;
    return position + caractere.length;
  }, 0);
  const marque = new Array<boolean>(texte.length).fill(false);
  for (const mot of mots) {
    for (let i = simple.indexOf(mot); i !== -1; i = simple.indexOf(mot, i + 1)) {
      const debut = origine[i];
      const finSimple = i + mot.length;
      const fin = finSimple < origine.length ? origine[finSimple] : texte.length;
      for (let j = debut; j < fin; j += 1) marque[j] = true;
    }
  }
  const morceaux: Morceau[] = [];
  for (let i = 0; i < texte.length; i += 1) {
    const dernier = morceaux.at(-1);
    if (dernier && dernier.trouve === marque[i]) dernier.texte += texte[i];
    else morceaux.push({ texte: texte[i], trouve: marque[i] });
  }
  return morceaux;
}

/** Un long message réduit autour du premier mot trouvé : « … le devis du SDIS est prêt … ». */
export function extrait(texte: string, q: string, longueur = 96): string {
  const propre = texte.replace(/\s+/g, ' ').trim();
  if (propre.length <= longueur) return propre;
  const mots = motsCherches(q);
  const simple = sansAccent(propre);
  const positions = mots.map((m) => simple.indexOf(m)).filter((p) => p >= 0);
  const premier = positions.length ? Math.min(...positions) : 0;
  const debut = Math.max(0, Math.min(premier - Math.floor(longueur / 3), propre.length - longueur));
  const morceau = propre.slice(debut, debut + longueur).trim();
  return `${debut > 0 ? '… ' : ''}${morceau}${debut + longueur < propre.length ? ' …' : ''}`;
}
