import 'server-only';
import { supabaseAdmin } from '@/lib/supabase/admin';
import type { Depot } from './releve';

/**
 * Le relevé écrit en base par des fonctions réservées au serveur (ranger_mails, noter_releve) :
 * c'est de la plomberie, faite au nom de personne. Les gestes du bureau sur un mail, eux, passent
 * par la personne connectée et les règles de la base.
 */
/**
 * `cle` : le nom du relevé (« INBOX », « ENVOYES » pour contact@ ; « perso:<membre>:INBOX »… pour une
 * boîte perso) ; `membre` : à qui appartient la boîte perso (vide pour contact@).
 */
export function depotCourrier(cle: string, membre: string | null = null): Depot {
  const admin = supabaseAdmin();
  return {
    async etat() {
      const { data, error } = await admin.rpc('etat_releve', { p_boite: cle });
      if (error) throw new Error(`État du relevé : ${error.message}`);
      const ligne = (data as { uid_validite: number; dernier_uid: number }[] | null)?.[0];
      return ligne ? { uidValidite: Number(ligne.uid_validite), dernierUid: Number(ligne.dernier_uid) } : null;
    },
    async ranger(mails) {
      const { data, error } = await admin.rpc('ranger_mails', { p_mails: mails, p_boite: membre });
      if (error) throw new Error(`Rangement des mails : ${error.message}`);
      const r = data as { ajoutes: number; ranges: number };
      return { ajoutes: r.ajoutes, ranges: r.ranges };
    },
    async noter(etat, erreur) {
      const { error } = await admin.rpc('noter_releve', {
        p_boite: cle, p_uid_validite: etat?.uidValidite ?? null, p_dernier_uid: etat?.dernierUid ?? null, p_erreur: erreur,
      });
      if (error) throw new Error(`Note du relevé : ${error.message}`);
    },
  };
}
