import { describe, expect, it } from 'vitest';
import { etatInvitation, finProlongee, joursRestants, messageInvitation, nomSdis, preparerInvitation } from './format';

const maintenant = new Date('2026-12-15T12:00:00Z');

describe('Bêta SimFlow', () => {
  it('prépare une invitation propre, ou la refuse', () => {
    expect(preparerInvitation({ label: ' Paul Exemple ', email: ' Paul@Exemple.FR ', duree: '30' })).toEqual({ label: 'Paul Exemple', email: 'paul@exemple.fr', duration_days: 30 });
    expect(preparerInvitation({ label: '', email: 'paul@exemple.fr' })).toBeNull();
    expect(preparerInvitation({ label: 'Paul', email: 'pas-une-adresse' })).toBeNull();
    expect(preparerInvitation({ label: 'Paul', email: 'paul@exemple.fr', duree: '90' })).toBeNull();
  });
  it('écrit le message à partager avec le lien personnel', () => {
    const m = messageInvitation({ label: 'Paul Exemple', email: 'paul@exemple.fr', token: 'abc', duration_days: 15 });
    expect(m).toMatch(/^Salut Paul !/);
    expect(m).toContain('pendant 15 jours');
    expect(m).toContain('https://simflow.simtech-vo.fr/?invitation=abc');
  });
  it('dit où en est une invitation et combien de jours il reste', () => {
    expect(etatInvitation({ used_at: null, expires_at: '2026-12-20T00:00:00Z' }, maintenant)).toBe('attente');
    expect(etatInvitation({ used_at: '2026-12-10T00:00:00Z', expires_at: '2026-12-20T00:00:00Z' }, maintenant)).toBe('utilisee');
    expect(etatInvitation({ used_at: null, expires_at: '2026-12-01T00:00:00Z' }, maintenant)).toBe('expiree');
    expect(joursRestants('2026-12-18T12:00:00Z', maintenant)).toBe(3);
    expect(joursRestants('2026-12-10T12:00:00Z', maintenant)).toBeLessThanOrEqual(0);
  });
  it('prolonge à partir d’aujourd’hui si la bêta est finie, sinon à partir de sa fin', () => {
    expect(finProlongee('2026-12-10T12:00:00Z', 15, maintenant).toISOString()).toBe('2026-12-30T12:00:00.000Z');
    expect(finProlongee('2026-12-20T12:00:00Z', 15, maintenant).toISOString()).toBe('2027-01-04T12:00:00.000Z');
    expect(nomSdis('SDIS_33')).toBe('SDIS 33');
  });
});

describe('usage des testeurs', () => {
  it('additionne le temps, garde l’écran le plus utilisé et le dernier jour', async () => {
    const { calculerUsage } = await import('./format');
    const u = calculerUsage([
      { user_id: 'a', day: '2026-12-10', screen: 'labo', minutes: 30, visits: 1 },
      { user_id: 'a', day: '2026-12-14', screen: 'atelier', minutes: 10, visits: 1 },
      { user_id: 'a', day: '2026-12-15', screen: 'labo', minutes: 0, visits: 1 },
      { user_id: 'b', day: '2026-12-01', screen: 'accueil', minutes: 0, visits: 1 },
    ]);
    expect(u.a).toEqual({ minutes: 40, ecran: 'labo', dernierJour: '2026-12-14' });
    expect(u.b).toEqual({ minutes: 0, ecran: null, dernierJour: null });
  });

  it('le dit en une ligne', async () => {
    const { texteUsage } = await import('./format');
    expect(texteUsage({ minutes: 130, ecran: 'labo', dernierJour: '2026-12-15' }, '2026-12-16')).toBe('2 h 10 sur SimFlow · surtout Laboratoire · dernière fois hier');
    expect(texteUsage({ minutes: 12, ecran: null, dernierJour: '2026-12-16' }, '2026-12-16')).toBe('12 min sur SimFlow · dernière fois aujourd’hui');
    expect(texteUsage({ minutes: 50, ecran: 'atelier', dernierJour: '2026-11-20' }, '2026-12-16')).toBe('50 min sur SimFlow · surtout Atelier · dernière fois le 20 novembre');
    expect(texteUsage(undefined, '2026-12-16')).toBe('Pas encore utilisé SimFlow');
  });
});
