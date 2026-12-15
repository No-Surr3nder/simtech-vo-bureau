import { describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));
const { BetaNonBranchee, sourceBeta } = await import('./source');

const json = (corps: unknown, status = 200) => new Response(JSON.stringify(corps), { status, headers: { 'Content-Type': 'application/json' } });

describe('source de la Bêta (base de SimFlow)', () => {
  it('n’est pas branchée sans la clé de SimFlow', () => {
    expect(() => sourceBeta({})).toThrow(BetaNonBranchee);
  });
  it('lit les testeurs et rend le SDIS lisible', async () => {
    const chercher = vi.fn().mockResolvedValue(json([{ id: 't1', full_name: ' Paul Exemple ', email: 'paul@exemple.fr', sdis_id: 'SDIS_33', cis: 'CIS A', beta_until: '2026-12-30T00:00:00Z' }]));
    const testeurs = await sourceBeta({ SIMFLOW_SUPABASE_SECRET: 'cle' }, chercher as unknown as typeof fetch).testeurs();
    expect(testeurs).toEqual([{ id: 't1', nom: 'Paul Exemple', email: 'paul@exemple.fr', sdis: 'SDIS 33', cis: 'CIS A', beta_until: '2026-12-30T00:00:00Z' }]);
    expect(chercher.mock.calls[0][0]).toMatch(/^https:\/\/vhdowndbzacxsesojayf\.supabase\.co\/rest\/v1\/profiles\?/);
    expect(chercher.mock.calls[0][1].headers.apikey).toBe('cle');
  });
  it('invite en notant qui invite, et dit une clé refusée', async () => {
    const chercher = vi.fn().mockResolvedValue(json([{ id: 'i1', token: 'abc' }]));
    await sourceBeta({ SIMFLOW_SUPABASE_SECRET: 'cle' }, chercher as unknown as typeof fetch).inviter({ label: 'Paul', email: 'paul@exemple.fr', duration_days: 15 }, 'Julien (Bureau)');
    expect(JSON.parse(chercher.mock.calls[0][1].body)).toEqual({ label: 'Paul', email: 'paul@exemple.fr', duration_days: 15, created_by_label: 'Julien (Bureau)' });
    const refus = sourceBeta({ SIMFLOW_SUPABASE_SECRET: 'cle' }, (async () => json({}, 401)) as unknown as typeof fetch);
    await expect(refus.retours()).rejects.toBeInstanceOf(BetaNonBranchee);
  });
});
