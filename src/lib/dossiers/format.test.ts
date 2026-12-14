import { describe, expect, it } from 'vitest';
import { boutonPrincipal, compteurs, depuis, dossiersDeLaVue, etatDossier, etapeSuivante, filDeDossier, nomDossier, objetDossier, pointsDesDossiers, quandFormation } from './format';
import type { Dossier } from './types';

const AUJOURDHUI = '2026-12-14';
const MOI = { id: 'moi', prenom: 'Julien' };
const LOIC = { id: 'loic', prenom: 'Loïc' };
const SDIS = { id: 'c1', nom: 'SDIS (exemple A)', service: 'Groupement formation', ville: null, personnePublique: true, voEnPlace: true };
let n = 0;
const dossier = (p: Partial<Dossier> = {}): Dossier => ({
  id: `d${++n}`, sorte: 'affaire', titre: 'Formation formateur VO', client: SDIS, responsable: MOI, binome: null, etape: 'demande',
  etapeLe: '2026-12-14T08:00:00Z', note: null, closLe: null, issue: null, creePar: MOI, creeLe: '2026-12-10T08:00:00Z',
  majLe: `2026-12-1${n % 4}T08:00:00Z`, formation: null, taches: { total: 0, finies: 0 }, ...p,
});

describe('nom, objet et étapes', () => {
  it('lit le client d’une affaire, le titre d’un projet', () => {
    expect(nomDossier(dossier())).toBe('SDIS (exemple A)');
    expect(nomDossier(dossier({ sorte: 'projet', client: null, etape: null, titre: 'Assemblée générale 2027' }))).toBe('Assemblée générale 2027');
    expect(objetDossier(dossier({ formation: { id: 'e', jour: '2027-01-21', heureDebut: '08:30', lieu: null, annule: false } }), AUJOURDHUI)).toBe('Formation formateur VO · 21 janvier 2027');
    expect(objetDossier(dossier({ sorte: 'projet' }), AUJOURDHUI)).toBe('Projet du bureau');
  });
  it('passe d’une étape à la suivante, jusqu’à payé', () => {
    expect(etapeSuivante('demande')).toBe('devis');
    expect(etapeSuivante('facture')).toBe('paye');
    expect(etapeSuivante('paye')).toBeNull();
  });
  it('dit depuis quand', () => {
    expect(depuis('2026-12-14T07:00:00Z', AUJOURDHUI)).toBe('aujourd’hui');
    expect(depuis('2026-12-13T07:00:00Z', AUJOURDHUI)).toBe('hier');
    expect(depuis('2026-12-10T07:00:00Z', AUJOURDHUI)).toBe('il y a 4 j');
  });
});

describe('etatDossier', () => {
  it('une demande qui attend depuis 3 jours passe en rouge', () => {
    expect(etatDossier(dossier({ etapeLe: '2026-12-13T09:00:00Z' }), AUJOURDHUI)).toEqual({ texte: 'Reçue hier', ton: 'attente' });
    expect(etatDossier(dossier({ etapeLe: '2026-12-10T09:00:00Z' }), AUJOURDHUI)).toEqual({ texte: 'Reçue il y a 4 j', ton: 'retard' });
  });
  it('la formation : date à fixer, dans N jours, puis à facturer', () => {
    const f = (jour: string) => ({ id: 'e', jour, heureDebut: null, lieu: null, annule: false });
    expect(etatDossier(dossier({ etape: 'formation' }), AUJOURDHUI).texte).toBe('Date à fixer');
    expect(etatDossier(dossier({ etape: 'formation', formation: f('2026-12-15') }), AUJOURDHUI).texte).toBe('Formation demain');
    expect(etatDossier(dossier({ etape: 'formation', formation: f('2026-12-20') }), AUJOURDHUI).texte).toBe('Formation dans 6 j');
    expect(etatDossier(dossier({ etape: 'formation', formation: f('2026-12-01') }), AUJOURDHUI)).toEqual({ texte: 'Formation faite : à facturer', ton: 'retard' });
  });
  it('un projet compte ses tâches ; un dossier clos dit son issue', () => {
    expect(etatDossier(dossier({ sorte: 'projet', etape: null, taches: { total: 7, finies: 4 } }), AUJOURDHUI).texte).toBe('4 tâches sur 7');
    expect(etatDossier(dossier({ closLe: '2026-12-12T10:00:00Z', issue: 'sans_suite' }), AUJOURDHUI).texte).toBe('Sans suite');
  });
});

