import 'server-only';
import { supabaseAdmin } from '@/lib/supabase/admin';
import { aujourdhuiParis } from '@/lib/taches/dates';
import { depuisReleve } from './pointage';
import { accesQonto, releverQonto } from './qonto';

export type ResultatReleve = { etat: 'non_branchee' } | { etat: 'erreur'; message: string } | { etat: 'ok'; ajoutes: number };

/**
 * Plomberie (client à pleins pouvoirs, fonctions réservées au serveur) : relit Qonto depuis le départ de la compta
 * et range les mouvements dans la base, qui note le relevé et rapproche ce qui ne fait aucun doute.
 * Appelé chaque soir, et par « Relever maintenant » (après exigerBureau()).
 */
export async function releverBanque(): Promise<ResultatReleve> {
  const acces = accesQonto();
  if (!acces) return { etat: 'non_branchee' };
  const admin = supabaseAdmin();
  const { data: debut } = await admin.rpc('debut_compta');
  const releve = await releverQonto(acces, depuisReleve(typeof debut === 'string' ? debut : '2026-01-01', aujourdhuiParis()));
  if (releve.etat === 'non_branchee') return releve;
  if (releve.etat === 'erreur') {
    await admin.rpc('ranger_mouvements', { p_mouvements: [], p_erreur: releve.message });
    return releve;
  }
  const { data, error } = await admin.rpc('ranger_mouvements', { p_mouvements: releve.mouvements });
  if (error) {
    console.error('Rangement des mouvements de la banque', error.message);
    return { etat: 'erreur', message: 'Les mouvements n’ont pas pu être rangés.' };
  }
  return { etat: 'ok', ajoutes: Number(data ?? 0) };
}
