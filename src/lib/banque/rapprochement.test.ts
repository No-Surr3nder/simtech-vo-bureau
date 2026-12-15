import { describe, expect, it } from 'vitest';
import { enRetard, ibanMasque, rapprocher } from './rapprochement';
import type { FactureAEncaisser, Mouvement } from './types';

const facture = (f: Partial<FactureAEncaisser>): FactureAEncaisser => ({ id: 'f1', numero: 'F-2026-003', client: 'SDIS A', total: 1200, dossier: 'd', envoyeeLe: '2026-12-01T10:00:00Z', echeance: '2026-12-31', ...f });
const mouvement = (m: Partial<Mouvement>): Mouvement => ({ id: 'm1', montant: 1200, libelle: 'VIR SDIS A', reference: null, note: null, le: '2026-12-12', ...m });

describe('rapprochement des virements et des factures', () => {
  it('reconnaît une facture citée dans le virement, même sans tirets', () => {
    const r = rapprocher([mouvement({ libelle: 'VIR PAIERIE DEPT F2026003' })], [facture({}), facture({ id: 'f2', numero: 'F-2026-004' })]);
    expect(r).toEqual([expect.objectContaining({ facture: 'f1', certitude: 'reference' })]);
  });
  it('propose par le montant seulement quand il n’y a aucun doute', () => {
    expect(rapprocher([mouvement({})], [facture({})])).toEqual([expect.objectContaining({ facture: 'f1', certitude: 'montant' })]);
    expect(rapprocher([mouvement({})], [facture({}), facture({ id: 'f2', numero: 'F-2026-004' })])).toEqual([]);
    expect(rapprocher([mouvement({}), mouvement({ id: 'm2' })], [facture({})])).toEqual([]);
  });
  it('ignore les débits, les autres montants et les virements d’avant l’envoi', () => {
    expect(rapprocher([mouvement({ montant: -1200 })], [facture({})])).toEqual([]);
    expect(rapprocher([mouvement({ montant: 1199.5 })], [facture({})])).toEqual([]);
    expect(rapprocher([mouvement({ le: '2026-11-20' })], [facture({})])).toEqual([]);
  });
  it('dit le retard et masque l’IBAN', () => {
    expect(enRetard(facture({ echeance: '2026-12-10' }), '2026-12-15')).toBe(true);
    expect(enRetard(facture({ echeance: null }), '2026-12-15')).toBe(false);
    expect(ibanMasque('FR76 3000 6000 0112 3456 7890 189')).toBe('FR76 •••• 0189');
  });
});
