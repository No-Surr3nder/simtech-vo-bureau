import 'server-only';
import { supabaseServeur } from '@/lib/supabase/serveur';
import type { Document, SorteDocument } from './types';

interface Ligne { id: string; titre: string; sorte: SorteDocument; le: string | null; nom_fichier: string; type_mime: string | null; taille: number | string; ajoute_le: string }

/** Les documents officiels (bureau ; la base refuse les autres). */
export async function lireDocuments(): Promise<Document[]> {
  const supabase = await supabaseServeur();
  const { data, error } = await supabase.from('documents').select('id, titre, sorte, le, nom_fichier, type_mime, taille, ajoute_le').order('ajoute_le', { ascending: false });
  if (error) throw new Error(`Lecture des documents : ${error.message}`);
  return (data as Ligne[]).map((l) => ({ id: l.id, titre: l.titre, sorte: l.sorte, le: l.le, nomFichier: l.nom_fichier, typeMime: l.type_mime, taille: Number(l.taille), ajouteLe: l.ajoute_le }));
}

/** Un lien de 5 minutes vers le fichier d'un document, après vérification par la base. */
export async function lienDocument(id: string, telecharger: boolean): Promise<string | null> {
  const supabase = await supabaseServeur();
  const { data } = await supabase.from('documents').select('chemin, nom_fichier').eq('id', id).maybeSingle();
  if (!data) return null;
  const { data: lien } = await supabase.storage.from('documents').createSignedUrl(data.chemin as string, 300, telecharger ? { download: data.nom_fichier as string } : undefined);
  return lien?.signedUrl ?? null;
}
