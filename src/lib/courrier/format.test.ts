import { describe, expect, it } from 'vitest';
import { apercu, attente, boutonMail, boutonSuivant, compteurs, conversations, conversationsDeLaVue, evenementsDesMails, objetPropre, pointsDeMaBoite, pointsDuCourrier, quandReleve, taillePiece } from './format';
import type { Mail } from './types';

const MOI = 'moi';
let n = 0;
function mail(p: Partial<Mail> = {}): Mail {
  n += 1;
  return {
    id: `m${n}`, messageId: `<m${n}@exemple.fr>`, fil: `<m${n}@exemple.fr>`, sortant: false, deNom: 'Paul Exemple', deAdresse: 'paul@sdis.exemple.fr',
    a: ['contact@exemple.fr'], cc: [], cci: [], objet: 'Demande de formation', recuLe: '2027-01-20T09:00:00Z', texte: 'Bonjour, nous voudrions…', pieces: [],
    publicite: false, reference: null, dossier: null, client: null, etat: 'a_traiter', prisPar: null, traitePar: null, traiteLe: null, tache: null, envoyePar: null, boite: null, ...p,
  };
}

describe('courrier : conversations', () => {
  it('regroupe un fil, ouvre le dernier mail reçu et prend l’état de ses mails reçus', () => {
    const q = mail({ fil: '<f1>', recuLe: '2027-01-19T08:00:00Z', etat: 'traite' });
    const rep = mail({ fil: '<f1>', sortant: true, deNom: 'SimTech-VO', deAdresse: 'contact@exemple.fr', a: ['paul@sdis.exemple.fr'], objet: 'Re: Demande de formation', recuLe: '2027-01-19T10:00:00Z', etat: 'traite' });
    const relance = mail({ fil: '<f1>', objet: 'RE: Re: Demande de formation', recuLe: '2027-01-20T08:00:00Z', etat: 'en_cours', prisPar: { id: MOI, prenom: 'Julien' }, dossier: { id: 'd1', titre: 'Formation' }, client: { id: 'c1', nom: 'SDIS A' } });
    const autre = mail({ recuLe: '2027-01-18T08:00:00Z' });
    const [c1, c2] = conversations([q, rep, relance, autre]);
    expect(c1).toMatchObject({ fil: '<f1>', id: relance.id, nombre: 3, etat: 'en_cours', objet: 'Demande de formation', correspondant: 'Paul Exemple', attendDepuis: relance.recuLe });
    expect(c1!.dossier?.id).toBe('d1');
    expect(c2!.id).toBe(autre.id);
  });

  it('une conversation de publicités est écartée ; une réponse seule est réglée', () => {
    const [pub] = conversations([mail({ publicite: true, etat: 'ignore' })]);
    expect(pub).toMatchObject({ etat: 'ignore', publicite: true });
    const [envoi] = conversations([mail({ sortant: true, a: ['x@exemple.fr'], etat: 'traite' })]);
    expect(envoi).toMatchObject({ etat: 'traite', correspondant: 'x@exemple.fr' });
  });

  it('« À traiter » montre aussi ce dont je m’occupe ; les compteurs suivent', () => {
    const liste = conversations([
      mail({ etat: 'a_traiter' }), mail({ etat: 'en_cours', prisPar: { id: MOI, prenom: 'Julien' } }),
      mail({ etat: 'en_cours', prisPar: { id: 'loic', prenom: 'Loïc' } }), mail({ etat: 'traite' }), mail({ etat: 'ignore', publicite: true }),
    ]);
    expect(conversationsDeLaVue(liste, 'a_traiter', MOI)).toHaveLength(2);
    expect(compteurs(liste, MOI)).toEqual({ a_traiter: 2, en_cours: 2, regles: 1, ecartes: 1 });
  });
});

