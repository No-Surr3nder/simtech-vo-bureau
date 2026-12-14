import 'server-only';
import { supabaseAdmin } from '@/lib/supabase/admin';
import { envoyerMail, gabarit } from '@/lib/mail';
import { DUREE_CODE_MINUTES, type ServicesCode } from './code';

/** Les vrais services de la demande de code : Supabase (compte, code) et le mail de l'asso. */
export function servicesCode(): ServicesCode {
  const admin = supabaseAdmin();
  return {
    async compterDemandesRecentes(email, fenetreMs) {
      const depuis = new Date(Date.now() - fenetreMs).toISOString();
      const { count, error } = await admin.from('demandes_code').select('id', { count: 'exact', head: true }).eq('email', email).gte('le', depuis);
      if (error) throw error;
      return count ?? 0;
    },
    async noterDemande(email) {
      const { error } = await admin.from('demandes_code').insert({ email });
      if (error) throw error;
    },
    async trouverMembre(email) {
      const { data, error } = await admin.from('membres').select('id, user_id, prenom, actif').eq('email', email).maybeSingle();
      if (error) throw error;
      return data ? { id: data.id, userId: data.user_id, prenom: data.prenom, actif: data.actif } : null;
    },
    async creerCompte(email) {
      const { data, error } = await admin.auth.admin.createUser({ email, email_confirm: true });
      if (!error && data.user) return data.user.id;
      // Le compte existe déjà (lien perdu) : on le retrouve.
      const { data: liste, error: e2 } = await admin.auth.admin.listUsers({ page: 1, perPage: 1000 });
      if (e2) throw e2;
      const existant = liste.users.find((u) => u.email?.toLowerCase() === email);
      if (!existant) throw error ?? new Error('Compte introuvable');
      return existant.id;
    },
    async lierCompte(membreId, userId) {
      const { error } = await admin.from('membres').update({ user_id: userId }).eq('id', membreId);
      if (error) throw error;
    },
    async fabriquerCode(email) {
      const { data, error } = await admin.auth.admin.generateLink({ type: 'magiclink', email });
      if (error) throw error;
      const code = data.properties?.email_otp;
      if (!code) throw new Error('Code non fourni par Supabase');
      return code;
    },
    async envoyerCode(email, prenom, code) {
      const texte = [
        `Bonjour ${prenom},`,
        `Voici ton code pour ouvrir le Bureau SimTech-VO : ${code}`,
        `Il est valable ${DUREE_CODE_MINUTES} minutes. Si tu n'as rien demandé, ignore ce mail.`,
      ];
      await envoyerMail({
        a: email,
        sujet: `Ton code SimTech-VO : ${code}`,
        texte: texte.join('\n\n'),
        html: gabarit([texte[0], 'Voici ton code pour ouvrir le Bureau SimTech-VO :'], code, [texte[2]]),
      });
    },
  };
}
