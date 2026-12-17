import { describe, expect, it } from 'vitest';
import { etatDepense, libelleDepense, totauxDepenses } from './format';
import type { Depense } from './types';

const depense = (d: Partial<Depense>): Depense => ({
  id: 'd', fournisseur: 'Assureur Essai', objet: 'Assurance', categorie: 'assurance', montant: 120, le: '2026-02-01', reference: null,
  justificatif: 'x/facture.pdf', sansJustificatif: null, payeeLe: '2026-02-03', moyen: 'virement', note: null, creePar: { id: 'p', prenom: 'Paul' }, ...d,
});

describe('dépenses', () => {
  it('dit où en est une dépense', () => {
    expect(etatDepense(depense({}))).toBe('Payée le 3 févr. · Virement');
    expect(etatDepense(depense({ payeeLe: null, moyen: null }))).toBe('À payer');
    expect(libelleDepense(depense({}))).toMatch(/^120,00\s€ · Assureur Essai$/);
  });
  it('fait les totaux de l’année et ce qui reste à payer', () => {
    const liste = [depense({ id: 'a' }), depense({ id: 'b', montant: 9.99, payeeLe: null, moyen: null }), depense({ id: 'c', le: '2025-12-30', montant: 50 })];
    expect(totauxDepenses(liste, '2026')).toEqual({ total: 129.99, aPayer: 9.99 });
  });
});
