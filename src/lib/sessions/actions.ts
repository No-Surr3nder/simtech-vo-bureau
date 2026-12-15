'use server';

import { refresh } from 'next/cache';
import { z } from 'zod';
import { pousserApres } from '@/lib/notifications/pousser';
import { supabaseServeur } from '@/lib/supabase/serveur';

export interface EtatFormulaire { erreur?: string; ok?: boolean }

const MESSAGES: Record<string, string> = {
  '42501': 'Réservé au bureau.',
  P0002: 'Cette formation n’existe plus.',
  '22023': 'Ce membre n’a plus accès au Bureau.',
  '23514': 'Vérifie le nombre de stagiaires (de 1 à 500) et la longueur des consignes.',
};
const messageErreur = (code?: string) => (code && MESSAGES[code]) || 'Ça n’a pas marché. Réessaie dans un instant.';
const id = z.uuid();

/** Ajoute quelqu'un à l'équipe, ou le nomme responsable sur place. La base vérifie que l'auteur est du bureau. */
export async function composerEquipeAction(evenement: string, membre: string, responsable: boolean): Promise<void> {
  if (!id.safeParse(evenement).success || !id.safeParse(membre).success) return;
  const supabase = await supabaseServeur();
  const { error } = await supabase.rpc('composer_equipe', { p_evenement: evenement, p_membre: membre, p_responsable: responsable });
  if (error) console.error('Composition de l’équipe', error);
  else pousserApres();
  refresh();
}

/** « Ajouter » depuis la liste déroulante. */
export async function ajouterALEquipeAction(evenement: string, _: EtatFormulaire, form: FormData): Promise<EtatFormulaire> {
  const membre = id.safeParse(form.get('membre'));
  if (!id.safeParse(evenement).success || !membre.success) return { erreur: 'Choisis qui ajouter.' };
  const supabase = await supabaseServeur();
  const { error } = await supabase.rpc('composer_equipe', { p_evenement: evenement, p_membre: membre.data, p_responsable: form.get('responsable') === 'on' });
  if (error) return { erreur: messageErreur(error.code) };
  pousserApres();
  refresh();
  return { ok: true };
}

export async function retirerDeLEquipeAction(evenement: string, membre: string): Promise<void> {
  if (!id.safeParse(evenement).success || !id.safeParse(membre).success) return;
  const supabase = await supabaseServeur();
  const { error } = await supabase.rpc('retirer_de_l_equipe', { p_evenement: evenement, p_membre: membre });
  if (error) console.error('Retrait de l’équipe', error);
  else pousserApres();
  refresh();
}

const schema = z.object({
  stagiaires: z.string().trim().refine((t) => t === '' || (/^\d{1,3}$/.test(t) && Number(t) >= 1 && Number(t) <= 500), 'Le nombre de stagiaires va de 1 à 500.'),
  consignes: z.string().trim().max(2000, 'Les consignes font 2 000 caractères au plus.'),
});

/** Les stagiaires et les consignes, que l'équipe lit sur sa fiche de session. */
export async function reglerSessionAction(evenement: string, _: EtatFormulaire, form: FormData): Promise<EtatFormulaire> {
  if (!id.safeParse(evenement).success) return { erreur: messageErreur() };
  const v = schema.safeParse({ stagiaires: String(form.get('stagiaires') ?? ''), consignes: String(form.get('consignes') ?? '') });
  if (!v.success) return { erreur: v.error.issues[0]?.message ?? messageErreur() };
  const supabase = await supabaseServeur();
  const { error } = await supabase.rpc('regler_session', {
    p_evenement: evenement, p_stagiaires: v.data.stagiaires === '' ? null : Number(v.data.stagiaires), p_consignes: v.data.consignes,
  });
  if (error) return { erreur: messageErreur(error.code) };
  refresh();
  return { ok: true };
}
