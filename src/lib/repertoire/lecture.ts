import 'server-only';
import { supabaseServeur } from '@/lib/supabase/serveur';
import type { Categorie, Echange, Personne } from './types';

const CHAMPS = 'id, categorie, organisme, prenom, nom, grade, fonction, email, telephone, note, maj_le, clients(id, nom)';

interface LignePersonne {
  id: string; categorie: Categorie; organisme: string | null; prenom: string | null; nom: string; grade: string | null;
  fonction: string | null; email: string | null; telephone: string | null; note: string | null; maj_le: string;
  clients: { id: string; nom: string } | null;
}

const enPersonne = (l: LignePersonne): Personne => ({
  id: l.id, categorie: l.categorie, client: l.clients, organisme: l.organisme, prenom: l.prenom, nom: l.nom, grade: l.grade,
  fonction: l.fonction, email: l.email, telephone: l.telephone, note: l.note, majLe: l.maj_le,
});

/** Tout le répertoire (le bureau seul : la base refuse le reste). */
export async function lireRepertoire(): Promise<Personne[]> {
  const supabase = await supabaseServeur();
  const { data, error } = await supabase.from('contacts').select(CHAMPS).order('nom').limit(3000);
  if (error) throw new Error(`Lecture du répertoire : ${error.message}`);
  return (data as unknown as LignePersonne[]).map(enPersonne);
}

export async function lirePersonne(id: string): Promise<Personne | null> {
  const supabase = await supabaseServeur();
  const { data } = await supabase.from('contacts').select(CHAMPS).eq('id', id).maybeSingle();
  return data ? enPersonne(data as unknown as LignePersonne) : null;
}

/** La fiche de cette adresse dans le répertoire, s'il y en a une. */
export async function ficheDeLAdresse(email: string | null | undefined): Promise<string | null> {
  if (!email) return null;
  const supabase = await supabaseServeur();
  const { data } = await supabase.from('contacts').select('id').eq('email', email.toLowerCase()).order('maj_le', { ascending: false }).limit(1);
  return (data as { id: string }[] | null)?.[0]?.id ?? null;
}

/** Les structures déjà saisies, pour les proposer à la frappe. */
export async function lireStructures(): Promise<string[]> {
  const supabase = await supabaseServeur();
  const { data } = await supabase.from('contacts').select('organisme').not('organisme', 'is', null).limit(3000);
  const tri = new Intl.Collator('fr', { sensitivity: 'base' });
  return [...new Set(((data ?? []) as { organisme: string }[]).map((l) => l.organisme))].sort(tri.compare);
}

/**
 * Les derniers mails échangés avec cette adresse : reçus d'elle ou envoyés à elle. La base ne
 * montre que ce que je peux lire (contact@, et ma boîte : jamais celle d'un autre).
 */
export async function lireEchanges(email: string, nombre = 5): Promise<Echange[]> {
  const supabase = await supabaseServeur();
  const champs = 'id, sortant, objet, recu_le, boite';
  const [recus, envoyes] = await Promise.all([
    supabase.from('mails').select(champs).eq('de_adresse', email).order('recu_le', { ascending: false }).limit(nombre),
    supabase.from('mails').select(champs).contains('a', [email]).order('recu_le', { ascending: false }).limit(nombre),
  ]);
  const vus = new Set<string>();
  return [...((recus.data ?? []) as Ligne[]), ...((envoyes.data ?? []) as Ligne[])]
    .filter((l) => !vus.has(l.id) && vus.add(l.id))
    .sort((a, b) => b.recu_le.localeCompare(a.recu_le))
    .slice(0, nombre)
    .map((l) => ({ id: l.id, sortant: l.sortant, objet: l.objet || '(sans objet)', le: l.recu_le, lien: `/${l.boite ? 'boite' : 'courrier'}/${l.id}` }));
}
interface Ligne { id: string; sortant: boolean; objet: string; recu_le: string; boite: string | null }
