import { timingSafeEqual } from 'node:crypto';
import { NextResponse, type NextRequest } from 'next/server';
import { releverBanque } from '@/lib/banque/releve';
import { pousserNotifications } from '@/lib/notifications/pousser';
import { supabaseAdmin } from '@/lib/supabase/admin';

/** Le jeton est comparé en temps constant : on ne devine pas un secret à la vitesse de la réponse. */
function autorise(requete: NextRequest): boolean {
  const secret = process.env.CRON_SECRET;
  if (!secret || secret.length < 16) return false;
  const recu = Buffer.from(requete.headers.get('authorization') ?? '');
  const attendu = Buffer.from(`Bearer ${secret}`);
  return recu.length === attendu.length && timingSafeEqual(recu, attendu);
}

/**
 * Chaque soir (vercel.json) : les rappels de demain (réunions, formations, tâches à rendre), puis l'envoi de la file,
 * puis le relevé de la banque (gardée et rapprochée en compta). Appelé par Vercel avec CRON_SECRET, jamais par une personne.
 */
export async function GET(requete: NextRequest) {
  if (!autorise(requete)) return NextResponse.json({ erreur: 'Non autorisé' }, { status: 401 });
  const { data: rappels, error } = await supabaseAdmin().rpc('generer_rappels');
  if (error) {
    console.error('Rappels du soir', error);
    return NextResponse.json({ erreur: 'Rappels non créés' }, { status: 500 });
  }
  const envoi = await pousserNotifications();
  // Un relevé raté (Qonto absent, clé refusée) est noté dans la base et n'empêche pas les rappels.
  const banque = await releverBanque().catch((erreur: unknown) => {
    console.error('Relevé de la banque', erreur instanceof Error ? erreur.message : erreur);
    return { etat: 'erreur' as const, message: 'Relevé impossible' };
  });
  return NextResponse.json({ rappels, envoi, banque });
}
