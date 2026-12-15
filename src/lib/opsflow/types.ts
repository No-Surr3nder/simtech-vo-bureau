/**
 * Notifications d'OpsFlow (l'appli publique de SimTech-VO), reprises de l'espace membres du site.
 * Les téléphones s'abonnent par le site (routes /api/push/*), qui range l'abonnement dans la table
 * `espace_docs` (racine « opsflow-abonnes ») ; le Bureau envoie et range l'envoi (racine « opsflow-envois »),
 * que le site sert ensuite à OpsFlow (pastille des nouveautés). Même base, même format : rien ne change pour OpsFlow.
 */
export const CATEGORIES_OPSFLOW = {
  etude: { nom: 'Études', court: 'Étude' },
  'fiche-reflexe': { nom: 'Fiches réflexes', court: 'Fiche réflexe' },
  materiel: { nom: 'Matériel', court: 'Matériel' },
  'mise-a-jour': { nom: 'Mises à jour', court: 'Mise à jour' },
} as const;
export type CategorieOpsflow = keyof typeof CATEGORIES_OPSFLOW;
export const LISTE_CATEGORIES = Object.keys(CATEGORIES_OPSFLOW) as CategorieOpsflow[];

export const ORIGINE_OPSFLOW = 'https://opsflow.simtech-vo.fr';
export const ORIGINE_SITE = 'https://simtech-vo.fr';
export const LONGUEURS = { titre: 60, texte: 160 } as const;

/** Un appareil abonné (aucun nom, aucune adresse : l'adresse technique du navigateur, ses clés, ses sujets). */
export interface AbonneOpsflow {
  id: string; ajouteLe: string; endpoint: string;
  keys: { p256dh: string; auth: string };
  categories: CategorieOpsflow[]; lang: 'fr' | 'en';
}

/** Une notification envoyée (même forme que sur le site : OpsFlow la relit). */
export interface EnvoiOpsflow {
  id: string; ajouteLe: string; category: CategorieOpsflow;
  title: string; body: string; url: string;
  par: string; cibles: number; envoyes: number;
}

export type NotificationOpsflow = Pick<EnvoiOpsflow, 'category' | 'title' | 'body' | 'url'>;
export type Comptes = { total: number } & Record<CategorieOpsflow, number>;
