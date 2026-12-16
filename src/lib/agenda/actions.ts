'use server';

import { refresh } from 'next/cache';
import { redirect } from 'next/navigation';
import { z } from 'zod';
import { majTrajet } from '@/lib/deplacement/trajet';
import { membreCourant } from '@/lib/membres/courant';
import { pousserApres } from '@/lib/notifications/pousser';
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
    p_dossier: id.safeParse(texte('dossier')).success ? texte('dossier') : null,
  });
  if (error) {
    console.error('Enregistrement d’un événement', error);
    return { erreur: messageErreur(error.code) };
  }
  pousserApres();
  if (v.sorte === 'formation') {
    // Le point de la proposition choisie, s'il correspond encore au lieu tapé.
    const lon = Number(form.get('lieu_lon'));
    const lat = Number(form.get('lieu_lat'));
    const choisi = texte('lieu_choisi') === v.lieu && Number.isFinite(lon) && Number.isFinite(lat) && texte('lieu_lon') !== '';
    await majTrajet(data as string, v.lieu || null, choisi ? { lon, lat } : null);
  }
  redirect(`/agenda/${data as string}`);
}

export async function annulerEvenementAction(evenement: string, annule: boolean): Promise<void> {
  if (!id.safeParse(evenement).success) return;
  const supabase = await supabaseServeur();
  const { error } = await supabase.rpc('annuler_evenement', { p_id: evenement, p_annule: annule });
  if (error) console.error('Annulation d’un événement', error);
  else pousserApres();
  refresh();
}

export async function repondrePresenceAction(evenement: string, vient: boolean): Promise<{ erreur?: string }> {
  if (!id.safeParse(evenement).success) return { erreur: 'Cet événement n’existe plus.' };
  const supabase = await supabaseServeur();
  const { error } = await supabase.rpc('repondre_presence', { p_id: evenement, p_vient: vient });
  refresh();
  if (error) {
    console.error('Réponse de présence', error);
    return { erreur: 'Ta réponse n’est pas passée. Réessaie dans un instant.' };
  }
  return {};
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

/** « Calculer l'itinéraire » : quand l'IGN n'avait pas répondu, ou après un changement du départ. */
export async function recalculerTrajetAction(evenement: string, lieu: string): Promise<void> {
  if (!id.safeParse(evenement).success) return;
  await majTrajet(evenement, lieu, null);
  refresh();
}

const montant = z.string().trim().transform((t) => t.replace(',', '.').replace(/\s|€/g, '')).refine((t) => t === '' || (/^\d+(\.\d{1,2})?$/.test(t) && Number(t) <= 99999), 'Ce montant ne semble pas valide.');

export async function enregistrerFraisReelsAction(_: EtatFormulaire, form: FormData): Promise<EtatFormulaire> {
  const evenement = id.safeParse(form.get('id'));
  const peages = montant.safeParse(String(form.get('peages') ?? ''));
  const voitures = z.coerce.number().int().min(1).max(10).safeParse(form.get('voitures') ?? 1);
  const nuitees = z.coerce.number().int().min(0).max(60).safeParse(form.get('nuitees') ?? 0);
  if (!evenement.success) return { erreur: messageErreur('P0002') };
  if (!peages.success) return { erreur: 'Les péages : un montant en euros, par exemple 42 ou 42,50.' };
  if (!voitures.success || !nuitees.success) return { erreur: 'Vérifie le nombre de voitures (1 à 10) et de nuitées (0 à 60).' };
  const supabase = await supabaseServeur();
  const { error } = await supabase.rpc('enregistrer_frais_reels', {
    p_id: evenement.data, p_peages: peages.data === '' ? null : Number(peages.data), p_voitures: voitures.data, p_nuitees: nuitees.data,
  });
  if (error) {
    console.error('Frais réels', error);
    return { erreur: messageErreur(error.code) };
  }
  refresh();
  return {};
}

/** Le taux au km, une fois voté en bureau. Vide = pas encore voté. Réservé aux administrateurs (la base revérifie). */
export async function reglerTauxKmAction(_: EtatFormulaire, form: FormData): Promise<EtatFormulaire> {
  const taux = montant.safeParse(String(form.get('taux_km') ?? ''));
  if (!taux.success || (taux.data !== '' && (Number(taux.data) <= 0 || Number(taux.data) > 5))) {
    return { erreur: 'Le taux au km : un montant en euros entre 0,01 et 5, par exemple 0,45. Laisse vide s’il n’est pas encore voté.' };
  }
  const supabase = await supabaseServeur();
  const { error } = await supabase.rpc('regler_taux_km', { p_taux: taux.data === '' ? null : Number(taux.data) });
  if (error) {
    console.error('Taux au km', error);
    return { erreur: error.code === '42501' ? 'Réservé aux administrateurs.' : messageErreur(error.code) };
  }
  refresh();
  return {};
}
