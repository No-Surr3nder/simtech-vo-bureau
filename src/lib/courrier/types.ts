import type { Personne } from '@/lib/taches/types';

export const ETATS_MAIL = ['a_traiter', 'en_cours', 'traite', 'ignore'] as const;
export type EtatMail = (typeof ETATS_MAIL)[number];

export interface PieceMail { nom: string; type: string; taille: number }

/** Un mail de contact@, tel que l'écran le montre (le texte seul, jamais le HTML). */
export interface Mail {
  id: string;
  messageId: string;
  fil: string;
  sortant: boolean;
  deNom: string | null;
  deAdresse: string;
  a: string[];
  /** Copie et copie cachée (la copie cachée : seulement pour un mail parti de l'appli). */
  cc: string[];
  cci: string[];
  objet: string;
  recuLe: string;
  texte: string;
  pieces: PieceMail[];
  publicite: boolean;
  reference: string | null;
  dossier: { id: string; titre: string } | null;
  client: { id: string; nom: string } | null;
  etat: EtatMail;
  prisPar: Personne | null;
  traitePar: Personne | null;
  traiteLe: string | null;
  tache: string | null;
  /** Le membre qui a répondu depuis l'appli. */
  envoyePar: Personne | null;
  /** Vide : contact@. Sinon : la boîte perso de ce membre (lui seul la voit, sauf partage dans un dossier). */
  boite: Personne | null;
}

/** Une conversation : les mails d'un même fil, vus d'un bloc. */
export interface Conversation {
  fil: string;
  /** Le mail à ouvrir : le dernier reçu (sinon le dernier tout court). */
  id: string;
  objet: string;
  /** L'autre partie : celui qui a écrit, ou à qui l'asso a écrit. */
  correspondant: string;
  dernier: Mail;
  nombre: number;
  etat: EtatMail;
  prisPar: Personne | null;
  dossier: Mail['dossier'];
  client: Mail['client'];
  /** Le plus ancien mail reçu pas encore réglé : depuis quand on attend. */
  attendDepuis: string | null;
  publicite: boolean;
}

export type VueCourrier = 'a_traiter' | 'en_cours' | 'regles' | 'ecartes';
