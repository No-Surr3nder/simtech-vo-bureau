import { NextResponse, type NextRequest } from 'next/server';
import { createServerClient } from '@supabase/ssr';

/**
 * Avant chaque page : rafraîchit la session Supabase et renvoie vers /connexion qui n'est
 * pas connecté. Ce n'est qu'un premier filtre : chaque page revérifie le membre, et la base
 * applique ses propres règles.
 */
export async function proxy(requete: NextRequest) {
  let reponse = NextResponse.next({ request: requete });
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const cle = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  let connecte = false;

  if (url && cle) {
    const supabase = createServerClient(url, cle, {
      cookies: {
        getAll: () => requete.cookies.getAll(),
        setAll: (aPoser) => {
          aPoser.forEach(({ name, value }) => requete.cookies.set(name, value));
          reponse = NextResponse.next({ request: requete });
          aPoser.forEach(({ name, value, options }) => reponse.cookies.set(name, value, options));
        },
      },
    });
    try {
      const { data } = await supabase.auth.getClaims();
      connecte = Boolean(data?.claims?.sub);
    } catch {
      connecte = false;
    }
  }

  const chemin = requete.nextUrl.pathname;
  // Le flux de calendrier est lu par l'appli du téléphone, sans session : le jeton du lien fait foi.
  // La tâche du soir est appelée par Vercel, avec son propre secret (CRON_SECRET).
  const libre = chemin === '/connexion' || chemin === '/sortie' || chemin.startsWith('/calendrier/') || chemin.startsWith('/cron/') || chemin.startsWith('/apercu');
  if (!connecte && !libre) {
    const cible = requete.nextUrl.clone();
    cible.pathname = '/connexion';
    cible.search = '';
    return NextResponse.redirect(cible);
  }
  if (connecte && chemin === '/connexion') {
    const cible = requete.nextUrl.clone();
    cible.pathname = '/';
    cible.search = '';
    return NextResponse.redirect(cible);
  }
  return reponse;
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico|icon.svg|manifest.webmanifest|sw.js|.*\\.(?:svg|png|jpg|jpeg|webp|ico|woff2?)$).*)'],
};
