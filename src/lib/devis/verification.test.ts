import { describe, expect, it } from 'vitest';
import type { Prestation } from './types';
import { verifierDevis, type ContexteDevis } from './verification';

const SIMFLOW: Prestation = { code: 'SIMFLOW-AN', libelle: 'Licence SIMFLOW', unite: 'an', prix: null, conditions: null, voteLe: null, ordre: 70, actif: true };
const CA: Prestation = { code: 'FORM-CA', libelle: 'Formation CA', unite: 'stagiaire_jour', prix: 250, conditions: null, voteLe: '2026-12-07', ordre: 10, actif: true };
const catalogue = new Map([CA, SIMFLOW].map((p) => [p.code, p]));
const tout: ContexteDevis = {
  asso: { siret: true, mentionTva: true, assurance: true, dechargeValidee: true },
  client: { id: 'c1', adresse: true, personnePublique: true, siret: true, voEnPlace: true },
};
const etat = (points: ReturnType<typeof verifierDevis>) => Object.fromEntries(points.map((p) => [p.cle, p.ok]));

describe('vérification d’un devis', () => {
  it('tout est vert quand rien ne manque', () => {
    const points = verifierDevis([{ code: 'FORM-CA', libelle: 'CA', prixSaisi: false, prix: 250 }], true, catalogue, tout);
    expect(points.every((p) => p.ok)).toBe(true);
    expect(points.map((p) => p.cle)).toEqual(['prix', 'siret', 'tva', 'assurance', 'decharge', 'client']);
  });

  it('sans décharge jointe, ni l’assurance ni la décharge ne sont demandées', () => {
    const points = verifierDevis([{ code: null, libelle: 'X', prixSaisi: true, prix: 10 }], false, catalogue, tout);
    expect(points.map((p) => p.cle)).toEqual(['prix', 'siret', 'tva', 'client']);
  });

  it('dit pourquoi une ligne n’a pas de prix', () => {
    const inconnue = verifierDevis([{ code: 'FORM-CA', libelle: 'CA', prixSaisi: false, prix: null }], false, catalogue,
      { ...tout, client: { ...tout.client, voEnPlace: null } });
    expect(inconnue[0]).toMatchObject({ ok: false, lien: '/clients/c1/modifier' });
    expect(inconnue[0].detail).toMatch(/VO en place/);

    const nonVote = verifierDevis([{ code: 'SIMFLOW-AN', libelle: 'Licence', prixSaisi: false, prix: null }], false, catalogue, tout);
    expect(nonVote[0]).toMatchObject({ ok: false, lien: '/reglages/catalogue' });
    expect(nonVote[0].detail).toMatch(/pas encore voté/);

    const surDevis = verifierDevis([{ code: 'FORM-CA', libelle: 'CA', prixSaisi: false, prix: null }], false, catalogue,
      { ...tout, client: { ...tout.client, voEnPlace: false } });
    expect(surDevis[0].detail).toMatch(/tout est sur devis/);
  });

  it('signale l’asso et le client incomplets, sans jamais montrer les valeurs', () => {
    const points = verifierDevis([], true, catalogue, {
      asso: { siret: false, mentionTva: false, assurance: false, dechargeValidee: false },
      client: { id: 'c1', adresse: false, personnePublique: true, siret: false, voEnPlace: true },
    });
    expect(etat(points)).toEqual({ prestations: false, siret: false, tva: false, assurance: false, decharge: false, client: false });
    expect(points.find((p) => p.cle === 'client')?.detail).toBe('Il manque l’adresse et le SIRET (pour Chorus Pro).');
    expect(points.find((p) => p.cle === 'decharge')?.titre).toBe('Décharge à valider');
  });

  it('un client privé n’a pas besoin de SIRET', () => {
    const points = verifierDevis([{ code: null, libelle: 'X', prixSaisi: true, prix: 10 }], false, catalogue,
      { ...tout, client: { ...tout.client, personnePublique: false, siret: false } });
    expect(etat(points).client).toBe(true);
  });
});
