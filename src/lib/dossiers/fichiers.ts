import 'server-only';
import { clePiece, clePieceParNom } from '@/lib/courrier/piece-format';
import { supabaseServeur } from '@/lib/supabase/serveur';

export interface FichierDossier {
  id: string;
  nom: string;
  type: string | null;
  taille: number;
  /** Le mail d'où il vient, s'il vient d'un mail. */
  mail: string | null;
  ajoutePar: { id: string; prenom: string } | null;
  ajouteLe: string;
}

interface Ligne {
  id: string; nom_fichier: string; type_mime: string | null; taille: number | string; mail: string | null; ajoute_le: string;
  membres: { id: string; prenom: string } | null;
}

/** Les fichiers d'un dossier, les plus récents d'abord (bureau seul, la base le vérifie). */
export async function lireFichiersDuDossier(dossier: string): Promise<FichierDossier[]> {
  const supabase = await supabaseServeur();
  const { data, error } = await supabase.from('fichiers_dossier')
    .select('id, nom_fichier, type_mime, taille, mail, ajoute_le, membres:ajoute_par (id, prenom)')
    .eq('dossier', dossier).order('ajoute_le', { ascending: false }).limit(200);
  if (error) throw new Error(`Lecture des fichiers d’un dossier : ${error.message}`);
  return ((data ?? []) as unknown as Ligne[]).map((l) => ({
    id: l.id, nom: l.nom_fichier, type: l.type_mime, taille: Number(l.taille), mail: l.mail, ajouteLe: l.ajoute_le, ajoutePar: l.membres,
  }));
}

/** Les pièces jointes de ces mails déjà rangées : « mail#rang » (ou « mail:nom » pour les premières) → le fichier. */
export async function lirePiecesRangees(mails: string[]): Promise<Map<string, string>> {
  if (mails.length === 0) return new Map();
  const supabase = await supabaseServeur();
  const { data } = await supabase.from('fichiers_dossier').select('id, mail, piece, nom_fichier').in('mail', mails.slice(0, 100));
  return new Map(((data ?? []) as { id: string; mail: string; piece: number | null; nom_fichier: string }[])
    .map((f) => [f.piece === null ? clePieceParNom(f.mail, f.nom_fichier) : clePiece(f.mail, f.piece), f.id]));
}

/** Un fichier, pour l'ouvrir : son chemin dans le tiroir (la base dit si on peut le voir). */
export async function lireCheminFichier(id: string): Promise<{ chemin: string; nom: string; type: string | null; dossier: string } | null> {
  const supabase = await supabaseServeur();
  const { data } = await supabase.from('fichiers_dossier').select('chemin, nom_fichier, type_mime, dossier').eq('id', id).maybeSingle();
  return data ? { chemin: data.chemin as string, nom: data.nom_fichier as string, type: data.type_mime as string | null, dossier: data.dossier as string } : null;
}
