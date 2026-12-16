import Anthropic from '@anthropic-ai/sdk';

/** Ce que la personne lit quand l'assistant ne peut pas répondre : la vraie cause, en clair. */
export const MESSAGES_ERREUR = {
  cle: 'L’assistant n’est pas encore branché : il manque sa clé (Réglages › Assistant).',
  reglage: 'La clé de l’assistant est mal réglée : un administrateur doit la refaire dans un espace de travail de la Console Claude.',
  credits: 'Les crédits de l’assistant sont épuisés pour ce mois-ci.',
  occupe: 'L’assistant est très demandé en ce moment. Réessaie dans une minute.',
  panne: 'L’assistant ne répond pas pour l’instant. Réessaie dans un instant.',
  refus: 'Je ne peux pas répondre à cette demande.',
} as const;

export function messageErreur(erreur: unknown): string {
  if (erreur instanceof Anthropic.AuthenticationError || erreur instanceof Anthropic.PermissionDeniedError) return MESSAGES_ERREUR.reglage;
  if (erreur instanceof Anthropic.RateLimitError) return MESSAGES_ERREUR.occupe;
  if (erreur instanceof Anthropic.PaymentRequiredError) return MESSAGES_ERREUR.credits;
  if (erreur instanceof Anthropic.BadRequestError) {
    if (/credit/i.test(erreur.message)) return MESSAGES_ERREUR.credits;
    // Une clé sans espace de travail, ou d'une autre organisation : c'est la clé, pas une panne.
    if (/workspace|api key/i.test(erreur.message)) return MESSAGES_ERREUR.reglage;
  }
  return MESSAGES_ERREUR.panne;
}
