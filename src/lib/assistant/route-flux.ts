import 'server-only';
import { cleAssistant } from '@/lib/env';
import { membreCourant, type Membre } from '@/lib/membres/courant';
import { supabaseServeur } from '@/lib/supabase/serveur';
import { coutMicroUsd, type Jetons } from './cout';
import type { EvenementAssistant } from './types';

const ENTETES = { 'Content-Type': 'application/x-ndjson; charset=utf-8', 'Cache-Control': 'private, no-store' };

const RAISONS: Record<string, string> = {
  arrete: 'L’assistant est arrêté pour l’instant (Réglages › Assistant).',
  plafond: 'Le plafond du mois est atteint : l’assistant reprend le mois prochain, ou quand un administrateur le relève.',
  jour: 'Tu as posé beaucoup de questions aujourd’hui : l’assistant reprend demain.',
};

/** Une seule réponse, faite d'une ligne : l'erreur, sans rien ouvrir. */
export const refus = (texte: string, status = 200) => new Response(`${JSON.stringify({ type: 'erreur', texte } satisfies EvenementAssistant)}\n`, { status, headers: ENTETES });

/**
 * Une question s'arrête d'elle-même avant que Vercel ne coupe la fonction (60 s) : ce qu'elle a coûté
 * est alors toujours noté, et le plafond du mois reste juste.
 */
const ECHEANCE_MS = 50_000;
const TROP_LONG = 'L’assistant a mis trop de temps. Pose une question plus précise, ou réessaie.';

export interface Contexte { cle: string; moi: Membre; banque: boolean; emettre: (e: EvenementAssistant) => void; signal: AbortSignal }

/**
 * Le chemin commun des routes de l'assistant : la personne connectée, la clé, l'état (marche,
 * plafond, limite du jour), puis la réponse en flux (une ligne JSON par évènement) et le compte des
 * jetons. La base ne garde que les nombres, jamais le texte.
 */
type Supabase = Awaited<ReturnType<typeof supabaseServeur>>;
interface Ouvert { moi: Membre; cle: string; banque: boolean; corps: unknown; supabase: Supabase }

/** Les contrôles communs : la personne connectée, la demande, la clé, l'état (marche, plafond, limite du jour). */
async function ouvrir(requete: Request, verifier: (corps: unknown) => string | null): Promise<Ouvert | { refus: string; status: number }> {
  const moi = await membreCourant();
  if (!moi) return { refus: 'Reconnecte-toi pour utiliser l’assistant.', status: 401 };
  const corps: unknown = await requete.json().catch(() => null);
  const invalide = verifier(corps);
  if (invalide) return { refus: invalide, status: 400 };
  const cle = cleAssistant();
  if (!cle) return { refus: 'L’assistant n’est pas encore branché : il manque sa clé (Réglages › Assistant).', status: 200 };
  const supabase = await supabaseServeur();
  const { data: etat, error } = await supabase.rpc('assistant_etat');
  if (error) return { refus: 'L’assistant ne répond pas pour l’instant. Réessaie dans un instant.', status: 200 };
  const e = etat as { possible: boolean; raison: string | null; banque?: boolean };
  if (!e.possible) return { refus: RAISONS[e.raison ?? ''] ?? 'L’assistant n’est pas disponible pour l’instant.', status: 200 };
  return { moi, cle, banque: e.banque === true, corps, supabase };
}

/** Compte les jetons d'une réponse : des nombres seulement. */
async function noter(supabase: Supabase, jetons: Jetons | null) {
  if (!jetons || jetons.entree + jetons.sortie === 0) return;
  const { error } = await supabase.rpc('noter_assistant', {
    p_entree: jetons.entree, p_sortie: jetons.sortie, p_cache_lu: jetons.cacheLu, p_cache_ecrit: jetons.cacheEcrit, p_cout_micro_usd: coutMicroUsd(jetons),
  });
  if (error) console.error('Compte de l’assistant', error.message);
}

/**
 * Une réponse d'un bloc (JSON) : pour une lecture qui rend des champs, pas du texte. Même contrôles
 * et même compte que le flux.
 */
export async function repondreEnJson<T>(requete: Request, verifier: (corps: unknown) => string | null, executer: (ctx: Omit<Contexte, 'emettre'>, corps: unknown) => Promise<{ resultat: T | null; erreur?: string; jetons: Jetons | null }>): Promise<Response> {
  const o = await ouvrir(requete, verifier);
  if ('refus' in o) return Response.json({ erreur: o.refus }, { status: o.status, headers: { 'Cache-Control': 'private, no-store' } });
  let sortie: { resultat: T | null; erreur?: string; jetons: Jetons | null };
  const echeance = AbortSignal.timeout(ECHEANCE_MS);
  try {
    sortie = await executer({ cle: o.cle, moi: o.moi, banque: o.banque, signal: AbortSignal.any([requete.signal, echeance]) }, o.corps);
    if (echeance.aborted && !sortie.resultat) sortie = { ...sortie, erreur: TROP_LONG };
  } catch (erreur) {
    console.error('Assistant', erreur instanceof Error ? erreur.message : erreur);
    sortie = { resultat: null, erreur: 'L’assistant ne répond pas pour l’instant. Réessaie dans un instant.', jetons: null };
  }
  await noter(o.supabase, sortie.jetons);
  return Response.json(sortie.resultat ? { resultat: sortie.resultat } : { erreur: sortie.erreur ?? 'L’assistant ne répond pas pour l’instant.' }, { headers: { 'Cache-Control': 'private, no-store' } });
}

export async function repondreEnFlux(requete: Request, verifier: (corps: unknown) => string | null, executer: (ctx: Contexte, corps: unknown) => Promise<Jetons>): Promise<Response> {
  const o = await ouvrir(requete, verifier);
  if ('refus' in o) return refus(o.refus, o.status);
  const { moi, cle, banque, corps, supabase } = o;

  const encodeur = new TextEncoder();
  const flux = new ReadableStream<Uint8Array>({
    async start(controleur) {
      const emettre = (ev: EvenementAssistant) => {
        try {
          controleur.enqueue(encodeur.encode(`${JSON.stringify(ev)}\n`));
        } catch {
          // La personne a fermé : on finit sans écrire.
        }
      };
      let jetons: Jetons | null = null;
      const echeance = AbortSignal.timeout(ECHEANCE_MS);
      try {
        jetons = await executer({ cle, moi, banque, emettre, signal: AbortSignal.any([requete.signal, echeance]) }, corps);
        if (echeance.aborted && !requete.signal.aborted) emettre({ type: 'erreur', texte: TROP_LONG });
      } catch (erreur) {
        console.error('Assistant', erreur instanceof Error ? erreur.message : erreur);
        emettre({ type: 'erreur', texte: 'L’assistant ne répond pas pour l’instant. Réessaie dans un instant.' });
      }
      await noter(supabase, jetons);
      try {
        controleur.close();
      } catch {
        // déjà fermé
      }
    },
  });
  return new Response(flux, { headers: ENTETES });
}
