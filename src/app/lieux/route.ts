import { NextResponse, type NextRequest } from 'next/server';
import { chercherLieux } from '@/lib/deplacement/ign';
import { membreCourant } from '@/lib/membres/courant';
import { estDuBureau } from '@/lib/roles';

/** Propositions de lieux pendant la saisie (« Tours » → Tours, Indre-et-Loire). Réservé au bureau. */
export async function GET(requete: NextRequest) {
  const moi = await membreCourant();
  if (!moi || !estDuBureau(moi.role)) return NextResponse.json({ lieux: [] }, { status: 403 });
  const texte = requete.nextUrl.searchParams.get('q') ?? '';
  try {
    return NextResponse.json({ lieux: await chercherLieux(texte) }, { headers: { 'cache-control': 'private, max-age=300' } });
  } catch (erreur) {
    console.error('Recherche de lieux', erreur);
    return NextResponse.json({ lieux: [], erreur: 'La recherche de lieux ne répond pas. Tape l’adresse, elle sera cherchée à l’enregistrement.' }, { status: 502 });
  }
}
