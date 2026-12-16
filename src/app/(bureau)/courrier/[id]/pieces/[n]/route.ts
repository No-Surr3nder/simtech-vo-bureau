import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { fichierRange, lirePieceJointe } from '@/lib/courrier/piece-jointe';
import { dispositionFichier, sOuvreDansLAppli, TAILLE_MAX_DIRECTE } from '@/lib/courrier/piece-format';
import { membreCourant } from '@/lib/membres/courant';
import { estDuBureau } from '@/lib/roles';

export const maxDuration = 60;

const SANS_CACHE = { 'Cache-Control': 'private, no-store' };

/**
 * Ouvrir une pièce jointe d'un mail : lue dans la boîte à la demande. Un PDF ou une image s'ouvre
 * dans l'appli ; le reste se télécharge (jamais exécuté dans l'appli). « ?telecharger » la télécharge.
 */
export async function GET(requete: NextRequest, ctx: RouteContext<'/courrier/[id]/pieces/[n]'>) {
  const { id, n } = await ctx.params;
  const index = Number(n);
  if (!z.uuid().safeParse(id).success || !Number.isInteger(index) || index < 0 || index > 29) return new NextResponse('Introuvable', { status: 404, headers: SANS_CACHE });
  const moi = await membreCourant();
  if (!moi) return NextResponse.redirect(new URL('/connexion', requete.url));
  if (!estDuBureau(moi.role)) return new NextResponse('Réservé au bureau', { status: 403, headers: SANS_CACHE });
  try {
    // Déjà rangée dans le dossier : elle s'ouvre de là, sans relire la boîte (et quelle que soit sa taille).
    const rangee = await fichierRange(id, index);
    if (rangee) {
      const cible = new URL(`/dossiers/${rangee.dossier}/fichiers/${rangee.fichier}`, requete.url);
      if (requete.nextUrl.searchParams.has('telecharger')) cible.searchParams.set('telecharger', '');
      return NextResponse.redirect(cible, { status: 303, headers: SANS_CACHE });
    }
    const piece = await lirePieceJointe(moi, id, index, 'ouvrir');
    if ('erreur' in piece) return new NextResponse(piece.erreur, { status: piece.statut, headers: { ...SANS_CACHE, 'Content-Type': 'text/plain; charset=utf-8' } });
    // Plus lourde qu'annoncé (un mail lu en partie au relevé) : la page ne la renverrait pas.
    if (piece.contenu.length > TAILLE_MAX_DIRECTE) {
      return new NextResponse('Pièce lourde : range-la dans le dossier pour l’ouvrir.', { status: 413, headers: { ...SANS_CACHE, 'Content-Type': 'text/plain; charset=utf-8' } });
    }
    const ouvrir = sOuvreDansLAppli(piece.type) && !requete.nextUrl.searchParams.has('telecharger');
    return new NextResponse(new Uint8Array(piece.contenu), {
      headers: {
        ...SANS_CACHE,
        'Content-Type': ouvrir ? piece.type : 'application/octet-stream',
        'Content-Disposition': dispositionFichier(piece.nom, !ouvrir),
        'Content-Length': String(piece.contenu.length),
        'X-Content-Type-Options': 'nosniff',
      },
    });
  } catch (erreur) {
    console.error('Pièce jointe', erreur instanceof Error ? erreur.message : erreur);
    return new NextResponse('La boîte mail ne répond pas. Réessaie dans un instant.', { status: 502, headers: { ...SANS_CACHE, 'Content-Type': 'text/plain; charset=utf-8' } });
  }
}
