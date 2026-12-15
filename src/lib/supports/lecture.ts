import 'server-only';
import { supabaseServeur } from '@/lib/supabase/serveur';
import type { Support, SupportBibliotheque, SupportSession } from './types';

interface Ligne { id: string; titre: string; nom_fichier: string; type_mime: string | null; taille: number | string; maj_le: string }
const enSupport = (l: Ligne): Support => ({ id: l.id, titre: l.titre, nomFichier: l.nom_fichier, typeMime: l.type_mime, taille: Number(l.taille), majLe: l.maj_le });
const CHAMPS = 'id, titre, nom_fichier, type_mime, taille, maj_le';

/** La bibliothèque (bureau) : tous les supports, avec le nombre de formations qui les ont choisis. */
export async function lireBibliotheque(): Promise<SupportBibliotheque[]> {
  const supabase = await supabaseServeur();
  const [supports, liens] = await Promise.all([
    supabase.from('supports').select(CHAMPS).order('titre'),
    supabase.from('supports_sessions').select('support'),
  ]);
  if (supports.error) throw new Error(`Lecture des supports : ${supports.error.message}`);
  const compte = new Map<string, number>();
  for (const l of liens.data ?? []) compte.set(l.support as string, (compte.get(l.support as string) ?? 0) + 1);
  return (supports.data as Ligne[]).map((l) => ({ ...enSupport(l), formations: compte.get(l.id) ?? 0 }));
}

/** Les supports choisis pour une formation (bureau). */
export async function lireSupportsDeFormation(evenement: string): Promise<Support[]> {
  const supabase = await supabaseServeur();
  const { data: liens, error } = await supabase.from('supports_sessions').select('support').eq('evenement', evenement);
  if (error) throw new Error(`Lecture des supports d’une formation : ${error.message}`);
  const ids = (liens ?? []).map((l) => l.support as string);
  if (ids.length === 0) return [];
  const { data } = await supabase.from('supports').select(CHAMPS).in('id', ids).order('titre');
  return ((data ?? []) as Ligne[]).map(enSupport);
}

/** Les supports de mes sessions (formateur ou équipe). */
export async function lireMesSupports(): Promise<SupportSession[]> {
  const supabase = await supabaseServeur();
  const { data, error } = await supabase.rpc('mes_supports');
  if (error) throw new Error(`Lecture de mes supports : ${error.message}`);
  return ((data ?? []) as (Ligne & { evenement: string })[]).map((l) => ({ ...enSupport(l), evenement: l.evenement }));
}

/** Un support que la personne connectée peut voir (la base filtre), avec son chemin dans le tiroir. */
export async function lireSupportPourOuvrir(id: string): Promise<(Support & { chemin: string }) | null> {
  const supabase = await supabaseServeur();
  const { data } = await supabase.from('supports').select(`${CHAMPS}, chemin`).eq('id', id).maybeSingle();
  return data ? { ...enSupport(data as Ligne), chemin: (data as { chemin: string }).chemin } : null;
}
