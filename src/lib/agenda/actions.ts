'use server';

import { refresh } from 'next/cache';
import { redirect } from 'next/navigation';
import { z } from 'zod';
import { membreCourant } from '@/lib/membres/courant';
import { supabaseServeur } from '@/lib/supabase/serveur';
import { estDateIso } from '@/lib/taches/dates';
import { SORTES } from './types';

export interface EtatFormulaire { erreur?: string }

const MESSAGES: Record<string, string> = {
  '42501': 'Réservé au bureau.',
  P0002: 'Cet événement n’existe plus.',
  '22023': 'Ce membre n’a plus accès au Bureau.',
  '23514': 'Vérifie les dates et les heures : la fin doit venir après le début.',
};
const messageErreur = (code?: string) => (code && MESSAGES[code]) || 'Ça n’a pas marché. Réessaie dans un instant.';

const id = z.uuid();
const HEURE = /^([01]\d|2[0-3]):[0-5]\d$/;
const date = (message: string) => z.string().refine(estDateIso, message);
const heureFacultative = z.string().refine((h) => h === '' || HEURE.test(h), 'Cette heure ne semble pas valide.');

const schema = z.object({
  sorte: z.enum(SORTES),
  titre: z.string().trim().max(160, 'Le titre fait 160 caractères au plus.'),
  jour: date('Choisis le jour.'),
  jourFin: z.string().refine((j) => j === '' || estDateIso(j), 'Cette date de fin ne semble pas valide.'),
  journee: z.boolean(),
  heureDebut: heureFacultative,
  heureFin: heureFacultative,
  lieu: z.string().trim().max(300, 'Le lieu fait 300 caractères au plus.'),
  note: z.string().trim().max(2000, 'La note fait 2 000 caractères au plus.'),
  aConfirmer: z.boolean(),
  membre: z.string(),
}).superRefine((v, ctx) => {
  if (v.sorte !== 'absence' && !v.titre) ctx.addIssue({ code: 'custom', message: 'Donne un titre.' });
  if (v.jourFin && v.jourFin < v.jour) ctx.addIssue({ code: 'custom', message: 'La fin doit venir après le début.' });
  if (v.sorte !== 'absence' && !v.journee && !v.heureDebut) ctx.addIssue({ code: 'custom', message: 'Donne l’heure de début, ou coche « Toute la journée ».' });
  if (!v.journee && v.heureFin && v.heureDebut && !v.jourFin && v.heureFin <= v.heureDebut) {
    ctx.addIssue({ code: 'custom', message: 'L’heure de fin doit venir après l’heure de début.' });
  }
});

/** Crée ou modifie un événement. La base revérifie que l'auteur est du bureau et journalise. */
export async function enregistrerEvenementAction(_: EtatFormulaire, form: FormData): Promise<EtatFormulaire> {
  const moi = await membreCourant();
  if (!moi) return { erreur: 'Ta session a expiré. Reconnecte-toi.' };
  const existant = form.get('id') ? id.safeParse(form.get('id')) : null;
  if (existant && !existant.success) return { erreur: messageErreur('P0002') };
  const texte = (nom: string) => String(form.get(nom) ?? '');
  const lu = schema.safeParse({
    sorte: texte('sorte'), titre: texte('titre'), jour: texte('jour'), jourFin: texte('jour_fin'),
    journee: form.get('journee') === 'on' || texte('sorte') === 'absence', heureDebut: texte('heure_debut'), heureFin: texte('heure_fin'),
    lieu: texte('lieu'), note: texte('note'), aConfirmer: form.get('a_confirmer') === 'on', membre: texte('membre'),
  });
  if (!lu.success) return { erreur: lu.error.issues[0]?.message ?? 'Vérifie le formulaire.' };
  const v = lu.data;
  const membre = v.sorte === 'absence' ? (id.safeParse(v.membre).success ? v.membre : moi.id) : null;

  const supabase = await supabaseServeur();
  const { data, error } = await supabase.rpc('enregistrer_evenement', {
    p_id: existant?.data ?? null, p_sorte: v.sorte, p_titre: v.sorte === 'absence' ? '' : v.titre,
    p_jour: v.jour, p_jour_fin: v.jourFin || null,
    p_heure_debut: v.journee ? null : v.heureDebut || null, p_heure_fin: v.journee ? null : v.heureFin || null,
    p_lieu: v.lieu, p_note: v.note, p_a_confirmer: v.aConfirmer, p_membre: membre,
  });
  if (error) {
    console.error('Enregistrement d’un événement', error);
    return { erreur: messageErreur(error.code) };
  }
  redirect(`/agenda/${data as string}`);
}

export async function annulerEvenementAction(evenement: string, annule: boolean): Promise<void> {
  if (!id.safeParse(evenement).success) return;
  const supabase = await supabaseServeur();
  const { error } = await supabase.rpc('annuler_evenement', { p_id: evenement, p_annule: annule });
  if (error) console.error('Annulation d’un événement', error);
  refresh();
}

export async function repondrePresenceAction(evenement: string, vient: boolean): Promise<void> {
  if (!id.safeParse(evenement).success) return;
  const supabase = await supabaseServeur();
  const { error } = await supabase.rpc('repondre_presence', { p_id: evenement, p_vient: vient });
  if (error) console.error('Réponse de présence', error);
  refresh();
}

export async function creerLienCalendrierAction(): Promise<void> {
  const supabase = await supabaseServeur();
  const { error } = await supabase.rpc('creer_lien_calendrier');
  if (error) console.error('Lien de calendrier', error);
  refresh();
}

export async function couperLienCalendrierAction(): Promise<void> {
  const supabase = await supabaseServeur();
  const { error } = await supabase.rpc('couper_lien_calendrier');
  if (error) console.error('Coupure du lien de calendrier', error);
  refresh();
}
