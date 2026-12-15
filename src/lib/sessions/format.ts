import { nombreEnLettres } from '@/lib/accueil/phrase';
import { heure, jourLong } from '@/lib/agenda/format';
import { ajouterJours, ecartJours } from '@/lib/taches/dates';
import type { MembreEquipe, Session } from './types';

const majuscule = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);
const fin = (s: Pick<Session, 'jour' | 'jourFin'>) => s.jourFin ?? s.jour;

/** Les sessions qui ne sont pas finies, la plus proche d'abord ; les annulées restent visibles, pour mémoire. */
export function sessionsAVenir(sessions: Session[], aujourdhui: string): Session[] {
  return sessions.filter((s) => ecartJours(aujourdhui, fin(s)) >= 0)
    .sort((a, b) => a.jour.localeCompare(b.jour) || (a.heureDebut ?? '').localeCompare(b.heureDebut ?? ''));
}

/** Les sessions passées, la plus récente d'abord. */
export function sessionsPassees(sessions: Session[], aujourdhui: string): Session[] {
  return sessions.filter((s) => ecartJours(aujourdhui, fin(s)) < 0).sort((a, b) => b.jour.localeCompare(a.jour));
}

/** La prochaine session tenue (pas annulée). */
export function prochaineSession(sessions: Session[], aujourdhui: string): Session | null {
  return sessionsAVenir(sessions, aujourdhui).find((s) => !s.annule) ?? null;
}

/** « Aujourd'hui », « Demain », « Jeudi 17 décembre » : quand commence la session, à l'oral. */
export function jourParle(jour: string, aujourdhui: string): string {
  const ecart = ecartJours(aujourdhui, jour);
  if (ecart === 0) return 'Aujourd’hui';
  if (ecart === 1) return 'Demain';
  return jourLong(jour, aujourdhui);
}

/** « Jeudi 17 décembre à 8 h 30 », « Demain, toute la journée », « En cours, jusqu'au 19 décembre ». */
export function debutSession(s: Pick<Session, 'jour' | 'jourFin' | 'heureDebut'>, aujourdhui: string): string {
  if (ecartJours(aujourdhui, s.jour) < 0 && s.jourFin) return `En cours, jusqu’au ${jourLong(s.jourFin, aujourdhui).replace(/^\S+ /, '')}`;
  const jour = jourParle(s.jour, aujourdhui);
  return s.heureDebut ? `${jour} à ${heure(s.heureDebut)}` : `${jour}, toute la journée`;
}

/**
 * La phrase d'accueil d'un formateur : un fait, tourné vers la prochaine session.
 * « Une session cette semaine. Jeudi 17 décembre à 8 h 30. » / « Pas de session cette semaine. Prochaine : … »
 */
export function phraseFormateur(sessions: Session[], aujourdhui: string): { principal: string; suite?: string } {
  const aVenir = sessionsAVenir(sessions, aujourdhui).filter((s) => !s.annule);
  if (aVenir.length === 0) return { principal: 'Aucune session prévue.', suite: 'On te préviendra dès qu’on t’en confie une.' };
  const semaine = aVenir.filter((s) => s.jour < ajouterJours(aujourdhui, 7));
  const prochaine = aVenir[0];
  if (semaine.length === 0) return { principal: 'Pas de session cette semaine.', suite: `Prochaine : ${debutSession(prochaine, aujourdhui).replace(/^\S/, (c) => c.toLowerCase())}.` };
  const nombre = majuscule(nombreEnLettres(semaine.length));
  return { principal: `${nombre} session${semaine.length > 1 ? 's' : ''} cette semaine.`, suite: `${debutSession(prochaine, aujourdhui)}.` };
}

/** « Loïc (responsable), Edouard et toi » : l'équipe en une phrase, la personne connectée en dernier. */
export function equipeEnPhrase(equipe: MembreEquipe[], moi: string): string {
  if (equipe.length === 0) return 'Personne pour l’instant';
  const nom = (m: MembreEquipe) => `${m.id === moi ? 'toi' : m.prenom}${m.responsable ? ' (responsable)' : ''}`;
  const tries = [...equipe].sort((a, b) => Number(a.id === moi) - Number(b.id === moi) || Number(b.responsable) - Number(a.responsable));
  const noms = tries.map(nom);
  const texte = noms.length === 1 ? noms[0] : `${noms.slice(0, -1).join(', ')} et ${noms[noms.length - 1]}`;
  return majuscule(texte);
}

/** Qui tient la session sur place : à qui s'adresser. */
export function surPlace(equipe: MembreEquipe[], moi: string): string {
  const responsable = equipe.find((m) => m.responsable);
  if (!responsable) return 'Pas encore de responsable sur place.';
  if (responsable.id === moi) return 'Tu es responsable sur place.';
  return `Sur place, demande à ${responsable.prenom}.`;
}
