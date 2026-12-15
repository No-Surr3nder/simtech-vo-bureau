import 'server-only';
import { supabaseServeur } from '@/lib/supabase/serveur';
import { accesQonto, lireQonto } from './qonto';
import type { Banque, FactureAEncaisser } from './types';

/** Les factures envoyées qui attendent leur paiement (bureau ; la base refuse les autres). */
export async function lireFacturesAEncaisser(): Promise<FactureAEncaisser[]> {
  const supabase = await supabaseServeur();
  const { data, error } = await supabase.from('factures').select('id, numero, total, echeance, envoyee_le, dossier, dossiers!inner(clients(nom))')
    .eq('statut', 'envoyee').order('echeance', { ascending: true, nullsFirst: false }).limit(100);
  if (error) throw new Error(`Lecture des factures à encaisser : ${error.message}`);
  type Ligne = { id: string; numero: string | null; total: number | string | null; echeance: string | null; envoyee_le: string | null; dossier: string; dossiers: { clients: { nom: string } | null } };
  return ((data ?? []) as unknown as Ligne[]).filter((l) => l.numero && l.total !== null).map((l) => ({
    id: l.id, numero: l.numero as string, client: l.dossiers.clients?.nom ?? 'Client', total: Number(l.total), dossier: l.dossier,
    envoyeeLe: l.envoyee_le, echeance: l.echeance,
  }));
}

/** La banque, pour le bureau seulement : la page Argent est déjà réservée au bureau. */
export async function lireBanque(): Promise<Banque> {
  return lireQonto(accesQonto());
}
