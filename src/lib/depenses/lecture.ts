import 'server-only';
import { supabaseServeur } from '@/lib/supabase/serveur';
import type { CategorieDepense, Depense, MoyenPaiement } from './types';

const CHAMPS = 'id, objet, categorie, montant, le, reference, justificatif, sans_justificatif, payee_le, moyen, note, cree_par, fournisseurs(nom)';
interface Ligne {
  id: string; objet: string; categorie: CategorieDepense; montant: number | string; le: string; reference: string | null; justificatif: string | null;
  sans_justificatif: string | null; payee_le: string | null; moyen: MoyenPaiement | null; note: string | null; cree_par: string;
  fournisseurs: { nom: string } | null;
}

/** Les dépenses (bureau seul, la base filtre), les plus récentes d'abord. */
export async function lireDepenses(limite = 300): Promise<Depense[]> {
  const supabase = await supabaseServeur();
  const [{ data, error }, membres] = await Promise.all([
    supabase.from('depenses').select(CHAMPS).order('le', { ascending: false }).order('cree_le', { ascending: false }).limit(limite),
    supabase.from('membres').select('id, prenom'),
  ]);
  if (error) throw new Error(`Lecture des dépenses : ${error.message}`);
  const prenoms = new Map((membres.data ?? []).map((m) => [m.id as string, m.prenom as string]));
  return (data as unknown as Ligne[]).map((l) => ({
    id: l.id, fournisseur: l.fournisseurs?.nom ?? '[à compléter]', objet: l.objet, categorie: l.categorie, montant: Number(l.montant), le: l.le,
    reference: l.reference, justificatif: l.justificatif, sansJustificatif: l.sans_justificatif, payeeLe: l.payee_le, moyen: l.moyen, note: l.note,
    creePar: { id: l.cree_par, prenom: prenoms.get(l.cree_par) ?? 'Un membre' },
  }));
}

export async function lireUneDepense(id: string): Promise<Depense | null> {
  return (await lireDepenses(1000)).find((d) => d.id === id) ?? null;
}

/** Les fournisseurs déjà connus, pour les proposer à la saisie. */
export async function lireFournisseurs(): Promise<string[]> {
  const supabase = await supabaseServeur();
  const { data } = await supabase.from('fournisseurs').select('nom').order('nom');
  return (data ?? []).map((f) => f.nom as string);
}

/** Un lien de 5 minutes vers la facture (la base vérifie le droit de la lire) ; « telecharger » la fait télécharger. */
export async function lienFacture(chemin: string, telecharger = false): Promise<string | null> {
  const supabase = await supabaseServeur();
  const nom = `facture${chemin.slice(chemin.lastIndexOf('.'))}`;
  const { data } = await supabase.storage.from('depenses').createSignedUrl(chemin, 300, telecharger ? { download: nom } : undefined);
  return data?.signedUrl ?? null;
}
