import { describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));
const { sourceVercel, tableau, tempsSimflow, titresDesFiches, StatsNonBranchees } = await import('./source');

const reponse = (status: number, corps: unknown) => new Response(typeof corps === 'string' ? corps : JSON.stringify(corps), { status });

describe('source des statistiques', () => {
  it('interroge Web Analytics avec l’équipe et le projet', async () => {
    const vus: string[] = [];
    const chercher = vi.fn<typeof fetch>(async (url) => { vus.push(String(url)); return reponse(200, { data: { visitors: 12, pageviews: 30 } }); });
    const s = sourceVercel('jeton', chercher as unknown as typeof fetch);
    expect(await s.compter('site', new Date('2026-12-01T00:00:00Z'), new Date('2026-12-02T00:00:00Z'))).toEqual({ visiteurs: 12, pages: 30 });
    expect(vus[0]).toContain('/v1/query/web-analytics/visits/count?');
    expect(vus[0]).toContain('projectId=prj_5DXmGqGR0LbkdIQih5IgmADuF0vg');
    expect(vus[0]).toContain('teamId=team_P25Ovehe6JAEvZttxJ4PrauG');
    expect(chercher.mock.calls[0][1]).toMatchObject({ headers: { authorization: 'Bearer jeton' } });
  });

  it('un jeton refusé dit « pas branché », une mesure pas activée donne zéro', async () => {
    const refuse = sourceVercel('x', (async () => reponse(403, 'non')) as unknown as typeof fetch);
    await expect(refuse.compter('site', new Date(), new Date())).rejects.toBeInstanceOf(StatsNonBranchees);
    const inactive = sourceVercel('x', (async () => reponse(400, '{"error":"web_analytics_not_enabled"}')) as unknown as typeof fetch);
    expect(await inactive.compter('opsflow', new Date(), new Date())).toEqual({ visiteurs: 0, pages: 0 });
    expect(await inactive.repartir('opsflow', 'day', new Date(), new Date())).toEqual([]);
  });

  it('assemble le tableau d’OpsFlow sans ses pages techniques', async () => {
    const s = {
      compter: vi.fn(async (_p: string, _d: Date, _j: Date, filtre?: string) => (
        filtre === "requestPath eq '/installation'" ? { visiteurs: 2, pages: 2 }
          : filtre?.startsWith('requestPath in') ? { visiteurs: 3, pages: 5 }
          : filtre === "requestPath eq '/'" ? { visiteurs: 9, pages: 14 }
          : filtre ? { visiteurs: 1, pages: 1 } : { visiteurs: 10, pages: 40 })),
      repartir: vi.fn(async (_p: string, par: string) => (par === 'requestPath' ? [{ cle: '/', visiteurs: 9, pages: 14 }, { cle: '/installation', visiteurs: 2, pages: 2 }, { cle: '/mousse', visiteurs: 4, pages: 6 }] : [])),
    };
    const t = await tableau('opsflow', 7, new Date('2026-12-15T12:00:00Z'), s);
    expect(t.total).toEqual({ visiteurs: 10, pages: 35 });
    expect(t.installations.pages).toBe(2);
    expect(t.ouvertures.pages).toBe(14);
    expect(t.pages.map((p) => p.cle)).toEqual(['/mousse']);
    expect(t.jours).toHaveLength(7);
    expect(t.jours.at(-1)?.cle).toBe('2026-12-15');
  });

  it('additionne les fiches lues du site', async () => {
    const s = {
      compter: vi.fn(async () => ({ visiteurs: 1, pages: 1 })),
      repartir: vi.fn(async (_p: string, par: string) => (par === 'requestPath' ? [{ cle: '/ressources/a', visiteurs: 2, pages: 3 }, { cle: '/ressources/', visiteurs: 5, pages: 5 }, { cle: '/ressources/b/', visiteurs: 1, pages: 4 }] : [])),
    };
    expect((await tableau('site', 30, new Date(), s)).fiches).toEqual({ visiteurs: 3, pages: 7 });
  });

  it('lit les titres des fiches sur le site, sans planter si le site ne répond pas', async () => {
    const chercher = vi.fn<typeof fetch>(async (url) => (String(url).endsWith('/a') ? reponse(200, '<title>Fiche A · SimTech-VO</title>') : reponse(500, '')));
    expect(await titresDesFiches(['/', '/ressources/a', '/ressources/b', '/ressources/glossaire'], chercher)).toEqual({ '/ressources/a': 'Fiche A' });
    expect(chercher).toHaveBeenCalledTimes(2);
  });

  it('lit le temps passé sur SimFlow avec sa clé', async () => {
    await expect(tempsSimflow(7, new Date(), fetch, {} as NodeJS.ProcessEnv)).rejects.toBeInstanceOf(StatsNonBranchees);
    const chercher = vi.fn(async () => reponse(200, [{ day: '2026-12-15', screen: 'labo', minutes: 12, visits: 1 }]));
    const t = await tempsSimflow(7, new Date('2026-12-15T12:00:00Z'), chercher as unknown as typeof fetch, { SIMFLOW_SUPABASE_SECRET: 'cle' } as unknown as NodeJS.ProcessEnv);
    expect(t.minutes).toBe(12);
    expect(String((chercher.mock.calls[0] as unknown[])[0])).toContain('/rest/v1/usage_minutes?select=day,screen,minutes,visits&day=gte.2026-12-02');
  });
});
