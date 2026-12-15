import { describe, expect, it } from 'vitest';
import { calculerTemps, duree, estFiche, titreDePage, estPeriode, estProjet, evolution, joursComplets, lesPlusVus, nomAppareil, nomEcranOpsflow, nomFiche, nomSource, parJour, resume, variation } from './calcul';
import type { Tableau } from './types';

const Z = { visiteurs: 0, pages: 0 };
const tab = (p: Partial<Tableau>): Tableau => ({ projet: 'site', periode: 30, total: Z, avant: Z, fiches: Z, contacts: Z, installations: Z, ouvertures: Z, redirections: Z, jours: [], pages: [], sources: [], pays: [], appareils: [], ...p });

describe('statistiques', () => {
  it('reconnaît projet et période', () => {
    expect(estProjet('opsflow')).toBe(true);
    expect(estProjet('autre')).toBe(false);
    expect(estPeriode(90)).toBe(true);
    expect(estPeriode(14)).toBe(false);
  });

  it('dit l’évolution', () => {
    expect(variation(120, 100)).toBe(20);
    expect(variation(5, 0)).toBeNull();
    expect(evolution(20, 30)).toEqual({ texte: '+20 % par rapport au mois d’avant', ton: 'haut' });
    expect(evolution(-8, 7).ton).toBe('bas');
    expect(evolution(0, 90).texte).toBe('pareil que les 3 mois d’avant');
    expect(evolution(null, 7).ton).toBe('aucune');
  });

  it('complète les jours sans visite', () => {
    const j = joursComplets([{ cle: '2026-12-02', visiteurs: 4, pages: 9 }], new Date('2026-12-01T00:00:00Z'), 3);
    expect(j.map((x) => [x.cle, x.visiteurs])).toEqual([['2026-12-01', 0], ['2026-12-02', 4], ['2026-12-03', 0]]);
  });

  it('parle en moyenne par jour', () => {
    expect(parJour([0, 0])).toBe('aucune sur la période');
    expect(parJour([0, 1])).toBe('moins d’une par jour');
    expect(parJour([10, 18])).toBe('environ 14 par jour');
  });

  it('nomme sources, appareils, écrans et fiches', () => {
    expect(nomSource('')).toBe('Adresse tapée ou favori');
    expect(nomSource('www.google.fr')).toBe('Recherche Google');
    expect(nomSource('opsflow.simtech-vo.fr')).toBe('Un autre site SimTech-VO');
    expect(nomSource('exemple.fr')).toBe('exemple.fr');
    expect(nomAppareil('mobile')).toBe('Téléphone');
    expect(nomEcranOpsflow('/fiches/mixed')).toBe('Fiche : Ventilation mixte');
    expect(estFiche('/ressources/ventilation-en-parking')).toBe(true);
    expect(estFiche('/ressources/')).toBe(false);
    expect(nomFiche('/ressources/ventilation-en-parking')).toBe('Ventilation en parking');
    expect(estFiche('/ressources/glossaire')).toBe(false);
    expect(titreDePage('<html><title>VPP en parking : l&#39;essai · SimTech-VO</title>')).toBe('VPP en parking : l’essai');
    expect(titreDePage('<p>rien</p>')).toBeNull();
  });

  it('garde les fiches pour le site, les écrans pour OpsFlow', () => {
    const pages = [{ cle: '/', visiteurs: 9, pages: 20 }, { cle: '/ressources/vpp-parking', visiteurs: 3, pages: 5 }];
    expect(lesPlusVus(tab({ pages }), 'site')).toEqual([{ nom: 'Vpp parking', n: 5, chemin: '/ressources/vpp-parking' }]);
    expect(lesPlusVus(tab({ pages }), 'site', { '/ressources/vpp-parking': 'VPP en parking' })[0].nom).toBe('VPP en parking');
    expect(lesPlusVus(tab({ pages: [{ cle: '/mousse', visiteurs: 1, pages: 2 }] }), 'opsflow')[0].nom).toBe('Mousse');
  });

  it('résume en une phrase et des points', () => {
    const t = tab({
      total: { visiteurs: 120, pages: 300 }, avant: { visiteurs: 100, pages: 250 },
      sources: [{ cle: 'www.google.fr', visiteurs: 60, pages: 0 }, { cle: '', visiteurs: 40, pages: 0 }],
      appareils: [{ cle: 'mobile', visiteurs: 84, pages: 0 }, { cle: 'desktop', visiteurs: 36, pages: 0 }],
    });
    const r = resume(t, 'site', 30, { nom: 'VPP en parking', n: 12 });
    expect(r.phrase).toBe('Ces 30 derniers jours, 120 personnes sont venues sur le site, 20 % de plus que le mois d’avant.');
    expect(r.points).toEqual(['La fiche la plus lue : « VPP en parking » (12 lectures).', 'Ils arrivent surtout par Google ou en tapant l’adresse.', '7 sur 10 viennent sur téléphone.']);
  });

  it('compte le temps passé sur SimFlow', () => {
    const maintenant = new Date('2026-12-15T12:00:00Z');
    const t = calculerTemps([
      { day: '2026-12-15', screen: 'labo', minutes: 30, visits: 2 },
      { day: '2026-12-14', screen: 'atelier', minutes: 15, visits: 1 },
      { day: '2026-12-01', screen: 'labo', minutes: 20, visits: 1 },
      { day: '2026-12-07', screen: 'labo', minutes: 10, visits: 1 },
    ], 7, maintenant);
    expect(t.minutes).toBe(45);
    expect(t.minutesAvant).toBe(10);
    expect(t.visites).toBe(3);
    expect(t.jours).toHaveLength(7);
    expect(t.jours.at(-1)).toEqual({ jour: '2026-12-15', minutes: 30 });
    expect(t.ecrans).toEqual([{ ecran: 'labo', minutes: 30 }, { ecran: 'atelier', minutes: 15 }]);
    expect(duree(45)).toBe('45 min');
    expect(duree(125)).toBe('2 h 05');
  });
});
