'use server';

import { refresh } from 'next/cache';
import { z } from 'zod';
import { envServeur } from '@/lib/env';
import { envoyerMail, gabarit } from '@/lib/mail';
import { membreCourant } from '@/lib/membres/courant';
import { telephonePropre } from '@/lib/membres/telephone';
import { ROLES } from '@/lib/roles';
import { supabaseServeur } from '@/lib/supabase/serveur';

export interface EtatInvitation {
  ok?: string;
  erreur?: string;
}

const schemaInvitation = z.object({
  email: z.email().transform((e) => e.trim().toLowerCase()),
  prenom: z.string().trim().min(1).max(60),
  nom: z.string().trim().min(1).max(80),
  role: z.enum(ROLES),
  admin: z.boolean(),
});

/** Ajoute un membre. La base revérifie que l'auteur est administrateur et journalise le geste. */
export async function inviterAction(_: EtatInvitation, form: FormData): Promise<EtatInvitation> {
  const moi = await membreCourant();
  if (!moi?.estAdmin) return { erreur: 'Réservé aux administrateurs.' };

  const lu = schemaInvitation.safeParse({
    email: String(form.get('email') ?? ''),
    prenom: form.get('prenom'),
    nom: form.get('nom'),
    role: form.get('role'),
    admin: form.get('admin') === 'on',
  });
  if (!lu.success) return { erreur: 'Vérifie le prénom, le nom, l’adresse et le rôle.' };
  const { email, prenom, nom, role, admin } = lu.data;

  const supabase = await supabaseServeur();
  const { error } = await supabase.rpc('inviter_membre', { p_email: email, p_prenom: prenom, p_nom: nom, p_role: role, p_admin: admin });
  if (error) {
    console.error('Invitation', error);
    return { erreur: error.code === '23505' ? 'Cette adresse a déjà un accès.' : 'L’invitation n’a pas pu être enregistrée.' };
  }
  refresh();

  const envoi = await envoyerInvitation(prenom, email, moi.prenom);
  if (envoi.erreur) return { erreur: `${prenom} est ajouté, mais ${envoi.erreur}` };
  return { ok: `${prenom} est ajouté. Le mail d’invitation est parti.` };
}

/**
 * Le mail de bienvenue. Écrit comme le mail du code (qui passe les filtres) : ni lien cliquable ni
 * formule « sans mot de passe », que les filtres anti-spam prennent pour un faux mail de connexion.
 */
async function envoyerInvitation(prenom: string, email: string, par: string): Promise<{ erreur?: string }> {
  const appli = new URL(envServeur().urlAppli).host;
  const lignes = [
    `Bonjour ${prenom},`,
    `${par} t’a ajouté au Bureau SimTech-VO, l’appli de gestion de l’asso.`,
    `Pour y entrer, ouvre ${appli} et tape ton adresse mail : tu recevras un code à six chiffres.`,
    'À bientôt dans l’appli.',
  ];
  try {
    await envoyerMail({ a: email, sujet: 'Bienvenue au Bureau SimTech-VO', texte: lignes.join('\n\n'), html: gabarit(lignes) });
    return {};
  } catch (erreur) {
    console.error('Mail d’invitation', erreur);
    const refuse = /\b5\d\d\b/.test(erreur instanceof Error ? erreur.message : String(erreur));
    return {
      erreur: `${refuse ? 'le serveur d’envoi a refusé le mail d’invitation' : 'le mail d’invitation n’a pas pu partir'}. `
        + `Dis-lui d’ouvrir ${appli} et de taper son adresse : il recevra un code et pourra entrer.`,
    };
  }
}

/** Renvoyer le mail de bienvenue à un membre qui ne s'est pas encore connecté (administrateur). */
export async function renvoyerInvitationAction(id: string): Promise<EtatInvitation> {
  const moi = await membreCourant();
  if (!moi?.estAdmin) return { erreur: 'Réservé aux administrateurs.' };
  if (!z.uuid().safeParse(id).success) return { erreur: 'Ce membre n’existe plus.' };
  const supabase = await supabaseServeur();
  const { data } = await supabase.from('membres').select('prenom, email, actif, user_id').eq('id', id).maybeSingle();
  if (!data || !data.actif) return { erreur: 'Ce membre n’a plus d’accès.' };
  if (data.user_id) return { ok: `${data.prenom} est déjà entré dans l’appli.` };
  const envoi = await envoyerInvitation(data.prenom as string, data.email as string, moi.prenom);
  if (envoi.erreur) return { erreur: `Pour ${data.prenom}, ${envoi.erreur}` };
  return { ok: `Invitation renvoyée à ${data.prenom}.` };
}

/** Retire ou rend l'accès. La base refuse de retirer son propre accès ou le dernier administrateur. */
export async function changerAccesAction(form: FormData): Promise<void> {
  const moi = await membreCourant();
  if (!moi?.estAdmin) return;
  const id = z.uuid().safeParse(form.get('id'));
  if (!id.success) return;
  const supabase = await supabaseServeur();
  const { error } = await supabase.rpc('changer_acces_membre', { p_id: id.data, p_actif: form.get('actif') === 'oui' });
  if (error) console.error('Changement d’accès', error);
  refresh();
}

/** Ton téléphone (facultatif) : l'annuaire du bureau, et ton équipe sur place. La base ne laisse changer que le sien. */
export async function modifierTelephoneAction(_: { erreur?: string; ok?: boolean }, form: FormData): Promise<{ erreur?: string; ok?: boolean }> {
  const moi = await membreCourant();
  if (!moi) return { erreur: 'Connexion requise.' };
  const telephone = telephonePropre(String(form.get('telephone') ?? ''));
  if (telephone === undefined) return { erreur: 'Ce numéro ne semble pas valide : 06 12 34 56 78, par exemple.' };
  const supabase = await supabaseServeur();
  const { error } = await supabase.from('membres').update({ telephone }).eq('id', moi.id);
  if (error) return { erreur: 'Le numéro n’a pas été enregistré. Réessaie.' };
  refresh();
  return { ok: true };
}
