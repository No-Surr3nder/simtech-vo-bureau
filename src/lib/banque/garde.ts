import 'server-only';
import { supabaseServeur } from '@/lib/supabase/serveur';
import type { EtatReleve, LigneBanque, MouvementGarde } from './types';

const PAGE = 1000;

interface BrutMouvement {
  id: string; le: string; montant: number | string; libelle: string; reference: string | null; auto: boolean; ligne: string | null;
  lignes_ecriture: { ecritures: { id: string; numero: number; exercice: number; libelle: string; le: string; piece_ref: string | null; source: string } } | null;
}
interface BrutLigne {
  id: string; debit: number | string; credit: number | string;
  ecritures: { id: string; numero: number; exercice: number; le: string; libelle: string; piece_ref: string | null };
}

/** Tous les mouvements gardés (la base filtre : bureau seul), du plus récent au plus ancien. */
export async function lireMouvementsGardes(): Promise<MouvementGarde[]> {
  const supabase = await supabaseServeur();
  const mouvements: MouvementGarde[] = [];
  for (let debut = 0; ; debut += PAGE) {
    const { data, error } = await supabase.from('mouvements_banque')
      .select('id, le, montant, libelle, reference, auto, ligne, lignes_ecriture(ecritures(id, numero, exercice, libelle, le, piece_ref, source))')
      .order('le', { ascending: false }).order('id').range(debut, debut + PAGE - 1);
    if (error) throw new Error(`Lecture des mouvements de la banque : ${error.message}`);
    for (const b of (data ?? []) as unknown as BrutMouvement[]) {
      const e = b.lignes_ecriture?.ecritures ?? null;
      mouvements.push({
        id: b.id, le: b.le, montant: Number(b.montant), libelle: b.libelle, reference: b.reference, auto: b.auto, ligne: b.ligne,
        ecriture: e ? { id: e.id, numero: e.numero, exercice: e.exercice, libelle: e.libelle, le: e.le, pieceRef: e.piece_ref, source: e.source } : null,
      });
    }
    if (!data || data.length < PAGE) return mouvements;
  }
}

/**
 * Les lignes de banque (512) en compta : le solde du compte (toutes les lignes) et celles qui attendent leur mouvement
 * (écritures vivantes, hors à-nouveau, pas encore rapprochées).
 */
export async function lireBanqueEnCompta(rapprochees: Set<string>): Promise<{ solde: number; libres: LigneBanque[] }> {
  const supabase = await supabaseServeur();
  let solde = 0;
  const libres: LigneBanque[] = [];
  for (let debut = 0; ; debut += PAGE) {
    const { data, error } = await supabase.from('lignes_ecriture')
      .select('id, debit, credit, ecritures!inner(id, numero, exercice, journal, le, libelle, piece_ref, annule, annulee_par)')
      .eq('compte', '512').order('id').range(debut, debut + PAGE - 1);
    if (error) throw new Error(`Lecture de la banque en compta : ${error.message}`);
    for (const b of (data ?? []) as unknown as (BrutLigne & { ecritures: { journal: string; annule: string | null; annulee_par: string | null } })[]) {
      const montant = Number(b.debit) - Number(b.credit);
      solde += montant;
      const e = b.ecritures;
      if (e.journal === 'AN' || e.annule || e.annulee_par || rapprochees.has(b.id)) continue;
      libres.push({ id: b.id, ecriture: e.id, numero: e.numero, exercice: e.exercice, le: e.le, libelle: e.libelle, montant, pieceRef: e.piece_ref });
    }
    if (!data || data.length < PAGE) break;
  }
  libres.sort((a, b) => b.le.localeCompare(a.le) || b.numero - a.numero);
  return { solde: Math.round(solde * 100) / 100 + 0, libres };
}

/** Le dernier relevé de la banque (bureau seul). */
export async function lireReleve(): Promise<EtatReleve | null> {
  const supabase = await supabaseServeur();
  const { data } = await supabase.rpc('dernier_releve_banque').maybeSingle<{ releve_le: string | null; ajoutes: number; erreur: string | null; maj_le: string }>();
  return data ? { releveLe: data.releve_le, ajoutes: data.ajoutes, erreur: data.erreur, majLe: data.maj_le } : null;
}

/** Combien de mouvements attendent leur écriture, depuis le départ de la compta (pour le résumé et Argent). */
export async function compterARapprocher(debut: string): Promise<number> {
  const supabase = await supabaseServeur();
  const { count } = await supabase.from('mouvements_banque').select('id', { count: 'exact', head: true }).is('ligne', null).gte('le', debut);
  return count ?? 0;
}
