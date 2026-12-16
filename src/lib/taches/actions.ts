'use server';

import { refresh } from 'next/cache';
import { redirect } from 'next/navigation';
import { z } from 'zod';
import { membreCourant } from '@/lib/membres/courant';
import { pousserApres } from '@/lib/notifications/pousser';
import { supabaseServeur } from '@/lib/supabase/serveur';
import { estDateIso } from './dates';
import { ETATS_TACHE, type EtatTache } from './types';

export interface EtatFormulaire { erreur?: string }
export interface Resultat { erreur?: string; avant?: EtatTache }

const MESSAGES: Record<string, string> = {
  '42501': 'Tu ne peux pas faire ça sur cette tâche.',
  BT001: 'Quelqu’un l’a prise juste avant toi.',
  P0002: 'Cette tâche n’existe plus.',
  '22023': 'Ce membre n’a plus accès au Bureau.',
  '23514': 'Vérifie le titre : 160 caractères au plus.',
};
const messageErreur = (code?: string) => (code && MESSAGES[code]) || 'Ça n’a pas marché. Réessaie dans un instant.';

const id = z.uuid();
const RETOURS = new Set(['/', '/taches']);

const schemaTache = z.object({
  titre: z.string().trim().min(1, 'Donne un titre à la tâche.').max(160, 'Le titre fait 160 caractères au plus.'),
  note: z.string().trim().max(2000, 'La note fait 2 000 caractères au plus.'),
  pour: z.enum(['moi', 'membre', 'personne']),
  membre: z.string(),
  echeance: z.string().refine((e) => e === '' || estDateIso(e), 'Cette date ne semble pas valide.'),
});

function lireFormulaire(form: FormData, moi: string) {
  const lu = schemaTache.safeParse({
    titre: form.get('titre') ?? '', note: form.get('note') ?? '', pour: form.get('pour') ?? 'moi',
    membre: form.get('membre') ?? '', echeance: form.get('echeance_choisie') || form.get('echeance') || '',
  });
  if (!lu.success) return { erreur: lu.error.issues[0]?.message ?? 'Vérifie le formulaire.' } as const;
  const { titre, note, pour, membre, echeance } = lu.data;
  let responsable: string | null = null;
  if (pour === 'moi') responsable = moi;
  if (pour === 'membre') {
    if (!id.safeParse(membre).success) return { erreur: 'Choisis le membre à qui la confier.' } as const;
    responsable = membre;
  }
  return { donnees: { p_titre: titre, p_note: note, p_responsable: responsable, p_echeance: echeance || null } } as const;
}

/** Crée une tâche. La base revérifie que l'auteur est du bureau et journalise. */
export async function creerTacheAction(_: EtatFormulaire, form: FormData): Promise<EtatFormulaire> {
  const moi = await membreCourant();
  if (!moi) return { erreur: 'Ta session a expiré. Reconnecte-toi.' };
  const lu = lireFormulaire(form, moi.id);
  if ('erreur' in lu) return { erreur: lu.erreur };
  const dossier = id.safeParse(form.get('dossier'));
  const supabase = await supabaseServeur();
  const { error } = await supabase.rpc('creer_tache', { ...lu.donnees, p_dossier: dossier.success ? dossier.data : null });
  if (error) {
    console.error('Création de tâche', error);
    return { erreur: messageErreur(error.code) };
  }
  pousserApres();
  if (dossier.success) redirect(`/dossiers/${dossier.data}`);
  const retour = String(form.get('retour') ?? '/');
  redirect(RETOURS.has(retour) ? retour : '/');
}

export async function modifierTacheAction(_: EtatFormulaire, form: FormData): Promise<EtatFormulaire> {
  const moi = await membreCourant();
  if (!moi) return { erreur: 'Ta session a expiré. Reconnecte-toi.' };
  const tache = id.safeParse(form.get('id'));
  if (!tache.success) return { erreur: 'Cette tâche n’existe plus.' };
  const lu = lireFormulaire(form, moi.id);
  if ('erreur' in lu) return { erreur: lu.erreur };
  const supabase = await supabaseServeur();
  const { error } = await supabase.rpc('modifier_tache', { p_id: tache.data, ...lu.donnees });
  if (error) {
    console.error('Modification de tâche', error);
    return { erreur: messageErreur(error.code) };
  }
  pousserApres();
  redirect(`/taches/${tache.data}`);
}

/** « Je prends ». Refusé si quelqu'un l'a prise entre-temps. */
export async function prendreTacheAction(tache: string): Promise<Resultat> {
  if (!id.safeParse(tache).success) return { erreur: messageErreur('P0002') };
  const supabase = await supabaseServeur();
  const { error } = await supabase.rpc('prendre_tache', { p_id: tache });
  refresh();
  return error ? { erreur: messageErreur(error.code) } : {};
}

/**
 * Change l'état et rend l'état d'avant, pour « Annuler ». Ne rafraîchit pas l'écran :
 * la case cochée reste visible le temps de pouvoir annuler.
 */
export async function changerEtatTacheAction(tache: string, etat: EtatTache): Promise<Resultat> {
  if (!id.safeParse(tache).success || !ETATS_TACHE.includes(etat)) return { erreur: messageErreur('P0002') };
  const supabase = await supabaseServeur();
  const { data, error } = await supabase.rpc('changer_etat_tache', { p_id: tache, p_etat: etat });
  if (error) {
    console.error('Changement d’état', error);
    return { erreur: messageErreur(error.code) };
  }
  pousserApres();
  return { avant: data as EtatTache };
}

/**
 * Même chose depuis la page d'une tâche, qui se met à jour dans la même réponse : l'état affiché
 * tout de suite à l'écran est remplacé par le vrai, sans clignoter.
 */
export async function changerEtatEtRafraichirAction(tache: string, etat: EtatTache): Promise<Resultat> {
  const resultat = await changerEtatTacheAction(tache, etat);
  refresh();
  return resultat;
}

export async function ajouterMotAction(_: EtatFormulaire, form: FormData): Promise<EtatFormulaire> {
  const tache = id.safeParse(form.get('id'));
  const texte = z.string().trim().min(1).max(1000).safeParse(form.get('texte') ?? '');
  if (!tache.success) return { erreur: messageErreur('P0002') };
  if (!texte.success) return { erreur: 'Un mot fait entre 1 et 1 000 caractères.' };
  const supabase = await supabaseServeur();
  const { error } = await supabase.rpc('ajouter_mot_tache', { p_id: tache.data, p_texte: texte.data });
  if (error) {
    console.error('Mot sur une tâche', error);
    return { erreur: messageErreur(error.code) };
  }
  pousserApres();
  refresh();
  return {};
}
