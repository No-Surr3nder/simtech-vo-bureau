'use server';

import { refresh } from 'next/cache';
import { exigerBureau } from '@/lib/membres/courant';
import { supabaseServeur } from '@/lib/supabase/serveur';
import { releverBanque } from './releve';
import { NATURES_ENTREE, type NatureMouvement } from './types';

export interface EtatGeste { erreur?: string; ok?: string }

const MESSAGES: Record<string, string> = {
  '42501': 'Réservé au trésorier et aux administrateurs.',
  P0002: 'Ce mouvement a déjà changé : recharge la page.',
  BT014: 'Cette écriture ne correspond pas au mouvement (sens ou montant).',
  BT013: 'L’exercice est clos.',
  '22023': 'Ce mouvement n’est pas dans ce sens.',
};
const erreurDe = (code: string | undefined) => ({ erreur: (code && MESSAGES[code]) || 'Ça n’a pas marché. Réessaie dans un instant.' });

/** Relire la banque tout de suite (le relevé se fait aussi chaque soir). */
export async function releverMaintenantAction(): Promise<EtatGeste> {
  await exigerBureau();
  const r = await releverBanque();
  refresh();
  if (r.etat === 'non_branchee') return { erreur: 'La banque n’est pas branchée.' };
  if (r.etat === 'erreur') return { erreur: r.message };
  return { ok: r.ajoutes === 0 ? 'Rien de nouveau à la banque.' : `${r.ajoutes} mouvement${r.ajoutes > 1 ? 's' : ''} relevé${r.ajoutes > 1 ? 's' : ''}.` };
}

/** Relier un mouvement à une écriture de banque. */
export async function rapprocherAction(mouvement: string, ligne: string): Promise<EtatGeste> {
  const supabase = await supabaseServeur();
  const { error } = await supabase.rpc('rapprocher_mouvement', { p_mouvement: mouvement, p_ligne: ligne });
  if (error) return erreurDe(error.code);
  refresh();
  return { ok: 'Rapproché.' };
}

/** Séparer un mouvement de son écriture (une écriture passée pour ce mouvement est contre-passée). */
export async function separerAction(mouvement: string): Promise<EtatGeste> {
  const supabase = await supabaseServeur();
  const { error } = await supabase.rpc('separer_mouvement', { p_mouvement: mouvement });
  if (error) return erreurDe(error.code);
  refresh();
  return { ok: 'Séparé.' };
}

/** Passer en compta un mouvement sans pièce : don, cotisation, subvention, autre recette, frais bancaires. */
export async function passerMouvementAction(mouvement: string, nature: NatureMouvement, libelle: string): Promise<EtatGeste> {
  if (nature !== 'frais_bancaires' && !(NATURES_ENTREE as readonly string[]).includes(nature)) return { erreur: 'Choisis ce que c’est.' };
  const supabase = await supabaseServeur();
  const { error } = await supabase.rpc('passer_mouvement', { p_mouvement: mouvement, p_nature: nature, p_libelle: libelle.trim().slice(0, 150) });
  if (error) return erreurDe(error.code);
  refresh();
  return { ok: 'Passé en compta.' };
}
