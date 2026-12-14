import { describe, expect, it } from 'vitest';
import { avecDeplacement, forfaitDeplacement, resumeTrajet, texteFormationDevis } from './deplacement';

const zones = [
  { numero: 1, jusqua_km: 50, prix: 0 }, { numero: 2, jusqua_km: 150, prix: 150 },
  { numero: 3, jusqua_km: 350, prix: 350 }, { numero: 4, jusqua_km: null, prix: 450 },
];

describe('déplacement du devis', () => {
  it('choisit le forfait voté de la zone', () => {
    expect(forfaitDeplacement(254, zones, 'Melun')).toMatchObject({ code: 'DEPL-Z3', zone: { prix: 350 }, precision: '254 km de Melun par la route' });
    expect(forfaitDeplacement(12, zones, 'Melun').code).toBe('DEPL-Z1');
    expect(forfaitDeplacement(50, zones, 'Melun').code).toBe('DEPL-Z2');
    expect(forfaitDeplacement(900, zones, 'Melun').code).toBe('DEPL-Z4');
    expect(resumeTrajet(254.4, 156, zones, 'Melun')).toBe('254 km de Melun · 2 h 36 de route · zone 3');
  });

  it('remplace la ligne de déplacement à sa place, garde la même zone, ajoute sinon', () => {
    const formation = { code: 'FORM-CA' };
    const z2 = { code: 'DEPL-Z2', q: 1 };
    const nuit = { code: 'HEBERG' };
    expect(avecDeplacement([formation, nuit], { code: 'DEPL-Z3' })).toEqual([formation, nuit, { code: 'DEPL-Z3' }]);
    expect(avecDeplacement([formation, z2, nuit], { code: 'DEPL-Z3' })).toEqual([formation, { code: 'DEPL-Z3' }, nuit]);
    const memes = [formation, { code: 'DEPL-Z2', q: 2 }];
    expect(avecDeplacement(memes, { code: 'DEPL-Z2', q: 1 })).toBe(memes);
    expect(avecDeplacement([z2, formation, { code: 'DEPL-Z4' }], { code: 'DEPL-Z1' })).toEqual([{ code: 'DEPL-Z1' }, formation]);
  });

  it('dit la formation : dates et lieu, ou le lieu seul', () => {
    expect(texteFormationDevis('Du 21 au 23 janvier 2027', 'Tours')).toBe('Du 21 au 23 janvier 2027 · Tours');
    expect(texteFormationDevis(null, 'Tours')).toBe('Tours · dates à convenir ensemble');
    expect(texteFormationDevis(null, null)).toBeNull();
  });
});
