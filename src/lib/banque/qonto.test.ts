import { describe, expect, it, vi } from 'vitest';
import { accesQonto, lireQonto } from './qonto';

const json = (corps: unknown, status = 200) => new Response(JSON.stringify(corps), { status, headers: { 'Content-Type': 'application/json' } });

describe('banque Qonto (lecture seule)', () => {
  it('n’est branchée qu’avec l’identifiant et la clé', () => {
    expect(accesQonto({})).toBeNull();
    expect(accesQonto({ QONTO_LOGIN: 'asso-1234', QONTO_SECRET_KEY: ' ' })).toBeNull();
    expect(accesQonto({ QONTO_LOGIN: 'asso-1234', QONTO_SECRET_KEY: 'cle' })).toEqual({ identifiant: 'asso-1234', cle: 'cle' });
  });
  it('lit le solde et les mouvements, crédits positifs et débits négatifs', async () => {
    const chercher = vi.fn()
      .mockResolvedValueOnce(json({ organization: { bank_accounts: [{ id: 'c1', name: 'Compte principal', iban: 'FR7600000000000000000000000', status: 'active', balance: 1520.5, authorized_balance: 1500 }] } }))
      .mockResolvedValueOnce(json({ transactions: [
        { id: 't1', amount: 1200, side: 'credit', label: 'VIR SDIS A F-2026-003', settled_at: '2026-12-12T09:00:00Z' },
        { id: 't2', amount: 42.5, side: 'debit', label: 'Remboursement frais', settled_at: '2026-12-13T23:30:00Z' },
      ] }));
    const banque = await lireQonto({ identifiant: 'asso-1234', cle: 'cle' }, chercher as unknown as typeof fetch, new Date('2026-12-15T10:00:00Z'));
    expect(chercher.mock.calls[0][1].headers.Authorization).toBe('asso-1234:cle');
    expect(banque).toMatchObject({ etat: 'ok', comptes: [{ id: 'c1', solde: 1520.5, soldeDisponible: 1500 }] });
    if (banque.etat !== 'ok') throw new Error('attendu ok');
    // Le 13 à 23 h 30 UTC, c'est déjà le 14 à Paris ; le plus récent d'abord.
    expect(banque.mouvements.map((m) => [m.montant, m.le])).toEqual([[-42.5, '2026-12-14'], [1200, '2026-12-12']]);
  });
  it('dit clairement une clé refusée ou une panne', async () => {
    const refus = await lireQonto({ identifiant: 'x', cle: 'y' }, (async () => json({}, 401)) as unknown as typeof fetch);
    expect(refus).toEqual({ etat: 'erreur', message: expect.stringContaining('refuse la clé') });
    const panne = await lireQonto({ identifiant: 'x', cle: 'y' }, (async () => { throw new Error('réseau'); }) as unknown as typeof fetch);
    expect(panne.etat).toBe('erreur');
    expect(await lireQonto(null)).toEqual({ etat: 'non_branchee' });
  });
});
