import { z } from 'zod';
import { repondre } from '@/lib/assistant/repondre';
import { repondreEnFlux } from '@/lib/assistant/route-flux';
import { LIMITES_ASSISTANT } from '@/lib/assistant/types';

export const maxDuration = 60;

const corps = z.object({
  question: z.string().trim().min(2).max(LIMITES_ASSISTANT.question),
  historique: z.array(z.object({ question: z.string().max(LIMITES_ASSISTANT.question), reponse: z.string().max(LIMITES_ASSISTANT.reponse) }))
    .max(LIMITES_ASSISTANT.historique).default([]),
});

/**
 * L'assistant : une question, une réponse en flux (une ligne JSON par évènement). Il lit l'appli
 * avec la connexion de la personne ; la base ne garde que le nombre de jetons, jamais le texte.
 */
export async function POST(requete: Request) {
  return repondreEnFlux(
    requete,
    (c) => (corps.safeParse(c).success ? null : 'Question vide ou trop longue.'),
    (ctx, c) => {
      const lu = corps.parse(c);
      return repondre({ ...ctx, question: lu.question, historique: lu.historique });
    },
  );
}
