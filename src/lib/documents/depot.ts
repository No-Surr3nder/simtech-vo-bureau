'use client';

import { supabaseNavigateur } from '@/lib/supabase/navigateur';
import { nomPropre } from '@/lib/supports/format';
import { TAILLE_MAX_DOCUMENT } from './types';

/** Envoie un document dans le tiroir « documents », depuis l'appareil (la base vérifie le droit). */
export async function deposerDocument(fichier: File): Promise<{ id: string; chemin: string } | { erreur: string }> {
  if (fichier.size === 0) return { erreur: 'Ce fichier est vide.' };
  if (fichier.size > TAILLE_MAX_DOCUMENT) return { erreur: 'Ce fichier dépasse 20 Mo.' };
  if (!['application/pdf', 'image/jpeg', 'image/png', 'image/webp'].includes(fichier.type)) return { erreur: 'Un PDF ou une photo (JPEG, PNG).' };
  const id = crypto.randomUUID();
  const chemin = `${id}/${nomPropre(fichier.name)}`;
  const { error } = await supabaseNavigateur().storage.from('documents').upload(chemin, fichier, { contentType: fichier.type, upsert: false });
  if (error) return { erreur: 'L’envoi n’a pas marché. Vérifie le réseau et réessaie.' };
  return { id, chemin };
}
