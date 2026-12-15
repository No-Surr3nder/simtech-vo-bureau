'use server';

import { refresh } from 'next/cache';
import { z } from 'zod';
import { pousserApres } from '@/lib/notifications/pousser';
import { supabaseServeur } from '@/lib/supabase/serveur';

export interface Resultat { erreur?: string }

const MESSAGES: Record<string, string> = {
  '42501': 'Réservé au bureau.',
  P0002: 'Le fichier n’est pas arrivé. Réessaie.',
  '22023': 'Ce fichier ne peut pas être enregistré. Réessaie.',
  '23505': 'Ce fichier est déjà dans la bibliothèque.',
  '23514': 'Le titre fait 160 caractères au plus.',
};
const messageErreur = (code?: string) => (code && MESSAGES[code]) || 'Ça n’a pas marché. Réessaie dans un instant.';
const id = z.uuid();
const chemin = z.string().regex(/^[0-9a-f-]{36}\/[^/]{1,200}$/);
const titre = z.string().trim().min(1, 'Donne un titre.').max(160, 'Le titre fait 160 caractères au plus.');

/** Le fichier est dans le tiroir : l'inscrire dans la bibliothèque, et dans la formation s'il le faut. */
export async function enregistrerSupportAction(support: string, cheminFichier: string, titreSupport: string, evenement: string | null): Promise<Resultat> {
  const t = titre.safeParse(titreSupport);
  if (!t.success) return { erreur: t.error.issues[0]?.message };
  if (!id.safeParse(support).success || !chemin.safeParse(cheminFichier).success || (evenement && !id.safeParse(evenement).success)) return { erreur: messageErreur('22023') };
  const supabase = await supabaseServeur();
  const { error } = await supabase.rpc('ajouter_support', { p_id: support, p_chemin: cheminFichier, p_titre: t.data, p_evenement: evenement });
  if (error) {
    // Le fichier déposé ne sert à rien sans sa fiche : on le retire du tiroir.
    await supabase.storage.from('supports').remove([cheminFichier]);
    return { erreur: messageErreur(error.code) };
  }
  if (evenement) pousserApres();
  refresh();
  return {};
}

/** Une nouvelle version du fichier : la fiche garde son titre et ses formations ; l'ancien fichier s'efface. */
export async function remplacerFichierAction(support: string, cheminFichier: string): Promise<Resultat> {
  if (!id.safeParse(support).success || !chemin.safeParse(cheminFichier).success) return { erreur: messageErreur('22023') };
  const supabase = await supabaseServeur();
  const { data: ancien, error } = await supabase.rpc('remplacer_fichier_support', { p_id: support, p_chemin: cheminFichier });
  if (error) {
    await supabase.storage.from('supports').remove([cheminFichier]);
    return { erreur: messageErreur(error.code) };
  }
  const retrait = await supabase.storage.from('supports').remove([ancien as string]);
  if (retrait.error) console.error('Effacement de l’ancienne version d’un support', retrait.error);
  refresh();
  return {};
}

export async function renommerSupportAction(support: string, _: Resultat, form: FormData): Promise<Resultat> {
  const t = titre.safeParse(String(form.get('titre') ?? ''));
  if (!t.success) return { erreur: t.error.issues[0]?.message };
  if (!id.safeParse(support).success) return { erreur: messageErreur() };
  const supabase = await supabaseServeur();
  const { error } = await supabase.rpc('renommer_support', { p_id: support, p_titre: t.data });
  if (error) return { erreur: messageErreur(error.code) };
  refresh();
  return {};
}

/** Retirer de la bibliothèque (et de toutes les formations), puis effacer le fichier du tiroir. */
export async function retirerSupportAction(support: string): Promise<void> {
  if (!id.safeParse(support).success) return;
  const supabase = await supabaseServeur();
  const { data: cheminFichier, error } = await supabase.rpc('retirer_support', { p_id: support });
  if (error) {
    console.error('Retrait d’un support', error);
  } else {
    const retrait = await supabase.storage.from('supports').remove([cheminFichier as string]);
    if (retrait.error) console.error('Effacement d’un support retiré', retrait.error);
  }
  refresh();
}

export async function lierSupportAction(evenement: string, _: Resultat, form: FormData): Promise<Resultat> {
  const support = id.safeParse(form.get('support'));
  if (!id.safeParse(evenement).success || !support.success) return { erreur: 'Choisis un support.' };
  const supabase = await supabaseServeur();
  const { error } = await supabase.rpc('lier_support', { p_evenement: evenement, p_support: support.data });
  if (error) return { erreur: messageErreur(error.code) };
  pousserApres();
  refresh();
  return {};
}

export async function delierSupportAction(evenement: string, support: string): Promise<void> {
  if (!id.safeParse(evenement).success || !id.safeParse(support).success) return;
  const supabase = await supabaseServeur();
  const { error } = await supabase.rpc('delier_support', { p_evenement: evenement, p_support: support });
  if (error) console.error('Retrait d’un support d’une formation', error);
  refresh();
}