describe('boutonPrincipal', () => {
  it('à prendre : « Je prends » pour tout le bureau', () => {
    expect(boutonPrincipal(dossier({ responsable: null }), 'loic', false)?.sorte).toBe('prendre');
  });
  it('au responsable : le devis, puis l’étape suivante, puis clore', () => {
    expect(boutonPrincipal(dossier(), 'moi', false)).toEqual({ sorte: 'devis', libelle: 'Préparer le devis', devis: null });
    expect(boutonPrincipal(dossier({ etape: 'devis' }), 'moi', false, [{ id: 'd1', statut: 'brouillon' }])).toEqual({ sorte: 'devis', libelle: 'Reprendre le devis', devis: 'd1' });
    expect(boutonPrincipal(dossier({ etape: 'devis' }), 'moi', false, [{ id: 'd1', statut: 'valide' }])).toEqual({ sorte: 'devis', libelle: 'Envoyer le devis', devis: 'd1' });
    expect(boutonPrincipal(dossier({ etape: 'devis' }), 'moi', false, [{ id: 'd1', statut: 'envoye' }])).toEqual({ sorte: 'devis', libelle: 'Suivre le devis', devis: 'd1' });
    expect(boutonPrincipal(dossier({ etape: 'devis' }), 'moi', false, [{ id: 'd1', statut: 'refuse' }])).toEqual({ sorte: 'devis', libelle: 'Préparer un nouveau devis', devis: null });
    expect(boutonPrincipal(dossier({ etape: 'devis' }), 'moi', false, [{ id: 'd1', statut: 'accepte' }])).toEqual({ sorte: 'etape', libelle: 'Étape suivante : Formation', etape: 'formation' });
    expect(boutonPrincipal(dossier({ etape: 'formation' }), 'moi', false, [{ id: 'd1', statut: 'brouillon' }])?.sorte).toBe('etape');
    expect(boutonPrincipal(dossier({ etape: 'paye' }), 'moi', false)?.sorte).toBe('clore');
    expect(boutonPrincipal(dossier({ sorte: 'projet', etape: null }), 'moi', false)?.sorte).toBe('tache');
  });
  it('après la formation : la facture, depuis le devis accepté, jusqu’au paiement', () => {
    const accepte = [{ id: 'v1', statut: 'accepte' as const }];
    const future = { id: 'e', jour: '2027-01-21', heureDebut: null, lieu: null, annule: false };
    expect(boutonPrincipal(dossier({ etape: 'formation', formation: future }), 'moi', false, accepte, [], '2026-12-14')?.sorte).toBe('etape');
    expect(boutonPrincipal(dossier({ etape: 'formation', formation: future }), 'moi', false, accepte, [], '2027-01-22'))
      .toEqual({ sorte: 'facture', libelle: 'Préparer la facture', facture: null, devis: 'v1' });
    expect(boutonPrincipal(dossier({ etape: 'facture' }), 'moi', false, accepte, [{ id: 'f1', statut: 'brouillon' }], '2027-01-22'))
      .toEqual({ sorte: 'facture', libelle: 'Reprendre la facture', facture: 'f1', devis: null });
    expect(boutonPrincipal(dossier({ etape: 'facture' }), 'moi', false, accepte, [{ id: 'f1', statut: 'envoyee' }], '2027-01-22')?.libelle).toBe('Noter le paiement');
    expect(boutonPrincipal(dossier({ etape: 'facture' }), 'moi', false, accepte, [{ id: 'f1', statut: 'payee' }], '2027-01-22')?.sorte).toBe('etape');
    // Annulée par un avoir : on la refait depuis le même devis.
    expect(boutonPrincipal(dossier({ etape: 'facture' }), 'moi', false, accepte, [{ id: 'f1', statut: 'annulee' }], '2027-01-22'))
      .toEqual({ sorte: 'facture', libelle: 'Refaire la facture', facture: null, devis: 'v1' });
  });
  it('le second membre agit comme le responsable, et voit le dossier dans « les miens »', () => {
    const d = dossier({ responsable: LOIC, binome: MOI, etape: 'demande' });
    expect(boutonPrincipal(d, 'moi', false)?.sorte).toBe(boutonPrincipal(dossier({ etape: 'demande' }), 'moi', false)?.sorte);
    expect(boutonPrincipal(d, 'autre', false)).toBeNull();
    expect(dossiersDeLaVue([d], 'moi', 'miens')).toEqual([d]);
    expect(pointsDesDossiers([d], 'moi', AUJOURDHUI)[0]).toMatchObject({ pour: 'moi', titre: 'Répondre à SDIS (exemple A)' });
  });
  it('raconte l’arrivée et le départ du second membre', () => {
    const prenoms = new Map([['moi', 'Julien'], ['loic', 'Loïc']]);
    const ligne = (id: number, avant: Record<string, unknown>, apres: Record<string, unknown>) =>
      ({ id, le: `2026-12-1${id}T08:00:00Z`, auteur: 'moi', action: 'update' as const, avant: { responsable: 'moi', ...avant }, apres: { responsable: 'moi', ...apres } });
    const fil = filDeDossier([ligne(1, { binome: null }, { binome: 'loic' }), ligne(2, { binome: 'loic' }, { binome: null })], [], prenoms, 'moi');
    expect(fil.map((e) => e.titre)).toEqual(['Tu as mis Loïc en second sur le dossier', 'Tu as retiré Loïc du dossier']);
  });
  it('rien pour les autres, sauf un administrateur', () => {
    expect(boutonPrincipal(dossier(), 'loic', false)).toBeNull();
    expect(boutonPrincipal(dossier(), 'loic', true)?.sorte).toBe('devis');
    expect(boutonPrincipal(dossier({ closLe: '2026-12-12T10:00:00Z', issue: 'termine' }), 'moi', false)?.sorte).toBe('rouvrir');
  });
});

