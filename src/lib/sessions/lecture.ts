import 'server-only';
import { supabaseServeur } from '@/lib/supabase/serveur';
import type { EquipeFormation, MembreEquipe, Session } from './types';

interface LigneSession {
  id: string; titre: string; jour: string; jour_fin: string | null; heure_debut: string | null; heure_fin: string | null;
  lieu: string | null; lieu_lon: number | null; lieu_lat: number | null; a_confirmer: boolean; annule: boolean;
  stagiaires: number | null; consignes: string | null; client: string | null; equipe: MembreEquipe[] | null; responsable: boolean;
}

export const enSession = (l: LigneSession): Session => ({
  id: l.id, titre: l.titre, jour: l.jour, jourFin: l.jour_fin,
  heureDebut: l.heure_debut?.slice(0, 5) ?? null, heureFin: l.heure_fin?.slice(0, 5) ?? null,
  lieu: l.lieu, point: l.lieu_lon !== null && l.lieu_lat !== null ? { lon: l.lieu_lon, lat: l.lieu_lat } : null,
  aConfirmer: l.a_confirmer, annule: l.annule, stagiaires: l.stagiaires, consignes: l.consignes, client: l.client,
  equipe: l.equipe ?? [], responsable: l.responsable,
});

/** Les sessions où la personne connectée est dans l'équipe. La base ne renvoie que l'utile. */
export async function lireMesSessions(): Promise<Session[]> {
  const supabase = await supabaseServeur();
  const { data, error } = await supabase.rpc('mes_sessions');
  if (error) throw new Error(`Lecture des sessions : ${error.message}`);
  return (data as LigneSession[]).map(enSession);
}

export async function lireMaSession(id: string): Promise<Session | null> {
  return (await lireMesSessions()).find((s) => s.id === id) ?? null;
}

/** L'équipe d'une formation, pour le bureau (la base refuse les autres). */
export async function lireEquipe(evenement: string): Promise<EquipeFormation> {
  const supabase = await supabaseServeur();
  const [equipe, reglages, membres] = await Promise.all([
    supabase.from('equipes').select('membre, responsable').eq('evenement', evenement),
    supabase.from('evenements').select('stagiaires, consignes').eq('id', evenement).maybeSingle(),
    supabase.from('membres').select('id, prenom'),
  ]);
  if (equipe.error) throw new Error(`Lecture de l’équipe : ${equipe.error.message}`);
  const prenoms = new Map((membres.data ?? []).map((m) => [m.id as string, m.prenom as string]));
  return {
    equipe: (equipe.data ?? []).map((l) => ({ id: l.membre as string, prenom: prenoms.get(l.membre as string) ?? 'Un membre', responsable: l.responsable as boolean }))
      .sort((a, b) => Number(b.responsable) - Number(a.responsable) || a.prenom.localeCompare(b.prenom, 'fr')),
    stagiaires: (reglages.data?.stagiaires as number | null) ?? null,
    consignes: (reglages.data?.consignes as string | null) ?? null,
  };
}
