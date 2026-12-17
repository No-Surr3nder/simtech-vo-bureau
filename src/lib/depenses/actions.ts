'use server';

import { refresh } from 'next/cache';
import { redirect } from 'next/navigation';
import { z } from 'zod';
import { lireMontantSigne } from '@/lib/compta/format';
import { pousserApres } from '@/lib/notifications/pousser';
import { supabaseServeur } from '@/lib/supabase/serveur';
import { estDateIso } from '@/lib/taches/dates';
import { CATEGORIES_DEPENSE, MOYENS_PAIEMENT } from './types';

export interface Resultat { erreur?: string }

const MESSAGES: Record<string, string> = {
  '42501': 'Réservé à son auteur, au trésorier et aux administrateurs.',
  P0002: 'Cette dépense, ou sa facture, n’existe plus.',
  '22023': 'Vérifie les dates (pas à venir) et le paiement.',
  BT020: 'Dis pourquoi il n’y a pas de facture.',
  '23514': 'Vérifie le montant (100 000 € au plus) et les textes.',
};
const messageErreur = (code?: string) => (code && MESSAGES[code]) || 'Ça n’a pas marché. Réessaie dans un instant.';
const id = z.uuid();
const chemin = z.string().regex(/^[0-9a-f-]{36}\/[^/]{1,200}$/);

const schema = z.object({
  fournisseur: z.string().trim().min(1, 'Donne le fournisseur.').max(160),
  objet: z.string().trim().min(1, 'Dis ce que c’est.').max(200),
  montant: z.string().transform((t, ctx) => {
    const n = lireMontantSigne(t);
    if (n === null || n <= 0) ctx.addIssue({ code: 'custom', message: 'Donne le montant, par exemple 89,90.' });
    return n ?? 0;
  }),
  categorie: z.enum(CATEGORIES_DEPENSE, { message: 'Choisis la catégorie.' }),
  le: z.string().refine(estDateIso, 'Choisis la date de la facture.'),
  reference: z.string().trim().max(60),
  payee: z.boolean(),
  payeeLe: z.string(),
  moyen: z.string(),
  note: z.string().trim().max(500, 'La note fait 500 caractères au plus.'),
});

/**
 * Enregistrer une dépense (id nul) ou la corriger. La facture, s'il y en a une, est déjà dans le tiroir ;
 * sinon la raison de son absence est obligatoire.
 */
export async function enregistrerDepenseAction(depense: string | null, facture: string | null, form: FormData): Promise<Resultat> {
  if ((depense && !id.safeParse(depense).success) || (facture && !chemin.safeParse(facture).success)) return { erreur: messageErreur() };
  const sans = String(form.get('sans_justificatif') ?? '').trim().slice(0, 300);
  const v = schema.safeParse({
    fournisseur: String(form.get('fournisseur') ?? ''), objet: String(form.get('objet') ?? ''), montant: String(form.get('montant') ?? ''),
    categorie: form.get('categorie'), le: String(form.get('le') ?? ''), reference: String(form.get('reference') ?? ''),
    payee: form.get('payee') === 'on', payeeLe: String(form.get('payee_le') ?? ''), moyen: String(form.get('moyen') ?? ''),
    note: String(form.get('note') ?? ''),
  });
  const supabase = await supabaseServeur();
  const effacer = async () => { if (facture && !depense) await supabase.storage.from('depenses').remove([facture]); };
  if (!v.success) {
    await effacer();
    return { erreur: v.error.issues[0]?.message ?? messageErreur() };
  }
  const paiement = v.data.payee
    ? { le: estDateIso(v.data.payeeLe) ? v.data.payeeLe : v.data.le, moyen: (MOYENS_PAIEMENT as readonly string[]).includes(v.data.moyen) ? v.data.moyen : 'carte' }
    : { le: null, moyen: null };
  const { data, error } = await supabase.rpc('enregistrer_depense', {
    p_id: depense, p_fournisseur: v.data.fournisseur, p_objet: v.data.objet, p_categorie: v.data.categorie, p_montant: v.data.montant,
    p_le: v.data.le, p_reference: v.data.reference || null, p_justificatif: facture, p_sans_justificatif: facture ? null : sans,
    p_payee_le: paiement.le, p_moyen: paiement.moyen, p_note: v.data.note || null,
  });
  if (error) {
    await effacer();
    return { erreur: messageErreur(error.code) };
  }
  if (!depense) pousserApres();
  redirect(`/depenses/${data as string}${depense ? '' : '?nouvelle=1'}`);
}

/** Noter le règlement d'une dépense (aujourd'hui, par le moyen choisi), ou l'annuler. */
export async function reglerDepenseAction(depense: string, moyen: string | null): Promise<Resultat> {
  if (!id.safeParse(depense).success || (moyen !== null && !(MOYENS_PAIEMENT as readonly string[]).includes(moyen))) return { erreur: messageErreur() };
  const supabase = await supabaseServeur();
  const aujourdhui = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris' }).format(new Date());
  const { error } = await supabase.rpc('regler_depense', { p_id: depense, p_le: moyen ? aujourdhui : null, p_moyen: moyen });
  if (error) return { erreur: messageErreur(error.code) };
  refresh();
  return {};
}

/** Retirer une dépense (une erreur, un doublon) et sa facture ; la compta est contre-passée. */
export async function retirerDepenseAction(depense: string): Promise<void> {
  if (!id.safeParse(depense).success) return;
  const supabase = await supabaseServeur();
  const { data, error } = await supabase.rpc('retirer_depense', { p_id: depense });
  if (error) {
    console.error('Retrait d’une dépense', error);
    refresh();
    return;
  }
  if (typeof data === 'string') {
    const retrait = await supabase.storage.from('depenses').remove([data]);
    if (retrait.error) console.error('Effacement d’une facture de dépense', retrait.error);
  }
  redirect('/depenses');
}
