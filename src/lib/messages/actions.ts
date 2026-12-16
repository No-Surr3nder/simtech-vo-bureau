'use server';

import { redirect } from 'next/navigation';
import { z } from 'zod';
import { membreCourant } from '@/lib/membres/courant';
import { pousserApres } from '@/lib/notifications/pousser';
import { supabaseServeur } from '@/lib/supabase/serveur';

export interface EtatFormulaire { erreur?: string }

const id = z.uuid();
const texte = z.string().trim().min(1).max(4000);

/** Envoie un message. La base vérifie que tu fais partie de la discussion. */
export async function envoyerMessageAction(fil: string, contenu: string): Promise<{ erreur?: string; id?: string }> {
  if (!id.safeParse(fil).success) return { erreur: 'Cette discussion n’existe plus.' };
  const lu = texte.safeParse(contenu);
  if (!lu.success) return { erreur: 'Un message fait entre 1 et 4 000 caractères.' };
  const supabase = await supabaseServeur();
  const { data, error } = await supabase.rpc('envoyer_message', { p_fil: fil, p_texte: lu.data });
  if (error) {
    console.error('Envoi de message', error);
    return { erreur: error.code === '42501' ? 'Tu ne fais pas partie de cette discussion.' : 'Le message n’est pas parti. Réessaie.' };
  }
  pousserApres();
  return { id: data as string };
}

export async function marquerLuAction(fil: string): Promise<void> {
  if (!id.safeParse(fil).success) return;
  const supabase = await supabaseServeur();
  const { error } = await supabase.rpc('marquer_lu', { p_fil: fil });
  if (error) console.error('Lecture', error);
}

/** Nouvelle discussion avec des membres choisis, et son premier message s'il y en a un. */
export async function creerFilAction(_: EtatFormulaire, form: FormData): Promise<EtatFormulaire> {
  const moi = await membreCourant();
  if (!moi) return { erreur: 'Ta session a expiré. Reconnecte-toi.' };
  const titre = z.string().trim().min(1).max(120).safeParse(form.get('titre') ?? '');
  if (!titre.success) return { erreur: 'Donne un titre à la discussion (120 caractères au plus).' };
  const membres = form.getAll('membres').map(String).filter((m) => id.safeParse(m).success && m !== moi.id);
  if (membres.length === 0) return { erreur: 'Choisis au moins une personne.' };
  const premier = String(form.get('premier') ?? '').trim();
  if (premier && !texte.safeParse(premier).success) return { erreur: 'Le premier message fait 4 000 caractères au plus.' };

  const supabase = await supabaseServeur();
  const { data, error } = await supabase.rpc('creer_fil', { p_titre: titre.data, p_membres: membres });
  if (error) {
    console.error('Nouvelle discussion', error);
    return { erreur: error.code === '42501' ? 'Réservé au bureau.' : 'La discussion n’a pas pu être créée.' };
  }
  if (premier) await envoyerMessageAction(data as string, premier);
  redirect(`/messages/${data as string}`);
}
