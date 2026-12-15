import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { membreCourant } from '@/lib/membres/courant';
import { supabaseServeur } from '@/lib/supabase/serveur';
import { sOuvreDansLeNavigateur } from '@/lib/supports/format';
import { lireSupportPourOuvrir } from '@/lib/supports/lecture';

const SANS_CACHE = { 'Cache-Control': 'private, no-store' };

/**
 * Ouvrir un support : la base vérifie que la personne peut le voir (bureau, ou équipe d'une formation
 * qui l'a choisi), puis on l'envoie vers un lien du tiroir valable 5 minutes.
 * « ?lien=1 » rend ce lien en JSON, pour le garder sur le téléphone.
 */
export async function GET(requete: NextRequest, ctx: RouteContext<'/supports/[id]'>) {
  const { id } = await ctx.params;
  if (!z.uuid().safeParse(id).success) return new NextResponse('Introuvable', { status: 404, headers: SANS_CACHE });
  if (!(await membreCourant())) return NextResponse.redirect(new URL('/connexion', requete.url));
  const support = await lireSupportPourOuvrir(id);
  if (!support) return new NextResponse('Ce support n’existe plus, ou tu n’y as pas accès.', { status: 404, headers: SANS_CACHE });
  const telecharger = requete.nextUrl.searchParams.has('telecharger') || !sOuvreDansLeNavigateur(support.nomFichier, support.typeMime);
  const supabase = await supabaseServeur();
  const { data, error } = await supabase.storage.from('supports').createSignedUrl(support.chemin, 300, telecharger ? { download: support.nomFichier } : undefined);
  if (error || !data) {
    console.error('Lien d’un support', error);
    return new NextResponse('Le fichier ne répond pas. Réessaie dans un instant.', { status: 503, headers: SANS_CACHE });
  }
  if (requete.nextUrl.searchParams.get('lien') === '1') return NextResponse.json({ url: data.signedUrl }, { headers: SANS_CACHE });
  return NextResponse.redirect(data.signedUrl, { status: 303, headers: SANS_CACHE });
}
