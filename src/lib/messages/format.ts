import type { Personne } from '@/lib/taches/types';
import type { Message } from './types';

const HEURE = new Intl.DateTimeFormat('fr-FR', { hour: 'numeric', minute: '2-digit', timeZone: 'Europe/Paris' });
const JOUR_ISO = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris', year: 'numeric', month: '2-digit', day: '2-digit' });
const SEMAINE = new Intl.DateTimeFormat('fr-FR', { weekday: 'long', timeZone: 'Europe/Paris' });
const COURT = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short', timeZone: 'Europe/Paris' });
const LONG = new Intl.DateTimeFormat('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'Europe/Paris' });
const majuscule = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);
const jourParis = (iso: string) => JOUR_ISO.format(new Date(iso));
const ecart = (de: string, a: string) => Math.round((Date.parse(`${a}T12:00:00Z`) - Date.parse(`${de}T12:00:00Z`)) / 86_400_000);

/** « 8 h 40 », à l'heure de Paris. */
export function heureCourte(iso: string): string {
  const [h, m] = HEURE.format(new Date(iso)).split(':');
  return `${Number(h)} h ${m}`;
}

/** Dans la liste : l'heure aujourd'hui, « Hier », le jour de la semaine, puis « 12 déc. ». */
export function quandDansLaListe(iso: string, aujourdhui: string): string {
  const jours = ecart(jourParis(iso), aujourdhui);
  if (jours <= 0) return heureCourte(iso);
  if (jours === 1) return 'Hier';
  if (jours < 7) return majuscule(SEMAINE.format(new Date(iso)));
  return COURT.format(new Date(iso));
}

/** Le séparateur de jour dans une discussion : « Aujourd'hui », « Hier », « Lundi 14 décembre ». */
export function separateurDeJour(iso: string, aujourdhui: string): string {
  const jours = ecart(jourParis(iso), aujourdhui);
  if (jours <= 0) return 'Aujourd’hui';
  if (jours === 1) return 'Hier';
  return majuscule(LONG.format(new Date(iso)));
}

/** « Tout le bureau », ou « Loïc, Edouard, toi ». */
export function participants(general: boolean, membres: Personne[], moi: string): string {
  if (general) return 'Tout le bureau';
  const autres = membres.filter((m) => m.id !== moi).map((m) => m.prenom).sort((a, b) => a.localeCompare(b, 'fr'));
  return autres.length ? `${autres.join(', ')}, toi` : 'Toi seul';
}

/** Pour le champ d'écriture : « Écrire à Loïc et Edouard… ». */
export function invitation(general: boolean, membres: Personne[], moi: string): string {
  if (general) return 'Écrire au bureau…';
  const autres = membres.filter((m) => m.id !== moi).map((m) => m.prenom);
  if (autres.length === 0) return 'Écrire une note…';
  if (autres.length === 1) return `Écrire à ${autres[0]}…`;
  return `Écrire à ${autres.slice(0, -1).join(', ')} et ${autres.at(-1)}…`;
}

/** entete : début d'un groupe (« Loïc · 8 h 40 », ou l'heure seule pour toi). */
export interface Bulle { message: Message; moi: boolean; entete: boolean; jour?: string }

/**
 * Prépare l'affichage : un séparateur à chaque nouveau jour, et le prénom seulement quand
 * l'auteur change (ou après 5 minutes de silence), comme dans une messagerie de téléphone.
 */
export function bulles(messages: Message[], moi: string, aujourdhui: string): Bulle[] {
  const resultat: Bulle[] = [];
  let precedent: Message | null = null;
  for (const m of messages) {
    const nouveauJour = !precedent || jourParis(precedent.le) !== jourParis(m.le);
    const pause = !precedent || Date.parse(m.le) - Date.parse(precedent.le) > 5 * 60_000;
    resultat.push({
      message: m,
      moi: m.auteur.id === moi,
      entete: nouveauJour || pause || precedent?.auteur.id !== m.auteur.id,
      jour: nouveauJour ? separateurDeJour(m.le, aujourdhui) : undefined,
    });
    precedent = m;
  }
  return resultat;
}
