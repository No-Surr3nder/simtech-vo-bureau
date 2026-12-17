import { describe, expect, it } from 'vitest';
import { balance, bilan, compteDeResultat, controles, ecritures, grandLivre, resume } from './etats';
import { compteAuxiliaire, encoderLatin9, fichierFec, montantFichier, nomFec, tableurEcritures } from './export';
import type { LigneCompta } from './types';

const CLIENT = '0b1e2c3d-0000-4000-8000-000000000001';
const MEMBRE = '7a6b5c4d-0000-4000-8000-000000000002';
let n = 0;
const ligne = (numero: number, journal: string, le: string, compte: string, debit: number, credit: number, extra: Partial<LigneCompta> = {}): LigneCompta => ({
  id: `l${++n}`, ecriture: `e${numero}`, numero, journal, le, libelleEcriture: `Écriture ${numero}`, pieceRef: null, pieceLe: null, source: 'manuelle',
  annulee: false, contrepassation: false, valideLe: le, ordre: n, compte, tiers: null, tiersLibelle: null, libelle: null, debit, credit,
  lettre: null, lettreLe: null, ...extra,
});
const LIGNES: LigneCompta[] = [
  ligne(1, 'AN', '2026-01-01', '512', 1000, 0), ligne(1, 'AN', '2026-01-01', '110', 0, 1000),
  ligne(2, 'VE', '2026-03-10', '411', 1200, 0, { tiers: CLIENT, tiersLibelle: 'SDIS Essai', pieceRef: 'F-2026-001', lettre: 'A', lettreLe: '2026-04-02' }),
  ligne(2, 'VE', '2026-03-10', '706', 0, 1200, { pieceRef: 'F-2026-001', libelle: 'Formation; VO' }),
  ligne(3, 'BQ', '2026-04-02', '512', 1200, 0, { pieceRef: 'F-2026-001' }),
  ligne(3, 'BQ', '2026-04-02', '411', 0, 1200, { tiers: CLIENT, tiersLibelle: 'SDIS Essai', pieceRef: 'F-2026-001', lettre: 'A', lettreLe: '2026-04-02' }),
  ligne(4, 'OD', '2026-06-01', '6251', 42.5, 0), ligne(4, 'OD', '2026-06-01', '467', 0, 42.5, { tiers: MEMBRE, tiersLibelle: 'Paul Test' }),
  ligne(5, 'BQ', '2026-06-05', '467', 42.5, 0, { tiers: MEMBRE, tiersLibelle: 'Paul Test' }), ligne(5, 'BQ', '2026-06-05', '512', 0, 42.5),
];
const LIBELLES = new Map([['110', 'Report à nouveau (solde créditeur)'], ['411', 'Clients'], ['467', 'Autres comptes'], ['512', 'Banque'],
  ['6251', 'Voyages et déplacements'], ['706', 'Prestations de services']]);

describe('états comptables', () => {
  const soldes = balance(LIGNES, LIBELLES);
  const r = compteDeResultat(soldes);

  it('fait la balance : chaque compte, son débit, son crédit, son solde', () => {
    expect(soldes.map((s) => [s.compte, s.solde])).toEqual([['110', -1000], ['411', 0], ['467', 0], ['512', 2157.5], ['6251', 42.5], ['706', -1200]]);
    expect(soldes.reduce((t, s) => t + s.solde, 0)).toBeCloseTo(0);
  });
  it('fait le compte de résultat', () => {
    expect(r).toMatchObject({ totalProduits: 1200, totalCharges: 42.5, resultat: 1157.5 });
    expect(r.produits).toEqual([{ compte: '706', libelle: 'Prestations de services', montant: 1200 }]);
  });
  it('fait un bilan équilibré, le résultat dans les fonds propres', () => {
    const b = bilan(soldes, r.resultat);
    expect(b.actif).toEqual([{ compte: '512', libelle: 'Banque', montant: 2157.5 }]);
    expect(b.passif.map((p) => [p.compte, p.montant])).toEqual([['110', 1000], ['120', 1157.5]]);
    expect(b.totalActif).toBe(b.totalPassif);
  });
  it('reprend les exercices précédents pas encore reportés', () => {
    const avant = balance([ligne(9, 'VE', '2025-05-01', '411', 300, 0), ligne(9, 'VE', '2025-05-01', '706', 0, 300)], LIBELLES);
    const b = bilan(soldes, r.resultat, { soldes: avant, resultat: 300 });
    expect(b.actif.map((p) => [p.compte, p.montant])).toEqual([['411', 300], ['512', 2157.5]]);
    expect(b.totalActif).toBe(b.totalPassif);
  });
  it('résume l’exercice', () => {
    expect(resume(soldes, r)).toEqual({ produits: 1200, charges: 42.5, resultat: 1157.5, banque: 2157.5, aEncaisser: 0, duAuxMembres: 0, dons: 0 });
  });
  it('groupe les écritures et suit le solde d’un compte', () => {
    expect(ecritures(LIGNES).map((e) => [e.numero, e.lignes.length])).toEqual([[1, 2], [2, 2], [3, 2], [4, 2], [5, 2]]);
    expect(ecritures(LIGNES, 'BQ').map((e) => e.numero)).toEqual([3, 5]);
    expect(grandLivre(LIGNES, '512').map((l) => l.cumul)).toEqual([1000, 2200, 2157.5]);
  });
  it('contrôle l’équilibre et la numérotation', () => {
    expect(controles(LIGNES, 5)).toMatchObject({ equilibre: true, sansTrou: true, ecritures: 5 });
    expect(controles(LIGNES, 7)).toMatchObject({ sansTrou: false, manquants: [6, 7] });
  });
});

