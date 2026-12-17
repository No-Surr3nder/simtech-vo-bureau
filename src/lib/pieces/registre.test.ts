import { describe, expect, it } from 'vitest';
import { cheminDansArchive, controlerSerie, numeroDe, pageDe, pdfDe, registreTableur, totauxRegistre, type PieceRegistre } from './registre';

const piece = (sorte: PieceRegistre['sorte'], numero: string, montant: number, client = 'SDIS Exemple'): PieceRegistre => ({
  sorte, id: `id-${numero}`, numero, emisLe: '2026-03-05', client, objet: 'Formation ventilation', montant, etat: 'Envoyée', empreinte: 'a'.repeat(64),
});

describe('registre des pièces', () => {
  it('numérote comme la base : série, année, trois chiffres', () => {
    expect(numeroDe('F', 2026, 7)).toBe('F-2026-007');
    expect(numeroDe('A', 2026, 1234)).toBe('A-2026-1234');
  });

  it('trouve les trous de la numérotation, jusqu’au dernier numéro donné par la base', () => {
    const numeros = ['F-2026-001', 'F-2026-002', 'F-2026-004', 'D-2026-001', 'F-2025-003'];
    expect(controlerSerie('facture', 2026, numeros, 5)).toEqual({ sorte: 'facture', serie: 'F', nombre: 3, dernier: 5, manquants: ['F-2026-003', 'F-2026-005'] });
    expect(controlerSerie('devis', 2026, numeros, 1)).toEqual({ sorte: 'devis', serie: 'D', nombre: 1, dernier: 1, manquants: [] });
    expect(controlerSerie('avoir', 2026, numeros, 0)).toEqual({ sorte: 'avoir', serie: 'A', nombre: 0, dernier: 0, manquants: [] });
  });

  it('compte les avoirs en négatif dans le net facturé', () => {
    const pieces = [piece('facture', 'F-2026-001', 1200), piece('facture', 'F-2026-002', 800.1), piece('avoir', 'A-2026-001', -800.1), piece('devis', 'D-2026-001', 1500)];
    expect(totauxRegistre(pieces)).toEqual({ devis: 1500, facture: 2000.1, avoirs: -800.1, net: 1200 });
  });

  it('sort un tableur lisible par Excel en français', () => {
    const csv = registreTableur([piece('avoir', 'A-2026-001', -800, 'SDIS "Essai"; Nord')]);
    expect(csv.startsWith('\ufeffPièce;Numéro;Date;Client;Objet;Montant;État;')).toBe(true);
    expect(csv).toContain('Avoir;A-2026-001;05/03/2026;"SDIS ""Essai""; Nord";Formation ventilation;-800,00;Envoyée;');
    expect(csv.endsWith('\r\n')).toBe(true);
  });

  it('range chaque PDF par sorte, avec un nom sans caractère interdit', () => {
    expect(cheminDansArchive(piece('facture', 'F-2026-001', 1, 'SDIS 77 / Seine-et-Marne'))).toBe('Factures/F-2026-001 SDIS 77 Seine-et-Marne.pdf');
    expect(cheminDansArchive(piece('avoir', 'A-2026-001', -1, ''))).toBe('Avoirs/A-2026-001.pdf');
    expect(pdfDe(piece('devis', 'D-2026-001', 1))).toBe('/devis/id-D-2026-001/pdf');
    expect(pageDe(piece('avoir', 'A-2026-001', -1))).toBe('/avoirs/id-A-2026-001');
  });
});
