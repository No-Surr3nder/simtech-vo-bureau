import 'server-only';
import type { ClientFige, Unite } from '@/lib/devis/types';
import { supabaseServeur } from '@/lib/supabase/serveur';
import type { Avoir, AvoirEnCours, AvoirResume, EnvoiAvoir, StatutAvoir } from './types';

const nombreOuNull = (v: number | string | null | undefined) => (v === null || v === undefined ? null : Number(v));

export async function lireAvoir(id: string): Promise<Avoir | null> {
  const supabase = await supabaseServeur();
  const { data, error } = await supabase.from('avoirs')
    .select('id, facture, numero, statut, motif, total, emis_le, client, avis1_par, avis1_le, avis2_par, avis2_le, pdf_chemin, pdf_empreinte, envoye_le, envoye_par, envoye_a, cree_le, maj_le, factures!inner(numero, emis_le, objet, dossier)')
    .eq('id', id).maybeSingle();
  if (error) throw new Error(`Lecture d’un avoir : ${error.message}`);
  if (!data) return null;
  const facture = data.factures as unknown as { numero: string | null; emis_le: string | null; objet: string; dossier: string };
  const [lignes, membres] = await Promise.all([
    supabase.from('factures_lignes').select('ordre, code, libelle, detail, unite, stagiaires, jours, quantite, prix').eq('facture', data.facture).order('ordre'),
    supabase.from('membres').select('id, prenom'),
  ]);
  const prenoms = new Map((membres.data ?? []).map((m) => [m.id as string, m.prenom as string]));
  const personne = (id: string) => ({ id, prenom: prenoms.get(id) ?? 'Un ancien membre' });
  return {
    id: data.id, facture: data.facture, factureNumero: facture.numero, factureEmiseLe: facture.emis_le, factureObjet: facture.objet, dossier: facture.dossier,
    numero: data.numero, statut: data.statut as StatutAvoir, motif: data.motif, total: Number(data.total), emisLe: data.emis_le,
    clientFige: (data.client as ClientFige | null) ?? null,
    avis1: { ...personne(data.avis1_par), le: data.avis1_le },
    avis2: data.avis2_par && data.avis2_le ? { ...personne(data.avis2_par), le: data.avis2_le } : null,
    pdfChemin: data.pdf_chemin, pdfEmpreinte: data.pdf_empreinte,
    envoyeLe: data.envoye_le, envoyePar: data.envoye_par as EnvoiAvoir | null, envoyeA: data.envoye_a,
    creeLe: data.cree_le, majLe: data.maj_le,
    lignes: (lignes.data ?? []).map((l) => ({
      ordre: l.ordre, code: l.code, libelle: l.libelle, detail: l.detail ?? '', unite: l.unite as Unite,
      stagiaires: l.stagiaires, jours: l.jours, quantite: Number(l.quantite), prix: nombreOuNull(l.prix),
    })),
  };
}

/** L'avoir d'une facture, s'il y en a un. */
export async function lireAvoirDeLaFacture(facture: string): Promise<AvoirResume | null> {
  const supabase = await supabaseServeur();
  const { data } = await supabase.from('avoirs').select('id, numero, statut').eq('facture', facture).maybeSingle();
  return data ? { id: data.id, numero: data.numero, statut: data.statut as StatutAvoir } : null;
}

/** Les avoirs qui attendent : un second avis, l'envoi au client. */
export async function lireAvoirsEnCours(): Promise<AvoirEnCours[]> {
  const supabase = await supabaseServeur();
  const [avoirs, membres] = await Promise.all([
    supabase.from('avoirs').select('id, numero, statut, motif, avis1_par, factures!inner(numero, dossiers!inner(responsable, binome, clients(nom)))')
      .in('statut', ['premier_avis', 'valide']).order('maj_le', { ascending: false }).limit(50),
    supabase.from('membres').select('id, prenom'),
  ]);
  const prenoms = new Map((membres.data ?? []).map((m) => [m.id as string, m.prenom as string]));
  type Ligne = { id: string; numero: string | null; statut: StatutAvoir; motif: string; avis1_par: string;
    factures: { numero: string | null; dossiers: { responsable: string | null; binome: string | null; clients: { nom: string } | null } } };
  return ((avoirs.data ?? []) as unknown as Ligne[]).map((l) => ({
    id: l.id, numero: l.numero, statut: l.statut, factureNumero: l.factures.numero, motif: l.motif,
    client: l.factures.dossiers.clients?.nom ?? 'Client', responsable: l.factures.dossiers.responsable, binome: l.factures.dossiers.binome,
    avis1Par: l.avis1_par, avis1Prenom: prenoms.get(l.avis1_par) ?? null,
  }));
}
