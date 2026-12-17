import 'server-only';
import { supabaseServeur } from '@/lib/supabase/serveur';
import { balance, compteDeResultat } from './etats';
import type { Exercice, LigneCompta, SoldeCompte } from './types';

const PAGE = 1000;
const CHAMPS = 'id, ordre, compte, tiers, tiers_libelle, libelle, debit, credit, lettre, lettre_le, '
  + 'ecritures!inner(id, exercice, numero, journal, le, libelle, piece_ref, piece_le, source, annule, annulee_par, cree_le)';
const JOUR_PARIS = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris', year: 'numeric', month: '2-digit', day: '2-digit' });

interface Brut {
  id: string; ordre: number; compte: string; tiers: string | null; tiers_libelle: string | null; libelle: string | null;
  debit: number | string; credit: number | string; lettre: string | null; lettre_le: string | null;
  ecritures: { id: string; exercice: number; numero: number; journal: string; le: string; libelle: string; piece_ref: string | null;
    piece_le: string | null; source: string; annule: string | null; annulee_par: string | null; cree_le: string };
}

const versLigne = (b: Brut): LigneCompta => ({
  id: b.id, ecriture: b.ecritures.id, numero: b.ecritures.numero, journal: b.ecritures.journal, le: b.ecritures.le,
  libelleEcriture: b.ecritures.libelle, pieceRef: b.ecritures.piece_ref, pieceLe: b.ecritures.piece_le, source: b.ecritures.source,
  annulee: b.ecritures.annulee_par !== null, contrepassation: b.ecritures.annule !== null,
  valideLe: JOUR_PARIS.format(new Date(b.ecritures.cree_le)), ordre: b.ordre, compte: b.compte, tiers: b.tiers, tiersLibelle: b.tiers_libelle,
  libelle: b.libelle, debit: Number(b.debit), credit: Number(b.credit), lettre: b.lettre, lettreLe: b.lettre_le,
});

/** Les lignes d'écriture d'un exercice (ou de tous ceux d'avant), page par page. La base filtre : bureau seul. */
async function lireLignesOu(filtre: { annee: number } | { avant: number }): Promise<LigneCompta[]> {
  const supabase = await supabaseServeur();
  const lignes: LigneCompta[] = [];
  for (let debut = 0; ; debut += PAGE) {
    const requete = supabase.from('lignes_ecriture').select(CHAMPS);
    const { data, error } = await ('annee' in filtre ? requete.eq('ecritures.exercice', filtre.annee) : requete.lt('ecritures.exercice', filtre.avant))
      .order('id').range(debut, debut + PAGE - 1);
    if (error) throw new Error(`Lecture de la compta : ${error.message}`);
    lignes.push(...(data as unknown as Brut[]).map(versLigne));
    if (!data || data.length < PAGE) return lignes;
  }
}

export const lireLignes = (annee: number) => lireLignesOu({ annee });

export async function lireExercices(): Promise<Exercice[]> {
  const supabase = await supabaseServeur();
  const { data, error } = await supabase.from('exercices').select('annee, debut, fin, clos_le, dernier_numero').order('annee', { ascending: false });
  if (error) throw new Error(`Lecture des exercices : ${error.message}`);
  return (data ?? []).map((e) => ({ annee: e.annee as number, debut: e.debut as string, fin: e.fin as string, closLe: e.clos_le as string | null, dernierNumero: e.dernier_numero as number }));
}

export async function lirePlan(): Promise<Map<string, string>> {
  const supabase = await supabaseServeur();
  const { data } = await supabase.from('comptes').select('numero, libelle');
  return new Map((data ?? []).map((c) => [c.numero as string, c.libelle as string]));
}

export async function lireJournaux(): Promise<Map<string, string>> {
  const supabase = await supabaseServeur();
  const { data } = await supabase.from('journaux').select('code, libelle');
  return new Map((data ?? []).map((j) => [j.code as string, j.libelle as string]));
}

/** La date de départ de la compta (Réglages, le 1er janvier 2026 par défaut). */
export async function lireDebutCompta(): Promise<string> {
  const supabase = await supabaseServeur();
  const { data } = await supabase.from('reglages').select('valeur').eq('cle', 'compta').maybeSingle();
  return ((data?.valeur as { debut?: string } | undefined)?.debut) ?? '2026-01-01';
}

/** L'exercice à montrer : celui demandé s'il existe, sinon l'année en cours, sinon le plus récent. */
export function choisirExercice(exercices: Exercice[], demande: string | undefined, aujourdhui: string): Exercice | null {
  const voulu = Number(demande);
  return exercices.find((e) => e.annee === voulu) ?? exercices.find((e) => e.annee === Number(aujourdhui.slice(0, 4))) ?? exercices[0] ?? null;
}

/**
 * Ce qui précède un exercice et n'a pas encore été reporté : si l'exercice n'a pas d'à-nouveau (pas de clôture
 * de l'exercice d'avant), les soldes de bilan et le résultat cumulés des exercices précédents.
 */
export async function lireAnterieur(exercice: Exercice, exercices: Exercice[], lignes: LigneCompta[], plan: Map<string, string>):
  Promise<{ soldes: SoldeCompte[]; resultat: number } | undefined> {
  if (!exercices.some((e) => e.annee < exercice.annee)) return undefined;
  if (lignes.some((l) => l.source === 'a_nouveau' && !l.annulee)) return undefined;
  const avant = await lireLignesOu({ avant: exercice.annee });
  if (avant.length === 0) return undefined;
  const soldes = balance(avant, plan);
  return { soldes, resultat: compteDeResultat(soldes).resultat };
}
