import { describe, expect, it } from 'vitest';
import { ajouterJours, aujourdhuiParis, datesRapides, ecartJours, estDateIso, libelleEcheance } from './dates';

// Lundi 14 décembre 2026.
const LUNDI = '2026-12-14';

describe('dates des tâches', () => {
  it('prend le jour de Paris, même tard le soir en UTC', () => {
    expect(aujourdhuiParis(new Date('2026-12-14T23:30:00Z'))).toBe('2026-12-15');
    expect(aujourdhuiParis(new Date('2026-07-01T21:59:00Z'))).toBe('2026-07-01');
  });

  it('compte en jours entiers, y compris au changement d’heure', () => {
    expect(ajouterJours('2026-03-28', 2)).toBe('2026-03-30');
    expect(ecartJours('2026-10-24', '2026-10-26')).toBe(2);
    expect(ecartJours(LUNDI, '2026-12-11')).toBe(-3);
  });

  it('dit l’échéance comme au bureau', () => {
    expect(libelleEcheance('2026-12-11', LUNDI)).toEqual({ texte: 'En retard de 3 jours', retard: true });
    expect(libelleEcheance('2026-12-13', LUNDI)).toEqual({ texte: 'En retard depuis hier', retard: true });
    expect(libelleEcheance(LUNDI, LUNDI).texte).toBe('Aujourd’hui');
    expect(libelleEcheance('2026-12-15', LUNDI).texte).toBe('Demain');
    expect(libelleEcheance('2026-12-18', LUNDI).texte).toBe('Vendredi');
    expect(libelleEcheance('2026-12-21', LUNDI).texte).toBe('Le 21 décembre');
    expect(libelleEcheance('2027-01-16', LUNDI).texte).toBe('Le 16 janvier 2027');
  });

  it('propose aujourd’hui, demain et le prochain vendredi', () => {
    expect(datesRapides(LUNDI).map((d) => [d.libelle, d.valeur])).toEqual([
      ['Aujourd’hui', '2026-12-14'], ['Demain', '2026-12-15'], ['Vendredi', '2026-12-18'],
    ]);
    // Un jeudi, « vendredi » serait demain : on propose celui d'après.
    expect(datesRapides('2026-12-17')[2]).toEqual({ cle: 'vendredi', libelle: 'Vendredi 25', valeur: '2026-12-25' });
  });

  it('refuse une date mal écrite', () => {
    expect(estDateIso('2026-12-18')).toBe(true);
    expect(estDateIso('2026-02-30')).toBe(false);
    expect(estDateIso('18/12/2026')).toBe(false);
  });
});
