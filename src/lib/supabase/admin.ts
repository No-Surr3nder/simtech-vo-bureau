import 'server-only';
import { createClient } from '@supabase/supabase-js';
import { envPublic, envServeur } from '@/lib/env';

/**
 * Client à pleins pouvoirs, réservé à la plomberie de la connexion (créer le compte,
 * fabriquer le code). Jamais pour lire ou écrire des données métier : celles-ci passent
 * par supabaseServeur(), au nom de la personne, sous le contrôle des règles de la base.
 */
export function supabaseAdmin() {
  return createClient(envPublic().url, envServeur().cleSecrete, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
