import 'server-only';
import { cookies } from 'next/headers';
import { createServerClient } from '@supabase/ssr';
import { envPublic } from '@/lib/env';

/** Client Supabase au nom de la personne connectée : la base applique ses droits (RLS). */
export async function supabaseServeur() {
  // Lire les cookies d'abord : c'est ce qui rend la page dynamique, avant tout le reste.
  const magasin = await cookies();
  const { url, cle } = envPublic();
  return createServerClient(url, cle, {
    cookies: {
      getAll: () => magasin.getAll(),
      setAll: (aPoser) => {
        try {
          aPoser.forEach(({ name, value, options }) => magasin.set(name, value, options));
        } catch {
          // Appel depuis un composant serveur : le proxy rafraîchit la session à la requête suivante.
        }
      },
    },
  });
}
