import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';

/**
 * Un support gardé sur le téléphone est servi par le service de l'appli. Si la page arrive jusqu'ici
 * (service pas encore actif), on ouvre le fichier en ligne.
 */
export async function GET(requete: NextRequest, ctx: RouteContext<'/hors-ligne/supports/[id]'>) {
  const { id } = await ctx.params;
  if (!z.uuid().safeParse(id).success) return new NextResponse('Introuvable', { status: 404 });
  return NextResponse.redirect(new URL(`/supports/${id}`, requete.url), { status: 307, headers: { 'Cache-Control': 'no-store' } });
}
