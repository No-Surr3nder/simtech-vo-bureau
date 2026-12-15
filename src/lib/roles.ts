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

export type Icone = 'maison' | 'dossier' | 'message' | 'agenda' | 'euro' | 'document' | 'formation' | 'membres' | 'reglages' | 'plus' | 'ajouter';
export interface Entree { href: string; libelle: string; icone: Icone; /** Le bouton rond du milieu, sur téléphone. */ central?: boolean }

/** Le menu principal : six entrées pour le bureau, quatre pour un formateur. */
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
    { href: '/argent', libelle: 'Argent', icone: 'euro' },
    { href: '/documents', libelle: 'Documents', icone: 'document' },
  ];
}

/**
 * Sur téléphone : quatre onglets autour du bouton « + » (créer). Le reste (argent, documents,
 * membres, réglages) est derrière ton initiale, en haut de l'accueil.
 */
export function ongletsPour(role: Role): Entree[] {
  const entrees = entreesPour(role);
  if (!estDuBureau(role)) return entrees;
  const [accueil, dossiers, messages, agenda] = entrees;
  return [accueil, dossiers, { href: '/nouveau', libelle: 'Créer', icone: 'ajouter', central: true }, messages, agenda];
}

/** Une entrée est active si l'adresse est la sienne ou une page en dessous. */
export function estActive(href: string, chemin: string): boolean {
  if (href === '/') return chemin === '/' || chemin === '/activite' || chemin === '/taches' || chemin.startsWith('/taches/');
  if (href === '/dossiers' && (chemin === '/clients' || chemin.startsWith('/clients/') || chemin.startsWith('/devis/') || chemin.startsWith('/factures/') || chemin.startsWith('/avoirs/'))) return true;
  if (href === '/messages' && (chemin === '/courrier' || chemin.startsWith('/courrier/') || chemin === '/boite' || chemin.startsWith('/boite/'))) return true;
  return chemin === href || chemin.startsWith(`${href}/`);
}
