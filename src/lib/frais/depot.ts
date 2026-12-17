'use client';

import { supabaseNavigateur } from '@/lib/supabase/navigateur';
import { TAILLE_MAX_JUSTIFICATIF } from './types';

const COTE_MAX = 2000;

/**
 * Une photo de ticket est réduite sur l'appareil (2 000 px au plus, JPEG) : lisible, et légère à
 * envoyer depuis le terrain. Un PDF part tel quel.
 */
export async function preparer(fichier: File): Promise<Blob> {
  if (fichier.type === 'application/pdf' || !fichier.type.startsWith('image/')) return fichier;
  try {
    const image = await createImageBitmap(fichier);
    const echelle = Math.min(1, COTE_MAX / Math.max(image.width, image.height));
    const toile = document.createElement('canvas');
    toile.width = Math.round(image.width * echelle);
    toile.height = Math.round(image.height * echelle);
    toile.getContext('2d')?.drawImage(image, 0, 0, toile.width, toile.height);
    image.close();
    const jpeg = await new Promise<Blob | null>((ok) => toile.toBlob(ok, 'image/jpeg', 0.82));
    return jpeg && jpeg.size < fichier.size ? jpeg : fichier;
  } catch {
    return fichier;
  }
}

/** Dépose le justificatif dans le dossier de la personne connectée. */
export async function deposerJustificatif(fichier: File, membre: string): Promise<{ chemin: string } | { erreur: string }> {
  const contenu = await preparer(fichier);
  if (contenu.size > TAILLE_MAX_JUSTIFICATIF) return { erreur: 'Ce fichier dépasse 10 Mo. Prends plutôt une photo du ticket.' };
  const estPdf = contenu.type === 'application/pdf';
  const type = estPdf ? 'application/pdf' : contenu.type || 'image/jpeg';
  const extension = estPdf ? 'pdf' : type === 'image/png' ? 'png' : type === 'image/heic' ? 'heic' : 'jpg';
  const chemin = `${membre}/${crypto.randomUUID()}/justificatif.${extension}`;
  const { error } = await supabaseNavigateur().storage.from('justificatifs').upload(chemin, contenu, { contentType: type, upsert: false });
  if (error) return { erreur: 'L’envoi de la photo n’a pas marché. Vérifie le réseau et réessaie.' };
  return { chemin };
}
