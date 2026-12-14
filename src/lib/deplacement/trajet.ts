import 'server-only';
import { supabaseServeur } from '@/lib/supabase/serveur';
import { calculerTrajet, chercherLieux } from './ign';
import { lireReglesDeplacement } from './lecture';

/**
 * Calcule le trajet d'une formation depuis le départ voté (IGN) et l'enregistre.
 * Le point vient de la proposition choisie à la saisie ; sinon on cherche le lieu tapé.
 * Rend false si l'IGN ne répond pas : la page proposera « Calculer l'itinéraire ».
 */
export async function majTrajet(evenement: string, lieu: string | null, point: { lon: number; lat: number } | null): Promise<boolean> {
  const supabase = await supabaseServeur();
  const effacer = () => supabase.rpc('enregistrer_trajet', { p_id: evenement, p_lon: null, p_lat: null, p_km: null, p_minutes: null });
  if (!lieu || /^https?:\/\//i.test(lieu)) {
    await effacer();
    return true;
  }
  try {
    const regles = await lireReglesDeplacement();
    if (!regles) return false;
    const arrivee = point ?? (await chercherLieux(lieu, 1))[0];
    if (!arrivee) {
      await effacer();
      return false;
    }
    const trajet = await calculerTrajet(regles.depart, arrivee);
    const { error } = await supabase.rpc('enregistrer_trajet', { p_id: evenement, p_lon: arrivee.lon, p_lat: arrivee.lat, p_km: trajet.km, p_minutes: trajet.minutes });
    if (error) throw new Error(error.message);
    return true;
  } catch (erreur) {
    console.error('Calcul du trajet', erreur);
    return false;
  }
}
