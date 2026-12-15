'use server';

import { refresh } from 'next/cache';
import { z } from 'zod';
import { supabaseServeur } from '@/lib/supabase/serveur';
import { estDateIso } from '@/lib/taches/dates';
import { SORTES_DOCUMENT } from './types';

export interface Resultat { erreur?: string }

const MESSAGES: Record<string, string> = {
  '42501': 'Réservé : le bureau ajoute, un administrateur retire.',
  P0002: 'Le fichier n’est pas arrivé. Réessaie.',
  '22023': 'Ce fichier ne peut pas être enregistré. Réessaie.',
};
const messageErreur = (code?: string) => (code && MESSAGES[code]) || 'Ça n’a pas marché. Réessaie dans un instant.';
const id = z.uuid();
const schema = z.object({
  chemin: z.string().regex(/^[0-9a-f-]{36}\/[^/]{1,200}$/),
  titre: z.string().trim().min(1, 'Donne un titre.').max(160, 'Le titre fait 160 caractères au plus.'),
  sorte: z.enum(SORTES_DOCUMENT, { message: 'Choisis le rayon.' }),
  le: z.string().refine((t) => t === '' || estDateIso(t), 'Cette date ne semble pas valide.'),
});

/** Le fichier est dans le tiroir : l'inscrire dans les documents. */
export async function enregistrerDocumentAction(document: string, entree: { chemin: string; titre: string; sorte: string; le: string }): Promise<Resultat> {
  const v = schema.safeParse(entree);
  const supabase = await supabaseServeur();
  if (!id.safeParse(document).success || !v.success) {
    if (schema.shape.chemin.safeParse(entree.chemin).success) await supabase.storage.from('documents').remove([entree.chemin]);
    return { erreur: v.success ? messageErreur('22023') : v.error.issues[0]?.message };
  }
  const { error } = await supabase.rpc('ajouter_document', { p_id: document, p_chemin: v.data.chemin, p_titre: v.data.titre, p_sorte: v.data.sorte, p_le: v.data.le || null });
  if (error) {
    await supabase.storage.from('documents').remove([v.data.chemin]);
    return { erreur: messageErreur(error.code) };
  }
  refresh();
  return {};
}

/** Retirer un document (administrateur), puis effacer son fichier. */
export async function retirerDocumentAction(document: string): Promise<Resultat> {
  if (!id.safeParse(document).success) return { erreur: messageErreur() };
  const supabase = await supabaseServeur();
  const { data, error } = await supabase.rpc('retirer_document', { p_id: document });
  if (error) return { erreur: messageErreur(error.code) };
  const retrait = await supabase.storage.from('documents').remove([data as string]);
  if (retrait.error) console.error('Effacement d’un document retiré', retrait.error);
  refresh();
  return {};
}
