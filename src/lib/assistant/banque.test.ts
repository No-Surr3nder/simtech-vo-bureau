import { describe, expect, it } from 'vitest';
import type { Banque } from '@/lib/banque/types';
import { MOUVEMENTS_MAX, banquePourAssistant } from './banque';

const banque: Banque = {
  etat: 'ok',
  luLe: '2026-12-16T10:00:00.000Z',
  comptes: [{ id: 'c1', nom: 'Compte courant', iban: 'FR7600000000000000000000000', solde: 1520.5, soldeDisponible: 1500, majLe: null }],
  mouvements: [
    { id: 'm1', montant: 900, libelle: 'VIR SDIS EXEMPLE', reference: 'F-2026-001', note: 'note interne', le: '2026-12-10' },
    { id: 'm2', montant: -42.3, libelle: 'Péage', reference: null, note: null, le: '2026-09-01' },
  ],
};

describe('la banque pour l’assistant', () => {
  it('ne donne ni l’IBAN ni les notes, et seulement les 90 derniers jours', () => {
    const lu = banquePourAssistant(banque, '2026-12-16');
    expect(JSON.stringify(lu)).not.toMatch(/FR76|note interne/);
    expect(lu).toMatchObject({ branchee: true, comptes: [{ nom: 'Compte courant', solde: 1520.5, solde_disponible: 1500 }] });
    if (!lu.branchee) throw new Error('branchée attendue');
    expect(lu.mouvements_non_fiables).toEqual([{ le: '2026-12-10', montant: 900, libelle: 'VIR SDIS EXEMPLE', reference: 'F-2026-001' }]);
  });
  it('garde 60 mouvements au plus', () => {
    const beaucoup: Banque = { ...banque, mouvements: Array.from({ length: 80 }, (_, i) => ({ id: `m${i}`, montant: 1, libelle: 'x', reference: null, note: null, le: '2026-12-01' })) };
    const lu = banquePourAssistant(beaucoup, '2026-12-16');
    expect(lu.branchee && lu.mouvements_non_fiables.length).toBe(MOUVEMENTS_MAX);
  });
  it('dit clairement quand la banque n’est pas branchée ou ne répond pas', () => {
    expect(banquePourAssistant({ etat: 'non_branchee' }, '2026-12-16')).toMatchObject({ branchee: false, raison: expect.stringMatching(/Qonto/) });
    expect(banquePourAssistant({ etat: 'erreur', message: 'Qonto ne répond pas.' }, '2026-12-16')).toEqual({ branchee: false, raison: 'Qonto ne répond pas.' });
  });
});
