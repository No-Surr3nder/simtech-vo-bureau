import type { LigneCompta } from './types';

/** « 1200,00 » : montant d'un fichier comptable (virgule, sans séparateur de milliers). */
export const montantFichier = (n: number) => (Math.round(n * 100) / 100).toFixed(2).replace('.', ',');
/** « 20261231 » depuis « 2026-12-31 ». */
export const dateFec = (iso: string | null) => (iso ? iso.slice(0, 10).replaceAll('-', '') : '');

/** Le compte auxiliaire d'une ligne de tiers : C (client, 411), M (membre, 467), F (fournisseur, 401). */
export function compteAuxiliaire(l: Pick<LigneCompta, 'compte' | 'tiers'>): string {
  if (!l.tiers) return '';
  const lettre = l.compte.startsWith('411') ? 'C' : l.compte.startsWith('467') ? 'M' : l.compte.startsWith('401') ? 'F' : 'T';
  return lettre + l.tiers.replaceAll('-', '').slice(0, 8).toUpperCase();
}

/** Un champ de fichier : sur une ligne, sans le séparateur. */
const champ = (v: string | null | undefined, separateur: string) => (v ?? '').replace(/[\r\n\t]+/g, ' ').replaceAll(separateur, ' ').trim();

export const ENTETE_FEC = ['JournalCode', 'JournalLib', 'EcritureNum', 'EcritureDate', 'CompteNum', 'CompteLib', 'CompAuxNum', 'CompAuxLib',
  'PieceRef', 'PieceDate', 'EcritureLib', 'Debit', 'Credit', 'EcritureLet', 'DateLet', 'ValidDate', 'Montantdevise', 'Idevise'];

/**
 * Le fichier des écritures comptables (FEC) : 18 colonnes séparées par des tabulations, une ligne par ligne
 * d'écriture, dans l'ordre des numéros. Le format que lisent les logiciels des comptables.
 */
export function fichierFec(lignes: LigneCompta[], comptes: Map<string, string>, journaux: Map<string, string>): string {
  const triees = [...lignes].sort((a, b) => a.numero - b.numero || a.ordre - b.ordre);
  const rangs = triees.map((l) => [
    l.journal, journaux.get(l.journal) ?? l.journal, String(l.numero), dateFec(l.le), l.compte, comptes.get(l.compte) ?? l.compte,
    compteAuxiliaire(l), l.tiers ? (l.tiersLibelle ?? '') : '', l.pieceRef ?? `E${l.numero}`, dateFec(l.pieceLe ?? l.le),
    l.libelle ?? l.libelleEcriture, montantFichier(l.debit), montantFichier(l.credit), l.lettre ?? '', dateFec(l.lettreLe),
    dateFec(l.valideLe), '', '',
  ].map((v) => champ(v, '\t')).join('\t'));
  return [ENTETE_FEC.join('\t'), ...rangs].join('\r\n') + '\r\n';
}

/** Le nom du FEC : SIREN (9 premiers chiffres du SIRET), « FEC », date de clôture de l'exercice. */
export function nomFec(siret: string | null | undefined, fin: string): string {
  const siren = (siret ?? '').replace(/\D/g, '').slice(0, 9);
  return `${siren.length === 9 ? siren : ''}FEC${dateFec(fin)}.txt`;
}

// Les huit caractères où l'ISO 8859-15 diffère de l'ISO 8859-1.
const LATIN9: Record<string, number> = { '€': 0xa4, Š: 0xa6, š: 0xa8, Ž: 0xb4, ž: 0xb8, Œ: 0xbc, œ: 0xbd, Ÿ: 0xbe };
const REMPLACEMENTS: Record<string, string> = { '’': "'", '‘': "'", '“': '"', '”': '"', '–': '-', '—': '-', '…': '...', '\u202f': ' ', '\u00a0': ' ', '−': '-' };

/** Encode en ISO 8859-15 (le jeu de caractères attendu d'un FEC) ; un caractère absent devient « ? ». */
export function encoderLatin9(texte: string): Uint8Array {
  const octets: number[] = [];
  for (const brut of texte) {
    const c = REMPLACEMENTS[brut] ?? brut;
    for (const ch of c) {
      const code = ch.codePointAt(0) ?? 63;
      if (LATIN9[ch] !== undefined) octets.push(LATIN9[ch]);
      else if (code < 0x100 && ![0xa4, 0xa6, 0xa8, 0xb4, 0xb8, 0xbc, 0xbd, 0xbe].includes(code)) octets.push(code);
      else octets.push(63);
    }
  }
  return Uint8Array.from(octets);
}

const cellule = (v: string) => (/[";\r\n]/.test(v) ? `"${v.replaceAll('"', '""')}"` : v);

/** Le tableur des écritures (Excel) : point-virgule, virgule décimale, en UTF-8 avec sa marque pour Excel. */
export function tableurEcritures(lignes: LigneCompta[], comptes: Map<string, string>): string {
  const entete = ['Journal', 'N°', 'Date', 'Compte', 'Intitulé du compte', 'Tiers', 'Pièce', 'Libellé', 'Débit', 'Crédit', 'Lettre'];
  const triees = [...lignes].sort((a, b) => a.numero - b.numero || a.ordre - b.ordre);
  const rangs = triees.map((l) => [
    l.journal, String(l.numero), l.le.split('-').reverse().join('/'), l.compte, comptes.get(l.compte) ?? '', l.tiersLibelle ?? '',
    l.pieceRef ?? '', l.libelle ?? l.libelleEcriture, l.debit ? montantFichier(l.debit) : '', l.credit ? montantFichier(l.credit) : '', l.lettre ?? '',
  ].map(cellule).join(';'));
  return '\ufeff' + [entete.join(';'), ...rangs].join('\r\n') + '\r\n';
}
