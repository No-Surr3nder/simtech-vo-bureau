import 'server-only';
import { supabaseServeur } from '@/lib/supabase/serveur';
import type { ReglesDeplacement } from './types';

/** Les règles de déplacement votées ; null pour un formateur (il ne les lit pas). */
export async function lireReglesDeplacement(): Promise<ReglesDeplacement | null> {
  const supabase = await supabaseServeur();
  const { data } = await supabase.from('reglages').select('valeur').eq('cle', 'deplacement').maybeSingle();
  return (data?.valeur as ReglesDeplacement | undefined) ?? null;
}
