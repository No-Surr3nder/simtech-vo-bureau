import { describe, expect, it } from 'vitest';
import { bulles, heureCourte, invitation, participants, quandDansLaListe, separateurDeJour } from './format';
import type { Message } from './types';

const LOIC = { id: 'loic', prenom: 'Loïc' };
const EDOUARD = { id: 'edouard', prenom: 'Edouard' };
const MOI = { id: 'moi', prenom: 'Julien' };
const AUJ = '2026-12-14';
const msg = (auteur: typeof MOI, le: string, texte = 'x'): Message => ({ id: le, fil: 'f', auteur, texte, le });

describe('format des messages', () => {
  it('dit l’heure et le jour à l’heure de Paris', () => {
    expect(heureCourte('2026-12-14T07:40:00Z')).toBe('8 h 40');
    expect(quandDansLaListe('2026-12-14T07:40:00Z', AUJ)).toBe('8 h 40');
    expect(quandDansLaListe('2026-12-13T20:00:00Z', AUJ)).toBe('Hier');
    expect(quandDansLaListe('2026-12-10T20:00:00Z', AUJ)).toBe('Jeudi');
    expect(quandDansLaListe('2026-11-30T20:00:00Z', AUJ)).toBe('30 nov.');
    // 23 h 30 à Paris le 13, soit 22 h 30 UTC : c'est « Hier », pas aujourd'hui.
    expect(separateurDeJour('2026-12-13T22:30:00Z', AUJ)).toBe('Hier');
    expect(separateurDeJour('2026-12-07T10:00:00Z', AUJ)).toBe('Lundi 7 décembre');
  });

  it('nomme les participants et l’invitation à écrire', () => {
    expect(participants(true, [], MOI.id)).toBe('Tout le bureau');
    expect(participants(false, [MOI, LOIC, EDOUARD], MOI.id)).toBe('Edouard, Loïc, toi');
    expect(invitation(false, [MOI, LOIC, EDOUARD], MOI.id)).toBe('Écrire à Loïc et Edouard…');
    expect(invitation(false, [MOI, LOIC], MOI.id)).toBe('Écrire à Loïc…');
    expect(invitation(true, [], MOI.id)).toBe('Écrire au bureau…');
  });

  it('groupe les bulles comme sur un téléphone', () => {
    const b = bulles([
      msg(LOIC, '2026-12-13T19:00:00Z'), msg(LOIC, '2026-12-13T19:01:00Z'),
      msg(MOI, '2026-12-14T07:40:00Z'), msg(EDOUARD, '2026-12-14T07:44:00Z'), msg(EDOUARD, '2026-12-14T07:55:00Z'),
    ], MOI.id, AUJ);
    expect(b.map((x) => [x.jour ?? '', x.entete, x.moi])).toEqual([
      ['Hier', true, false], ['', false, false], ['Aujourd’hui', true, true], ['', true, false], ['', true, false],
    ]);
  });
});
