import { z } from 'zod';
import { coutMicroUsd } from '@/lib/assistant/cout';
import { repondre } from '@/lib/assistant/repondre';
import { LIMITES_ASSISTANT, type EvenementAssistant } from '@/lib/assistant/types';
import { cleAssistant } from '@/lib/env';
import { membreCourant } from '@/lib/membres/courant';
import { supabaseServeur } from '@/lib/supabase/serveur';

export const maxDuration = 60;

const ENTETES = { 'Content-Type': 'application/x-ndjson; charset=utf-8', 'Cache-Control': 'private, no-store' };
const corps = z.object({
  question: z.string().trim().min(2).max(LIMITES_ASSISTANT.question),
  historique: z.array(z.object({ question: z.string().max(LIMITES_ASSISTANT.question), reponse: z.string().max(LIMITES_ASSISTANT.reponse) }))
    .max(LIMITES_ASSISTANT.historique).default([]),
});

const RAISONS: Record<string, string> = {
  arrete: 'L’assistant est arrêté pour l’instant (Réglages › Assistant).',
  plafond: 'Le plafond du mois est atteint : l’assistant reprend le mois prochain, ou quand un administrateur le relève.',
  jour: 'Tu as posé beaucoup de questions aujourd’hui : l’assistant reprend demain.',
};

/** Une seule réponse, faite d'une ligne : l'erreur, sans rien ouvrir. */
const refus = (texte: string, status = 200) => new Response(`${JSON.stringify({ type: 'erreur', texte } satisfies EvenementAssistant)}\n`, { status, headers: ENTETES });

/**
 * L'assistant : une question, une réponse en flux (une ligne JSON par évènement). Il lit l'appli
 * avec la connexion de la personne ; la base ne garde que le nombre de jetons, jamais le texte.
 */
export async function POST(requete: Request) {
  const moi = await membreCourant();
  if (!moi) return refus('Reconnecte-toi pour utiliser l’assistant.', 401);
  const lu = corps.safeParse(await requete.json().catch(() => null));
  if (!lu.success) return refus('Question vide ou trop longue.', 400);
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
      const jetons = await repondre({ cle, moi, banque: e.banque === true, question: lu.data.question, historique: lu.data.historique, emettre, signal: requete.signal });
      if (jetons.entree + jetons.sortie > 0) {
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
