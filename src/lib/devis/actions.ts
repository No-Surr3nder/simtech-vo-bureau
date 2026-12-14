'use server';

import { refresh } from 'next/cache';
import { redirect } from 'next/navigation';
import { z } from 'zod';
import { supabaseServeur } from '@/lib/supabase/serveur';
import { UNITES } from './types';

export interface Resultat { erreur?: string; total?: number | null }

const MESSAGES: Record<string, string> = {
  '42501': 'Seul le responsable du dossier (ou un administrateur) prépare le devis.',
  BT002: 'Ce devis est validé : il ne se modifie plus.',
  P0002: 'Ce devis n’existe plus.',
  '22023': 'Un devis se fait sur une affaire ouverte, avec trente lignes au plus.',
  '23514': 'Une valeur ne passe pas : 1 à 99 stagiaires, 1 à 30 jours, une validité de 15 à 365 jours.',
};
const messageErreur = (code?: string) => (code && MESSAGES[code]) || 'Ça n’a pas marché. Réessaie dans un instant.';
const id = z.uuid();

const schemaLigne = z.object({
  code: z.string().regex(/^[A-Z0-9-]{2,30}$/).nullable(),
  libelle: z.string().trim().max(200, 'Un intitulé fait 200 caractères au plus.'),
  detail: z.string().trim().max(300, 'Une précision fait 300 caractères au plus.'),
  unite: z.enum(UNITES),
  stagiaires: z.number().int().min(1, 'Au moins 1 stagiaire.').max(99, '99 stagiaires au plus.').nullable(),
  jours: z.number().int().min(1, 'Au moins 1 jour.').max(30, '30 jours au plus.').nullable(),
  quantite: z.number().positive('Une quantité est positive.').max(9999),
  prixSaisi: z.boolean(),
  prix: z.number().min(0).max(999_999).nullable(),
}).refine((l) => l.code !== null || l.libelle.length > 0, 'Donne un intitulé à chaque ligne libre.');

const schemaDevis = z.object({
  objet: z.string().trim().min(1, 'Dis en quelques mots l’objet du devis.').max(300, 'L’objet fait 300 caractères au plus.'),
  validiteJours: z.number().int().min(15, 'Un devis vaut au moins 15 jours.').max(365, 'Un devis vaut un an au plus.'),
  annexeDecharge: z.boolean(),
  mentions: z.string().trim().max(1000, 'Les précisions font 1 000 caractères au plus.'),
  lignes: z.array(schemaLigne).max(30, 'Trente lignes au plus.'),
});
export type DonneesDevis = z.input<typeof schemaDevis>;

/** « Préparer le devis » : un brouillon neuf, puis on l'ouvre. Le dossier passe à l'étape Devis. */
export async function creerDevisAction(dossier: string): Promise<Resultat> {
  if (!id.safeParse(dossier).success) return { erreur: 'Ce dossier n’existe plus.' };
  const supabase = await supabaseServeur();
  const { data, error } = await supabase.rpc('creer_devis', { p_dossier: dossier });
  if (error) {
    console.error('Nouveau devis', error);
    return { erreur: error.code === '42501' ? MESSAGES['42501'] : error.code === '22023' ? 'Un devis se fait sur une affaire ouverte.' : messageErreur() };
  }
  redirect(`/devis/${data as string}`);
}

/** Enregistre le brouillon en entier. La base recalcule les prix et le total : c'est elle qui fait foi. */
export async function enregistrerDevisAction(devis: string, donnees: DonneesDevis): Promise<Resultat> {
  if (!id.safeParse(devis).success) return { erreur: messageErreur('P0002') };
  const lu = schemaDevis.safeParse(donnees);
  if (!lu.success) return { erreur: lu.error.issues[0]?.message ?? 'Vérifie les champs.' };
  const supabase = await supabaseServeur();
  const { data, error } = await supabase.rpc('enregistrer_devis', {
    p_id: devis, p_objet: lu.data.objet, p_validite_jours: lu.data.validiteJours, p_annexe_decharge: lu.data.annexeDecharge,
    p_mentions: lu.data.mentions,
    p_lignes: lu.data.lignes.map((l) => ({
      code: l.code, libelle: l.libelle, detail: l.detail, unite: l.unite, stagiaires: l.stagiaires, jours: l.jours,
      quantite: l.quantite, prix_saisi: l.prixSaisi, prix: l.prix,
    })),
  });
  if (error) {
    console.error('Enregistrement d’un devis', error);
    return { erreur: messageErreur(error.code) };
  }
  refresh();
  return { total: data === null ? null : Number(data) };
}
