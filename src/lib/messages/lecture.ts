import 'server-only';
import { supabaseServeur } from '@/lib/supabase/serveur';
import type { Personne } from '@/lib/taches/types';
import type { Fil, Message } from './types';

interface LigneMessage { id: string; fil: string; auteur: string; texte: string; cree_le: string }

/** Les prénoms des personnes de mes discussions (tout le bureau pour le bureau). */
async function lirePrenoms(): Promise<Map<string, string>> {
  const supabase = await supabaseServeur();
  const { data } = await supabase.rpc('prenoms_de_mes_fils');
  return new Map(((data ?? []) as { id: string; prenom: string }[]).map((p) => [p.id, p.prenom]));
}

const personne = (id: string, prenoms: Map<string, string>): Personne => ({ id, prenom: prenoms.get(id) ?? 'Un ancien membre' });
const enMessage = (l: LigneMessage, prenoms: Map<string, string>): Message => ({ id: l.id, fil: l.fil, auteur: personne(l.auteur, prenoms), texte: l.texte, le: l.cree_le });

/** Mes discussions, la plus récente d'abord, avec leur dernier message et mes non-lus. */
export async function lireFils(): Promise<Fil[]> {
  const supabase = await supabaseServeur();
  const [fils, membres, nonLus, prenoms] = await Promise.all([
    supabase.from('fils').select('id, titre, general, dernier_message_le').order('general', { ascending: false }).order('dernier_message_le', { ascending: false }).limit(100),
    supabase.from('fils_membres').select('fil, membre'),
    supabase.rpc('non_lus'),
    lirePrenoms(),
  ]);
  if (fils.error) throw new Error(`Lecture des discussions : ${fils.error.message}`);
  const ids = (fils.data ?? []).map((f) => f.id as string);
  const derniers = ids.length
    ? await supabase.from('messages').select('id, fil, auteur, texte, cree_le').in('fil', ids).order('cree_le', { ascending: false }).limit(400)
    : { data: [] as LigneMessage[] };
  const dernierPar = new Map<string, Message>();
  for (const l of (derniers.data ?? []) as LigneMessage[]) if (!dernierPar.has(l.fil)) dernierPar.set(l.fil, enMessage(l, prenoms));
  const nonLusPar = new Map(((nonLus.data ?? []) as { fil: string; nombre: number }[]).map((n) => [n.fil, n.nombre]));
  const membresPar = new Map<string, Personne[]>();
  for (const m of (membres.data ?? []) as { fil: string; membre: string }[]) {
    membresPar.set(m.fil, [...(membresPar.get(m.fil) ?? []), personne(m.membre, prenoms)]);
  }
  const resultat = (fils.data ?? []).map((f) => ({
    id: f.id as string, titre: f.titre as string, general: f.general as boolean,
    membres: membresPar.get(f.id as string) ?? [], dernier: dernierPar.get(f.id as string) ?? null, nonLus: nonLusPar.get(f.id as string) ?? 0,
  }));
  return resultat;
}

/** Une discussion et ses 300 derniers messages, du plus ancien au plus récent. */
export async function lireFil(id: string): Promise<{ fil: Fil; messages: Message[] } | null> {
  const supabase = await supabaseServeur();
  const [fil, membres, messages, prenoms] = await Promise.all([
    supabase.from('fils').select('id, titre, general').eq('id', id).maybeSingle(),
    supabase.from('fils_membres').select('membre').eq('fil', id),
    supabase.from('messages').select('id, fil, auteur, texte, cree_le').eq('fil', id).order('cree_le', { ascending: false }).limit(300),
    lirePrenoms(),
  ]);
  if (fil.error) throw new Error(`Lecture d’une discussion : ${fil.error.message}`);
  if (!fil.data) return null;
  const liste = ((messages.data ?? []) as LigneMessage[]).map((l) => enMessage(l, prenoms)).reverse();
  return {
    fil: {
      id: fil.data.id, titre: fil.data.titre, general: fil.data.general,
      membres: ((membres.data ?? []) as { membre: string }[]).map((m) => personne(m.membre, prenoms)),
      dernier: liste.at(-1) ?? null, nonLus: 0,
    },
    messages: liste,
  };
}

/** Le total de mes messages non lus, pour la pastille du menu. */
export async function totalNonLus(): Promise<number> {
  const supabase = await supabaseServeur();
  const { data } = await supabase.rpc('non_lus');
  return ((data ?? []) as { nombre: number }[]).reduce((total, n) => total + n.nombre, 0);
}
