/** Ce qui se décide sans réseau pour une pièce jointe : laquelle, comment l'ouvrir, sous quel nom la ranger. */

export interface PieceDecodee { filename?: string; contentType: string; size: number; related?: boolean; contentDisposition?: string; content: Buffer }

/** Les pièces jointes « vraies », dans l'ordre du relevé (le même filtre : ni images du texte, ni pièces en ligne). */
export function piecesVisibles<T extends Omit<PieceDecodee, 'content'>>(pieces: T[]): T[] {
  return pieces.filter((p) => !p.related && p.contentDisposition !== 'inline').slice(0, 30);
}

/** Les types qu'un navigateur ouvre sans danger dans l'appli ; le reste se télécharge. */
const S_OUVRENT = ['application/pdf', 'image/png', 'image/jpeg', 'image/gif', 'image/webp', 'text/plain'];
export const sOuvreDansLAppli = (type: string) => S_OUVRENT.includes(type.toLowerCase().split(';')[0]!.trim());

/** Au-delà, une pièce jointe n'est ni ouverte ni rangée : on la récupère dans la boîte. */
export const TAILLE_MAX_PIECE = 25 * 1024 * 1024;

/**
 * Une page de l'appli ne renvoie pas plus de 4,5 Mo (limite de Vercel) : au-delà, la pièce s'ouvre une
 * fois rangée dans le dossier (le tiroir la sert directement).
 */
export const TAILLE_MAX_DIRECTE = 4 * 1024 * 1024;

/** Où en est une pièce jointe, pour l'écran : ce qu'on peut en faire, sans réseau. */
export interface EtatPiece {
  /** Rangée dans le dossier : le fichier du dossier. */
  rangee: string | null;
  /** S'ouvre (ou se télécharge) depuis l'appli. */
  accessible: boolean;
  /** Peut se ranger dans le dossier du mail. */
  rangeable: boolean;
  /** Ce qui empêche, en une phrase, quand rien n'est possible. */
  raison: string | null;
}

export function etatPiece(p: { taille: number }, ctx: { rangee: string | null; dossier: boolean; boiteDUnAutre: string | null }): EtatPiece {
  if (ctx.rangee) return { rangee: ctx.rangee, accessible: true, rangeable: false, raison: null };
  if (ctx.boiteDUnAutre) return { rangee: null, accessible: false, rangeable: false, raison: `Dans la boîte de ${ctx.boiteDUnAutre}.` };
  if (p.taille > TAILLE_MAX_PIECE) return { rangee: null, accessible: false, rangeable: false, raison: 'Trop lourde pour l’appli : ouvre-la dans la boîte mail.' };
  const accessible = p.taille <= TAILLE_MAX_DIRECTE;
  return {
    rangee: null, accessible, rangeable: ctx.dossier,
    raison: accessible ? null : ctx.dossier ? 'Lourde : range-la dans le dossier pour l’ouvrir.' : 'Lourde : range le mail dans un dossier pour l’ouvrir.',
  };
}

/** La clé d'une pièce rangée : le mail et le rang de la pièce (deux « Scan.pdf » ne se confondent pas). */
export const clePiece = (mail: string, rang: number) => `${mail}#${rang}`;
/** Les premières pièces rangées n'ont pas leur rang : on les retrouve par leur nom. */
export const clePieceParNom = (mail: string, nom: string) => `${mail}:${nomDeFichierSur(nom)}`;

/** Le fichier rangé pour cette pièce, s'il existe. */
export const pieceRangee = (rangees: Map<string, string>, mail: string, rang: number, nom: string) =>
  rangees.get(clePiece(mail, rang)) ?? rangees.get(clePieceParNom(mail, nom)) ?? null;

/**
 * Un nom de fichier sûr pour le tiroir : ni barre oblique, ni caractère de contrôle, 120 caractères
 * au plus en gardant l'extension. Jamais vide.
 */
export function nomDeFichierSur(nom: string | undefined): string {
  const propre = (nom ?? '').normalize('NFC').replace(/[\u0000-\u001f\u007f/\\]+/g, ' ').replace(/\s+/g, ' ').replace(/^[.\s]+/, '').trim();
  if (!propre) return 'piece-jointe';
  if (propre.length <= 120) return propre;
  const point = propre.lastIndexOf('.');
  const ext = point > 0 && propre.length - point <= 10 ? propre.slice(point) : '';
  return `${propre.slice(0, 120 - ext.length).trim()}${ext}`;
}

/** L'en-tête Content-Disposition, avec un nom lisible partout (ASCII de secours et UTF-8). */
export function dispositionFichier(nom: string, telecharger: boolean): string {
  const ascii = nom.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^\x20-\x7e]/g, '_').replace(/["\\]/g, '_');
  return `${telecharger ? 'attachment' : 'inline'}; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(nom)}`;
}

/** Une partie de mail telle que l'IMAP la décrit (BODYSTRUCTURE), sans télécharger le mail. */
export interface PartieMail {
  type: string; size?: number; encoding?: string; disposition?: string;
  parameters?: Record<string, string>; dispositionParameters?: Record<string, string>;
  childNodes?: PartieMail[];
}

/**
 * Les pièces jointes d'un mail d'après sa structure, comme le relevé les verrait dans le mail entier
 * (ni pièces en ligne, ni images du texte) : pour un mail trop gros pour être lu en entier au relevé.
 * La taille est celle du fichier (une pièce en base 64 pèse 4/3 de plus dans le mail).
 */
export function piecesDeStructure(racine: PartieMail): { nom: string; type: string; taille: number }[] {
  const pieces: { nom: string; type: string; taille: number }[] = [];
  const parcourir = (n: PartieMail, parent: string | null) => {
    if (n.childNodes?.length) {
      for (const enfant of n.childNodes) parcourir(enfant, n.type.toLowerCase());
      return;
    }
    const nom = n.dispositionParameters?.filename ?? n.parameters?.name;
    const disposition = n.disposition?.toLowerCase();
    const texte = n.type.toLowerCase().startsWith('text/') && !nom;
    if (disposition === 'inline' || parent === 'multipart/related' || texte || (!nom && disposition !== 'attachment')) return;
    const taille = n.encoding?.toLowerCase() === 'base64' ? Math.floor(((n.size ?? 0) * 3) / 4) : n.size ?? 0;
    pieces.push({ nom: (nom ?? 'pièce jointe').slice(0, 200), type: n.type.toLowerCase().slice(0, 100), taille });
  };
  parcourir(racine, null);
  return pieces.slice(0, 30);
}
