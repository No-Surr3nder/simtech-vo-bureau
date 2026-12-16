/**
 * Le texte d'un mail, découpé pour une lecture confortable : paragraphes, titres, boutons
 * (« Réinitialiser le mot de passe »), liens propres, citations repliées, signature discrète.
 * Uniquement du texte : rien n'est jamais interprété comme du HTML. Sans réseau : testé seul.
 */

export type Morceau =
  | { sorte: 'texte'; texte: string }
  | { sorte: 'lien'; texte: string; url: string }
  | { sorte: 'mail'; texte: string }
  | { sorte: 'telephone'; texte: string; numero: string };

export type Bloc =
  | { sorte: 'paragraphe'; lignes: Morceau[][] }
  | { sorte: 'titre'; texte: string }
  | { sorte: 'bouton'; texte: string; url: string }
  | { sorte: 'liste'; elements: Morceau[][] }
  | { sorte: 'citation'; texte: string }
  | { sorte: 'signature'; lignes: Morceau[][] };

const INVISIBLES = /[͏­​-‏⁠﻿]/g;
const IMAGE = /\.(png|jpe?g|gif|webp|svg|bmp)(\?[^\s\]>)]*)?$/i;
/** Un lien écrit « [https://…] » ou « <https://…> » (versions texte des mails HTML). */
const LIEN_ENTOURE = /\s*[[<](https?:\/\/[^\s\]>]+)[\]>]/g;
const URL_NUE = /https?:\/\/[^\s<>"\]]+/g;

/** Le domaine d'une adresse, pour l'afficher : « exemple.fr ». */
export function domaine(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return url;
  }
}

/** Seules les adresses web http(s) deviennent des liens. */
function urlSure(url: string): string | null {
  const propre = url.replace(/[.,;:!?)]+$/, '');
  try {
    const u = new URL(propre);
    return u.protocol === 'https:' || u.protocol === 'http:' ? u.toString() : null;
  } catch {
    return null;
  }
}

/** Le texte nettoyé : sans caractères invisibles, sans liens d'images ni « [image: …] ». */
function nettoyer(texte: string): string {
  return texte
    .replace(/\r\n?/g, '\n')
    .replace(/ /g, ' ')
    .replace(INVISIBLES, '')
    .replace(/\[(image|cid):[^\]]*\]/gi, '')
    .replace(/[[<](https?:\/\/[^\s\]>]+)[\]>]/g, (tout, url: string) => (IMAGE.test(url) ? '' : tout))
    .split('\n')
    // « Chrome sur WindowsAdresse IP : … » (cases d'un tableau collées par l'expéditeur) : une ligne par rubrique.
    .flatMap((l) => (l.includes('://') ? [l] : l.split(RUBRIQUE_COLLEE)))
    .map((l) => l.replace(/\s+$/, ''))
    .join('\n');
}

/** Une rubrique « Mot : » collée à la fin de la précédente (un mot d'au moins trois lettres, ou un chiffre, juste avant). */
const RUBRIQUE_COLLEE = /(?<=[\p{L}\d]{2}\p{Ll}|\d)(?=\p{Lu}[\p{L}'’ -]{2,30}?\s?:\s)/u;

const MAIL = /[\w.+-]+@[\w-]+(\.[\w-]+)+/g;
const TELEPHONE = /(?<![\d+])(?:\+33\s?|0)[1-9](?:[\s.]?\d{2}){4}(?!\d)/g;

/** Une ligne en morceaux : texte, liens web, adresses mail, numéros de téléphone. */
export function morceaux(ligne: string): Morceau[] {
  // D'abord les liens entourés : « libellé [https://…] » → le lien, montré par son domaine.
  const sortie: Morceau[] = [];
  const pousserTexte = (t: string) => {
    if (!t) return;
    // Dans le texte : adresses web nues, mails, téléphones.
    const reperes: { debut: number; fin: number; m: Morceau }[] = [];
    for (const r of t.matchAll(URL_NUE)) {
      const url = urlSure(r[0]);
      const brut = r[0].replace(/[.,;:!?)]+$/, '');
      if (url) reperes.push({ debut: r.index!, fin: r.index! + brut.length, m: { sorte: 'lien', texte: domaine(url), url } });
    }
    const libre = (i: number, j: number) => !reperes.some((x) => i < x.fin && j > x.debut);
    for (const r of t.matchAll(MAIL)) {
      if (libre(r.index!, r.index! + r[0].length)) reperes.push({ debut: r.index!, fin: r.index! + r[0].length, m: { sorte: 'mail', texte: r[0].toLowerCase() } });
    }
    for (const r of t.matchAll(TELEPHONE)) {
      if (libre(r.index!, r.index! + r[0].length)) {
        const chiffres = r[0].replace(/[\s.]/g, '');
        reperes.push({ debut: r.index!, fin: r.index! + r[0].length, m: { sorte: 'telephone', texte: r[0], numero: chiffres.startsWith('0') ? `+33${chiffres.slice(1)}` : chiffres } });
      }
    }
    reperes.sort((a, b) => a.debut - b.debut);
    let i = 0;
    for (const x of reperes) {
      if (x.debut > i) sortie.push({ sorte: 'texte', texte: t.slice(i, x.debut) });
      sortie.push(x.m);
      i = x.fin;
    }
    if (i < t.length) sortie.push({ sorte: 'texte', texte: t.slice(i) });
  };
  let i = 0;
  for (const r of ligne.matchAll(LIEN_ENTOURE)) {
    const url = urlSure(r[1]);
    pousserTexte(ligne.slice(i, r.index!));
    if (url) sortie.push({ sorte: 'lien', texte: domaine(url), url });
    i = r.index! + r[0].length;
  }
  pousserTexte(ligne.slice(i));
  // Deux morceaux de texte côte à côte : on les réunit.
  return sortie.reduce<Morceau[]>((acc, m) => {
    const dernier = acc.at(-1);
    if (dernier?.sorte === 'texte' && m.sorte === 'texte') dernier.texte += m.texte;
    else acc.push({ ...m });
    return acc;
  }, []);
}

const estTitre = (l: string) => {
  const lettres = l.replace(/[^\p{L}]/gu, '');
  return lettres.length >= 8 && lettres === lettres.toUpperCase() && lettres !== lettres.toLowerCase() && l.length <= 120 && !/[.,;]$/.test(l);
};
const PUCE = /^\s*(?:[*•·‣◦–-]|\d{1,2}[.)])\s+/;

