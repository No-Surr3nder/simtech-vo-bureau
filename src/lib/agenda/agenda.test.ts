import { describe, expect, it } from 'vitest';
import { blocJour, heure, lundiDe, quand } from './format';
import { echapper, genererIcs, plier, type LigneFlux } from './ics';
import { elementsAVenir, parPeriode, reponsesAttendues } from './regroupement';
import type { Evenement } from './types';

const LUNDI = '2026-12-14';
const MOI = 'moi';
let n = 0;
const ev = (p: Partial<Evenement>): Evenement => ({
  id: `e${++n}`, sorte: 'reunion', titre: 'Réunion du bureau', jour: '2026-12-18', jourFin: null, heureDebut: '20:30:00', heureFin: '22:00:00',
  lieu: null, note: null, aConfirmer: false, membre: null, creePar: null, annule: false,
  point: null, trajet: null, peages: null, voitures: 1, nuitees: 0, dossier: null, ...p,
});

describe('format de l’agenda', () => {
  it('écrit les heures et les jours comme au bureau', () => {
    expect(heure('20:30:00')).toBe('20 h 30');
    expect(heure('22:00')).toBe('22 h');
    expect(blocJour('2026-12-18')).toEqual({ semaine: 'ven.', numero: '18' });
    expect(lundiDe('2026-12-20')).toBe('2026-12-14');
    expect(lundiDe(LUNDI)).toBe(LUNDI);
  });

  it('dit quand, en une ligne', () => {
    expect(quand(ev({}), LUNDI)).toBe('Vendredi 18 décembre · 20 h 30 – 22 h');
    expect(quand(ev({ heureDebut: null, heureFin: null }), LUNDI)).toBe('Vendredi 18 décembre · toute la journée');
    expect(quand(ev({ jour: '2026-12-21', jourFin: '2027-01-03', heureDebut: null, heureFin: null }), LUNDI)).toBe('Du 21 décembre au 3 janvier 2027');
  });
});

describe('regroupement de l’agenda', () => {
  const reunion = ev({ titre: 'Réunion du bureau', lieu: 'https://visio.exemple.fr/x' });
  const absence = ev({ sorte: 'absence', titre: 'Vincent absent', jour: '2026-12-10', jourFin: '2026-12-22', heureDebut: null, heureFin: null, membre: { id: 'v', prenom: 'Vincent' } });
  const passee = ev({ titre: 'Ancienne', jour: '2026-12-01' });
  const ag = ev({ titre: 'Assemblée générale', jour: '2027-01-16', heureDebut: '14:00', heureFin: null });
  const tache = { id: 't1', titre: 'Signer la convocation', note: null, etat: 'a_faire' as const, echeance: '2026-12-22', responsable: { id: MOI, prenom: 'Julien' }, creePar: null, creeLe: '', finiLe: null, dossier: null };

  it('range par semaine puis par mois, sans le passé', () => {
    const elements = elementsAVenir([reunion, absence, passee, ag], [tache], [], MOI, LUNDI);
    const periodes = parPeriode(elements, LUNDI);
    expect(periodes.map((p) => [p.titre, p.elements.map((e) => e.titre)])).toEqual([
      ['Cette semaine', ['Vincent absent', 'Réunion du bureau']],
      ['Semaine prochaine', ['Signer la convocation']],
      ['Janvier 2027', ['Assemblée générale']],
    ]);
    expect(periodes[0].sous).toBe('14 – 20 décembre');
    expect(elements.find((e) => e.titre === 'Réunion du bureau')?.sous).toBe('20 h 30 – 22 h · en visio · tu viens ?');
    expect(elements.find((e) => e.titre === 'Signer la convocation')?.sous).toBe('Ta tâche');
  });

  it('demande une réponse pour les réunions proches seulement', () => {
    const lointaine = ev({ jour: '2027-02-10' });
    const repondue = ev({});
    const attendues = reponsesAttendues([reunion, lointaine, repondue, absence], [{ evenement: repondue.id, membre: MOI, vient: true }], MOI, LUNDI);
    expect(attendues.map((e) => e.id)).toEqual([reunion.id]);
  });
});

describe('fichier de calendrier', () => {
  const ligne = (p: Partial<LigneFlux>): LigneFlux => ({
    uid: 'evenement-abc', sorte: 'reunion', titre: 'Réunion du bureau', jour: '2026-12-18', jour_fin: null, heure_debut: '20:30:00', heure_fin: '22:00:00',
    lieu: 'Visio, lien le jour même', note: null, a_confirmer: false, annule: false, maj_le: '2026-12-14T10:00:00+00:00', ...p,
  });

  it('échappe et plie les lignes', () => {
    expect(echapper('a, b; c\\d\ne')).toBe('a\\, b\\; c\\\\d\\ne');
    const longue = 'DESCRIPTION:' + 'é'.repeat(60);
    const pliee = plier(longue);
    expect(pliee.split('\r\n ').every((m) => new TextEncoder().encode(m).length <= 75)).toBe(true);
    expect(pliee.replaceAll('\r\n ', '')).toBe(longue);
  });

  it('écrit des heures de Paris, une journée entière et une annulation', () => {
    const ics = genererIcs([
      ligne({}),
      ligne({ uid: 'evenement-abs', sorte: 'absence', titre: 'Vincent absent', jour: '2026-12-21', jour_fin: '2027-01-03', heure_debut: null, heure_fin: null, lieu: null }),
      ligne({ uid: 'evenement-x', annule: true }),
      ligne({ uid: 'tache-t1', sorte: 'echeance', titre: 'À faire : Signer', heure_debut: null, heure_fin: null, lieu: null }),
    ]);
    expect(ics.startsWith('BEGIN:VCALENDAR\r\nVERSION:2.0\r\n')).toBe(true);
    expect(ics).toContain('DTSTART;TZID=Europe/Paris:20261218T203000\r\nDTEND;TZID=Europe/Paris:20261218T220000');
    expect(ics).toContain('LOCATION:Visio\\, lien le jour même');
    expect(ics).toContain('DTSTART;VALUE=DATE:20261221\r\nDTEND;VALUE=DATE:20270104');
    expect(ics).toContain('SUMMARY:Annulé : Réunion du bureau');
    expect(ics).toContain('STATUS:CANCELLED');
    expect(ics).toContain('URL:https://bureau.simtech-vo.fr/taches/t1');
    expect(ics.split('\r\n').filter((l) => l === 'BEGIN:VEVENT')).toHaveLength(4);
    expect(ics.endsWith('END:VCALENDAR\r\n')).toBe(true);
  });
});
