import 'server-only';
import { cache } from 'react';
import { redirect } from 'next/navigation';
import { supabaseServeur } from '@/lib/supabase/serveur';
import { estDuBureau, type Role } from '@/lib/roles';

export interface Membre {
  id: string;
  prenom: string;
  nom: string;
  email: string;
  role: Role;
  estAdmin: boolean;
}

/** La personne connectée, si elle est membre actif. Lue une fois par requête. */
export const membreCourant = cache(async (): Promise<Membre | null> => {
  const supabase = await supabaseServeur();
  const { data: jeton } = await supabase.auth.getClaims();
  const uid = jeton?.claims?.sub;
  if (!uid) return null;
  const { data } = await supabase
    .from('membres')
    .select('id, prenom, nom, email, role, est_admin, actif')
    .eq('user_id', uid)
    .maybeSingle();
  if (!data || !data.actif) return null;
  return { id: data.id, prenom: data.prenom, nom: data.nom, email: data.email, role: data.role as Role, estAdmin: data.est_admin };
});

/** Pour toute page du Bureau : sans membre actif, on ressort. */
export async function exigerMembre(): Promise<Membre> {
  const membre = await membreCourant();
  if (!membre) redirect('/sortie?raison=acces');
  return membre;
}

/** Pages réservées au bureau (argent, dossiers…) : un formateur revient à l'accueil. */
export async function exigerBureau(): Promise<Membre> {
  const membre = await exigerMembre();
  if (!estDuBureau(membre.role)) redirect('/');
  return membre;
}
