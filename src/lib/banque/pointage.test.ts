import { describe, expect, it, vi } from 'vitest';
import { candidats, depuisReleve, etatRapprochement } from './pointage';
import { releverQonto } from './qonto';
import type { LigneBanque, MouvementGarde } from './types';

const json = (corps: unknown, status = 200) => new Response(JSON.stringify(corps), { status, headers: { 'Content-Type': 'application/json' } });
const ligne = (id: string, montant: number, le: string, numero = 1): LigneBanque => ({ id, ecriture: `e-${id}`, numero, exercice: 2026, le, libelle: id, montant, pieceRef: null });
const mouvement = (id: string, montant: number, le: string, rapproche = false): MouvementGarde => ({
  id, le, montant, libelle: id, reference: null, auto: false, ligne: rapproche ? `l-${id}` : null, ecriture: null,
});

describe('relevé de la banque', () => {
  it('relève depuis le départ de la compta, sans remonter à plus de 400 jours', () => {
    expect(depuisReleve('2026-01-01', '2026-12-17')).toBe('2026-01-01');
    expect(depuisReleve('2026-01-01', '2028-06-01')).toBe('2027-04-28');
  });

  it('lit tous les comptes ouverts, page par page, sans IBAN ni notes', async () => {
    const chercher = vi.fn()
      .mockResolvedValueOnce(json({ organization: { bank_accounts: [
        { id: 'c1', iban: 'FR7600000000000000000000000', status: 'active', balance: 10 },
        { id: 'c2', status: 'closed', balance: 0 },
      ] } }))
      .mockResolvedValueOnce(json({ transactions: [
        { id: 't1', amount: 1200, side: 'credit', label: ' VIR SDIS A ', reference: 'F-2026-003', note: 'note privée', settled_at: '2026-03-12T09:00:00Z' },
        { amount: 5, side: 'debit', label: 'Sans identifiant', settled_at: '2026-03-12T09:00:00Z' },
      ], meta: { next_page: 2 } }))
      .mockResolvedValueOnce(json({ transactions: [
        { id: 't2', amount: 3.5, side: 'debit', label: 'Frais', settled_at: '2026-03-13T23:30:00Z' },
      ], meta: { next_page: null } }));
    const releve = await releverQonto({ identifiant: 'asso', cle: 'cle' }, '2026-01-01', chercher as unknown as typeof fetch);
    expect(chercher).toHaveBeenCalledTimes(3);
    expect(String(chercher.mock.calls[1][0])).toContain('settled_at_from=2026-01-01');
    expect(String(chercher.mock.calls[2][0])).toContain('current_page=2');
    expect(releve).toEqual({ etat: 'ok', mouvements: [
      { id: 't1', compte: 'c1', le: '2026-03-12', montant: 1200, libelle: 'VIR SDIS A', reference: 'F-2026-003' },
      { id: 't2', compte: 'c1', le: '2026-03-14', montant: -3.5, libelle: 'Frais', reference: null },
    ] });
    expect(JSON.stringify(releve)).not.toMatch(/FR76|note privée/);
  });

  it('dit une clé refusée, et rien sans clé', async () => {
    expect(await releverQonto(null, '2026-01-01')).toEqual({ etat: 'non_branchee' });
    const refus = await releverQonto({ identifiant: 'x', cle: 'y' }, '2026-01-01', (async () => json({}, 401)) as unknown as typeof fetch);
    expect(refus).toEqual({ etat: 'erreur', message: expect.stringContaining('refuse la clé') });
  });
});

describe('rapprochement', () => {
  it('propose les écritures du même sens et du même montant, les plus proches d’abord', () => {
    const libres = [ligne('loin', 50, '2026-01-02', 1), ligne('proche', 50, '2026-03-19', 2), ligne('autre', 49.99, '2026-03-18', 3), ligne('sortie', -50, '2026-03-18', 4)];
    expect(candidats({ montant: 50, le: '2026-03-18' }, libres).map((l) => l.id)).toEqual(['proche', 'loin']);
    expect(candidats({ montant: -50, le: '2026-03-18' }, libres).map((l) => l.id)).toEqual(['sortie']);
  });

  it('tombe juste quand banque = compta + mouvements en attente − écritures en attente', () => {
    const mouvements = [mouvement('relie', 100, '2026-03-01', true), mouvement('don', 50, '2026-03-02'), mouvement('frais', -3.5, '2026-03-03')];
    const libres = [ligne('remboursement', -20, '2026-03-04')];
    // Départ 1 000 ; en compta : +100 (relié) −20 (pas encore à la banque) = 1 080. À la banque : 1 000 + 100 + 50 − 3,5 = 1 146,5.
    const etat = etatRapprochement(1146.5, 1080, mouvements, libres);
    expect(etat).toEqual({ banque: 1146.5, compta: 1080, mouvementsLibres: { total: 46.5, nombre: 2 }, ecrituresLibres: { total: -20, nombre: 1 }, ecart: 0 });
    expect(etatRapprochement(1150, 1080, mouvements, libres).ecart).toBe(3.5);
    expect(etatRapprochement(null, 1080, mouvements, libres).ecart).toBeNull();
  });
});
