import { describe, expect, it } from 'vitest';
import { detailQuantite, euros, joursParDefaut, lirePrix, nouvelleLigne, prixDeLigne, quantite, totalDevis } from './calcul';
import type { Prestation } from './types';

const CA: Prestation = { code: 'FORM-CA', libelle: 'Formation chef d’agrès ventilation opérationnelle (3 jours, FOAD préalable)', unite: 'stagiaire_jour', prix: 250, conditions: null, voteLe: '2026-12-07', ordre: 10, actif: true };
const SIMFLOW: Prestation = { code: 'SIMFLOW-AN', libelle: 'Licence SIMFLOW SDIS, un an', unite: 'an', prix: null, conditions: null, voteLe: null, ordre: 70, actif: true };
const catalogue = new Map([CA, SIMFLOW].map((p) => [p.code, p]));

describe('calcul d’un devis', () => {
  it('compte stagiaires × jours pour une formation', () => {
    expect(quantite({ unite: 'stagiaire_jour', stagiaires: 8, jours: 3, quantite: 1 })).toBe(24);
    expect(quantite({ unite: 'stagiaire_jour', stagiaires: null, jours: 3, quantite: 1 })).toBe(1);
    expect(quantite({ unite: 'seance', stagiaires: null, jours: null, quantite: 2 })).toBe(2);
  });

  it('prend le prix du catalogue seulement si la VO est en place, comme la base', () => {
    const ligne = { code: 'FORM-CA', prixSaisi: false, prix: null };
    expect(prixDeLigne(ligne, catalogue, true)).toBe(250);
    expect(prixDeLigne(ligne, catalogue, null)).toBeNull();
    expect(prixDeLigne(ligne, catalogue, false)).toBeNull();
    expect(prixDeLigne({ code: 'FORM-CA', prixSaisi: true, prix: 300 }, catalogue, false)).toBe(300);
    expect(prixDeLigne({ code: 'SIMFLOW-AN', prixSaisi: false, prix: null }, catalogue, true)).toBeNull();
    expect(prixDeLigne({ code: null, prixSaisi: true, prix: 75 }, catalogue, null)).toBe(75);
  });

  it('ne donne un total que si chaque ligne a un prix', () => {
    expect(totalDevis([{ quantite: 24, prix: 250 }, { quantite: 1, prix: 150 }])).toBe(6150);
    expect(totalDevis([{ quantite: 24, prix: 250 }, { quantite: 1, prix: null }])).toBeNull();
    expect(totalDevis([])).toBeNull();
    expect(totalDevis([{ quantite: 3, prix: 0.1 }])).toBe(0.3);
  });

  it('écrit les montants et les quantités à la française', () => {
    expect(euros(6150)).toBe('6 150,00 €');
    expect(detailQuantite({ unite: 'stagiaire_jour', stagiaires: 8, jours: 3, quantite: 1 })).toBe('8 stagiaires × 3 jours');
    expect(detailQuantite({ unite: 'nuit_formateur', stagiaires: null, jours: null, quantite: 2 })).toBe('2 nuitées');
    expect(detailQuantite({ unite: 'seance', stagiaires: null, jours: null, quantite: 1 })).toBe('1 séance');
  });

  it('reprend la durée votée dans le libellé', () => {
    expect(joursParDefaut(CA.libelle)).toBe(3);
    expect(joursParDefaut('Information ventilation, demi-journée')).toBeNull();
    expect(nouvelleLigne(CA)).toMatchObject({ code: 'FORM-CA', jours: 3, prixSaisi: false });
    expect(nouvelleLigne()).toMatchObject({ code: null, prixSaisi: true, unite: 'forfait' });
  });

  it('lit un prix tapé, et refuse le reste', () => {
    expect(lirePrix('1 250,50')).toBe(1250.5);
    expect(lirePrix('75 €')).toBe(75);
    expect(lirePrix('')).toBeNull();
    expect(lirePrix('abc')).toBeNull();
    expect(lirePrix('-5')).toBeNull();
    expect(lirePrix('1,234')).toBeNull();
  });
});
