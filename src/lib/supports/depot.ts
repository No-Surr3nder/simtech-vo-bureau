'use client';

import { supabaseNavigateur } from '@/lib/supabase/navigateur';
import { nomPropre } from './format';
import { TAILLE_MAX_SUPPORT } from './types';

/** Envoie le fichier dans le tiroir « supports », directement depuis l'appareil (la base vérifie le droit). */
export async function deposerFichier(fichier: File): Promise<{ id: string; chemin: string } | { erreur: string }> {
  if (fichier.size === 0) return { erreur: 'Ce fichier est vide.' };
  if (fichier.size > TAILLE_MAX_SUPPORT) return { erreur: 'Ce fichier dépasse 50 Mo. Compresse-le (vidéo, images) ou coupe-le en deux.' };
  const id = crypto.randomUUID();
  const chemin = `${id}/${nomPropre(fichier.name)}`;
  const { error } = await supabaseNavigateur().storage.from('supports')
    .upload(chemin, fichier, { contentType: fichier.type || 'application/octet-stream', upsert: false, cacheControl: '3600' });
  if (error) return { erreur: 'L’envoi n’a pas marché. Vérifie le réseau et réessaie.' };
  return { id, chemin };
}
