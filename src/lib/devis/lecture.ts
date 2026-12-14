import 'server-only';
import { supabaseServeur } from '@/lib/supabase/serveur';
import { aujourdhuiParis } from '@/lib/taches/dates';
import type { Devis, DevisResume, LigneDevis, Prestation, StatutDevis, Unite } from './types';

const CHAMPS_RESUME = 'id, dossier, numero, statut, objet, total, maj_le';
interface LigneResume { id: string; dossier: string; numero: string | null; statut: StatutDevis; objet: string; total: number | string | null; maj_le: string }
const nombreOuNull = (v: number | string | null | undefined) => (v === null || v === undefined ? null : Number(v));
const enResume = (l: LigneResume): DevisResume => ({
  id: l.id, dossier: l.dossier, numero: l.numero, statut: l.statut, objet: l.objet, total: nombreOuNull(l.total), majLe: l.maj_le,
});

/** Le catalogue voté, dans l'ordre du bureau. Un formateur reçoit une liste vide. */
export async function lirePrestations(): Promise<Prestation[]> {
  const supabase = await supabaseServeur();
  const { data, error } = await supabase.from('prestations').select('code, libelle, unite, prix, conditions, vote_le, ordre, actif').order('ordre');
  if (error) throw new Error(`Lecture du catalogue : ${error.message}`);
  return (data ?? []).map((p) => ({
    code: p.code, libelle: p.libelle, unite: p.unite as Unite, prix: nombreOuNull(p.prix), conditions: p.conditions,
    voteLe: p.vote_le, ordre: p.ordre, actif: p.actif,
  }));
}

export async function lireDevis(id: string): Promise<Devis | null> {
  const supabase = await supabaseServeur();
  const { data, error } = await supabase.from('devis')
    .select('id, dossier, numero, statut, objet, validite_jours, annexe_decharge, mentions, emis_le, total, cree_par, cree_le, maj_le')
    .eq('id', id).maybeSingle();
  if (error) throw new Error(`Lecture d’un devis : ${error.message}`);
  if (!data) return null;
  const [lignes, auteur] = await Promise.all([
    supabase.from('devis_lignes').select('ordre, code, libelle, detail, unite, stagiaires, jours, quantite, prix_saisi, prix').eq('devis', id).order('ordre'),
    supabase.from('membres').select('id, prenom').eq('id', data.cree_par).maybeSingle(),
  ]);
  return {
    id: data.id, dossier: data.dossier, numero: data.numero, statut: data.statut as StatutDevis, objet: data.objet,
    validiteJours: data.validite_jours, annexeDecharge: data.annexe_decharge, mentions: data.mentions, emisLe: data.emis_le,
    total: nombreOuNull(data.total), creePar: auteur.data ? { id: auteur.data.id, prenom: auteur.data.prenom } : null,
    creeLe: data.cree_le, majLe: data.maj_le,
    lignes: (lignes.data ?? []).map((l): LigneDevis => ({
      ordre: l.ordre, code: l.code, libelle: l.libelle, detail: l.detail ?? '', unite: l.unite as Unite,
      stagiaires: l.stagiaires, jours: l.jours, quantite: Number(l.quantite), prixSaisi: l.prix_saisi, prix: nombreOuNull(l.prix),
    })),
  };
}

/** Les devis d'un dossier, du plus récent au plus ancien. */
export async function lireDevisDuDossier(dossier: string): Promise<DevisResume[]> {
  const supabase = await supabaseServeur();
  const { data } = await supabase.from('devis').select(CHAMPS_RESUME).eq('dossier', dossier).order('cree_le', { ascending: false });
  return ((data ?? []) as LigneResume[]).map(enResume);
}

/** Tous les devis d'un client, tous dossiers confondus : l'archive consultable sur sa fiche. */
export async function lireDevisDuClient(client: string): Promise<(DevisResume & { dossierTitre: string })[]> {
  const supabase = await supabaseServeur();
  const { data } = await supabase.from('devis').select(`${CHAMPS_RESUME}, dossiers!inner(client, titre)`)
    .eq('dossiers.client', client).order('cree_le', { ascending: false }).limit(200);
  return ((data ?? []) as unknown as (LigneResume & { dossiers: { titre: string } })[]).map((l) => ({ ...enResume(l), dossierTitre: l.dossiers.titre }));
}

/** La formation du dossier pour le devis : la prochaine non annulée, sinon la dernière. */
export interface FormationDevis { jour: string; jourFin: string | null; lieu: string | null; aConfirmer: boolean; trajetKm: number | null; nuitees: number }

export async function lireFormationDuDossier(dossier: string): Promise<FormationDevis | null> {
  const supabase = await supabaseServeur();
  const { data } = await supabase.from('evenements').select('jour, jour_fin, lieu, a_confirmer, annule_le, trajet_km, nuitees')
    .eq('dossier', dossier).eq('sorte', 'formation').is('annule_le', null).order('jour');
  const liste = data ?? [];
  if (liste.length === 0) return null;
  const aujourdhui = aujourdhuiParis();
  const f = liste.find((e) => (e.jour_fin ?? e.jour) >= aujourdhui) ?? liste[liste.length - 1];
  return { jour: f.jour, jourFin: f.jour_fin, lieu: f.lieu, aConfirmer: f.a_confirmer, trajetKm: f.trajet_km === null ? null : Number(f.trajet_km), nuitees: f.nuitees ?? 0 };
}