/**
 * Les lignes coupées à 72-80 caractères par l'expéditeur sont recollées quand la suivante commence
 * par une minuscule (« … la localisation est / basée sur l'adresse … »).
 */
function recoller(lignes: string[]): string[] {
  const sortie: string[] = [];
  for (const l of lignes) {
    const avant = sortie.at(-1);
    // « Libellé » puis, seule sur la ligne suivante, son adresse « [https://…] » : une seule ligne.
    if (avant !== undefined && /^[[<]https?:\/\/[^\s\]>]+[\]>]$/.test(l.trim())) {
      sortie[sortie.length - 1] = `${avant.trimEnd()} ${l.trim()}`;
      continue;
    }
    if (avant !== undefined && /^\p{Ll}/u.test(l.trim()) && !PUCE.test(l) && avant.trim().length >= 30 && !/[:.!?]$/.test(avant.trim())) {
      sortie[sortie.length - 1] = `${avant.trimEnd()} ${l.trim()}`;
    } else {
      sortie.push(l);
    }
  }
  return sortie;
}

const cle = (t: string) => t.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');

/** Le texte d'un mail en blocs prêts à afficher. */
export function lireCorps(texte: string): Bloc[] {
  const lignes = nettoyer(texte).split('\n');
  // La signature : après « -- » (la marque d'usage), on lit plus discrètement.
  const tiret = lignes.findIndex((l, i) => i > 0 && /^--\s?$/.test(l));
  const corps = tiret > 0 ? lignes.slice(0, tiret) : lignes;
  const signature = tiret > 0 ? lignes.slice(tiret + 1) : [];

  // Paragraphes (séparés par une ligne vide), citations « > » à part.
  const paquets: { cite: boolean; lignes: string[] }[] = [];
  let courant: { cite: boolean; lignes: string[] } | null = null;
  for (const l of corps) {
    if (!l.trim()) {
      courant = null;
      continue;
    }
    const cite = /^\s*>/.test(l);
    if (courant && courant.cite === cite) courant.lignes.push(l);
    else {
      courant = { cite, lignes: [l] };
      paquets.push(courant);
    }
  }
  const pleins = paquets;

  // Un paragraphe répété plus loin (l'aperçu caché des lettres d'information) : on garde le dernier.
  const cles = pleins.map((p) => cle(p.lignes.join(' ')));
  const garder = pleins.filter((_, i) => cles[i].length < 10 || !cles.slice(i + 1).includes(cles[i]));

  const blocs: Bloc[] = [];
  for (const p of garder) {
    if (p.cite) {
      blocs.push({ sorte: 'citation', texte: p.lignes.map((l) => l.replace(/^\s*>\s?/, '')).join('\n') });
      continue;
    }
    const lignesP = recoller(p.lignes);
    const seule = lignesP.length === 1 ? lignesP[0].trim() : null;
    const bouton = seule?.match(/^(.{2,80}?)\s*[[<](https?:\/\/[^\s\]>]+)[\]>]$/);
    const urlBouton = bouton ? urlSure(bouton[2]) : null;
    if (bouton && urlBouton && !/https?:\/\//.test(bouton[1])) {
      blocs.push({ sorte: 'bouton', texte: bouton[1].replace(/[:\s]+$/, ''), url: urlBouton });
    } else if (seule && estTitre(seule)) {
      blocs.push({ sorte: 'titre', texte: seule });
    } else if (lignesP.every((l) => PUCE.test(l))) {
      blocs.push({ sorte: 'liste', elements: lignesP.map((l) => morceaux(l.replace(PUCE, '').trim())) });
    } else {
      blocs.push({ sorte: 'paragraphe', lignes: lignesP.map((l) => morceaux(l.trim())) });
    }
  }
  const sig = recoller(signature.filter((l) => l.trim())).map((l) => morceaux(l.trim()));
  if (sig.length) blocs.push({ sorte: 'signature', lignes: sig });
  return blocs;
}

/** Une ligne d'aperçu, pour les listes : sans adresses web, sans liens entre crochets. */
export function apercuCorps(texte: string, longueur = 140): string {
  const ligne = nettoyer(texte)
    .replace(LIEN_ENTOURE, '')
    .replace(URL_NUE, '')
    .replace(/^\s*>.*$/gm, '')
    .replace(/\s+/g, ' ')
    .trim();
  return ligne.length > longueur ? `${ligne.slice(0, longueur - 1).trimEnd()}…` : ligne;
}
