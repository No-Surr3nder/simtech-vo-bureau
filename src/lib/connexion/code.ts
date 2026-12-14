import { z } from 'zod';

/**
 * Demande d'un code de connexion. La logique est séparée des services (base, mail) pour être
 * testée sans eux. Règles :
 * - même réponse que l'adresse soit connue ou non : on ne révèle pas qui est membre ;
 * - au plus LIMITE_DEMANDES demandes par adresse sur FENETRE_MS ;
 * - le compte de connexion se crée à la première demande d'un membre invité.
 */
export const LIMITE_DEMANDES = 5;
export const FENETRE_MS = 15 * 60 * 1000;
export const DUREE_CODE_MINUTES = 10;

export interface MembreConnu {
  id: string;
  userId: string | null;
  prenom: string;
  actif: boolean;
}

export interface ServicesCode {
  compterDemandesRecentes(email: string, fenetreMs: number): Promise<number>;
  noterDemande(email: string): Promise<void>;
  trouverMembre(email: string): Promise<MembreConnu | null>;
  creerCompte(email: string): Promise<string>;
  lierCompte(membreId: string, userId: string): Promise<void>;
  fabriquerCode(email: string): Promise<string>;
  envoyerCode(email: string, prenom: string, code: string): Promise<void>;
}

export type ResultatDemande =
  | { ok: true; email: string }
  | { ok: false; raison: 'adresse_invalide' | 'trop_de_demandes' | 'envoi_impossible' };

const schemaEmail = z.email();

export function normaliserEmail(brut: unknown): string | null {
  if (typeof brut !== 'string') return null;
  const email = brut.trim().toLowerCase();
  return schemaEmail.safeParse(email).success ? email : null;
}

export async function demanderCode(brut: unknown, services: () => ServicesCode): Promise<ResultatDemande> {
  const email = normaliserEmail(brut);
  if (!email) return { ok: false, raison: 'adresse_invalide' };

  const s = services();
  if ((await s.compterDemandesRecentes(email, FENETRE_MS)) >= LIMITE_DEMANDES) {
    return { ok: false, raison: 'trop_de_demandes' };
  }
  await s.noterDemande(email);

  const membre = await s.trouverMembre(email);
  if (!membre || !membre.actif) return { ok: true, email };

  if (!membre.userId) {
    const userId = await s.creerCompte(email);
    await s.lierCompte(membre.id, userId);
  }
  const code = await s.fabriquerCode(email);
  try {
    await s.envoyerCode(email, membre.prenom, code);
  } catch {
    return { ok: false, raison: 'envoi_impossible' };
  }
  return { ok: true, email };
}

export function codeValide(brut: unknown): string | null {
  if (typeof brut !== 'string') return null;
  const code = brut.replace(/\s+/g, '');
  return /^\d{6,10}$/.test(code) ? code : null;
}
