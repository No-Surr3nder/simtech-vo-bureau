import 'server-only';
import { supabaseServeur } from '@/lib/supabase/serveur';
import { CATEGORIES, PREFERENCES_PAR_DEFAUT, type Appareil, type Categorie, type Notification, type Preferences } from './types';

interface LigneNotification { id: string; categorie: Categorie; titre: string; texte: string | null; lien: string; nombre: number; maj_le: string; lu_le: string | null }

/** Mes notifications des 30 derniers jours, la plus récente d'abord. La base ne donne que les miennes. */
export async function lireNotifications(): Promise<Notification[]> {
  const supabase = await supabaseServeur();
  const depuis = new Date(Date.now() - 30 * 86_400_000).toISOString();
  const { data, error } = await supabase.from('notifications')
    .select('id, categorie, titre, texte, lien, nombre, maj_le, lu_le')
    .gte('maj_le', depuis).order('maj_le', { ascending: false }).limit(150);
  if (error) throw new Error(`Lecture des notifications : ${error.message}`);
  return ((data ?? []) as LigneNotification[]).map((l) => ({
    id: l.id, categorie: l.categorie, titre: l.titre, texte: l.texte, lien: l.lien, nombre: l.nombre, le: l.maj_le, lue: l.lu_le !== null,
  }));
}

/** Le nombre de mes notifications pas encore lues, pour la cloche. */
export async function nombreNonLues(): Promise<number> {
  const supabase = await supabaseServeur();
  const { count } = await supabase.from('notifications').select('id', { count: 'exact', head: true }).is('lu_le', null);
  return count ?? 0;
}

export async function lirePreferences(): Promise<Preferences> {
  const supabase = await supabaseServeur();
  const { data } = await supabase.from('preferences_notifications').select('telephone, heures_calmes').maybeSingle();
  if (!data) return PREFERENCES_PAR_DEFAUT;
  const telephone = data.telephone as Partial<Record<Categorie, boolean>>;
  return {
    telephone: Object.fromEntries(CATEGORIES.map((c) => [c, telephone[c] !== false])) as Record<Categorie, boolean>,
    heuresCalmes: data.heures_calmes as boolean,
  };
}

/** Les appareils où je reçois les notifications. */
export async function lireAppareils(): Promise<Appareil[]> {
  const supabase = await supabaseServeur();
  const { data } = await supabase.from('abonnements_push').select('endpoint, appareil, cree_le').order('cree_le', { ascending: false });
  return ((data ?? []) as { endpoint: string; appareil: string | null; cree_le: string }[])
    .map((a) => ({ endpoint: a.endpoint, nom: a.appareil ?? 'Appareil', le: a.cree_le }));
}
