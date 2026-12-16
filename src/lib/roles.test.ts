import { describe, expect, it } from 'vitest';
import { entreesPour, estActive, ongletsPour, outilsPour } from './roles';

describe('menus', () => {
  it('donne huit entrées au bureau, et sur téléphone six places : le « + » au milieu, Plus au bout', () => {
    expect(entreesPour('president').map((e) => e.libelle)).toEqual(['Accueil', 'Dossiers', 'Messages', 'Agenda', 'Répertoire', 'Argent', 'Documents', 'Membres']);
    const onglets = ongletsPour('tresorier');
    expect(onglets.map((e) => e.libelle)).toEqual(['Accueil', 'Dossiers', 'Créer', 'Messages', 'Agenda', 'Plus']);
    expect(onglets.filter((e) => e.central)).toHaveLength(1);
  });

  it('ne montre ni dossiers ni argent à un formateur', () => {
    const libelles = entreesPour('formateur').map((e) => e.libelle);
    expect(libelles).toEqual(['Accueil', 'Sessions', 'Messages', 'Frais']);
    expect(ongletsPour('formateur').map((e) => e.libelle)).toEqual(['Accueil', 'Sessions', 'Messages', 'Frais', 'Réglages']);
    expect(outilsPour('formateur')).toEqual([]);
  });

  it('allume la bonne entrée', () => {
    expect(estActive('/', '/')).toBe(true);
    expect(estActive('/', '/dossiers')).toBe(false);
    expect(estActive('/dossiers', '/dossiers/42')).toBe(true);
    expect(estActive('/dossiers', '/dossiersx')).toBe(false);
    // Les tâches prolongent l'accueil.
    expect(estActive('/', '/taches/0f8c')).toBe(true);
    // Plus reste allumé sur les pages qu'il range.
    expect(estActive('/plus', '/simflow')).toBe(true);
    expect(estActive('/plus', '/membres/0f8c')).toBe(true);
    expect(estActive('/plus', '/dossiers')).toBe(false);
    expect(outilsPour('president').map((e) => e.href)).toEqual(['/simflow', '/opsflow', '/statistiques']);
  });
});
