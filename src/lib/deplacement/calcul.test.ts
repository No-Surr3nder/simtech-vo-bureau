import { describe, expect, it } from 'vitest';
import { coutReel, duree, euros, heureDepart, libelleZone, liensItineraire, zonePour } from './calcul';

const ZONES = [
  { numero: 1, jusqua_km: 50, prix: 0 }, { numero: 2, jusqua_km: 150, prix: 150 },
  { numero: 3, jusqua_km: 350, prix: 350 }, { numero: 4, jusqua_km: null, prix: 450 },
];

describe('déplacement', () => {
  it('trouve la zone votée', () => {
    expect(zonePour(12, ZONES).prix).toBe(0);
    expect(zonePour(49.9, ZONES).numero).toBe(1);
    expect(zonePour(50, ZONES).numero).toBe(2);
    expect(zonePour(254.4, ZONES).numero).toBe(3);
    expect(zonePour(780, ZONES).prix).toBe(450);
    expect(libelleZone(ZONES[0], ZONES)).toBe('moins de 50 km');
    expect(libelleZone(ZONES[2], ZONES)).toBe('150 à 350 km');
    expect(libelleZone(ZONES[3], ZONES)).toBe('plus de 350 km');
  });

  it('dit la durée et l’heure de départ', () => {
    expect(duree(155.9)).toBe('2 h 36');
    expect(duree(45)).toBe('45 min');
    expect(duree(120)).toBe('2 h');
    expect(heureDepart('08:30', 155.9)).toBe('5 h 35');
    expect(heureDepart('14:00', 40)).toBe('13 h 05');
    expect(heureDepart('08:30', 300)).toBeNull();
  });

  it('estime le coût réel sans inventer le taux', () => {
    const sansTaux = coutReel({ km: 254.4, voitures: 1, tauxKm: null, peages: 42, nuitees: 0, prixNuitee: 110, forfait: 350 });
    expect(sansTaux).toEqual({ route: null, peages: 42, nuitees: 0, total: null, couvre: null });
    const avecTaux = coutReel({ km: 254.4, voitures: 1, tauxKm: 0.5, peages: 42, nuitees: 2, prixNuitee: 110, forfait: 350 });
    expect(avecTaux).toEqual({ route: 254.4, peages: 42, nuitees: 220, total: 516.4, couvre: true });
    expect(coutReel({ km: 254.4, voitures: 2, tauxKm: 0.5, peages: 42, nuitees: 0, prixNuitee: 110, forfait: 350 }).couvre).toBe(false);
  });

  it('écrit les euros et les liens d’itinéraire', () => {
    expect(euros(350)).toBe('350\u00a0€');
    expect(euros(516.4)).toBe('516,4\u00a0€');
    expect(liensItineraire(47.3955, 0.6958).waze).toBe('https://waze.com/ul?ll=47.395500,0.695800&navigate=yes');
  });
});
