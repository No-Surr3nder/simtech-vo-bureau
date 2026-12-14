import { timingSafeEqual } from 'node:crypto';
import { NextResponse, type NextRequest } from 'next/server';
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
 * Chaque soir (vercel.json) : les rappels de demain (réunions, formations, tâches à rendre),
 * puis l'envoi de la file. Appelé par Vercel avec CRON_SECRET, jamais par une personne.
 */
export async function GET(requete: NextRequest) {
  if (!autorise(requete)) return NextResponse.json({ erreur: 'Non autorisé' }, { status: 401 });
  const { data: rappels, error } = await supabaseAdmin().rpc('generer_rappels');
  if (error) {
    console.error('Rappels du soir', error);
    return NextResponse.json({ erreur: 'Rappels non créés' }, { status: 500 });
  }
  const envoi = await pousserNotifications();
  return NextResponse.json({ rappels, envoi });
}
