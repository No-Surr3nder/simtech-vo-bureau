import 'server-only';
import { supabaseServeur } from '@/lib/supabase/serveur';
import type { CategorieFrais, EtatFrais, Frais } from './types';

const CHAMPS = 'id, membre, montant, categorie, le, evenement, note, justificatif, sans_justificatif, etat, envoye_le, traite_par, rembourse_le, motif_refus';
interface Ligne {
  id: string; membre: string; montant: number | string; categorie: CategorieFrais; le: string; evenement: string | null; note: string | null;
  justificatif: string | null; sans_justificatif: string | null; etat: EtatFrais; envoye_le: string; traite_par: string | null; rembourse_le: string | null; motif_refus: string | null;
}

/**
 * Les frais visibles (la base filtre : les siens, ou tous pour le bureau), les plus récents d'abord.
 * Les titres des sessions viennent de « mes sessions » (formateur) ou de l'agenda (bureau).
 */
export async function lireFrais(): Promise<Frais[]> {
  const supabase = await supabaseServeur();
  const [{ data, error }, membres, sessions, evenements] = await Promise.all([
    supabase.from('frais').select(CHAMPS).order('le', { ascending: false }).order('envoye_le', { ascending: false }).limit(500),
    supabase.from('membres').select('id, prenom'),
    supabase.rpc('mes_sessions'),
    supabase.from('evenements').select('id, titre').eq('sorte', 'formation'),
  ]);
  if (error) throw new Error(`Lecture des frais : ${error.message}`);
  const prenoms = new Map((membres.data ?? []).map((m) => [m.id as string, m.prenom as string]));
  const titres = new Map<string, string>([
    ...((evenements.data ?? []) as { id: string; titre: string }[]).map((e) => [e.id, e.titre] as [string, string]),
    ...((sessions.data ?? []) as { id: string; titre: string }[]).map((e) => [e.id, e.titre] as [string, string]),
  ]);
  return (data as Ligne[]).map((l) => ({
    id: l.id, membre: { id: l.membre, prenom: prenoms.get(l.membre) ?? 'Un membre' }, montant: Number(l.montant), categorie: l.categorie,
    le: l.le, session: l.evenement ? { id: l.evenement, titre: titres.get(l.evenement) ?? 'Une session' } : null, note: l.note,
    justificatif: l.justificatif, sansJustificatif: l.sans_justificatif, etat: l.etat, envoyeLe: l.envoye_le, traitePar: l.traite_par, remboursele: l.rembourse_le, motifRefus: l.motif_refus,
  }));
}

export async function lireUnFrais(id: string): Promise<Frais | null> {
  return (await lireFrais()).find((f) => f.id === id) ?? null;
}

/** La personne connectée traite-t-elle les frais (trésorier ou administrateur) ? */
export async function traiteLesFrais(): Promise<boolean> {
  const supabase = await supabaseServeur();
  const { data } = await supabase.rpc('traite_les_frais');
  return data === true;
}

/** Le prénom du trésorier, pour « Envoyer à Vincent ». */
export async function prenomTresorier(): Promise<string | null> {
  const supabase = await supabaseServeur();
  const { data } = await supabase.from('membres').select('prenom').eq('role', 'tresorier').eq('actif', true).limit(1).maybeSingle();
  return (data?.prenom as string | undefined) ?? null;
}

/** Un lien de 5 minutes vers le justificatif (la base vérifie le droit de le lire) ; « telecharger » le fait télécharger. */
export async function lienJustificatif(chemin: string, telecharger = false): Promise<string | null> {
  const supabase = await supabaseServeur();
  const nom = `justificatif${chemin.slice(chemin.lastIndexOf('.'))}`;
  const { data } = await supabase.storage.from('justificatifs').createSignedUrl(chemin, 300, telecharger ? { download: nom } : undefined);
  return data?.signedUrl ?? null;
}
