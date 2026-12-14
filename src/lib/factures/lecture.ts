import 'server-only';
import type { ClientFige, Unite } from '@/lib/devis/types';
import { supabaseServeur } from '@/lib/supabase/serveur';
import type { EnvoiFacture, Facture, FactureEnCours, FactureResume, StatutFacture } from './types';

const nombreOuNull = (v: number | string | null | undefined) => (v === null || v === undefined ? null : Number(v));
const CHAMPS_RESUME = 'id, dossier, numero, statut, objet, total, echeance, maj_le';
interface LigneResume { id: string; dossier: string; numero: string | null; statut: StatutFacture; objet: string; total: number | string | null; echeance: string | null; maj_le: string }
const enResume = (l: LigneResume): FactureResume => ({
  id: l.id, dossier: l.dossier, numero: l.numero, statut: l.statut, objet: l.objet, total: nombreOuNull(l.total), echeance: l.echeance, majLe: l.maj_le,
});

export async function lireFacture(id: string): Promise<Facture | null> {
  const supabase = await supabaseServeur();
  const { data, error } = await supabase.from('factures')
    .select('id, dossier, devis, numero, statut, objet, prestation_du, prestation_au, engagement, code_service, mentions, emis_le, echeance, total, cree_par, cree_le, maj_le, avis1_par, avis1_le, avis2_par, avis2_le, pdf_chemin, pdf_empreinte, envoyee_le, envoyee_par, envoyee_a, payee_le, paiement, client')
    .eq('id', id).maybeSingle();
  if (error) throw new Error(`Lecture d’une facture : ${error.message}`);
  if (!data) return null;
  const [lignes, membres, devis] = await Promise.all([
    supabase.from('factures_lignes').select('ordre, code, libelle, detail, unite, stagiaires, jours, quantite, prix').eq('facture', id).order('ordre'),
    supabase.from('membres').select('id, prenom'),
    data.devis ? supabase.from('devis').select('numero').eq('id', data.devis).maybeSingle() : Promise.resolve({ data: null }),
  ]);
  const prenoms = new Map((membres.data ?? []).map((m) => [m.id as string, m.prenom as string]));
  const personne = (id: string | null) => (id ? { id, prenom: prenoms.get(id) ?? 'Un ancien membre' } : null);
  const avis = (id: string | null, le: string | null) => (id && le ? { ...personne(id)!, le } : null);
  return {
    id: data.id, dossier: data.dossier, devis: data.devis, devisNumero: (devis.data as { numero: string | null } | null)?.numero ?? null,
    numero: data.numero, statut: data.statut as StatutFacture, objet: data.objet,
    prestationDu: data.prestation_du, prestationAu: data.prestation_au, engagement: data.engagement, codeService: data.code_service,
    mentions: data.mentions, emisLe: data.emis_le, echeance: data.echeance, total: nombreOuNull(data.total),
    creePar: personne(data.cree_par), creeLe: data.cree_le, majLe: data.maj_le,
    avis1: avis(data.avis1_par, data.avis1_le), avis2: avis(data.avis2_par, data.avis2_le),
    pdfChemin: data.pdf_chemin, pdfEmpreinte: data.pdf_empreinte,
    envoyeeLe: data.envoyee_le, envoyeePar: data.envoyee_par as EnvoiFacture | null, envoyeeA: data.envoyee_a,
    payeeLe: data.payee_le, paiement: data.paiement, clientFige: (data.client as ClientFige | null) ?? null,
    lignes: (lignes.data ?? []).map((l) => ({
      ordre: l.ordre, code: l.code, libelle: l.libelle, detail: l.detail ?? '', unite: l.unite as Unite,
      stagiaires: l.stagiaires, jours: l.jours, quantite: Number(l.quantite), prix: nombreOuNull(l.prix),
    })),
  };
}

export async function lireFacturesDuDossier(dossier: string): Promise<FactureResume[]> {
  const supabase = await supabaseServeur();
  const { data } = await supabase.from('factures').select(CHAMPS_RESUME).eq('dossier', dossier).order('cree_le', { ascending: false });
  return ((data ?? []) as LigneResume[]).map(enResume);
}

/** Toutes les factures d'un client, tous dossiers confondus. */
export async function lireFacturesDuClient(client: string): Promise<(FactureResume & { dossierTitre: string })[]> {
  const supabase = await supabaseServeur();
  const { data } = await supabase.from('factures').select(`${CHAMPS_RESUME}, dossiers!inner(client, titre)`)
    .eq('dossiers.client', client).order('cree_le', { ascending: false }).limit(200);
  return ((data ?? []) as unknown as (LigneResume & { dossiers: { titre: string } })[]).map((l) => ({ ...enResume(l), dossierTitre: l.dossiers.titre }));
}

/** Les factures qui attendent : un second avis, l'envoi, le paiement. */
export async function lireFacturesEnCours(): Promise<FactureEnCours[]> {
  const supabase = await supabaseServeur();
  const [factures, membres] = await Promise.all([
    supabase.from('factures').select('id, numero, statut, objet, avis1_par, echeance, dossiers!inner(responsable, binome, clos_le, clients(nom))')
      .in('statut', ['premier_avis', 'validee', 'envoyee']).order('maj_le', { ascending: false }).limit(50),
    supabase.from('membres').select('id, prenom'),
  ]);
  const prenoms = new Map((membres.data ?? []).map((m) => [m.id as string, m.prenom as string]));
  type Ligne = { id: string; numero: string | null; statut: StatutFacture; objet: string; avis1_par: string | null; echeance: string | null;
    dossiers: { responsable: string | null; binome: string | null; clos_le: string | null; clients: { nom: string } | null } };
  return ((factures.data ?? []) as unknown as Ligne[]).filter((l) => !l.dossiers.clos_le).map((l) => ({
    id: l.id, numero: l.numero, statut: l.statut, objet: l.objet, client: l.dossiers.clients?.nom ?? 'Client',
    responsable: l.dossiers.responsable, binome: l.dossiers.binome, avis1Par: l.avis1_par, avis1Prenom: l.avis1_par ? prenoms.get(l.avis1_par) ?? null : null, echeance: l.echeance,
  }));
}
