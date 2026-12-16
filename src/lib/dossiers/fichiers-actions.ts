'use server';

import { refresh } from 'next/cache';
import { z } from 'zod';
import { lirePieceJointe } from '@/lib/courrier/piece-jointe';
import { nomDeFichierSur, pieceRangee, TAILLE_MAX_PIECE } from '@/lib/courrier/piece-format';
import { membreCourant } from '@/lib/membres/courant';
import { estDuBureau } from '@/lib/roles';
import { supabaseServeur } from '@/lib/supabase/serveur';
import { nomPropre } from '@/lib/supports/format';
import { lirePiecesRangees } from './fichiers';

export interface ResultatRangement { erreur?: string; fichier?: string }

const id = z.uuid();

/**
 * Ranger une pièce jointe dans le dossier du mail : lue dans la boîte (rien n'y change), copiée dans le
 * tiroir privé « dossiers » avec la connexion de la personne, puis inscrite par la base.
 */
export async function rangerPieceAction(mailId: string, index: number): Promise<ResultatRangement> {
  if (!id.safeParse(mailId).success || !Number.isInteger(index) || index < 0 || index > 29) return { erreur: 'Pièce inconnue.' };
  const moi = await membreCourant();
  if (!moi || !estDuBureau(moi.role)) return { erreur: 'Réservé au bureau.' };
  let piece;
  try {
    piece = await lirePieceJointe(moi, mailId, index);
  } catch (erreur) {
    console.error('Rangement d’une pièce jointe', erreur instanceof Error ? erreur.message : erreur);
    return { erreur: 'La boîte mail ne répond pas. Réessaie dans un instant.' };
  }
  if ('erreur' in piece) return { erreur: piece.erreur };
  const dossier = piece.mail.dossier?.id;
  if (!dossier) return { erreur: 'Range d’abord le mail dans un dossier.' };

  const nom = nomDeFichierSur(piece.nom);
  const deja = pieceRangee(await lirePiecesRangees([mailId]), mailId, index, nom);
  if (deja) return { fichier: deja };
  if (piece.contenu.length > TAILLE_MAX_PIECE) return { erreur: 'Pièce trop lourde pour l’appli (25 Mo au plus) : garde-la dans la boîte mail.' };

  const fichier = crypto.randomUUID();
  const chemin = `${dossier}/${fichier}/${nomPropre(nom)}`;
  const supabase = await supabaseServeur();
  const depot = await supabase.storage.from('dossiers').upload(chemin, piece.contenu, { contentType: piece.type, upsert: false, cacheControl: '3600' });
  if (depot.error) {
    console.error('Dépôt d’une pièce jointe', depot.error.message);
    return { erreur: 'Le rangement n’a pas marché. Réessaie dans un instant.' };
  }
  const { error } = await supabase.rpc('ranger_fichier_dossier', { p_id: fichier, p_dossier: dossier, p_chemin: chemin, p_nom: nom, p_mail: mailId, p_piece: index });
  if (error) {
    console.error('Inscription d’une pièce jointe', error);
    await supabase.storage.from('dossiers').remove([chemin]);
    return { erreur: error.code === '42501' ? 'Réservé au bureau.' : 'Le rangement n’a pas marché. Réessaie dans un instant.' };
  }
  refresh();
  return { fichier };
}

/** Retirer un fichier du dossier : celui qui l'a rangé, ou un administrateur. La pièce reste dans la boîte. */
export async function retirerFichierAction(fichier: string): Promise<{ erreur?: string }> {
  if (!id.safeParse(fichier).success) return { erreur: 'Ce fichier n’existe plus.' };
  const supabase = await supabaseServeur();
  const { data: chemin, error } = await supabase.rpc('retirer_fichier_dossier', { p_id: fichier });
  if (error) {
    return { erreur: error.code === 'P0002' ? 'Seul celui qui l’a rangé (ou un administrateur) peut le retirer.' : 'Ça n’a pas marché. Réessaie dans un instant.' };
  }
  const retrait = await supabase.storage.from('dossiers').remove([chemin as string]);
  if (retrait.error) console.error('Retrait d’un fichier du tiroir', retrait.error.message);
  refresh();
  return {};
}
