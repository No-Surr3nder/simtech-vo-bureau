import 'server-only';
import { supabaseServeur } from '@/lib/supabase/serveur';
import { ajouterJours, aujourdhuiParis } from '@/lib/taches/dates';
import type { Personne } from '@/lib/taches/types';
import type { Evenement, Presence, SorteEvenement } from './types';

const CHAMPS = 'id, sorte, titre, jour, jour_fin, heure_debut, heure_fin, lieu, note, a_confirmer, membre, cree_par, annule_le, lieu_lon, lieu_lat, trajet_km, trajet_minutes, peages, voitures, nuitees, dossier';

interface Ligne {
  id: string; sorte: SorteEvenement; titre: string; jour: string; jour_fin: string | null;
  heure_debut: string | null; heure_fin: string | null; lieu: string | null; note: string | null;
  a_confirmer: boolean; membre: string | null; cree_par: string; annule_le: string | null;
  lieu_lon: number | null; lieu_lat: number | null; trajet_km: number | string | null; trajet_minutes: number | null;
  peages: number | string | null; voitures: number; nuitees: number; dossier: string | null;
}

async function lirePrenoms(): Promise<Map<string, string>> {
  const supabase = await supabaseServeur();
  const { data } = await supabase.from('membres').select('id, prenom');
  return new Map((data ?? []).map((m) => [m.id as string, m.prenom as string]));
}

const personne = (id: string | null, prenoms: Map<string, string>): Personne | null =>
  id ? { id, prenom: prenoms.get(id) ?? 'Un membre du bureau' } : null;

const enEvenement = (l: Ligne, prenoms: Map<string, string>): Evenement => ({
  id: l.id, sorte: l.sorte, titre: l.titre, jour: l.jour, jourFin: l.jour_fin,
  heureDebut: l.heure_debut?.slice(0, 5) ?? null, heureFin: l.heure_fin?.slice(0, 5) ?? null,
  lieu: l.lieu, note: l.note, aConfirmer: l.a_confirmer, membre: personne(l.membre, prenoms),
  creePar: personne(l.cree_par, prenoms), annule: l.annule_le !== null,
  point: l.lieu_lon !== null && l.lieu_lat !== null ? { lon: l.lieu_lon, lat: l.lieu_lat } : null,
  trajet: l.trajet_km !== null && l.trajet_minutes !== null ? { km: Number(l.trajet_km), minutes: l.trajet_minutes } : null,
  peages: l.peages === null ? null : Number(l.peages), voitures: l.voitures, nuitees: l.nuitees, dossier: l.dossier,
});

/** Les événements qui finissent aujourd'hui ou plus tard, sur un an. La base filtre selon les droits. */
export async function lireEvenementsAVenir(): Promise<Evenement[]> {
  const supabase = await supabaseServeur();
  const aujourdhui = aujourdhuiParis();
  const [{ data, error }, prenoms] = await Promise.all([
    supabase.from('evenements').select(CHAMPS)
      .or(`jour.gte.${aujourdhui},jour_fin.gte.${aujourdhui}`)
      .lte('jour', ajouterJours(aujourdhui, 366))
      .order('jour').order('heure_debut', { nullsFirst: true }).limit(500),
    lirePrenoms(),
  ]);
  if (error) throw new Error(`Lecture de l’agenda : ${error.message}`);
  return (data as Ligne[]).map((l) => enEvenement(l, prenoms));
}

/** Les événements d'un mois (pour la vue Mois), y compris ceux qui le chevauchent. */
export async function lireEvenementsDuMois(premier: string, dernier: string): Promise<Evenement[]> {
  const supabase = await supabaseServeur();
  const [{ data, error }, prenoms] = await Promise.all([
    supabase.from('evenements').select(CHAMPS).lte('jour', dernier).or(`jour.gte.${premier},jour_fin.gte.${premier}`).limit(500),
    lirePrenoms(),
  ]);
  if (error) throw new Error(`Lecture du mois : ${error.message}`);
  return (data as Ligne[]).map((l) => enEvenement(l, prenoms));
}

export async function lireEvenement(id: string): Promise<Evenement | null> {
  const supabase = await supabaseServeur();
  const [{ data, error }, prenoms] = await Promise.all([supabase.from('evenements').select(CHAMPS).eq('id', id).maybeSingle(), lirePrenoms()]);
  if (error) throw new Error(`Lecture d’un événement : ${error.message}`);
  return data ? enEvenement(data as Ligne, prenoms) : null;
}

export async function lirePresences(evenements: string[]): Promise<Presence[]> {
  if (evenements.length === 0) return [];
  const supabase = await supabaseServeur();
  const { data } = await supabase.from('presences').select('evenement, membre, vient').in('evenement', evenements);
  return (data ?? []) as Presence[];
}

/** Ton jeton de calendrier, s'il existe (chacun ne voit que le sien). */
export async function lireJetonCalendrier(): Promise<string | null> {
  const supabase = await supabaseServeur();
  const { data } = await supabase.from('calendriers').select('jeton').maybeSingle();
  return data?.jeton ?? null;
}
