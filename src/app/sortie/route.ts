import { NextResponse, type NextRequest } from 'next/server';
import { supabaseServeur } from '@/lib/supabase/serveur';

/** Ferme la session puis renvoie vers la connexion, avec la raison à afficher. */
export async function GET(requete: NextRequest) {
  const raison = requete.nextUrl.searchParams.get('raison') === 'acces' ? 'acces' : 'sortie';
  try {
    const supabase = await supabaseServeur();
    await supabase.auth.signOut();
  } catch {
    // Déjà déconnecté ou Supabase injoignable : on renvoie quand même vers la connexion.
  }
  return NextResponse.redirect(new URL(`/connexion?raison=${raison}`, requete.url));
}
