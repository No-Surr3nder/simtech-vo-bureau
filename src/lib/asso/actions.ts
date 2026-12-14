'use server';

import { refresh } from 'next/cache';
import { redirect } from 'next/navigation';
import { z } from 'zod';
import { lirePrix } from '@/lib/devis/calcul';
import { supabaseServeur } from '@/lib/supabase/serveur';

export interface EtatFormulaire { erreur?: string; ok?: string }

const MESSAGES: Record<string, string> = {
  '42501': 'Réservé aux administrateurs.',
  '22023': 'Une valeur est mal formée : vérifie le SIRET (14 chiffres) et l’IBAN.',
  P0002: 'Cette prestation n’existe plus.',
};
const messageErreur = (code?: string) => (code && MESSAGES[code]) || 'Ça n’a pas marché. Réessaie dans un instant.';
const champ = (form: FormData, nom: string) => String(form.get(nom) ?? '').trim();

/** L'identité de l'asso, telle qu'elle sort sur les devis et les factures. Tout le formulaire est renvoyé. */
export async function reglerIdentiteAction(_: EtatFormulaire, form: FormData): Promise<EtatFormulaire> {
  const siret = champ(form, 'siret').replace(/\s/g, '');
  if (siret && !/^\d{14}$/.test(siret)) return { erreur: 'Un SIRET a 14 chiffres.' };
  const iban = champ(form, 'iban').replace(/\s/g, '').toUpperCase();
  if (iban && !/^[A-Z]{2}\d{2}[A-Z0-9]{10,30}$/.test(iban)) return { erreur: 'Cet IBAN ne semble pas valide.' };
  const delai = Number(champ(form, 'delai_jours') || '30');
  if (!Number.isInteger(delai) || delai < 0 || delai > 60) return { erreur: 'Le délai de paiement va de 0 à 60 jours.' };
  const valeur = {
    nom: champ(form, 'nom'), nom_legal: champ(form, 'nom_legal'), forme: champ(form, 'forme'), rna: champ(form, 'rna'), siret,
    email: champ(form, 'email'), telephone: champ(form, 'telephone'), site: champ(form, 'site'),
    siege: { adresse: champ(form, 'adresse'), code_postal: champ(form, 'code_postal'), ville: champ(form, 'ville') },
    representant: { nom: champ(form, 'representant_nom'), qualite: champ(form, 'representant_qualite') },
    tva: { assujettie: form.get('assujettie') === 'oui', numero: champ(form, 'tva_numero'), mention: champ(form, 'tva_mention') },
    assurance: { assureur: champ(form, 'assureur'), police: champ(form, 'police') },
    banque: { titulaire: champ(form, 'titulaire'), iban, bic: champ(form, 'bic') },
    conditions_paiement: { delai_jours: delai, penalites: champ(form, 'penalites') },
  };
  const supabase = await supabaseServeur();
  const { error } = await supabase.rpc('regler_identite', { p_valeur: valeur });
  if (error) {
    console.error('Identité de l’asso', error);
    return { erreur: messageErreur(error.code) };
  }
  refresh();
  return { ok: 'Enregistré. Les prochains devis le reprennent.' };
}

/** Le texte de la décharge passe de projet à validé (ou l'inverse). */
export async function validerDechargeAction(valide: boolean): Promise<EtatFormulaire> {
  const supabase = await supabaseServeur();
  const { error } = await supabase.rpc('regler_decharge', { p_valide: valide });
  if (error) {
    console.error('Statut de la décharge', error);
    return { erreur: messageErreur(error.code) };
  }
  refresh();
  return {};
}

/** Corriger le texte de la décharge : il repasse en projet, à revalider. */
export async function modifierDechargeAction(_: EtatFormulaire, form: FormData): Promise<EtatFormulaire> {
  const titres = form.getAll('titre').map((t) => String(t).trim());
  const textes = form.getAll('texte').map((t) => String(t).trim());
  const articles = titres.map((t, i) => [t, textes[i] ?? '']).filter(([t, x]) => t || x);
  if (articles.length === 0 || articles.length > 12) return { erreur: 'La décharge a entre 1 et 12 articles.' };
  if (articles.some(([t, x]) => !t || !x || t.length > 80 || x.length > 900)) {
    return { erreur: 'Chaque article a un titre (80 caractères au plus) et un texte (900 au plus).' };
  }
  const supabase = await supabaseServeur();
  const { error } = await supabase.rpc('modifier_decharge', { p_articles: articles, p_encadre: champ(form, 'encadre') });
  if (error) {
    console.error('Texte de la décharge', error);
    return { erreur: messageErreur(error.code) };
  }
  redirect('/reglages/asso#decharge');
}

const schemaPrix = z.object({ code: z.string().regex(/^[A-Z0-9-]{2,30}$/), conditions: z.string().max(600) });

/** Le prix d'une prestation, après le vote du bureau. Vide : pas encore voté. */
export async function reglerPrestationAction(_: EtatFormulaire, form: FormData): Promise<EtatFormulaire> {
  const lu = schemaPrix.safeParse({ code: champ(form, 'code'), conditions: champ(form, 'conditions') });
  if (!lu.success) return { erreur: 'Les conditions font 600 caractères au plus.' };
  const texte = champ(form, 'prix');
  const prix = texte === '' ? null : lirePrix(texte);
  if (texte !== '' && prix === null) return { erreur: 'Tape un prix en euros, par exemple 250 ou 1 250,50.' };
  const voteLe = champ(form, 'vote_le');
  if (prix !== null && !/^\d{4}-\d{2}-\d{2}$/.test(voteLe)) return { erreur: 'Donne la date du vote.' };
  const supabase = await supabaseServeur();
  const { error } = await supabase.rpc('regler_prestation', {
    p_code: lu.data.code, p_prix: prix, p_vote_le: prix === null ? null : voteLe, p_conditions: lu.data.conditions,
  });
  if (error) {
    console.error('Prix d’une prestation', error);
    return { erreur: messageErreur(error.code) };
  }
  refresh();
  return { ok: 'Prix enregistré.' };
}