describe('exports', () => {
  it('écrit les montants et les comptes auxiliaires comme un logiciel de compta', () => {
    expect(montantFichier(1200)).toBe('1200,00');
    expect(montantFichier(42.5)).toBe('42,50');
    expect(compteAuxiliaire({ compte: '411', tiers: CLIENT })).toBe('C0B1E2C3D');
    expect(compteAuxiliaire({ compte: '467', tiers: MEMBRE })).toBe('M7A6B5C4D');
    expect(compteAuxiliaire({ compte: '706', tiers: null })).toBe('');
  });
  it('fait un FEC : 18 colonnes, une ligne par ligne d’écriture', () => {
    const fec = fichierFec(LIGNES, LIBELLES, new Map([['VE', 'Ventes'], ['BQ', 'Banque'], ['OD', 'Opérations diverses'], ['AN', 'À nouveaux']])).split('\r\n');
    expect(fec[0].split('\t')).toHaveLength(18);
    expect(fec).toHaveLength(LIGNES.length + 2);
    const vente = fec.find((r) => r.startsWith('VE\t') && r.includes('\t411\t'))!.split('\t');
    expect(vente.slice(0, 12)).toEqual(['VE', 'Ventes', '2', '20260310', '411', 'Clients', 'C0B1E2C3D', 'SDIS Essai', 'F-2026-001', '20260310', 'Écriture 2', '1200,00']);
    expect(vente[13]).toBe('A');
    expect(fec[1].split('\t')[8]).toBe('E1');
  });
  it('nomme le FEC avec le SIREN et la date de clôture', () => {
    expect(nomFec('12345678900012', '2026-12-31')).toBe('123456789FEC20261231.txt');
    expect(nomFec(null, '2026-12-31')).toBe('FEC20261231.txt');
  });
  it('encode en ISO 8859-15', () => {
    expect([...encoderLatin9('€ é œ ’ ✓')]).toEqual([0xa4, 0x20, 0xe9, 0x20, 0xbd, 0x20, 0x27, 0x20, 0x3f]);
  });
  it('fait un tableur lisible par Excel', () => {
    const t = tableurEcritures(LIGNES, LIBELLES);
    expect(t.startsWith('\ufeffJournal;N°;Date')).toBe(true);
    expect(t).toContain('"Formation; VO"');
    expect(t).toContain('VE;2;10/03/2026;411;Clients;SDIS Essai;F-2026-001;Écriture 2;1200,00;;A');
  });
});

describe('saisie', () => {
  it('lit un solde tapé, même négatif', async () => {
    const { lireMontantSigne, soldeSens } = await import('./format');
    expect(lireMontantSigne('1 250,40 €')).toBe(1250.4);
    expect(lireMontantSigne('−80')).toBe(-80);
    expect(lireMontantSigne('abc')).toBeNull();
    expect(soldeSens(0)).toBe('soldé');
    expect(soldeSens(-12)).toMatch(/12,00\s€ C/);
  });
});
