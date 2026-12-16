import { z } from 'zod';
import { lireCeMail } from '@/lib/assistant/lecture';
import { repondreEnJson } from '@/lib/assistant/route-flux';

export const maxDuration = 60;

const corps = z.object({ mail: z.uuid() });

/** « Lire ce mail » : les renseignements du mail, d'un bloc, à la demande seulement. Rien n'est créé. */
export async function POST(requete: Request) {
  return repondreEnJson(
    requete,
    (c) => (corps.safeParse(c).success ? null : 'Mail inconnu.'),
    (ctx, c) => lireCeMail({ ...ctx, mail: corps.parse(c).mail }),
  );
}
