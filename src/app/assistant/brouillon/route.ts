import { z } from 'zod';
import { proposerReponse } from '@/lib/assistant/brouillon';
import { repondreEnFlux } from '@/lib/assistant/route-flux';

export const maxDuration = 60;

const corps = z.object({ mail: z.uuid() });

/**
 * « Proposer une réponse » : le brouillon de réponse à un mail de contact@, en flux. Seulement à la
 * demande (le bouton) : rien ne tourne tout seul, rien n'est envoyé.
 */
export async function POST(requete: Request) {
  return repondreEnFlux(
    requete,
    (c) => (corps.safeParse(c).success ? null : 'Mail inconnu.'),
    (ctx, c) => proposerReponse({ ...ctx, mail: corps.parse(c).mail }),
  );
}
