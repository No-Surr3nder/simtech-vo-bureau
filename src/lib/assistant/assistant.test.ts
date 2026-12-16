import { describe, expect, it } from 'vitest';
import { additionner, AUCUN_JETON, coutMicroUsd } from './cout';
import { ressembleAUneQuestion } from './detection';
import { Registre } from './registre';
import { blocsDeReponse, sourcesCitees } from './rendu';
import type { Source } from './types';

describe('la saisie ressemble-t-elle à une question ?', () => {
  it('oui : point d’interrogation, mot interrogatif, demande, phrase longue', () => {
    for (const q of ['Où en est le SDIS Exemple ?', 'ou en est le devis', 'Combien de stagiaires cette année', 'Qu’est-ce qui m’attend',
      'prépare un mail pour Paul', 'Résume le dossier BSPP', 'les factures pas encore payées de novembre']) {
      expect(ressembleAUneQuestion(q), q).toBe(true);
    }
  });
  it('non : un ou deux mots à chercher', () => {
    for (const q of ['SDIS Exemple', 'devis', 'D-2027-004', 'Paul Martin', 'ou']) expect(ressembleAUneQuestion(q), q).toBe(false);
  });
});

describe('coût d’une réponse', () => {
  it('compte entrée, sortie et cache aux tarifs de Sonnet 5.5, en millionièmes de dollar', () => {
    expect(coutMicroUsd({ entree: 10_000, sortie: 1_000, cacheLu: 20_000, cacheEcrit: 2_000 })).toBe(20_000 + 10_000 + 2_000 + 5_000);
    expect(additionner(AUCUN_JETON, { entree: 5, sortie: 2 })).toEqual({ entree: 5, sortie: 2, cacheLu: 0, cacheEcrit: 0 });
  });
});

describe('sources et rendu de la réponse', () => {
  const r = new Registre();
  const s1 = r.ajouter({ sorte: 'dossier', titre: 'SDIS Exemple · Formation', lien: '/dossiers/1' });
  const s2 = r.ajouter({ sorte: 'mail', titre: 'Re: Journée VO', lien: '/courrier/2' });
  const s3 = r.ajouter({ sorte: 'tache', titre: 'Relancer', lien: '/taches/3' });
  const sources: Source[] = r.toutes();

  it('donne un repère par élément, le même pour le même lien, et refuse un lien extérieur', () => {
    expect([s1, s2, s3]).toEqual(['S1', 'S2', 'S3']);
    expect(r.ajouter({ sorte: 'dossier', titre: 'SDIS Exemple · Formation', lien: '/dossiers/1' })).toBe('S1');
    expect(() => r.ajouter({ sorte: 'mail', titre: 'x', lien: 'https://exemple.fr' })).toThrow();
    expect(() => r.ajouter({ sorte: 'mail', titre: 'x', lien: '//exemple.fr' })).toThrow();
  });

  it('numérote les sources dans l’ordre des citations, sans les sources jamais citées ni inconnues', () => {
    expect(sourcesCitees('Vu dans le mail [S2], puis le dossier [S1] [S2] [S9].', sources).map((s) => s.id)).toEqual(['S2', 'S1']);
  });

  it('fait des paragraphes, du gras, des listes et des renvois', () => {
    const blocs = blocsDeReponse('**Le devis attend un avis.** Vincent l’a validé [S1].\n\n- Relancer Loïc [S3]\n- Fixer la date', sources);
    expect(blocs).toEqual([
      { sorte: 'paragraphe', morceaux: [
        { sorte: 'texte', texte: 'Le devis attend un avis.', gras: true },
        { sorte: 'texte', texte: ' Vincent l’a validé\u00a0', gras: false },
        { sorte: 'renvoi', numero: 1, source: sources[0] },
        { sorte: 'texte', texte: '.', gras: false },
      ] },
      { sorte: 'liste', elements: [
        [{ sorte: 'texte', texte: 'Relancer Loïc\u00a0', gras: false }, { sorte: 'renvoi', numero: 2, source: sources[2] }],
        [{ sorte: 'texte', texte: 'Fixer la date', gras: false }],
      ] },
    ]);
  });

  it('retire un renvoi vers une source inconnue', () => {
    expect(blocsDeReponse('Rien [S7].', sources)).toEqual([{ sorte: 'paragraphe', morceaux: [{ sorte: 'texte', texte: 'Rien', gras: false }, { sorte: 'texte', texte: '.', gras: false }] }]);
  });

  it('une phrase suivie de puces, sans ligne vide : un paragraphe puis une liste', () => {
    const blocs = blocsDeReponse('Ce qui reste à faire :\n- relancer [S2] ;\n- fixer la date.', sources);
    expect(blocs.map((b) => b.sorte)).toEqual(['paragraphe', 'liste']);
    expect(blocs[1]).toMatchObject({ sorte: 'liste', elements: [[{ texte: 'relancer\u00a0' }, { sorte: 'renvoi', numero: 1 }, { texte: ' ;' }], [{ texte: 'fixer la date.' }]] });
  });
});
