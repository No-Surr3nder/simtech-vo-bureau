import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { lienDocument } from '@/lib/documents/lecture';
import { membreCourant } from '@/lib/membres/courant';

const SANS_CACHE = { 'Cache-Control': 'private, no-store' };

/** Ouvrir un document officiel : la base vérifie le droit, puis un lien de 5 minutes. « ?telecharger » le télécharge. */
export async function GET(requete: NextRequest, ctx: RouteContext<'/documents/[id]'>) {
  const { id } = await ctx.params;
  if (!z.uuid().safeParse(id).success) return new NextResponse('Introuvable', { status: 404, headers: SANS_CACHE });
  if (!(await membreCourant())) return NextResponse.redirect(new URL('/connexion', requete.url));
  const lien = await lienDocument(id, requete.nextUrl.searchParams.has('telecharger'));
  if (!lien) return new NextResponse('Ce document n’existe plus, ou tu n’y as pas accès.', { status: 404, headers: SANS_CACHE });
  return NextResponse.redirect(lien, { status: 303, headers: SANS_CACHE });
}
