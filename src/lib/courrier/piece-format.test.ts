import { describe, expect, it } from 'vitest';
import { clePiece, dispositionFichier, etatPiece, pieceRangee, piecesDeStructure, nomDeFichierSur, piecesVisibles, sOuvreDansLAppli } from './piece-format';

describe('les pièces jointes d’un mail', () => {
  it('garde les vraies pièces, dans l’ordre du relevé', () => {
    const pieces = [
      { filename: 'logo.png', contentType: 'image/png', size: 10, related: true },
      { filename: 'convention.pdf', contentType: 'application/pdf', size: 100 },
      { filename: 'signature.gif', contentType: 'image/gif', size: 5, contentDisposition: 'inline' },
      { filename: 'planning.xlsx', contentType: 'application/vnd.ms-excel', size: 50 },
    ];
    expect(piecesVisibles(pieces).map((p) => p.filename)).toEqual(['convention.pdf', 'planning.xlsx']);
  });
  it('n’ouvre dans l’appli que les types sans danger', () => {
    expect(sOuvreDansLAppli('application/pdf')).toBe(true);
    expect(sOuvreDansLAppli('image/JPEG; name=x')).toBe(true);
    expect(sOuvreDansLAppli('text/html')).toBe(false);
    expect(sOuvreDansLAppli('image/svg+xml')).toBe(false);
  });
  it('donne un nom de fichier sûr, en gardant l’extension', () => {
    expect(nomDeFichierSur('../../etc/passwd')).toBe('etc passwd');
    expect(nomDeFichierSur('Convention\u0000 SDIS.pdf')).toBe('Convention SDIS.pdf');
    expect(nomDeFichierSur('')).toBe('piece-jointe');
    const long = nomDeFichierSur(`${'a'.repeat(200)}.pdf`);
    expect(long.length).toBe(120);
    expect(long.endsWith('.pdf')).toBe(true);
  });
  it('écrit un nom lisible partout dans l’en-tête', () => {
    expect(dispositionFichier('Bon de commande é.pdf', true)).toBe('attachment; filename="Bon de commande e.pdf"; filename*=UTF-8\'\'Bon%20de%20commande%20%C3%A9.pdf');
  });

  it('dit ce qu’on peut faire d’une pièce', () => {
    const petite = { taille: 200_000 }, lourde = { taille: 9_000_000 }, enorme = { taille: 40_000_000 };
    expect(etatPiece(petite, { rangee: null, dossier: true, boiteDUnAutre: null })).toEqual({ rangee: null, accessible: true, rangeable: true, raison: null });
    expect(etatPiece(petite, { rangee: null, dossier: false, boiteDUnAutre: null }).rangeable).toBe(false);
    expect(etatPiece(lourde, { rangee: null, dossier: true, boiteDUnAutre: null })).toMatchObject({ accessible: false, rangeable: true });
    expect(etatPiece(lourde, { rangee: null, dossier: false, boiteDUnAutre: null }).raison).toMatch(/range le mail/);
    expect(etatPiece(enorme, { rangee: null, dossier: true, boiteDUnAutre: null })).toMatchObject({ accessible: false, rangeable: false });
    expect(etatPiece(enorme, { rangee: 'f1', dossier: true, boiteDUnAutre: null })).toMatchObject({ rangee: 'f1', accessible: true });
    expect(etatPiece(petite, { rangee: null, dossier: true, boiteDUnAutre: 'Loïc' })).toMatchObject({ accessible: false, rangeable: false, raison: 'Dans la boîte de Loïc.' });
    expect(clePiece('m1', 2)).toBe('m1#2');
    const rangees = new Map([['m1#0', 'f0'], ['m1:Ancien.pdf', 'f9']]);
    expect(pieceRangee(rangees, 'm1', 0, 'Scan.pdf')).toBe('f0');
    expect(pieceRangee(rangees, 'm1', 1, 'Scan.pdf')).toBeNull();
    expect(pieceRangee(rangees, 'm1', 3, 'Ancien.pdf')).toBe('f9');
  });

  it('lit les pièces d’un gros mail dans sa structure', () => {
    const structure = {
      type: 'multipart/mixed',
      childNodes: [
        { type: 'multipart/alternative', childNodes: [{ type: 'text/plain' }, { type: 'multipart/related', childNodes: [{ type: 'text/html' }, { type: 'image/png', parameters: { name: 'logo.png' } }] }] },
        { type: 'application/pdf', disposition: 'attachment', dispositionParameters: { filename: 'Convention.pdf' }, encoding: 'base64', size: 4_000_000 },
        { type: 'image/jpeg', disposition: 'inline', dispositionParameters: { filename: 'photo.jpg' }, encoding: 'base64', size: 400 },
        { type: 'application/octet-stream', disposition: 'attachment', encoding: '7bit', size: 120 },
      ],
    };
    expect(piecesDeStructure(structure)).toEqual([
      { nom: 'Convention.pdf', type: 'application/pdf', taille: 3_000_000 },
      { nom: 'pièce jointe', type: 'application/octet-stream', taille: 120 },
    ]);
  });
});
