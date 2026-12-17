import { montantFichier } from '@/lib/compta/export';

/** Les trois sortes de pièces numérotées, et leur série (D-2026-001, F-2026-001, A-2026-001). */
export type SortePiece = 'devis' | 'facture' | 'avoir';
export const SERIES: Record<SortePiece, 'D' | 'F' | 'A'> = { devis: 'D', facture: 'F', avoir: 'A' };
export const NOMS_SORTE: Record<SortePiece, { un: string; dossier: string }> = {
  devis: { un: 'Devis', dossier: 'Devis' }, facture: { un: 'Facture', dossier: 'Factures' }, avoir: { un: 'Avoir', dossier: 'Avoirs' },
};

/** Une pièce du registre : numérotée, donc validée, gardée 10 ans. Un avoir compte en négatif. */
export interface PieceRegistre {
  sorte: SortePiece; id: string; numero: string; emisLe: string | null; client: string; objet: string;
  montant: number; etat: string; empreinte: string | null;
}

/** Une série contrôlée : combien de pièces, le dernier numéro donné, et ceux qui manquent. */
export interface ControleSerie { sorte: SortePiece; serie: string; nombre: number; dernier: number; manquants: string[] }

export const numeroDe = (serie: string, annee: number, n: number) => `${serie}-${annee}-${String(n).padStart(3, '0')}`;
const rangDe = (numero: string) => Number(numero.split('-')[2]);

/**
 * La numérotation continue : chaque numéro de 1 au dernier donné (compteur de la base) doit avoir sa pièce.
 * Un manque, c'est un trou : il se signale, il ne se comble pas.
 */
export function controlerSerie(sorte: SortePiece, annee: number, numeros: string[], dernierCompteur: number): ControleSerie {
  const serie = SERIES[sorte];
  const presents = new Set(numeros.filter((n) => n.startsWith(`${serie}-${annee}-`)).map(rangDe));
  const dernier = Math.max(dernierCompteur, ...presents, 0);
  const manquants: string[] = [];
  for (let n = 1; n <= dernier; n++) if (!presents.has(n)) manquants.push(numeroDe(serie, annee, n));
  return { sorte, serie, nombre: presents.size, dernier, manquants };
}

/** Les totaux de l'année : facturé (factures), annulé (avoirs), net ; et ce qui a été devisé. */
export function totauxRegistre(pieces: PieceRegistre[]) {
  const somme = (s: SortePiece) => Math.round(pieces.filter((p) => p.sorte === s).reduce((t, p) => t + p.montant, 0) * 100) / 100 + 0;
  const facture = somme('facture');
  const avoirs = somme('avoir');
  return { devis: somme('devis'), facture, avoirs, net: Math.round((facture + avoirs) * 100) / 100 + 0 };
}

const cellule = (v: string) => (/[;"\r\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
const dateFr = (iso: string | null) => (iso ? iso.split('-').reverse().join('/') : '');

/** Le registre en tableur (Excel français : point-virgule, virgule décimale, UTF-8 avec BOM). */
export function registreTableur(pieces: PieceRegistre[]): string {
  const entete = ['Pièce', 'Numéro', 'Date', 'Client', 'Objet', 'Montant', 'État', 'Empreinte SHA-256 du PDF'];
  const rangs = pieces.map((p) => [
    NOMS_SORTE[p.sorte].un, p.numero, dateFr(p.emisLe), p.client, p.objet, montantFichier(p.montant), p.etat, p.empreinte ?? '',
  ].map(cellule).join(';'));
  return '\ufeff' + [entete.join(';'), ...rangs].join('\r\n') + '\r\n';
}

/** Le chemin d'une pièce dans l'archive : « Factures/F-2026-001 SDIS 77.pdf » (sans caractère gênant). */
export function cheminDansArchive(p: Pick<PieceRegistre, 'sorte' | 'numero' | 'client'>): string {
  const client = p.client.normalize('NFC').replace(/[\\/:*?"<>|\u0000-\u001f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 50);
  return `${NOMS_SORTE[p.sorte].dossier}/${p.numero}${client ? ` ${client}` : ''}.pdf`;
}

/** L'adresse du PDF d'une pièce (servi par l'appli, empreinte vérifiée), et de sa page. */
export const pdfDe = (p: Pick<PieceRegistre, 'sorte' | 'id'>) => `/${p.sorte === 'facture' ? 'factures' : p.sorte === 'avoir' ? 'avoirs' : 'devis'}/${p.id}/pdf`;
export const pageDe = (p: Pick<PieceRegistre, 'sorte' | 'id'>) => `/${p.sorte === 'facture' ? 'factures' : p.sorte === 'avoir' ? 'avoirs' : 'devis'}/${p.id}`;
