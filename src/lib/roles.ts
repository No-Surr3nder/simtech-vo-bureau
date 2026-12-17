export const ROLES = ['president', 'vice_president', 'tresorier', 'secretaire', 'membre_bureau', 'formateur'] as const;
export type Role = (typeof ROLES)[number];

const LIBELLES: Record<Role, string> = {
  president: 'Président',
  vice_president: 'Vice-président',
  tresorier: 'Trésorier',
  secretaire: 'Secrétaire',
  membre_bureau: 'Membre du bureau',
  formateur: 'Formateur',
};

export function libelleRole(role: Role): string {
  return LIBELLES[role];
}

export function estDuBureau(role: Role): boolean {
  return role !== 'formateur';
}

export type Icone = 'maison' | 'dossier' | 'message' | 'agenda' | 'tache' | 'euro' | 'document' | 'formation' | 'membres' | 'reglages' | 'plus' | 'ajouter' | 'simulateur' | 'diffuser' | 'graphique' | 'repertoire';
export interface Entree { href: string; libelle: string; icone: Icone }

/** Le menu principal (ordinateur) : neuf entrées pour le bureau, quatre pour un formateur. */
export function entreesPour(role: Role): Entree[] {
  if (!estDuBureau(role)) {
    return [
      { href: '/', libelle: 'Accueil', icone: 'maison' },
      { href: '/sessions', libelle: 'Sessions', icone: 'formation' },
      { href: '/messages', libelle: 'Messages', icone: 'message' },
      { href: '/frais', libelle: 'Frais', icone: 'euro' },
    ];
  }
  return [
    { href: '/', libelle: 'Accueil', icone: 'maison' },
    { href: '/dossiers', libelle: 'Dossiers', icone: 'dossier' },
    { href: '/messages', libelle: 'Messages', icone: 'message' },
    { href: '/agenda', libelle: 'Agenda', icone: 'agenda' },
    { href: '/taches', libelle: 'Tâches', icone: 'tache' },
    { href: '/repertoire', libelle: 'Répertoire', icone: 'repertoire' },
    { href: '/argent', libelle: 'Argent', icone: 'euro' },
    { href: '/documents', libelle: 'Documents', icone: 'document' },
    { href: '/membres', libelle: 'Membres', icone: 'membres' },
  ];
}

/**
 * Sur téléphone : cinq onglets égaux, Plus au bout. Les tâches prolongent l'accueil ; le reste
 * (répertoire, argent, documents, membres, outils, réglages) est rangé dans Plus.
 */
export function ongletsPour(role: Role): Entree[] {
  const entrees = entreesPour(role);
  if (!estDuBureau(role)) return [...entrees, { href: '/reglages', libelle: 'Réglages', icone: 'reglages' }];
  const [accueil, dossiers, messages, agenda] = entrees;
  return [accueil, dossiers, messages, agenda, { href: '/plus', libelle: 'Plus', icone: 'plus' }];
}

/**
 * Sur téléphone, le bouton « Créer » flotte au-dessus de la barre, sur les pages de liste seulement :
 * jamais sur un formulaire, une conversation ou une fiche, où il cacherait le bas de l'écran.
 */
const PAGES_AVEC_CREER = ['/', '/dossiers', '/clients', '/agenda', '/taches', '/messages', '/courrier', '/boite', '/repertoire'];
export const montrerCreer = (chemin: string) => PAGES_AVEC_CREER.includes(chemin);

/** Une entrée est active si l'adresse est la sienne ou une page en dessous. */
/** Sur ordinateur, sous le menu : les outils (sur téléphone, ils sont dans « Plus »). */
export function outilsPour(role: Role): Entree[] {
  if (!estDuBureau(role)) return [];
  return [
    { href: '/simflow', libelle: 'Testeurs SimFlow', icone: 'simulateur' },
    { href: '/opsflow', libelle: 'Notifications OpsFlow', icone: 'diffuser' },
    { href: '/statistiques', libelle: 'Statistiques', icone: 'graphique' },
  ];
}

/** Les pages rangées dans « Plus » sur téléphone : l'onglet Plus reste allumé quand on y est. */
export const PAGES_DE_PLUS = ['/plus', '/repertoire', '/argent', '/compta', '/depenses', '/documents', '/membres', '/reglages', '/simflow', '/opsflow', '/statistiques', '/frais', '/supports'];

/**
 * Sur téléphone (`barre`), les tâches allument l'accueil ; sur ordinateur, elles ont leur entrée.
 */
export function estActive(href: string, chemin: string, barre = false): boolean {
  const tache = chemin === '/taches' || chemin.startsWith('/taches/');
  if (href === '/plus') return PAGES_DE_PLUS.some((p) => chemin === p || chemin.startsWith(`${p}/`));
  if (href === '/') return chemin === '/' || chemin === '/activite' || (barre && tache);
  if (href === '/dossiers' && (chemin === '/clients' || chemin.startsWith('/clients/') || chemin.startsWith('/devis/') || chemin.startsWith('/factures/') || chemin.startsWith('/avoirs/'))) return true;
  if (href === '/argent' && ['/compta', '/depenses'].some((p) => chemin === p || chemin.startsWith(`${p}/`))) return true;
  if (href === '/messages' && (chemin === '/courrier' || chemin.startsWith('/courrier/') || chemin === '/boite' || chemin.startsWith('/boite/'))) return true;
  return chemin === href || chemin.startsWith(`${href}/`);
}
