import { describe, expect, it } from 'vitest';
import { entreesPour, estActive, ongletsPour } from './roles';

describe('menus', () => {
  it('donne six entrées au bureau, et sur téléphone quatre onglets autour du bouton « + »', () => {
    expect(entreesPour('president').map((e) => e.libelle)).toEqual(['Accueil', 'Dossiers', 'Messages', 'Agenda', 'Argent', 'Documents']);
    const onglets = ongletsPour('tresorier');
    expect(onglets.map((e) => e.libelle)).toEqual(['Accueil', 'Dossiers', 'Créer', 'Messages', 'Agenda']);
    expect(onglets.filter((e) => e.central)).toHaveLength(1);
  });

  it('ne montre ni dossiers ni argent à un formateur', () => {
    const libelles = entreesPour('formateur').map((e) => e.libelle);
    expect(libelles).toEqual(['Accueil', 'Sessions', 'Messages', 'Frais']);
    expect(ongletsPour('formateur')).toEqual(entreesPour('formateur'));
  });

  it('allume la bonne entrée', () => {
    expect(estActive('/', '/')).toBe(true);
    expect(estActive('/', '/dossiers')).toBe(false);
    expect(estActive('/dossiers', '/dossiers/42')).toBe(true);
    expect(estActive('/dossiers', '/dossiersx')).toBe(false);
    // Les tâches prolongent l'accueil.
    expect(estActive('/', '/taches/0f8c')).toBe(true);
  });
});
