import 'server-only';
import type { Role } from '@/lib/roles';
import { supabaseServeur } from '@/lib/supabase/serveur';
import { aujourdhuiParis } from '@/lib/taches/dates';

export interface FicheAnnuaire {
  id: string; prenom: string; nom: string; email: string; telephone: string | null; role: Role; estAdmin: boolean;
  actif: boolean; connecte: boolean;
  /** Absent aujourd'hui (une absence de l'agenda) : jusqu'à quand. */
  absentJusquau: string | null;
}

/** L'annuaire (bureau) : chaque membre, son téléphone, et s'il est absent aujourd'hui. */
export async function lireAnnuaire(): Promise<FicheAnnuaire[]> {
  const supabase = await supabaseServeur();
  const aujourdhui = aujourdhuiParis();
  const [{ data, error }, absences] = await Promise.all([
    supabase.from('membres').select('id, prenom, nom, email, telephone, role, est_admin, actif, user_id').order('actif', { ascending: false }).order('prenom'),
    supabase.from('evenements').select('membre, jour, jour_fin').eq('sorte', 'absence').is('annule_le', null).lte('jour', aujourdhui)
      .or(`jour_fin.gte.${aujourdhui},and(jour_fin.is.null,jour.eq.${aujourdhui})`),
  ]);
  if (error) throw new Error(`Lecture de l’annuaire : ${error.message}`);
  const absent = new Map<string, string>();
  for (const a of absences.data ?? []) if (a.membre) absent.set(a.membre as string, (a.jour_fin ?? a.jour) as string);
  return (data ?? []).map((m) => ({
    id: m.id, prenom: m.prenom, nom: m.nom, email: m.email, telephone: m.telephone ?? null, role: m.role as Role, estAdmin: m.est_admin,
    actif: m.actif, connecte: m.user_id !== null, absentJusquau: absent.get(m.id) ?? null,
  }));
}

/** Les sessions à venir d'un membre (bureau) : les formations dont il est dans l'équipe. */
export async function lireSessionsDuMembre(membre: string): Promise<{ id: string; titre: string; jour: string; responsable: boolean }[]> {
  const supabase = await supabaseServeur();
  const { data: equipes } = await supabase.from('equipes').select('evenement, responsable').eq('membre', membre);
  const ids = (equipes ?? []).map((e) => e.evenement as string);
  if (ids.length === 0) return [];
  const { data } = await supabase.from('evenements').select('id, titre, jour, jour_fin').in('id', ids).is('annule_le', null)
    .or(`jour.gte.${aujourdhuiParis()},jour_fin.gte.${aujourdhuiParis()}`).order('jour');
  const responsable = new Map((equipes ?? []).map((e) => [e.evenement as string, e.responsable as boolean]));
  return (data ?? []).map((e) => ({ id: e.id, titre: e.titre, jour: e.jour, responsable: responsable.get(e.id) ?? false }));
}
