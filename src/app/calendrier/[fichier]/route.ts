import { createClient } from '@supabase/supabase-js';
import { genererIcs, type LigneFlux } from '@/lib/agenda/ics';
import { envPublic, urlAppli } from '@/lib/env';

const FICHIER = /^([0-9a-f]{48})\.ics$/;

/**
 * Le flux lu par l'appli de calendrier du téléphone, sans session : le jeton du lien est
 * la seule clé. La base vérifie qu'il appartient à un membre du bureau toujours actif ;
 * sinon le calendrier revient vide (on ne dit pas si le lien a existé).
 */
export async function GET(_requete: Request, contexte: RouteContext<'/calendrier/[fichier]'>) {
  const { fichier } = await contexte.params;
  const jeton = FICHIER.exec(fichier)?.[1];
  if (!jeton) return new Response('Introuvable', { status: 404 });

  const { url, cle } = envPublic();
  const supabase = createClient(url, cle, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } });
  const { data, error } = await supabase.rpc('flux_calendrier', { p_jeton: jeton });
  if (error) {
    console.error('Flux de calendrier', error.code, error.message);
    return new Response('Le calendrier n’est pas disponible pour l’instant.', { status: 503, headers: { 'retry-after': '600' } });
  }
  return new Response(genererIcs((data ?? []) as LigneFlux[], urlAppli()), {
    headers: {
      'content-type': 'text/calendar; charset=utf-8',
      'content-disposition': 'inline; filename="bureau-simtech-vo.ics"',
      'cache-control': 'private, no-store',
    },
  });
}
