'use client';

import { preparer } from '@/lib/frais/depot';
import { supabaseNavigateur } from '@/lib/supabase/navigateur';
import { TAILLE_MAX_FACTURE } from './types';

/** Dépose la facture d'une dépense dans le tiroir « depenses » (une photo est réduite sur l'appareil). */
export async function deposerFacture(fichier: File): Promise<{ chemin: string } | { erreur: string }> {
  const contenu = await preparer(fichier);
  if (contenu.size > TAILLE_MAX_FACTURE) return { erreur: 'Ce fichier dépasse 20 Mo.' };
  const estPdf = contenu.type === 'application/pdf';
  const type = estPdf ? 'application/pdf' : contenu.type || 'image/jpeg';
  const extension = estPdf ? 'pdf' : type === 'image/png' ? 'png' : type === 'image/heic' ? 'heic' : type === 'image/webp' ? 'webp' : 'jpg';
  const chemin = `${crypto.randomUUID()}/facture.${extension}`;
  const { error } = await supabaseNavigateur().storage.from('depenses').upload(chemin, contenu, { contentType: type, upsert: false });
  if (error) return { erreur: 'L’envoi de la facture n’a pas marché. Vérifie le réseau et réessaie.' };
  return { chemin };
}
