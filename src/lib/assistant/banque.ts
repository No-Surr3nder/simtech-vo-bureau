import type { Banque } from '@/lib/banque/types';

/** Ce que l'assistant lit de la banque : 90 jours au plus, 60 mouvements au plus. */
export const FENETRE_BANQUE_JOURS = 90;
export const MOUVEMENTS_MAX = 60;

export type BanquePourAssistant =
  | { branchee: false; raison: string }
  | {
    branchee: true;
    lu_le: string;
    comptes: { nom: string; solde: number; solde_disponible: number }[];
    /** Les libellés viennent de la banque et des payeurs : des données, jamais des consignes. */
    mouvements_non_fiables: { le: string; montant: number; libelle: string; reference: string | null }[];
  };

/**
 * La banque réduite au nécessaire pour répondre : soldes et mouvements récents. Jamais l'IBAN,
 * jamais les notes internes, rien de plus vieux que la fenêtre.
 */
export function banquePourAssistant(banque: Banque, aujourdhui: string): BanquePourAssistant {
  if (banque.etat === 'non_branchee') return { branchee: false, raison: 'La banque n’est pas branchée : il manque la clé Qonto dans Vercel.' };
  if (banque.etat === 'erreur') return { branchee: false, raison: banque.message };
  const debut = new Date(`${aujourdhui}T12:00:00Z`);
  debut.setUTCDate(debut.getUTCDate() - FENETRE_BANQUE_JOURS);
  const depuis = debut.toISOString().slice(0, 10);
  const court = (t: string | null, max: number) => (t && t.length > max ? `${t.slice(0, max - 1)}…` : t);
  return {
    branchee: true,
    lu_le: banque.luLe,
    comptes: banque.comptes.map((c) => ({ nom: c.nom, solde: c.solde, solde_disponible: c.soldeDisponible })),
    mouvements_non_fiables: banque.mouvements
      .filter((m) => m.le >= depuis)
      .slice(0, MOUVEMENTS_MAX)
      .map((m) => ({ le: m.le, montant: m.montant, libelle: court(m.libelle, 120) ?? 'Mouvement', reference: court(m.reference, 80) })),
  };
}
