import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { membreCourant } from '@/lib/membres/courant';
import { estDuBureau } from '@/lib/roles';
import { nomFichierVcard, vcard } from '@/lib/repertoire/format';
import { lirePersonne } from '@/lib/repertoire/lecture';

const SANS_CACHE = { 'Cache-Control': 'private, no-store' };

/** La fiche à ajouter aux contacts du téléphone (vCard). Le bureau seul ; sans la note du bureau. */
export async function GET(requete: NextRequest, ctx: RouteContext<'/repertoire/[id]/vcard'>) {
  const { id } = await ctx.params;
  if (!z.uuid().safeParse(id).success) return new NextResponse('Introuvable', { status: 404, headers: SANS_CACHE });
  const moi = await membreCourant();
  if (!moi) return NextResponse.redirect(new URL('/connexion', requete.url));
  if (!estDuBureau(moi.role)) return new NextResponse('Réservé au bureau.', { status: 403, headers: SANS_CACHE });
  const personne = await lirePersonne(id);
  if (!personne) return new NextResponse('Cette personne n’est plus dans le répertoire.', { status: 404, headers: SANS_CACHE });
  return new NextResponse(vcard(personne), {
    headers: {
      ...SANS_CACHE,
      'Content-Type': 'text/vcard; charset=utf-8',
      'Content-Disposition': `attachment; filename="${nomFichierVcard(personne)}"`,
    },
  });
}
