import { describe, expect, it } from 'vitest';
import { entreesPour, estActive, montrerCreer, ongletsPour, outilsPour } from './roles';

describe('menus', () => {
  it('donne neuf entrées au bureau, et sur téléphone cinq onglets égaux, Plus au bout', () => {
    expect(entreesPour('president').map((e) => e.libelle)).toEqual(['Accueil', 'Dossiers', 'Messages', 'Agenda', 'Tâches', 'Répertoire', 'Argent', 'Documents', 'Membres']);
    expect(ongletsPour('tresorier').map((e) => e.libelle)).toEqual(['Accueil', 'Dossiers', 'Messages', 'Agenda', 'Plus']);
  });

  it('montre « Créer » sur les listes, jamais sur un formulaire ou une conversation', () => {
    for (const c of ['/', '/dossiers', '/agenda', '/messages', '/courrier', '/repertoire']) expect(montrerCreer(c), c).toBe(true);
    for (const c of ['/dossiers/nouveau', '/messages/x', '/courrier/x', '/taches/nouvelle', '/plus', '/reglages']) expect(montrerCreer(c), c).toBe(false);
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
    // Sur téléphone, les tâches prolongent l'accueil ; sur ordinateur, elles ont leur entrée.
    expect(estActive('/', '/taches/0f8c', true)).toBe(true);
    expect(estActive('/', '/taches/0f8c')).toBe(false);
    expect(estActive('/taches', '/taches/0f8c')).toBe(true);
    // Plus reste allumé sur les pages qu'il range.
    expect(estActive('/plus', '/simflow')).toBe(true);
    expect(estActive('/plus', '/membres/0f8c')).toBe(true);
    expect(estActive('/plus', '/dossiers')).toBe(false);
    expect(outilsPour('president').map((e) => e.href)).toEqual(['/simflow', '/opsflow', '/statistiques']);
  });
});
