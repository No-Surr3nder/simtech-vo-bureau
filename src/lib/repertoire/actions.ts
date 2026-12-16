'use server';

import { refresh } from 'next/cache';
import { redirect } from 'next/navigation';
import { z } from 'zod';
import { supabaseServeur } from '@/lib/supabase/serveur';
import { CATEGORIES, LONGUEURS } from './types';

export interface EtatPersonne { erreur?: string }

const MESSAGES: Record<string, string> = {
  '42501': 'Le répertoire est réservé au bureau.',
  P0002: 'Cette personne n’est plus dans le répertoire.',
  '22023': 'Choisis le client de cette personne, ou une autre catégorie.',
  '23514': 'Vérifie les champs : un nom manque, ou un champ est trop long.',
};
const messageErreur = (code?: string) => (code && MESSAGES[code]) || 'Ça n’a pas marché. Réessaie dans un instant.';

const texte = (max: number) => z.string().trim().max(max, `${max} caractères au plus.`);
const schema = z.object({
  id: z.uuid().nullable(),
  categorie: z.enum(CATEGORIES, 'Choisis une catégorie.'),
  client: z.uuid().nullable(),
  organisme: texte(LONGUEURS.organisme),
  prenom: texte(LONGUEURS.prenom),
  nom: z.string().trim().min(1, 'Donne au moins le nom.').max(LONGUEURS.nom),
  grade: texte(LONGUEURS.grade),
  fonction: texte(LONGUEURS.fonction),
  email: z.string().trim().toLowerCase().max(LONGUEURS.email)
    .refine((e) => e === '' || z.email().safeParse(e).success, 'Cette adresse ne semble pas valide.'),
  telephone: z.string().trim().refine((t) => t === '' || /^[0-9 +().-]{6,30}$/.test(t), 'Ce numéro ne semble pas valide.'),
  note: texte(LONGUEURS.note),
}).refine((d) => d.categorie !== 'client' || d.client, { message: 'Choisis le client de cette personne.' });

const lu = (form: FormData, nom: string) => String(form.get(nom) ?? '');
const uuidOuNull = (v: string) => (z.uuid().safeParse(v).success ? v : null);

/** Ajouter ou corriger une personne, puis ouvrir sa fiche. */
export async function enregistrerPersonneAction(_: EtatPersonne, form: FormData): Promise<EtatPersonne> {
  const d = schema.safeParse({
    id: uuidOuNull(lu(form, 'id')), categorie: lu(form, 'categorie'), client: uuidOuNull(lu(form, 'client')),
    organisme: lu(form, 'organisme'), prenom: lu(form, 'prenom'), nom: lu(form, 'nom'), grade: lu(form, 'grade'),
    fonction: lu(form, 'fonction'), email: lu(form, 'email'), telephone: lu(form, 'telephone'), note: lu(form, 'note'),
  });
  if (!d.success) return { erreur: d.error.issues[0]?.message };
  const v = d.data;
  const supabase = await supabaseServeur();
  // Chaînes vides passées exprès : la base efface ce champ (null voudrait dire « garde-le »).
  const { data, error } = await supabase.rpc('enregistrer_contact', {
    p_id: v.id, p_client: v.categorie === 'client' ? v.client : null, p_prenom: v.prenom, p_nom: v.nom, p_fonction: v.fonction,
    p_email: v.email, p_telephone: v.telephone, p_grade: v.grade, p_categorie: v.categorie, p_organisme: v.organisme, p_note: v.note,
  });
  if (error) {
    console.error('Enregistrement d’une personne du répertoire', error);
    return { erreur: messageErreur(error.code) };
  }
  redirect(`/repertoire/${data as string}`);
}

/** Une fiche retirée, telle que la base l'a rendue : de quoi la remettre si on annule. */
export type FicheRetiree = Record<string, unknown>;

/** Retirer une personne du répertoire (le journal en garde la trace) : « Annuler » la remet. */
export async function retirerPersonneAction(id: string): Promise<EtatPersonne & { fiche?: FicheRetiree }> {
  if (!z.uuid().safeParse(id).success) return { erreur: messageErreur('P0002') };
  const supabase = await supabaseServeur();
  const { data, error } = await supabase.rpc('retirer_contact', { p_id: id });
  if (error) {
    console.error('Retrait d’une personne du répertoire', error);
    return { erreur: messageErreur(error.code) };
  }
  refresh();
  return { fiche: data as FicheRetiree };
}

/** « Annuler » après un retrait : la fiche revient telle quelle (même identifiant, même note). */
export async function restaurerFicheAction(fiche: FicheRetiree): Promise<EtatPersonne> {
  const supabase = await supabaseServeur();
  const { error } = await supabase.rpc('restaurer_contact', { p_fiche: fiche });
  if (error) {
    console.error('Remise d’une fiche', error);
    return { erreur: messageErreur(error.code) };
  }
  refresh();
  return {};
}
