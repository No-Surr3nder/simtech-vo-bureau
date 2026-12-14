import 'server-only';
import { cookies } from 'next/headers';
import { io } from 'next/cache';
import { createServerClient } from '@supabase/ssr';
import { envPublic } from '@/lib/env';

/** Client Supabase au nom de la personne connectée : la base applique ses droits (RLS). */
export async function supabaseServeur() {
  // Lire les cookies d'abord : c'est ce qui rend la page dynamique, avant tout le reste.
  const magasin = await cookies();
  // Supabase lit l'heure (Date.now) pour vérifier la session. Avec le préchargement partiel,
  // cookies() peut répondre pendant un rendu anticipé : io() repousse la suite à la vraie requête.
  await io();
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
