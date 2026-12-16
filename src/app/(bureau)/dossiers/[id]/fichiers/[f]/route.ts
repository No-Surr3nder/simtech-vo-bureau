import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { lireCheminFichier } from '@/lib/dossiers/fichiers';
import { sOuvreDansLAppli } from '@/lib/courrier/piece-format';
import { membreCourant } from '@/lib/membres/courant';
import { estDuBureau } from '@/lib/roles';
import { supabaseServeur } from '@/lib/supabase/serveur';

const SANS_CACHE = { 'Cache-Control': 'private, no-store' };

/** Ouvrir (ou « ?telecharger ») un fichier d'un dossier : un lien de 5 minutes, après vérification par la base. */
export async function GET(requete: NextRequest, ctx: RouteContext<'/dossiers/[id]/fichiers/[f]'>) {
  const { id, f } = await ctx.params;
  if (!z.uuid().safeParse(id).success || !z.uuid().safeParse(f).success) return new NextResponse('Introuvable', { status: 404, headers: SANS_CACHE });
  const moi = await membreCourant();
  if (!moi) return NextResponse.redirect(new URL('/connexion', requete.url));
  if (!estDuBureau(moi.role)) return new NextResponse('Réservé au bureau', { status: 403, headers: SANS_CACHE });
  const fichier = await lireCheminFichier(f);
  if (!fichier || fichier.dossier !== id) return new NextResponse('Ce fichier n’existe plus.', { status: 404, headers: SANS_CACHE });
  const supabase = await supabaseServeur();
  const ouvrir = sOuvreDansLAppli(fichier.type ?? '') && !requete.nextUrl.searchParams.has('telecharger');
  const { data, error } = await supabase.storage.from('dossiers').createSignedUrl(fichier.chemin, 300, ouvrir ? undefined : { download: fichier.nom });
  if (error || !data) return new NextResponse('Le fichier ne s’ouvre pas pour l’instant. Réessaie.', { status: 502, headers: SANS_CACHE });
  return NextResponse.redirect(data.signedUrl, { status: 303, headers: SANS_CACHE });
}
