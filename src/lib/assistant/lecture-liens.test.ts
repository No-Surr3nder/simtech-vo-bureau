import { describe, expect, it } from 'vitest';
import { gestesDeLecture } from './lecture-liens';
import type { LectureAffichee, LectureMail } from './lecture-schema';

const lecture = (l: Partial<LectureMail> = {}): LectureMail => ({
  resume: 'Le SDIS Exemple demande une formation VO pour 10 stagiaires en janvier.',
  nature: 'demande_formation',
  personne: { prenom: 'Paul', nom: 'Martin', grade: 'Capitaine', fonction: 'Chef de groupement', telephone: '01 02 03 04 05', organisme: 'SDIS Exemple' },
  demande: { formation: 'Ventilation opérationnelle', stagiaires: 10, periode: 'janvier 2027', lieu: null },
  titre_dossier: 'Formation VO · SDIS Exemple',
  evenement: null,
  tache: 'Proposer deux dates en janvier',
  ...l,
});
const affichee = (l: Partial<LectureAffichee> = {}): LectureAffichee => ({ lecture: lecture(), adresse: 'paul@exemple.fr', fiche: null, client: null, dossier: null, ...l });
const param = (lien: string, nom: string) => new URL(lien, 'https://exemple.fr').searchParams.get(nom);

describe('les gestes proposés après lecture d’un mail', () => {
  it('nouvelle personne, nouveau client : fiche, client, dossier et tâche préremplis', () => {
    const g = gestesDeLecture(affichee());
    expect(g.map((x) => x.cle)).toEqual(['fiche', 'client', 'dossier', 'tache']);
    const fiche = g[0]!;
    expect(fiche.lien.startsWith('/repertoire/nouveau?')).toBe(true);
    expect([param(fiche.lien, 'email'), param(fiche.lien, 'prenom'), param(fiche.lien, 'grade'), param(fiche.lien, 'telephone'), param(fiche.lien, 'organisme')])
      .toEqual(['paul@exemple.fr', 'Paul', 'Capitaine', '01 02 03 04 05', 'SDIS Exemple']);
    expect(param(g[1]!.lien, 'nom')).toBe('SDIS Exemple');
    expect(param(g[2]!.lien, 'titre')).toBe('Formation VO · SDIS Exemple');
    expect(param(g[3]!.lien, 'titre')).toBe('Proposer deux dates en janvier');
    expect(g.every((x) => !x.existe)).toBe(true);
  });
  it('ce qui existe déjà s’ouvre, sans doublon', () => {
    const g = gestesDeLecture(affichee({ fiche: 'f1', client: { id: 'c1', nom: 'SDIS Exemple' }, dossier: { id: 'd1', titre: 'Formation VO' } }));
    expect(g.slice(0, 3).map((x) => [x.lien, x.existe])).toEqual([['/repertoire/f1', true], ['/clients/c1', true], ['/dossiers/d1', true]]);
    expect(param(g[3]!.lien, 'dossier')).toBe('d1');
  });
  it('une date précise devient un événement ; une date mal formée est ignorée', () => {
    const avec = gestesDeLecture(affichee({ lecture: lecture({ evenement: { titre: 'Réunion de calage', jour: '2027-01-12', sorte: 'reunion' } }) }));
    const agenda = avec.find((x) => x.cle === 'agenda')!;
    expect([param(agenda.lien, 'jour'), param(agenda.lien, 'sorte'), agenda.detail]).toEqual(['2027-01-12', 'reunion', 'Réunion de calage · 12/01/2027']);
    const mal = gestesDeLecture(affichee({ lecture: lecture({ evenement: { titre: 'x', jour: 'mi-janvier', sorte: 'reunion' } }) }));
    expect(mal.some((x) => x.cle === 'agenda')).toBe(false);
  });
  it('une simple question : pas de fiche client ni de dossier', () => {
    const g = gestesDeLecture(affichee({ lecture: lecture({ nature: 'question', titre_dossier: null, tache: null }) }));
    expect(g.map((x) => x.cle)).toEqual(['fiche']);
  });
});
