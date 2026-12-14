import 'server-only';
import { supabaseServeur } from '@/lib/supabase/serveur';
import { motsCherches } from './texte';
import { SORTES, type Trouvaille } from './types';

/** Ce que je trouve, avec mes droits : la base ne renvoie que ce que je peux déjà voir. */
export async function rechercher(q: string): Promise<Trouvaille[]> {
  if (motsCherches(q).length === 0) return [];
  const supabase = await supabaseServeur();
  const { data, error } = await supabase.rpc('rechercher', { p_q: q.slice(0, 80) });
  if (error) throw new Error(`Recherche : ${error.message}`);
  return ((data ?? []) as Trouvaille[]).filter((t) => (SORTES as readonly string[]).includes(t.sorte));
}
