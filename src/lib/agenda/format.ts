import { ecartJours, jourEtMois } from '@/lib/taches/dates';
import type { Evenement } from './types';

const JOUR_LONG = new Intl.DateTimeFormat('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' });
const JOUR_COURT = new Intl.DateTimeFormat('fr-FR', { weekday: 'short', timeZone: 'UTC' });
const MOIS_AN = new Intl.DateTimeFormat('fr-FR', { month: 'long', year: 'numeric', timeZone: 'UTC' });
const midi = (iso: string) => new Date(`${iso}T12:00:00Z`);
const majuscule = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);

/** « 20:30:00 » ou « 20:30 » → « 20 h 30 » ; « 22:00 » → « 22 h ». */
export function heure(h: string): string {
  const [hh, mm] = h.split(':');
  return `${Number(hh)} h${mm && mm !== '00' ? ` ${mm}` : ''}`;
}

/** « 20 h 30 – 22 h », « 8 h 30 », ou rien pour un événement sur la journée. */
export function horaire(e: Pick<Evenement, 'heureDebut' | 'heureFin'>): string | null {
  if (!e.heureDebut) return null;
  return e.heureFin ? `${heure(e.heureDebut)} – ${heure(e.heureFin)}` : heure(e.heureDebut);
}

/** « Vendredi 18 décembre », avec l'année si ce n'est pas celle d'aujourd'hui. */
export function jourLong(iso: string, aujourdhui: string): string {
  const texte = majuscule(JOUR_LONG.format(midi(iso)));
  return iso.slice(0, 4) === aujourdhui.slice(0, 4) ? texte : `${texte} ${iso.slice(0, 4)}`;
}

/** Le petit bloc à gauche d'une ligne : « VEN. » et « 18 ». */
export function blocJour(iso: string): { semaine: string; numero: string } {
  return { semaine: JOUR_COURT.format(midi(iso)).replace('.', '').slice(0, 3) + '.', numero: String(Number(iso.slice(8))) };
}

/** La date d'un événement en une ligne : « Vendredi 18 décembre · 20 h 30 – 22 h » ou « Du 21 décembre au 3 janvier ». */
export function quand(e: Pick<Evenement, 'jour' | 'jourFin' | 'heureDebut' | 'heureFin'>, aujourdhui: string): string {
  if (e.jourFin && e.jourFin !== e.jour) {
    const debut = jourEtMois(e.jour, aujourdhui);
    const fin = jourEtMois(e.jourFin, aujourdhui);
    const h = horaire(e);
    return `Du ${debut} au ${fin}${h ? ` · ${h}` : ''}`;
  }
  const h = horaire(e);
  return h ? `${jourLong(e.jour, aujourdhui)} · ${h}` : `${jourLong(e.jour, aujourdhui)} · toute la journée`;
}

export function moisEtAnnee(iso: string): string {
  return majuscule(MOIS_AN.format(midi(iso)));
}

/** Le lundi de la semaine d'un jour. */
export function lundiDe(iso: string): string {
  const jour = midi(iso).getUTCDay();
  const recul = (jour + 6) % 7;
  return new Date(midi(iso).getTime() - recul * 86_400_000).toISOString().slice(0, 10);
}

export const estPasse = (e: Pick<Evenement, 'jour' | 'jourFin'>, aujourdhui: string) => ecartJours(aujourdhui, e.jourFin ?? e.jour) < 0;