describe('liste et accueil', () => {
  const aPrendre = dossier({ responsable: null });
  const aLoic = dossier({ responsable: LOIC });
  const clos = dossier({ closLe: '2026-12-11T10:00:00Z', issue: 'termine' });
  const mien = dossier();
  const tous = [aLoic, clos, mien, aPrendre];
  it('met les dossiers à prendre en tête et les clos à part', () => {
    expect(dossiersDeLaVue(tous, 'moi', 'tous')[0]).toBe(aPrendre);
    expect(dossiersDeLaVue(tous, 'moi', 'finis')).toEqual([clos]);
    expect(compteurs(tous, 'moi')).toEqual({ tous: 3, miens: 1, a_prendre: 1, finis: 1 });
  });
  it('donne les points de l’accueil', () => {
    const faite = dossier({ etape: 'formation', formation: { id: 'e', jour: '2026-12-10', heureDebut: null, lieu: null, annule: false } });
    expect(pointsDesDossiers([...tous, faite], 'moi', AUJOURDHUI).map((p) => [p.titre, p.pour])).toEqual([
      ['Répondre à SDIS (exemple A)', 'moi'],
      ['SDIS (exemple A) attend quelqu’un', 'a_prendre'],
      ['Facturer SDIS (exemple A)', 'moi'],
    ]);
  });
});

describe('filDeDossier', () => {
  it('raconte le dossier en phrases', () => {
    const prenoms = new Map([['moi', 'Julien'], ['loic', 'Loïc']]);
    const base = { titre: 'Formation', note: null, client: 'c1', clos_le: null, issue: null };
    const fil = filDeDossier([
      { id: 1, le: '2026-12-10T08:00:00Z', auteur: 'loic', action: 'insert', avant: null, apres: { ...base, responsable: null, etape: 'demande' } },
      { id: 2, le: '2026-12-11T08:00:00Z', auteur: 'moi', action: 'update' as const, avant: { ...base, responsable: null, etape: 'demande' }, apres: { ...base, responsable: 'moi', etape: 'demande' } },
      { id: 3, le: '2026-12-12T08:00:00Z', auteur: 'moi', action: 'update' as const, avant: { ...base, responsable: 'moi', etape: 'demande' }, apres: { ...base, responsable: 'moi', etape: 'devis' } },
      { id: 4, le: '2026-12-13T08:00:00Z', auteur: 'moi', action: 'update' as const, avant: { ...base, responsable: 'moi', etape: 'devis' }, apres: { ...base, responsable: 'loic', etape: 'devis', clos_le: 'x', issue: 'sans_suite' } },
    ], [{ id: 'n1', le: '2026-12-12T09:00:00Z', auteur: 'loic', texte: 'Je peux l’animer.' }], prenoms, 'moi');
    expect(fil.map((e) => [e.titre, e.texte ?? null])).toEqual([
      ['Loïc a ouvert le dossier', 'À prendre.'],
      ['Tu l’as pris', null],
      ['Tu l’as passé à l’étape Devis', null],
      ['Loïc', 'Je peux l’animer.'],
      ['Tu l’as passé à Loïc', null],
      ['Tu l’as clos', 'Sans suite.'],
    ]);
  });
});

describe('quandFormation', () => {
  it('dit le jour, l’heure et le lieu', () => {
    expect(quandFormation({ jour: '2027-01-21', heureDebut: '08:30', lieu: 'Centre de secours' })).toBe('Jeudi 21 janvier · 8 h 30 · Centre de secours');
    expect(quandFormation({ jour: '2027-01-21', heureDebut: '14:00', lieu: null })).toBe('Jeudi 21 janvier · 14 h');
  });
});
