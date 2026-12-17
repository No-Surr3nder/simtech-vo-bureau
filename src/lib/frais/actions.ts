'use server';

import { refresh } from 'next/cache';
import { redirect } from 'next/navigation';
import { z } from 'zod';
import { pousserApres } from '@/lib/notifications/pousser';
import { supabaseServeur } from '@/lib/supabase/serveur';
import { estDateIso } from '@/lib/taches/dates';
import { lireMontant } from './format';
import { CATEGORIES_FRAIS } from './types';

export interface Resultat { erreur?: string }

const MESSAGES: Record<string, string> = {
  '42501': 'Ce geste est réservé au trésorier et aux administrateurs, et jamais pour ses propres frais.',
  P0002: 'Ce frais n’existe plus, ou il est déjà traité.',
  '22023': 'Vérifie la date : elle ne peut pas être à venir.',
  '23505': 'Ce justificatif est déjà envoyé.',
  BT020: 'Dis pourquoi il n’y a pas de justificatif.',
  '23514': 'Vérifie le montant (5 000 € au plus) et la note (500 caractères au plus).',
};
const messageErreur = (code?: string) => (code && MESSAGES[code]) || 'Ça n’a pas marché. Réessaie dans un instant.';
const id = z.uuid();
const justificatif = z.string().regex(/^[0-9a-f-]{36}\/[0-9a-f-]{36}\/[^/]{1,120}$/);

const schema = z.object({
  montant: z.string().transform((t, ctx) => {
    const n = lireMontant(t);
    if (n === null) ctx.addIssue({ code: 'custom', message: 'Donne le montant, par exemple 42,50.' });
    return n ?? 0;
  }),
  categorie: z.enum(CATEGORIES_FRAIS, { message: 'Choisis ce que c’est : carburant, péage, repas…' }),
  le: z.string().refine(estDateIso, 'Choisis la date du ticket.'),
  session: z.string().refine((s) => s === '' || id.safeParse(s).success),
  note: z.string().trim().max(500, 'La note fait 500 caractères au plus.'),
});

/**
 * Envoyer le frais pour remboursement (trésorier et administrateurs prévenus) : avec son justificatif (déjà dans le tiroir), ou sans, avec la raison
 * (ticket perdu, péage sans ticket…).
 */
export async function declarerFraisAction(chemin: string | null, form: FormData): Promise<Resultat> {
  const sans = String(form.get('sans_justificatif') ?? '').trim().slice(0, 300);
  if (chemin === null ? sans.length < 3 : !justificatif.safeParse(chemin).success) {
    return { erreur: chemin === null ? 'Dis pourquoi il n’y a pas de justificatif.' : 'Ajoute la photo du ticket.' };
  }
  const supabase = await supabaseServeur();
  const effacer = async () => { if (chemin) await supabase.storage.from('justificatifs').remove([chemin]); };
  const v = schema.safeParse({
    montant: String(form.get('montant') ?? ''), categorie: form.get('categorie'), le: String(form.get('le') ?? ''),
    session: String(form.get('session') ?? ''), note: String(form.get('note') ?? ''),
  });
  if (!v.success) {
    await effacer();
    return { erreur: v.error.issues[0]?.message ?? messageErreur() };
  }
  const { data, error } = await supabase.rpc('declarer_frais', {
    p_justificatif: chemin, p_montant: v.data.montant, p_categorie: v.data.categorie, p_le: v.data.le,
    p_evenement: v.data.session || null, p_note: v.data.note, p_sans_justificatif: chemin === null ? sans : null,
    p_don: form.get('don') === 'on',
  });
  if (error) {
    await effacer();
    return { erreur: messageErreur(error.code) };
  }
  pousserApres();
  redirect(`/frais/${data as string}?envoye=1`);
}

/** Laisser à l'asso un de ses frais en attente : un don, sans remboursement (le bureau est prévenu). */
export async function donnerFraisAction(frais: string): Promise<void> {
  if (!id.safeParse(frais).success) return;
  const supabase = await supabaseServeur();
  const { error } = await supabase.rpc('donner_frais', { p_id: frais });
  if (error) console.error('Don d’un frais', error);
  else pousserApres();
  refresh();
}

/** Retirer un frais pas encore traité, et son justificatif. */
export async function annulerFraisAction(frais: string): Promise<void> {
  if (!id.safeParse(frais).success) return;
  const supabase = await supabaseServeur();
  const { data, error } = await supabase.rpc('annuler_frais', { p_id: frais });
  if (error) {
    console.error('Retrait d’un frais', error);
    refresh();
    return;
  }
  if (typeof data === 'string') {
    const retrait = await supabase.storage.from('justificatifs').remove([data]);
    if (retrait.error) console.error('Effacement d’un justificatif', retrait.error);
  }
  redirect('/frais');
}

export async function rembourserFraisAction(frais: string): Promise<Resultat> {
  if (!id.safeParse(frais).success) return { erreur: messageErreur() };
  const supabase = await supabaseServeur();
  const { error } = await supabase.rpc('rembourser_frais', { p_id: frais, p_le: null });
  if (error) return { erreur: messageErreur(error.code) };
  pousserApres();
  refresh();
  return {};
}

export async function refuserFraisAction(frais: string, _: Resultat, form: FormData): Promise<Resultat> {
  const motif = String(form.get('motif') ?? '').trim();
  if (!motif) return { erreur: 'Dis pourquoi, en une phrase : il le lira.' };
  if (motif.length > 300) return { erreur: 'Le motif fait 300 caractères au plus.' };
  if (!id.safeParse(frais).success) return { erreur: messageErreur() };
  const supabase = await supabaseServeur();
  const { error } = await supabase.rpc('refuser_frais', { p_id: frais, p_motif: motif });
  if (error) return { erreur: messageErreur(error.code) };
  pousserApres();
  refresh();
  return {};
}

/** « Annuler » : le frais redevient à traiter. */
export async function rouvrirFraisAction(frais: string): Promise<void> {
  if (!id.safeParse(frais).success) return;
  const supabase = await supabaseServeur();
  const { error } = await supabase.rpc('rouvrir_frais', { p_id: frais });
  if (error) console.error('Réouverture d’un frais', error);
  refresh();
}
