'use server';

import { refresh } from 'next/cache';
import { z } from 'zod';
import { envServeur } from '@/lib/env';
import { envoyerMail, gabarit } from '@/lib/mail';
import { membreCourant } from '@/lib/membres/courant';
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

  try {
    const lien = `${envServeur().urlAppli}/connexion`;
    const lignes = [
      `Bonjour ${prenom},`,
      `${moi.prenom} t’a ouvert l’accès au Bureau SimTech-VO, l’appli de l’asso.`,
      `Pour entrer, va sur ${lien} avec cette adresse : ${email}. Tu recevras un code par mail. Pas de mot de passe à retenir.`,
    ];
    await envoyerMail({ a: email, sujet: 'Ton accès au Bureau SimTech-VO', texte: lignes.join('\n\n'), html: gabarit(lignes) });
  } catch (erreur) {
    console.error('Mail d’invitation', erreur);
    return { ok: `${prenom} est ajouté, mais le mail d’invitation n’a pas pu partir : préviens-le.` };
  }
  return { ok: `${prenom} est ajouté. Le mail d’invitation est parti.` };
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
