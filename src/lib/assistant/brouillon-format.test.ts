import { describe, expect, it } from 'vitest';
import { assemblerBrouillon, passagesACompleter, signatureDuModele } from './brouillon-format';

const modele = 'Bonjour,\n\n\n\nBien cordialement,\nJulien Exemple\nPrésident · SimTech-VO\ncontact@exemple.fr';

describe('le brouillon proposé par l’assistant', () => {
  it('reprend la signature du modèle', () => {
    expect(signatureDuModele(modele)).toBe('Julien Exemple\nPrésident · SimTech-VO\ncontact@exemple.fr');
  });
  it('ajoute la signature sous le texte de l’assistant', () => {
    expect(assemblerBrouillon('Bonjour Madame,\n\nMerci pour votre demande.\n\nBien cordialement,', modele))
      .toBe('Bonjour Madame,\n\nMerci pour votre demande.\n\nBien cordialement,\nJulien Exemple\nPrésident · SimTech-VO\ncontact@exemple.fr');
  });
  it('ajoute la formule de fin si elle manque, et resserre les lignes vides', () => {
    expect(assemblerBrouillon('Bonjour,\n\n\n\nMerci.', modele)).toBe('Bonjour,\n\nMerci.\n\nBien cordialement,\nJulien Exemple\nPrésident · SimTech-VO\ncontact@exemple.fr');
  });
  it('un texte vide rend le modèle tel quel', () => {
    expect(assemblerBrouillon('  ', modele)).toBe(modele);
  });
  it('repère les passages à compléter', () => {
    expect(passagesACompleter('Le [à compléter : date] à [À compléter : lieu].')).toEqual(['[à compléter : date]', '[À compléter : lieu]']);
    expect(passagesACompleter('Rien à compléter ici.')).toEqual([]);
  });
});
