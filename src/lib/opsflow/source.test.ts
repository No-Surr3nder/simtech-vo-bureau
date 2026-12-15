import { describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));
vi.mock('@/lib/supabase/admin', () => ({ supabaseAdmin: () => { throw new Error('pas de base dans les tests'); } }));

const { sourceOpsflow, OpsflowNonBranche } = await import('./source');
import type { Table } from './source';
import type { AbonneOpsflow } from './types';

const abonne = (id: string, categories: AbonneOpsflow['categories']): AbonneOpsflow =>
  ({ id, ajouteLe: '2026-12-01T00:00:00Z', endpoint: `https://fcm.googleapis.com/${id}`, keys: { p256dh: 'p', auth: 'a' }, categories, lang: 'fr' });

function tableFausse(lignes: Record<string, unknown[]>) {
  const ajouts: { racine: string; id: string; donnees: unknown }[] = [];
  const retraits: string[] = [];
  const table: Table = {
    async lister<T>(racine: string) { return (lignes[racine] ?? []) as T[]; },
    async ajouter(racine, id, _a, donnees) { ajouts.push({ racine, id, donnees }); },
    async supprimer(racine, id) { retraits.push(`${racine}/${id}`); },
  };
  return { table, ajouts, retraits };
}

const PROD = { VERCEL_ENV: 'production' } as unknown as NodeJS.ProcessEnv;
const APERCU = { VERCEL_ENV: 'preview' } as unknown as NodeJS.ProcessEnv;
const n = { category: 'etude' as const, title: 'Nouvelle fiche', body: 'Lisez-la.', url: 'https://simtech-vo.fr/' };

describe('source OpsFlow', () => {
  it('envoie aux abonnés du sujet, retire les appareils disparus, range l’envoi', async () => {
    const { table, ajouts, retraits } = tableFausse({ 'opsflow-abonnes': [abonne('a', ['etude']), abonne('b', ['etude', 'materiel']), abonne('c', ['materiel']), abonne('d', ['etude'])] });
    const pousses: string[] = [];
    const pousser = async (a: AbonneOpsflow) => {
      if (a.id === 'd') throw Object.assign(new Error('parti'), { statusCode: 410 });
      pousses.push(a.id);
    };
    const e = await sourceOpsflow(PROD, table, pousser).envoyer(n, 'Julien', new Date('2026-12-15T17:00:00Z'));
    expect(pousses.sort()).toEqual(['a', 'b']);
    expect(e).toMatchObject({ cibles: 3, envoyes: 2, par: 'Julien', ajouteLe: '2026-12-15T17:00:00.000Z', ...n });
    expect(retraits).toEqual(['opsflow-abonnes/d']);
    expect(ajouts).toHaveLength(1);
    expect(ajouts[0]).toMatchObject({ racine: 'opsflow-envois', id: e.id });
  });

  it('un aperçu ne touche que les racines « apercu- »', async () => {
    const { table, ajouts } = tableFausse({ 'opsflow-abonnes': [abonne('a', ['etude'])] });
    const pousser = vi.fn(async () => {});
    const e = await sourceOpsflow(APERCU, table, pousser).envoyer(n, 'Julien');
    expect(pousser).not.toHaveBeenCalled();
    expect(e.cibles).toBe(0);
    expect(ajouts[0].racine).toBe('apercu-opsflow-envois');
  });

  it('refuse d’envoyer sans les clés', async () => {
    const { table } = tableFausse({});
    const source = sourceOpsflow(PROD, table, null);
    expect(source.branche).toBe(false);
    await expect(source.envoyer(n, 'Julien')).rejects.toBeInstanceOf(OpsflowNonBranche);
  });

  it('compte les abonnés', async () => {
    const { table } = tableFausse({ 'opsflow-abonnes': [abonne('a', ['etude']), abonne('b', ['materiel'])] });
    expect(await sourceOpsflow(PROD, table, null).comptes()).toMatchObject({ total: 2, etude: 1, materiel: 1 });
  });
});
