'use server';

import { refresh } from 'next/cache';
import { z } from 'zod';
import { supabaseServeur } from '@/lib/supabase/serveur';

export interface EtatReglage { erreur?: string; ok?: boolean }

/** Marche/arrêt, plafond mensuel et lecture de la banque : un administrateur (la base vérifie). */
export async function reglerAssistantAction(_: EtatReglage, form: FormData): Promise<EtatReglage> {
  const plafond = z.coerce.number().min(0, 'Le plafond est entre 0 et 500 $.').max(500, 'Le plafond est entre 0 et 500 $.')
    .safeParse(String(form.get('plafond') ?? '').replace(',', '.'));
  if (!plafond.success) return { erreur: plafond.error.issues[0]?.message };
  const supabase = await supabaseServeur();
  const { error } = await supabase.rpc('regler_assistant', { p_actif: form.get('actif') === 'on', p_plafond_usd: plafond.data, p_banque: form.get('banque') === 'on' });
  if (error) return { erreur: error.code === '42501' ? 'Réservé aux administrateurs.' : 'Ça n’a pas marché. Réessaie dans un instant.' };
  refresh();
  return { ok: true };
}
