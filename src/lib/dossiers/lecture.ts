import 'server-only';
import { supabaseServeur } from '@/lib/supabase/serveur';
import { aujourdhuiParis } from '@/lib/taches/dates';
import type { LigneJournal } from '@/lib/taches/fil';
import type { Personne } from '@/lib/taches/types';
import type { NoteDossier } from './format';
import type { Client, ClientResume, Contact, Dossier, Etape, FormationDossier, Issue, SorteDossier } from './types';

const CHAMPS_DOSSIER = 'id, sorte, titre, client, responsable, binome, etape, etape_le, note, clos_le, issue, cree_par, cree_le, maj_le';
const CHAMPS_CLIENT = 'id, nom, service, adresse, code_postal, ville, siret, personne_publique, vo_en_place, note';

interface LigneDossier {
  id: string; sorte: SorteDossier; titre: string; client: string | null; responsable: string | null; binome: string | null; etape: Etape | null;
  etape_le: string; note: string | null; clos_le: string | null; issue: Issue | null; cree_par: string; cree_le: string; maj_le: string;
}
interface LigneClient {
  id: string; nom: string; service: string | null; adresse: string | null; code_postal: string | null; ville: string | null;
  siret: string | null; personne_publique: boolean; vo_en_place: boolean | null; note: string | null;
}

const enClient = (l: LigneClient): Client => ({
  id: l.id, nom: l.nom, service: l.service, ville: l.ville, personnePublique: l.personne_publique, voEnPlace: l.vo_en_place,
  adresse: l.adresse, codePostal: l.code_postal, siret: l.siret, note: l.note,
});

async function lirePrenoms(): Promise<Map<string, string>> {
  const supabase = await supabaseServeur();
  const { data } = await supabase.from('membres').select('id, prenom');
  return new Map((data ?? []).map((m) => [m.id as string, m.prenom as string]));
}
const personne = (id: string | null, prenoms: Map<string, string>): Personne | null =>
  id ? { id, prenom: prenoms.get(id) ?? 'Un membre du bureau' } : null;

/**
 * Assemble les dossiers : leur client, leur prochaine formation (la plus proche à venir,
 * sinon la dernière passée) et le compte de leurs tâches. La base ne rend que ce que le
 * bureau a le droit de voir : un formateur reçoit une liste vide.
 */
async function assembler(lignes: LigneDossier[]): Promise<Dossier[]> {
  if (lignes.length === 0) return [];
  const supabase = await supabaseServeur();
  const ids = lignes.map((l) => l.id);
  const clientsIds = [...new Set(lignes.map((l) => l.client).filter((c): c is string => !!c))];
  const [clients, formations, taches, prenoms] = await Promise.all([
    clientsIds.length ? supabase.from('clients').select(CHAMPS_CLIENT).in('id', clientsIds) : Promise.resolve({ data: [] as LigneClient[] }),
    supabase.from('evenements').select('id, dossier, jour, heure_debut, lieu, annule_le').in('dossier', ids).eq('sorte', 'formation').order('jour'),
    supabase.from('taches').select('dossier, etat').in('dossier', ids),
    lirePrenoms(),
  ]);
  const clientPar = new Map(((clients.data ?? []) as LigneClient[]).map((c) => [c.id, enClient(c) as ClientResume]));
  const aujourdhui = aujourdhuiParis();
  const formationsPar = new Map<string, FormationDossier[]>();
  for (const f of (formations.data ?? []) as { id: string; dossier: string; jour: string; heure_debut: string | null; lieu: string | null; annule_le: string | null }[]) {
    const liste = formationsPar.get(f.dossier) ?? [];
    liste.push({ id: f.id, jour: f.jour, heureDebut: f.heure_debut?.slice(0, 5) ?? null, lieu: f.lieu, annule: f.annule_le !== null });
    formationsPar.set(f.dossier, liste);
  }
  // La prochaine qui n'est pas annulée ; à défaut, la dernière passée ; à défaut, la dernière tout court.
  const choisir = (liste: FormationDossier[] = []) =>
    liste.find((f) => !f.annule && f.jour >= aujourdhui) ?? [...liste].reverse().find((f) => !f.annule) ?? liste.at(-1) ?? null;
  const tachesPar = new Map<string, { total: number; finies: number }>();
  for (const t of (taches.data ?? []) as { dossier: string; etat: string }[]) {
    const c = tachesPar.get(t.dossier) ?? { total: 0, finies: 0 };
    tachesPar.set(t.dossier, { total: c.total + 1, finies: c.finies + (t.etat === 'fini' ? 1 : 0) });
  }
  return lignes.map((l) => ({
    id: l.id, sorte: l.sorte, titre: l.titre, client: l.client ? clientPar.get(l.client) ?? null : null,
    responsable: personne(l.responsable, prenoms), binome: personne(l.binome, prenoms), etape: l.etape, etapeLe: l.etape_le, note: l.note,
    closLe: l.clos_le, issue: l.issue, creePar: personne(l.cree_par, prenoms), creeLe: l.cree_le, majLe: l.maj_le,
    formation: choisir(formationsPar.get(l.id)), taches: tachesPar.get(l.id) ?? { total: 0, finies: 0 },
  }));
}

