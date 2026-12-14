import 'server-only';
import { supabaseServeur } from '@/lib/supabase/serveur';
import { aujourdhuiParis } from '@/lib/taches/dates';
import type { ClientFige, Devis, DevisEnCours, DevisResume, LigneDevis, Prestation, StatutDevis, Unite } from './types';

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
    .select('id, dossier, numero, statut, objet, validite_jours, annexe_decharge, mentions, emis_le, total, cree_par, cree_le, maj_le, avis1_par, avis1_le, avis2_par, avis2_le, envoye_le, envoye_a, decide_le, pdf_chemin, pdf_empreinte, client, lieu, lieu_lon, lieu_lat, trajet_km, trajet_minutes')
    .eq('id', id).maybeSingle();
  if (error) throw new Error(`Lecture d’un devis : ${error.message}`);
  if (!data) return null;
  const [lignes, membres] = await Promise.all([
    supabase.from('devis_lignes').select('ordre, code, libelle, detail, unite, stagiaires, jours, quantite, prix_saisi, prix').eq('devis', id).order('ordre'),
    supabase.from('membres').select('id, prenom'),
  ]);
  const prenoms = new Map((membres.data ?? []).map((m) => [m.id as string, m.prenom as string]));
  const personne = (id: string | null) => (id ? { id, prenom: prenoms.get(id) ?? 'Un ancien membre' } : null);
  const avis = (id: string | null, le: string | null) => (id && le ? { ...personne(id)!, le } : null);
  return {
    id: data.id, dossier: data.dossier, numero: data.numero, statut: data.statut as StatutDevis, objet: data.objet,
    validiteJours: data.validite_jours, annexeDecharge: data.annexe_decharge, mentions: data.mentions, emisLe: data.emis_le,
    total: nombreOuNull(data.total), creePar: personne(data.cree_par),
    creeLe: data.cree_le, majLe: data.maj_le,
    avis1: avis(data.avis1_par, data.avis1_le), avis2: avis(data.avis2_par, data.avis2_le),
    envoyeLe: data.envoye_le, envoyeA: data.envoye_a, decideLe: data.decide_le,
    pdfChemin: data.pdf_chemin, pdfEmpreinte: data.pdf_empreinte, clientFige: (data.client as ClientFige | null) ?? null,
    lieu: data.lieu, lieuPoint: data.lieu_lon !== null && data.lieu_lat !== null ? { lon: data.lieu_lon, lat: data.lieu_lat } : null,
    trajetKm: nombreOuNull(data.trajet_km), trajetMinutes: data.trajet_minutes,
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
export interface FormationDevis { jour: string; jourFin: string | null; lieu: string | null; aConfirmer: boolean; trajetKm: number | null; nuitees: number; point: { lon: number; lat: number } | null }

export async function lireFormationDuDossier(dossier: string): Promise<FormationDevis | null> {
  const supabase = await supabaseServeur();
  const { data } = await supabase.from('evenements').select('jour, jour_fin, lieu, lieu_lon, lieu_lat, a_confirmer, annule_le, trajet_km, nuitees')
    .eq('dossier', dossier).eq('sorte', 'formation').is('annule_le', null).order('jour');
  const liste = data ?? [];
  if (liste.length === 0) return null;
  const aujourdhui = aujourdhuiParis();
  const f = liste.find((e) => (e.jour_fin ?? e.jour) >= aujourdhui) ?? liste[liste.length - 1];
  return {
    jour: f.jour, jourFin: f.jour_fin, lieu: f.lieu, aConfirmer: f.a_confirmer, trajetKm: f.trajet_km === null ? null : Number(f.trajet_km), nuitees: f.nuitees ?? 0,
    point: f.lieu_lon !== null && f.lieu_lat !== null ? { lon: f.lieu_lon, lat: f.lieu_lat } : null,
  };
}

/** Le lieu tapé dans le dernier devis du dossier : la formation créée ensuite à l'agenda le reprend. */
export async function lireLieuDuDossier(dossier: string): Promise<{ libelle: string; point: { lon: number; lat: number } | null } | null> {
  const supabase = await supabaseServeur();
  const { data } = await supabase.from('devis').select('lieu, lieu_lon, lieu_lat').eq('dossier', dossier).not('lieu', 'is', null)
    .order('maj_le', { ascending: false }).limit(1).maybeSingle();
  if (!data?.lieu) return null;
  return { libelle: data.lieu, point: data.lieu_lon !== null && data.lieu_lat !== null ? { lon: data.lieu_lon, lat: data.lieu_lat } : null };
}

/** Les devis qui attendent quelque chose (un second avis, l'envoi, une réponse), pour l'accueil. */
export async function lireDevisEnCours(): Promise<DevisEnCours[]> {
  const supabase = await supabaseServeur();
  const [devis, membres] = await Promise.all([
    supabase.from('devis').select('id, numero, statut, objet, avis1_par, envoye_le, dossiers!inner(responsable, binome, clos_le, clients(nom))')
      .in('statut', ['premier_avis', 'valide', 'envoye']).order('maj_le', { ascending: false }).limit(50),
    supabase.from('membres').select('id, prenom'),
  ]);
  const prenoms = new Map((membres.data ?? []).map((m) => [m.id as string, m.prenom as string]));
  type Ligne = { id: string; numero: string | null; statut: StatutDevis; objet: string; avis1_par: string | null; envoye_le: string | null;
    dossiers: { responsable: string | null; binome: string | null; clos_le: string | null; clients: { nom: string } | null } };
  return ((devis.data ?? []) as unknown as Ligne[]).filter((l) => !l.dossiers.clos_le).map((l) => ({
    id: l.id, numero: l.numero, statut: l.statut, objet: l.objet, client: l.dossiers.clients?.nom ?? 'Client',
    responsable: l.dossiers.responsable, binome: l.dossiers.binome, avis1Par: l.avis1_par, avis1Prenom: l.avis1_par ? prenoms.get(l.avis1_par) ?? null : null, envoyeLe: l.envoye_le,
  }));
}
