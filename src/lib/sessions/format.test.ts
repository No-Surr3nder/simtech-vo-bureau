import { describe, expect, it } from 'vitest';
import { debutSession, equipeEnPhrase, jourParle, phraseFormateur, prochaineSession, sessionsAVenir, sessionsPassees, surPlace } from './format';
import type { MembreEquipe, Session } from './types';

const AUJOURDHUI = '2026-12-15'; // un mardi
const session = (s: Partial<Session>): Session => ({
  id: 's', titre: 'Formation VO', jour: '2026-12-17', jourFin: null, heureDebut: '08:30', heureFin: '17:00', lieu: 'CIS (essai)',
  point: null, aConfirmer: false, annule: false, stagiaires: 12, consignes: null, client: 'SDIS A', equipe: [], responsable: false, ...s,
});
const loic: MembreEquipe = { id: 'l', prenom: 'Loïc', responsable: true };
const edouard: MembreEquipe = { id: 'e', prenom: 'Edouard', responsable: false };
const moi: MembreEquipe = { id: 'm', prenom: 'Julien', responsable: false };

describe('sessions à venir et passées', () => {
  const liste = [session({ id: 'b', jour: '2026-12-20' }), session({ id: 'a', jour: '2026-12-17' }), session({ id: 'p', jour: '2026-12-01' }),
    session({ id: 'c', jour: '2026-12-14', jourFin: '2026-12-16' })];
  it('trie les sessions à venir, celle en cours d’abord', () => {
    expect(sessionsAVenir(liste, AUJOURDHUI).map((s) => s.id)).toEqual(['c', 'a', 'b']);
  });
  it('garde les passées, la plus récente d’abord', () => {
    expect(sessionsPassees(liste, AUJOURDHUI).map((s) => s.id)).toEqual(['p']);
  });
  it('saute une session annulée pour la prochaine', () => {
    expect(prochaineSession([session({ id: 'x', jour: '2026-12-16', annule: true }), session({ id: 'y' })], AUJOURDHUI)?.id).toBe('y');
  });
});

describe('quand', () => {
  it('parle comme à l’oral', () => {
    expect(jourParle('2026-12-15', AUJOURDHUI)).toBe('Aujourd’hui');
    expect(jourParle('2026-12-16', AUJOURDHUI)).toBe('Demain');
    expect(jourParle('2026-12-17', AUJOURDHUI)).toBe('Jeudi 17 décembre');
  });
  it('donne l’heure de début, ou la journée', () => {
    expect(debutSession(session({}), AUJOURDHUI)).toBe('Jeudi 17 décembre à 8 h 30');
    expect(debutSession(session({ jour: '2026-12-16', heureDebut: null }), AUJOURDHUI)).toBe('Demain, toute la journée');
    expect(debutSession(session({ jour: '2026-12-14', jourFin: '2026-12-16' }), AUJOURDHUI)).toBe('En cours, jusqu’au 16 décembre');
  });
});

describe('phrase d’accueil du formateur', () => {
  it('annonce les sessions de la semaine', () => {
    expect(phraseFormateur([session({})], AUJOURDHUI)).toEqual({ principal: 'Une session cette semaine.', suite: 'Jeudi 17 décembre à 8 h 30.' });
    expect(phraseFormateur([session({}), session({ id: 'b', jour: '2026-12-19' })], AUJOURDHUI).principal).toBe('Deux sessions cette semaine.');
  });
  it('dit la prochaine quand la semaine est libre', () => {
    expect(phraseFormateur([session({ jour: '2027-01-12' })], AUJOURDHUI)).toEqual({
      principal: 'Pas de session cette semaine.', suite: 'Prochaine : mardi 12 janvier 2027 à 8 h 30.',
    });
  });
  it('ne compte pas une session annulée', () => {
    expect(phraseFormateur([session({ annule: true })], AUJOURDHUI).principal).toBe('Aucune session prévue.');
  });
});

describe('l’équipe en phrase', () => {
  it('met le responsable en premier et toi en dernier', () => {
    expect(equipeEnPhrase([moi, edouard, loic], 'm')).toBe('Loïc (responsable), Edouard et toi');
  });
  it('dit à qui s’adresser sur place', () => {
    expect(surPlace([loic, moi], 'm')).toBe('Sur place, demande à Loïc.');
    expect(surPlace([{ ...moi, responsable: true }], 'm')).toBe('Tu es responsable sur place.');
    expect(surPlace([moi, edouard], 'm')).toBe('Pas encore de responsable sur place.');
    expect(equipeEnPhrase([], 'm')).toBe('Personne pour l’instant');
  });
});
