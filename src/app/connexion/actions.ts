'use server';

import { redirect } from 'next/navigation';
import { codeValide, demanderCode, normaliserEmail } from '@/lib/connexion/code';
import { servicesCode } from '@/lib/connexion/services';
import { supabaseServeur } from '@/lib/supabase/serveur';

export interface EtatConnexion {
  etape: 'email' | 'code';
  email?: string;
  erreur?: string;
  info?: string;
}

const PANNE = 'Le Bureau ne répond pas. Réessaie dans un instant.';
const MESSAGES = {
  adresse_invalide: 'Cette adresse ne semble pas valide.',
  trop_de_demandes: 'Trop de demandes de code. Attends un quart d’heure.',
  envoi_impossible: 'Le mail n’a pas pu partir. Réessaie dans un instant.',
} as const;

export async function demanderCodeAction(_: EtatConnexion, form: FormData): Promise<EtatConnexion> {
  try {
    const resultat = await demanderCode(form.get('email'), servicesCode);
    if (!resultat.ok) return { etape: 'email', email: String(form.get('email') ?? ''), erreur: MESSAGES[resultat.raison] };
    return { etape: 'code', email: resultat.email, info: 'Si cette adresse a accès au Bureau, un code vient d’y partir.' };
  } catch (erreur) {
    console.error('Demande de code', erreur);
    return { etape: 'email', email: String(form.get('email') ?? ''), erreur: PANNE };
  }
}

export async function verifierCodeAction(_: EtatConnexion, form: FormData): Promise<EtatConnexion> {
  const email = normaliserEmail(form.get('email'));
  if (!email) return { etape: 'email', erreur: MESSAGES.adresse_invalide };
  const code = codeValide(form.get('code'));
  if (!code) return { etape: 'code', email, erreur: 'Le code fait 6 chiffres.' };

  try {
    const supabase = await supabaseServeur();
    const { error } = await supabase.auth.verifyOtp({ email, token: code, type: 'email' });
    if (error) return { etape: 'code', email, erreur: 'Code incorrect ou expiré. Demande-en un nouveau.' };
  } catch (erreur) {
    console.error('Vérification du code', erreur);
    return { etape: 'code', email, erreur: PANNE };
  }
  redirect('/');
}

export async function deconnexionAction(): Promise<void> {
  const supabase = await supabaseServeur();
  await supabase.auth.signOut();
  redirect('/connexion');
}