describe('courrier : points de l’accueil', () => {
  const aujourdhui = '2027-01-22';
  it('ce dont je m’occupe et les mails de mes dossiers sont pour moi ; ceux des dossiers des autres ne s’affichent pas', () => {
    const liste = conversations([
      mail({ etat: 'en_cours', prisPar: { id: MOI, prenom: 'Julien' }, client: { id: 'c1', nom: 'SDIS A' }, recuLe: '2027-01-20T09:00:00Z' }),
      mail({ dossier: { id: 'd-moi', titre: 'X' }, client: { id: 'c2', nom: 'SDIS B' } }),
      mail({ dossier: { id: 'd-loic', titre: 'Y' } }),
      mail({ deNom: null, deAdresse: 'inconnu@exemple.fr', objet: 'Question', recuLe: '2027-01-22T07:00:00Z' }),
    ]);
    const suiveurs = new Map([['d-moi', [MOI, 'loic']], ['d-loic', ['loic']]]);
    const points = pointsDuCourrier(liste, MOI, suiveurs, aujourdhui);
    expect(points.map((p) => [p.titre, p.pour])).toEqual([
      ['Répondre à SDIS A', 'moi'], ['SDIS B a écrit', 'moi'], ['Mail de inconnu@exemple.fr à prendre', 'a_prendre'],
    ]);
    expect(points[0]!.detail).toBe('Demande de formation · depuis 2 jours');
    expect(points[2]!.lien).toMatch(/^\/courrier\//);
  });

  it('au-delà de deux mails sans responsable, une seule ligne', () => {
    const liste = conversations([
      mail({ recuLe: '2027-01-21T09:00:00Z' }), mail({ deNom: 'Mairie', recuLe: '2027-01-19T09:00:00Z' }), mail({ recuLe: '2027-01-22T09:00:00Z' }),
    ]);
    const [point] = pointsDuCourrier(liste, MOI, new Map(), aujourdhui);
    expect(point).toMatchObject({ titre: '3 mails attendent quelqu’un', detail: 'Le plus ancien : Mairie, depuis 3 jours', pour: 'a_prendre', lien: '/courrier' });
  });
});

describe('courrier : écriture', () => {
  it('nettoie l’objet, abrège le texte, écrit les tailles et l’attente', () => {
    expect(objetPropre('RE : TR: Re: Devis')).toBe('Devis');
    expect(objetPropre('  ')).toBe('(sans objet)');
    expect(apercu('Bonjour,\n\n  voici   le devis.', 12)).toBe('Bonjour, vo…');
    expect(taillePiece(800)).toBe('800 o');
    expect(taillePiece(340_000)).toBe('332 ko');
    expect(taillePiece(2_500_000)).toBe('2,4 Mo');
    expect(attente('2027-01-22T08:00:00Z', '2027-01-22')).toBeNull();
    expect(attente('2027-01-21T08:00:00Z', '2027-01-22')).toBe('depuis hier');
  });

  it('un seul bouton : le prendre, le régler si c’est moi, le rouvrir ; rien sur un envoi', () => {
    expect(boutonMail({ etat: 'a_traiter', prisPar: null }, MOI, false)?.libelle).toBe('Je m’en occupe');
    expect(boutonMail({ etat: 'en_cours', prisPar: { id: MOI, prenom: 'J' } }, MOI, false)?.libelle).toBe('C’est réglé');
    expect(boutonMail({ etat: 'en_cours', prisPar: { id: 'loic', prenom: 'Loïc' } }, MOI, false)).toBeNull();
    expect(boutonMail({ etat: 'traite', prisPar: null }, MOI, false)?.libelle).toBe('Rouvrir');
    expect(boutonMail({ etat: 'traite', prisPar: null }, MOI, true)).toBeNull();
  });

  it('les mails d’un dossier entrent dans son fil, avec leur lien', () => {
    const [recu, envoye] = evenementsDesMails([
      mail({ id: 'a1', objet: 'Re: Devis D-2027-004', texte: 'Le devis nous va.' }),
      mail({ id: 'a2', sortant: true, a: ['paul@sdis.exemple.fr'], objet: 'Devis', texte: '' }),
    ]);
    expect(recu).toMatchObject({ titre: 'Paul Exemple a écrit', texte: 'Devis D-2027-004 · Le devis nous va.', lien: '/courrier/a1' });
    expect(envoye).toMatchObject({ titre: 'Mail envoyé à paul@sdis.exemple.fr', texte: 'Devis' });
    const [toi, loic] = evenementsDesMails([
      mail({ sortant: true, a: ['paul@sdis.exemple.fr'], envoyePar: { id: MOI, prenom: 'Julien' } }),
      mail({ sortant: true, a: ['paul@sdis.exemple.fr'], envoyePar: { id: 'loic', prenom: 'Loïc' } }),
    ], MOI);
    expect([toi!.titre, loic!.titre]).toEqual(['Tu as répondu à paul@sdis.exemple.fr', 'Loïc a répondu à paul@sdis.exemple.fr']);
  });
});

describe('ma boîte', () => {
  it('chaque mail à traiter devient un point pour moi ; au-delà de trois, une seule ligne', () => {
    const deux = conversations([
      mail({ deNom: 'Edouard', objet: 'Relecture', recuLe: '2027-01-22T07:00:00Z' }),
      mail({ deNom: 'Lt Marie Essai', objet: 'Formation formateurs', recuLe: '2027-01-20T09:00:00Z' }),
      mail({ etat: 'traite' }),
    ]);
    expect(pointsDeMaBoite(deux, '2027-01-22').map((p) => [p.titre, p.detail, p.pour])).toEqual([
      ['Edouard t’a écrit', 'Relecture', 'moi'], ['Lt Marie Essai t’a écrit', 'Formation formateurs · depuis 2 jours', 'moi'],
    ]);
    const beaucoup = conversations([1, 2, 3, 4].map((i) => mail({ deNom: `Expéditeur ${i}`, recuLe: `2027-01-2${i}T07:00:00Z` })));
    expect(pointsDeMaBoite(beaucoup, '2027-01-25')).toEqual([{ id: 'boite:tous', titre: '4 mails t’attendent dans ta boîte', detail: 'Le plus récent : Expéditeur 4', pour: 'moi', lien: '/boite' }]);
  });

  it('dit quand la boîte a été relevée', () => {
    expect(quandReleve('2027-01-22T08:05:00Z', '2027-01-22')).toBe('à 9 h 05');
    expect(quandReleve('2027-01-21T08:05:00Z', '2027-01-22')).toBe('hier à 9 h 05');
  });
});


describe('le bouton d’un mail, tout de suite après le geste', () => {
  it('prendre → régler → rouvrir → prendre', () => {
    expect(boutonSuivant({ sorte: 'prendre', libelle: 'Je m’en occupe' })).toEqual({ sorte: 'regler', libelle: 'C’est réglé' });
    expect(boutonSuivant({ sorte: 'regler', libelle: 'C’est réglé' })).toEqual({ sorte: 'rouvrir', libelle: 'Rouvrir' });
    expect(boutonSuivant({ sorte: 'rouvrir', libelle: 'Rouvrir' })).toEqual({ sorte: 'prendre', libelle: 'Je m’en occupe' });
  });
});
