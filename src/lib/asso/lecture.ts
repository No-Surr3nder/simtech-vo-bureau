import 'server-only';
import type { Decharge, Identite } from '@/lib/pdf/types';
import { supabaseServeur } from '@/lib/supabase/serveur';

/** L'identité de l'asso (Réglages › L'asso). Le bureau seul la lit ; un formateur reçoit null. */
export async function lireIdentite(): Promise<Identite | null> {
  const supabase = await supabaseServeur();
  const { data } = await supabase.from('reglages').select('valeur').eq('cle', 'identite').maybeSingle();
  return (data?.valeur as Identite | undefined) ?? null;
}

/** La décharge de responsabilité, annexe des devis : texte et statut. */
export async function lireDecharge(): Promise<Decharge | null> {
  const supabase = await supabaseServeur();
  const { data } = await supabase.from('reglages').select('valeur').eq('cle', 'decharge').maybeSingle();
  return (data?.valeur as Decharge | undefined) ?? null;
}

const rempli = (v?: string | null) => Boolean(v?.trim());

/** Ce que la vérification d'un devis a besoin de savoir, sans jamais transmettre les valeurs. */
export function etatAsso(identite: Identite | null, decharge: Decharge | null) {
  return {
    siret: rempli(identite?.siret),
    mentionTva: rempli(identite?.tva.mention),
    assurance: rempli(identite?.assurance.assureur) && rempli(identite?.assurance.police),
    dechargeValidee: decharge?.statut === 'validé',
  };
}
