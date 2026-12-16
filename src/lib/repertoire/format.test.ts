import { describe, expect, it } from 'vitest';
import { compterParCategorie, filtrer, initiales, lettreDeRangement, nomComplet, nomFichierVcard, rangerParLettre, sousTitre, structure, vcard } from './format';
import type { Personne } from './types';

const p = (champs: Partial<Personne>): Personne => ({
  id: champs.nom ?? 'x', categorie: 'autre', client: null, organisme: null, prenom: null, nom: 'Nom', grade: null, fonction: null,
  email: null, telephone: null, note: null, majLe: '2026-12-16T09:00:00Z', ...champs,
});

describe('répertoire : écriture', () => {
  it('écrit le nom avec le grade, la structure et le sous-titre', () => {
    const paul = p({ grade: 'Capitaine', prenom: 'Paul', nom: 'Martin', fonction: 'Chef de groupement', organisme: 'SDIS Essai' });
    expect(nomComplet(paul)).toBe('Capitaine Paul Martin');
    expect(structure(paul)).toBe('SDIS Essai');
    expect(sousTitre(paul)).toBe('Chef de groupement · SDIS Essai');
    expect(structure(p({ categorie: 'client', client: { id: 'c', nom: 'SDIS Client' } }))).toBe('SDIS Client');
    expect(sousTitre(p({}))).toBe('');
  });

  it('donne deux initiales, une seule sans prénom, et range par lettre sans accent', () => {
    expect(initiales(p({ prenom: 'élodie', nom: 'Martin' }))).toBe('ÉM');
    expect(initiales(p({ nom: '(Durand)' }))).toBe('D');
    expect(lettreDeRangement(p({ nom: 'Émile' }))).toBe('E');
    expect(lettreDeRangement(p({ nom: '3M' }))).toBe('#');
  });
});

describe('répertoire : chercher et ranger', () => {
  const liste = [
    p({ nom: 'Martin', prenom: 'Paul', categorie: 'pompier', organisme: 'SDIS Essai', fonction: 'Chef' }),
    p({ nom: 'Écrin', prenom: 'Léa', categorie: 'fabricant', organisme: 'Ventil Essai', email: 'lea@exemple.fr' }),
    p({ nom: 'abel', prenom: 'Jean', categorie: 'presse' }),
    p({ nom: '3D Studio', categorie: 'fournisseur' }),
  ];

  it('cherche sur tous les mots, sans accent, dans le nom, la structure et l’adresse', () => {
    expect(filtrer(liste, 'lea ventil', 'toutes').map((x) => x.nom)).toEqual(['Écrin']);
    expect(filtrer(liste, 'ecrin', 'toutes')).toHaveLength(1);
    expect(filtrer(liste, 'exemple.fr', 'toutes')).toHaveLength(1);
    expect(filtrer(liste, 'essai', 'pompier').map((x) => x.nom)).toEqual(['Martin']);
    expect(filtrer(liste, '', 'presse').map((x) => x.nom)).toEqual(['abel']);
  });

  it('compte par catégorie', () => {
    const n = compterParCategorie(liste);
    expect(n.pompier).toBe(1);
    expect(n.client).toBe(0);
  });

  it('range par lettre, sans tenir compte de la casse, et met « # » à la fin', () => {
    expect(rangerParLettre(liste).map((g) => `${g.lettre}:${g.personnes.map((x) => x.nom).join(',')}`))
      .toEqual(['A:abel', 'E:Écrin', 'M:Martin', '#:3D Studio']);
  });
});

describe('répertoire : fiche pour le téléphone', () => {
  it('écrit une vCard propre, échappée, sans la note du bureau', () => {
    const v = vcard(p({ prenom: 'Paul', nom: 'Martin; Jr', grade: 'Capitaine', organisme: 'SDIS, Essai', fonction: 'Chef', email: 'paul@exemple.fr', telephone: '06 12 34 56 78', note: 'Secret' }));
    expect(v.startsWith('BEGIN:VCARD\r\nVERSION:3.0\r\n')).toBe(true);
    expect(v).toContain('N:Martin\; Jr;Paul;;Capitaine;\r\n');
    expect(v).toContain('FN:Capitaine Paul Martin\; Jr\r\n');
    expect(v).toContain('ORG:SDIS\\, Essai\r\n');
    expect(v).toContain('EMAIL;TYPE=INTERNET,WORK:paul@exemple.fr\r\n');
    expect(v).toContain('TEL;TYPE=WORK,VOICE:06 12 34 56 78\r\n');
    expect(v).not.toContain('Secret');
    expect(v.endsWith('END:VCARD\r\n')).toBe(true);
  });

  it('nomme le fichier sans accent', () => {
    expect(nomFichierVcard({ prenom: 'Élodie', nom: "D'Artagnan" })).toBe('elodie-d-artagnan.vcf');
    expect(nomFichierVcard({ prenom: null, nom: '—' })).toBe('contact.vcf');
  });
});
