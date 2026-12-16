import type { EvenementAssistant } from './types';

/**
 * Lit la réponse en flux de l'assistant (une ligne JSON par évènement) et passe chaque évènement.
 * Rend vrai si la réponse s'est terminée par « fin » ou « erreur ».
 */
export async function lireEvenements(reponse: Response, surEvenement: (ev: EvenementAssistant) => void): Promise<boolean> {
  if (!reponse.body) return false;
  const lecteur = reponse.body.getReader();
  const decodeur = new TextDecoder();
  let reste = '';
  let fini = false;
  for (;;) {
    const { value, done } = await lecteur.read();
    if (done) break;
    reste += decodeur.decode(value, { stream: true });
    const lignes = reste.split('\n');
    reste = lignes.pop() ?? '';
    for (const ligne of lignes) {
      if (!ligne.trim()) continue;
      const ev = JSON.parse(ligne) as EvenementAssistant;
      if (ev.type === 'fin' || ev.type === 'erreur') fini = true;
      surEvenement(ev);
    }
  }
  return fini;
}
