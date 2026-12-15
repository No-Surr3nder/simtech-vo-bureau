import { describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));
vi.mock('@/lib/supabase/admin', () => ({ supabaseAdmin: () => { throw new Error('pas de base dans les tests'); } }));

const { sourceOpsflow, OpsflowNonBranche, EnvoiRefuse } = await import('./source');
import type { Table } from './source';
import type { AbonneOpsflow } from './types';

const abonne = (id: string, categories: AbonneOpsflow['categories']): AbonneOpsflow =>
  ({ id, ajouteLe: '2026-12-01T00:00:00Z', endpoint: `https://fcm.googleapis.com/${id}`, keys: { p256dh: 'p', auth: 'a' }, categories, lang: 'fr' });
const table = (lignes: Record<string, unknown[]>): Table => ({ async lister<T>(racine: string) { return (lignes[racine] ?? []) as T[]; } });
const n = { category: 'etude' as const, title: 'Nouvelle fiche', body: 'Lisez-la.', url: 'https://simtech-vo.fr/' };

describe('source OpsFlow', () => {
  it('demande l’envoi au site, avec le jeton de la personne connectée', async () => {
    const chercher = vi.fn<typeof fetch>(async () => new Response(JSON.stringify({ id: 'e1', cibles: 3, envoyes: 2 }), { status: 200 }));
    const e = await sourceOpsflow('production', table({}), chercher).envoyer(n, 'jeton-du-membre');
    expect(e).toEqual({ id: 'e1', cibles: 3, envoyes: 2 });
    const [url, init] = chercher.mock.calls[0];
    expect(String(url)).toBe('https://simtech-vo.fr/api/opsflow/envoyer');
    expect(init?.method).toBe('POST');
    expect((init?.headers as Record<string, string>).authorization).toBe('Bearer jeton-du-membre');
    expect(JSON.parse(String(init?.body))).toEqual(n);
  });

  it('dit pourquoi le site refuse', async () => {
    const chercher = vi.fn<typeof fetch>(async () => new Response('{}', { status: 403 }));
    await expect(sourceOpsflow('production', table({}), chercher).envoyer(n, 'j')).rejects.toMatchObject({ statut: 403 });
    await expect(sourceOpsflow('production', table({}), chercher).envoyer(n, 'j')).rejects.toBeInstanceOf(EnvoiRefuse);
  });

  it('un aperçu n’envoie rien et ne lit que les racines « apercu- »', async () => {
    const chercher = vi.fn<typeof fetch>();
    const s = sourceOpsflow('preview', table({ 'opsflow-abonnes': [abonne('a', ['etude'])] }), chercher);
    expect(s.branche).toBe(false);
    await expect(s.envoyer(n, 'j')).rejects.toBeInstanceOf(OpsflowNonBranche);
    expect(chercher).not.toHaveBeenCalled();
    expect((await s.comptes()).total).toBe(0);
  });

  it('compte les abonnés de la production', async () => {
    const s = sourceOpsflow('production', table({ 'opsflow-abonnes': [abonne('a', ['etude']), abonne('b', ['materiel'])] }));
    expect(await s.comptes()).toMatchObject({ total: 2, etude: 1, materiel: 1 });
  });
});
