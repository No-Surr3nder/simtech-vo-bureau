import { describe, expect, it } from 'vitest';
import { adresseDuLien, charge, compter, estCategorie, lienValide, preparerEnvoi, quandEnvoi, racines } from './format';

describe('notifications OpsFlow', () => {
  it('reconnaît les quatre sujets, rien d’autre', () => {
    expect(estCategorie('etude')).toBe(true);
    expect(estCategorie('mise-a-jour')).toBe(true);
    expect(estCategorie('toString')).toBe(false);
    expect(estCategorie(undefined)).toBe(false);
  });

  it('n’écrit chez les vrais abonnés qu’en production', () => {
    expect(racines('production')).toEqual({ abonnes: 'opsflow-abonnes', envois: 'opsflow-envois' });
    expect(racines('preview')).toEqual({ abonnes: 'apercu-opsflow-abonnes', envois: 'apercu-opsflow-envois' });
    expect(racines(undefined).abonnes).toBe('apercu-opsflow-abonnes');
  });

  it('n’ouvre que le site public ou OpsFlow', () => {
    expect(lienValide('https://simtech-vo.fr/veille/fiche')).toBe(true);
    expect(lienValide('https://opsflow.simtech-vo.fr/')).toBe(true);
    expect(lienValide('https://simtech-vo.fr/relecture')).toBe(false);
    expect(lienValide('http://simtech-vo.fr/')).toBe(false);
    expect(lienValide('https://exemple.fr/')).toBe(false);
    expect(lienValide('pas un lien')).toBe(false);
  });

  it('complète un chemin du site', () => {
    expect(adresseDuLien('site', 'veille/fiche')).toBe('https://simtech-vo.fr/veille/fiche');
    expect(adresseDuLien('site', ' ')).toBe('https://simtech-vo.fr/');
    expect(adresseDuLien('opsflow', '/ignore')).toBe('https://opsflow.simtech-vo.fr/');
  });

  it('prépare l’envoi ou dit pourquoi pas', () => {
    expect(preparerEnvoi({ category: 'etude', title: ' Nouvelle fiche ', body: ' Lisez-la. ', ouvre: 'site', lien: '/veille' }))
      .toEqual({ category: 'etude', title: 'Nouvelle fiche', body: 'Lisez-la.', url: 'https://simtech-vo.fr/veille' });
    expect(preparerEnvoi({ category: 'autre', title: 'a', body: 'b' })).toEqual({ erreur: 'Choisis le sujet.' });
    expect(preparerEnvoi({ category: 'etude', title: 'x'.repeat(61), body: 'b' })).toHaveProperty('erreur');
    expect(preparerEnvoi({ category: 'etude', title: 'a', body: '' })).toHaveProperty('erreur');
    expect(preparerEnvoi({ category: 'etude', title: 'a', body: 'b', ouvre: 'site', lien: '/relecture/a' })).toHaveProperty('erreur');
  });

  it('compte les appareils par sujet', () => {
    const c = compter([{ categories: ['etude', 'materiel'] }, { categories: ['etude'] }]);
    expect(c).toEqual({ total: 2, etude: 2, 'fiche-reflexe': 0, materiel: 1, 'mise-a-jour': 0 });
  });

  it('envoie au téléphone ce qu’OpsFlow attend', () => {
    expect(JSON.parse(charge('id1', { category: 'etude', title: 't', body: 'b', url: 'https://simtech-vo.fr/' }, '2026-12-15T17:02:00.000Z')))
      .toEqual({ id: 'id1', category: 'etude', title: 't', body: 'b', url: 'https://simtech-vo.fr/', date: '2026-12-15T17:02:00.000Z' });
  });

  it('date un envoi à l’heure de Paris', () => {
    expect(quandEnvoi('2026-12-15T17:02:00.000Z')).toBe('15 décembre à 18 h 02');
  });
});
