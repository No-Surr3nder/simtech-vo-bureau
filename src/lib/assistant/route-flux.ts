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

export interface Contexte { cle: string; moi: Membre; banque: boolean; emettre: (e: EvenementAssistant) => void; signal: AbortSignal }

/**
 * Le chemin commun des routes de l'assistant : la personne connectée, la clé, l'état (marche,
 * plafond, limite du jour), puis la réponse en flux (une ligne JSON par évènement) et le compte des
 * jetons. La base ne garde que les nombres, jamais le texte.
 */
export async function repondreEnFlux(requete: Request, verifier: (corps: unknown) => string | null, executer: (ctx: Contexte, corps: unknown) => Promise<Jetons>): Promise<Response> {
  const moi = await membreCourant();
  if (!moi) return refus('Reconnecte-toi pour utiliser l’assistant.', 401);
  const corps: unknown = await requete.json().catch(() => null);
  const invalide = verifier(corps);
  if (invalide) return refus(invalide, 400);
  const cle = cleAssistant();
  if (!cle) return refus('L’assistant n’est pas encore branché : il manque sa clé (Réglages › Assistant).');

  const supabase = await supabaseServeur();
  const { data: etat, error } = await supabase.rpc('assistant_etat');
  if (error) return refus('L’assistant ne répond pas pour l’instant. Réessaie dans un instant.');
  const e = etat as { possible: boolean; raison: string | null; banque?: boolean };
  if (!e.possible) return refus(RAISONS[e.raison ?? ''] ?? 'L’assistant n’est pas disponible pour l’instant.');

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
      try {
        jetons = await executer({ cle, moi, banque: e.banque === true, emettre, signal: requete.signal }, corps);
      } catch (erreur) {
        console.error('Assistant', erreur instanceof Error ? erreur.message : erreur);
        emettre({ type: 'erreur', texte: 'L’assistant ne répond pas pour l’instant. Réessaie dans un instant.' });
      }
      if (jetons && jetons.entree + jetons.sortie > 0) {
        const { error: note } = await supabase.rpc('noter_assistant', {
          p_entree: jetons.entree, p_sortie: jetons.sortie, p_cache_lu: jetons.cacheLu, p_cache_ecrit: jetons.cacheEcrit, p_cout_micro_usd: coutMicroUsd(jetons),
        });
        if (note) console.error('Compte de l’assistant', note.message);
      }
      try {
        controleur.close();
      } catch {
        // déjà fermé
      }
    },
  });
  return new Response(flux, { headers: ENTETES });
}