/** Les dossiers ouverts, et ceux clos depuis moins de 90 jours. */
export async function lireDossiers(): Promise<Dossier[]> {
  const supabase = await supabaseServeur();
  const depuis = new Date(Date.now() - 90 * 86_400_000).toISOString();
  const { data, error } = await supabase.from('dossiers').select(CHAMPS_DOSSIER).or(`clos_le.is.null,clos_le.gte.${depuis}`).order('maj_le', { ascending: false }).limit(300);
  if (error) throw new Error(`Lecture des dossiers : ${error.message}`);
  return assembler(data as LigneDossier[]);
}

export async function lireDossier(id: string): Promise<Dossier | null> {
  const supabase = await supabaseServeur();
  const { data, error } = await supabase.from('dossiers').select(CHAMPS_DOSSIER).eq('id', id).maybeSingle();
  if (error) throw new Error(`Lecture d’un dossier : ${error.message}`);
  return data ? (await assembler([data as LigneDossier]))[0] : null;
}

/** Les dossiers d'un client, du plus récent au plus ancien. */
export async function lireDossiersDuClient(client: string): Promise<Dossier[]> {
  const supabase = await supabaseServeur();
  const { data } = await supabase.from('dossiers').select(CHAMPS_DOSSIER).eq('client', client).order('cree_le', { ascending: false }).limit(100);
  return assembler((data ?? []) as LigneDossier[]);
}

/** Le journal du dossier, ses devis commencés ou supprimés, et les notes du bureau. */
export async function lireFilDossier(id: string): Promise<{ journal: LigneJournal[]; devis: LigneJournal[]; notes: NoteDossier[] }> {
  const supabase = await supabaseServeur();
  const [journal, devis, notes] = await Promise.all([
    supabase.from('journal').select('id, le, auteur, action, avant, apres').eq('objet', 'dossiers').eq('objet_id', id).order('le').limit(300),
    supabase.from('journal').select('id, le, auteur, action, avant, apres').eq('objet', 'devis').in('action', ['insert', 'delete'])
      .or(`apres->>dossier.eq.${id},avant->>dossier.eq.${id}`).order('le').limit(100),
    supabase.from('dossiers_notes').select('id, cree_le, auteur, texte').eq('dossier', id).order('cree_le').limit(300),
  ]);
  return {
    journal: (journal.data ?? []) as LigneJournal[],
    devis: (devis.data ?? []) as LigneJournal[],
    notes: (notes.data ?? []).map((n) => ({ id: n.id, le: n.cree_le, auteur: n.auteur, texte: n.texte })),
  };
}

export async function lireClients(): Promise<Client[]> {
  const supabase = await supabaseServeur();
  const { data, error } = await supabase.from('clients').select(CHAMPS_CLIENT).order('nom').limit(500);
  if (error) throw new Error(`Lecture des clients : ${error.message}`);
  return (data as LigneClient[]).map(enClient);
}

export async function lireClient(id: string): Promise<Client | null> {
  const supabase = await supabaseServeur();
  const { data } = await supabase.from('clients').select(CHAMPS_CLIENT).eq('id', id).maybeSingle();
  return data ? enClient(data as LigneClient) : null;
}

export async function lireContacts(client: string): Promise<Contact[]> {
  const supabase = await supabaseServeur();
  const { data } = await supabase.from('contacts').select('id, client, prenom, nom, grade, fonction, email, telephone').eq('client', client).order('nom');
  return (data ?? []) as Contact[];
}

/** Le titre d'un dossier, pour un lien depuis une tâche ou un événement. */
export async function lireNomDossier(id: string): Promise<{ id: string; nom: string } | null> {
  const d = await lireDossier(id);
  return d ? { id: d.id, nom: d.client ? `${d.client.nom} · ${d.titre}` : d.titre } : null;
}
