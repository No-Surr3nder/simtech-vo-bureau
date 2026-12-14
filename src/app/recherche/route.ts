import { NextResponse, type NextRequest } from 'next/server';
import { membreCourant } from '@/lib/membres/courant';
import { rechercher } from '@/lib/recherche/lecture';

/** La recherche de la palette (⌘K). Jamais mise en cache : chacun a ses propres droits. */
export async function GET(requete: NextRequest) {
  const moi = await membreCourant();
  if (!moi) return NextResponse.json({ erreur: 'Connexion requise' }, { status: 401, headers: { 'Cache-Control': 'no-store' } });
  const q = requete.nextUrl.searchParams.get('q') ?? '';
  try {
    return NextResponse.json({ trouvailles: await rechercher(q) }, { headers: { 'Cache-Control': 'private, no-store' } });
  } catch (erreur) {
    console.error(erreur);
    return NextResponse.json({ erreur: 'La recherche ne répond pas.' }, { status: 503, headers: { 'Cache-Control': 'no-store' } });
  }
}
