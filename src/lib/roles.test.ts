import { describe, expect, it } from 'vitest';
import { entreesPour, estActive, ongletsPour } from './roles';

describe('menus', () => {
  it('donne six entrées au bureau et quatre onglets plus « Plus » sur téléphone', () => {
    expect(entreesPour('president').map((e) => e.libelle)).toEqual(['Accueil', 'Dossiers', 'Messages', 'Agenda', 'Argent', 'Documents']);
    expect(ongletsPour('tresorier').map((e) => e.libelle)).toEqual(['Accueil', 'Dossiers', 'Messages', 'Agenda', 'Plus']);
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
  });
});
