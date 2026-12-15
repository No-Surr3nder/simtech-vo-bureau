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
