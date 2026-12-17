'use server';

import { refresh } from 'next/cache';
import { supabaseServeur } from '@/lib/supabase/serveur';
import { lireMontantSigne } from './format';

export interface EtatSolde { erreur?: string; ok?: string }

const MESSAGES: Record<string, string> = {
  '42501': 'Réservé au trésorier et aux administrateurs.',
  BT013: 'L’exercice de départ est clos : le solde ne se change plus.',
  '22023': 'Vérifie le montant.',
};

/** Le solde de la banque au départ de la compta (le refaire remplace le précédent, par contre-passation). */
export async function saisirSoldeDepartAction(_: EtatSolde, form: FormData): Promise<EtatSolde> {
  const montant = lireMontantSigne(String(form.get('montant') ?? ''));
  if (montant === null) return { erreur: 'Donne le solde, par exemple 1 250,40 (ou −80,00 s’il est à découvert).' };
  const supabase = await supabaseServeur();
  const { error } = await supabase.rpc('saisir_solde_depart', { p_montant: montant });
  if (error) return { erreur: MESSAGES[error.code] ?? 'Ça n’a pas marché. Réessaie dans un instant.' };
  refresh();
  return { ok: 'Solde de départ enregistré.' };
}
