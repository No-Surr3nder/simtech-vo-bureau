import { describe, expect, it } from 'vitest';
import { ajouterJours, dateCourte, dateLongue, datesFormation, typo } from './format';

describe('dates et texte des pièces', () => {
  it('écrit les dates à la française', () => {
    expect(dateLongue('2026-12-14')).toBe('14 décembre 2026');
    expect(dateCourte('2026-12-14')).toBe('14/12/2026');
    expect(ajouterJours('2026-12-14', 60)).toBe('2027-02-12');
  });

  it('dit les dates d’une formation sans répéter le mois', () => {
    expect(datesFormation('2027-01-21', null)).toBe('Le jeudi 21 janvier 2027');
    expect(datesFormation('2027-01-21', '2027-01-23')).toBe('Du 21 au 23 janvier 2027');
    expect(datesFormation('2027-01-30', '2027-02-01')).toBe('Du 30 janvier au 1 février 2027');
    expect(datesFormation('2026-12-30', '2027-01-02')).toBe('Du 30 décembre 2026 au 2 janvier 2027');
  });

  it('met les apostrophes typographiques', () => {
    expect(typo('l\'exercice d\'été')).toBe('l’exercice d’été');
  });
});
