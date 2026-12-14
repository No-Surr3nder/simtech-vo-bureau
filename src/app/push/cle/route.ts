import { NextResponse } from 'next/server';
import { membreCourant } from '@/lib/membres/courant';
import { clesEnvoi } from '@/lib/notifications/cles';
import { supabaseAdmin } from '@/lib/supabase/admin';

/** La clé publique d'envoi, que le téléphone donne à son service de notifications pour s'abonner. */
export async function GET() {
  const moi = await membreCourant();
  if (!moi) return NextResponse.json({ erreur: 'Connexion requise' }, { status: 401 });
  try {
    const { publique } = await clesEnvoi(supabaseAdmin());
    return NextResponse.json({ cle: publique }, { headers: { 'Cache-Control': 'private, max-age=3600' } });
  } catch (erreur) {
    console.error(erreur);
    return NextResponse.json({ erreur: 'Les notifications ne sont pas disponibles pour le moment.' }, { status: 503 });
  }
}
