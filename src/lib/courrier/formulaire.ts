/**
 * Les demandes arrivées par le formulaire de contact de simtech-vo.fr. Le site envoie à contact@ un
 * mail dont le texte range chaque rubrique sur sa ligne (« Prénom : … », « Structure : … ») : on les
 * relit pour préremplir la fiche de contact. Rien n'est enregistré sans un geste d'un membre.
 * Sans réseau : testé seul.
 */

export interface DemandeSite {
  prenom: string | null;
  nom: string;
  email: string;
  telephone: string | null;
  grade: string | null;
  structure: string | null;
  fonction: string | null;
  commune: string | null;
  /** « Demander une présentation », « Formation (agents ou formateurs) »… */
  objet: string | null;
  /** Le site l'a signalé « À VÉRIFIER » (lien, adresse jetable) : possible hameçonnage. */
  suspect: boolean;
}

const PIED = 'Envoyé depuis le formulaire de simtech-vo.fr';
const VIDE = /^\(non précisée?\)$/i;

/** Un mail du formulaire : l'objet commence par « [Site] » et le texte se termine par la mention du site. */
export function estDemandeSite(objet: string, texte: string): boolean {
  return /^\[Site\]/.test(objet.trim()) && texte.includes(PIED);
}

/** Les rubriques du mail, ou null si ce n'est pas une demande du formulaire. */
export function lireDemandeSite(objet: string, texte: string): DemandeSite | null {
  if (!estDemandeSite(objet, texte)) return null;
  const rubriques = new Map<string, string>();
  const lignes = texte.replace(/\r\n?/g, '\n').split('\n');
  // Les rubriques commencent à « Objet : » (un message suspect a d'abord un avertissement) et
  // s'arrêtent à la première ligne vide : le message de la personne suit.
  const debut = Math.max(0, lignes.findIndex((l) => l.startsWith('Objet : ')));
  for (const ligne of lignes.slice(debut)) {
    if (!ligne.trim()) break;
    const m = ligne.match(/^([A-Za-zÀ-ÿ -]{2,30}?) : (.*)$/);
    if (m && !rubriques.has(m[1])) rubriques.set(m[1], m[2].trim());
  }
  const valeur = (cle: string, max: number) => {
    const v = rubriques.get(cle)?.replace(/\s+/g, ' ').trim() ?? '';
    return v && !VIDE.test(v) ? v.slice(0, max) : null;
  };
  const email = valeur('E-mail', 200)?.toLowerCase() ?? null;
  let nom = valeur('Nom', 120);
  let prenom = valeur('Prénom', 60);
  if (!email || !nom || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return null;
  // Ancien formulaire : « Nom et prénom » dans une seule case. Le dernier mot va au nom.
  if (!prenom) {
    const mots = nom.split(' ');
    if (mots.length > 1) {
      nom = mots.pop()!;
      prenom = mots.join(' ');
    }
  }
  const telephone = valeur('Téléphone', 30);
  return {
    prenom: prenom?.slice(0, 60) ?? null,
    nom: nom.slice(0, 80),
    email,
    telephone: telephone && /^[0-9 +().-]{6,30}$/.test(telephone) ? telephone : null,
    grade: valeur('Grade', 60),
    structure: valeur('Structure', 120),
    fonction: valeur('Fonction', 120),
    commune: valeur('Commune', 120),
    objet: valeur('Objet', 120),
    suspect: objet.includes('[À VÉRIFIER]'),
  };
}

/** Les paramètres d'adresse pour préremplir un formulaire de l'appli (les champs vides sont omis). */
export function parametres(champs: Record<string, string | null | undefined>): string {
  const p = new URLSearchParams();
  for (const [cle, v] of Object.entries(champs)) if (v) p.set(cle, v);
  return p.toString();
}
