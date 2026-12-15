import { describe, expect, it } from 'vitest';
import { nomPropre, sorteFichier, tailleLisible, titreDepuisNom } from './format';

describe('supports', () => {
  it('écrit la taille en mots courts', () => {
    expect(tailleLisible(512)).toBe('512 o');
    expect(tailleLisible(830 * 1024)).toBe('830 Ko');
    expect(tailleLisible(13_002_342)).toBe('12,4 Mo');
  });
  it('reconnaît la sorte de fichier', () => {
    expect(sorteFichier('cours.pptx', null)).toBe('Diaporama');
    expect(sorteFichier('fiche.pdf', 'application/pdf')).toBe('PDF');
    expect(sorteFichier('demo.mov', 'video/quicktime')).toBe('Vidéo');
    expect(sorteFichier('liste.xlsx', null)).toBe('Tableur');
    expect(sorteFichier('sans-extension', null)).toBe('Fichier');
  });
  it('propose un titre lisible', () => {
    expect(titreDepuisNom('cours_VO-niveau-1.pptx')).toBe('Cours VO niveau 1');
  });
  it('range un nom sans accents ni espaces, l’extension gardée', () => {
    expect(nomPropre('Désenfumage tactique (v2).PPTX')).toBe('Desenfumage-tactique-v2.pptx');
    expect(nomPropre('../../etc/passwd')).toBe('etc-passwd');
    expect(nomPropre('é.pdf')).toBe('e.pdf');
    expect(nomPropre('???.pdf')).toBe('support.pdf');
    expect(nomPropre('a'.repeat(400) + '.pdf').length).toBeLessThanOrEqual(180);
  });
});
