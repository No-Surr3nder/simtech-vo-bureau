import 'server-only';
import { supabaseServeur } from '@/lib/supabase/serveur';
import { ajouterJours, aujourdhuiParis } from './dates';
import type { LigneJournal, MotTache } from './fil';
import type { EtatTache, Personne, Tache } from './types';

const CHAMPS = 'id, titre, note, etat, echeance, cree_le, fini_le, responsable, cree_par, dossier';

interface LigneTache {
  id: string; titre: string; note: string | null; etat: EtatTache; echeance: string | null;
  cree_le: string; fini_le: string | null; responsable: string | null; cree_par: string; dossier: string | null;
}

/**
 * Les prénoms des membres que la personne connectée a le droit de voir (tout le bureau
 * pour le bureau ; soi-même pour un formateur). Les autres restent « un membre du bureau ».
 */
async function lirePrenoms(): Promise<Map<string, string>> {
  const supabase = await supabaseServeur();
  const { data } = await supabase.from('membres').select('id, prenom');
  return new Map((data ?? []).map((m) => [m.id as string, m.prenom as string]));
}

const personne = (id: string | null, prenoms: Map<string, string>): Personne | null =>
  id ? { id, prenom: prenoms.get(id) ?? 'Un membre du bureau' } : null;

const enTache = (l: LigneTache, prenoms: Map<string, string>): Tache => ({
  id: l.id, titre: l.titre, note: l.note, etat: l.etat, echeance: l.echeance,
  responsable: personne(l.responsable, prenoms), creePar: personne(l.cree_par, prenoms), creeLe: l.cree_le, finiLe: l.fini_le,
  dossier: l.dossier,
});

/** Les tâches ouvertes, et les finies des 7 derniers jours si on le demande. La base filtre selon les droits. */
export async function lireTaches({ avecFiniesRecentes = false } = {}): Promise<Tache[]> {
  const supabase = await supabaseServeur();
  let requete = supabase.from('taches').select(CHAMPS);
  requete = avecFiniesRecentes
    ? requete.or(`etat.neq.fini,fini_le.gte.${ajouterJours(aujourdhuiParis(), -7)}`)
    : requete.neq('etat', 'fini');
  const [{ data, error }, prenoms] = await Promise.all([requete.order('echeance', { ascending: true, nullsFirst: false }).limit(300), lirePrenoms()]);
  if (error) throw new Error(`Lecture des tâches : ${error.message}`);
  return (data as LigneTache[]).map((l) => enTache(l, prenoms));
}

/** Les tâches d'un dossier : ouvertes d'abord, puis les finies. */
export async function lireTachesDuDossier(dossier: string): Promise<Tache[]> {
  const supabase = await supabaseServeur();
  const [{ data, error }, prenoms] = await Promise.all([supabase.from('taches').select(CHAMPS).eq('dossier', dossier).order('cree_le').limit(200), lirePrenoms()]);
  if (error) throw new Error(`Lecture des tâches d’un dossier : ${error.message}`);
  return (data as LigneTache[]).map((l) => enTache(l, prenoms)).sort((a, b) => Number(a.etat === 'fini') - Number(b.etat === 'fini'));
}

export async function lireTache(id: string): Promise<Tache | null> {
  const supabase = await supabaseServeur();
  const [{ data, error }, prenoms] = await Promise.all([supabase.from('taches').select(CHAMPS).eq('id', id).maybeSingle(), lirePrenoms()]);
  if (error) throw new Error(`Lecture d’une tâche : ${error.message}`);
  return data ? enTache(data as LigneTache, prenoms) : null;
}

/** Le journal de la tâche (lisible par le bureau seulement) et ses mots. */
export async function lireFil(id: string): Promise<{ journal: LigneJournal[]; mots: MotTache[] }> {
  const supabase = await supabaseServeur();
  const [journal, mots] = await Promise.all([
    supabase.from('journal').select('id, le, auteur, action, avant, apres').eq('objet', 'taches').eq('objet_id', id).order('le').limit(200),
    supabase.from('taches_mots').select('id, cree_le, auteur, texte').eq('tache', id).order('cree_le').limit(200),
  ]);
  return {
    journal: (journal.data ?? []) as LigneJournal[],
    mots: (mots.data ?? []).map((m) => ({ id: m.id, le: m.cree_le, auteur: m.auteur, texte: m.texte })),
  };
}

export interface MembreChoix { id: string; prenom: string; nom: string; formateur: boolean }

/** Les membres à qui confier une tâche : ceux qui ont un accès. */
export async function lireMembresActifs(): Promise<MembreChoix[]> {
  const supabase = await supabaseServeur();
  const { data } = await supabase.from('membres').select('id, prenom, nom, role').eq('actif', true).order('prenom');
  return (data ?? []).map((m) => ({ id: m.id, prenom: m.prenom, nom: m.nom, formateur: m.role === 'formateur' }));
}
