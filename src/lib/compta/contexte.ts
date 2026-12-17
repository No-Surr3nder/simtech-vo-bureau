import 'server-only';
import { exigerBureau } from '@/lib/membres/courant';
import { aujourdhuiParis } from '@/lib/taches/dates';
import { choisirExercice, lireExercices, lireLignes, lirePlan } from './lecture';

/** Ce que chaque écran de la compta lit : la personne (bureau seul), l'exercice choisi, le plan, les lignes. */
export async function contexteCompta(annee: string | string[] | undefined) {
  const moi = await exigerBureau();
  const [exercices, plan] = await Promise.all([lireExercices(), lirePlan()]);
  const exercice = choisirExercice(exercices, typeof annee === 'string' ? annee : undefined, aujourdhuiParis());
  const lignes = exercice ? await lireLignes(exercice.annee) : [];
  return { moi, exercices, exercice, plan, lignes, aujourdhui: aujourdhuiParis() };
}
