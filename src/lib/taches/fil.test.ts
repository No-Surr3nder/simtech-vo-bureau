import { describe, expect, it } from 'vitest';
import { filDeTache, type LigneJournal } from './fil';

const prenoms = new Map([['moi', 'Julien'], ['loic', 'Loïc'], ['edouard', 'Edouard']]);
const base = { titre: 'Préparer l’ordre du jour', note: null, responsable: null, etat: 'a_faire', echeance: null };
const ligne = (id: number, auteur: string, action: LigneJournal['action'], avant: object | null, apres: object | null): LigneJournal =>
  ({ id, le: `2026-12-1${id}T10:00:00Z`, auteur, action, avant: avant as Record<string, unknown>, apres: apres as Record<string, unknown> });

describe('fil d’une tâche', () => {
  it('raconte la vie de la tâche en phrases, à la bonne personne', () => {
    const v1 = { ...base, responsable: 'moi' };
    const v2 = { ...v1, etat: 'en_cours', echeance: '2026-12-18' };
    const v3 = { ...v2, etat: 'fini' };
    const journal = [
      ligne(0, 'loic', 'insert', null, v1),
      ligne(1, 'moi', 'update', v1, v2),
      ligne(3, 'moi', 'update', v2, v3),
    ];
    const mots = [{ id: 'm1', le: '2026-12-12T10:00:00Z', auteur: 'edouard', texte: 'Pense aux tarifs.' }];
    const fil = filDeTache(journal, mots, prenoms, 'moi', '2026-12-14');
    expect(fil.map((e) => [e.titre, e.texte])).toEqual([
      ['Loïc a créé la tâche', 'Pour toi.'],
      ['Tu l’as passée en cours', undefined],
      ['Tu as changé la date', 'Pour le 18 décembre.'],
      ['Edouard', 'Pense aux tarifs.'],
      ['Tu l’as finie', undefined],
    ]);
  });

  it('distingue prise, confiée, passée et remise à prendre', () => {
    const prise = { ...base, responsable: 'loic' };
    const passee = { ...prise, responsable: 'edouard' };
    const journal = [
      ligne(1, 'loic', 'update', base, prise),
      ligne(2, 'moi', 'update', prise, passee),
      ligne(3, 'moi', 'update', passee, base),
      ligne(4, 'moi', 'update', base, { ...base, responsable: 'loic' }),
    ];
    expect(filDeTache(journal, [], prenoms, 'moi', '2026-12-14').map((e) => e.titre)).toEqual([
      'Loïc l’a prise', 'Tu l’as passée à Edouard', 'Tu l’as remise à prendre', 'Tu l’as confiée à Loïc',
    ]);
  });

  it('ne plante pas sur un auteur disparu', () => {
    const fil = filDeTache([ligne(1, 'parti', 'insert', null, base)], [], prenoms, 'moi', '2026-12-14');
    expect(fil[0].titre).toBe('Un ancien membre a créé la tâche');
  });
});
