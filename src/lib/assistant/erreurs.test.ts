import Anthropic from '@anthropic-ai/sdk';
import { describe, expect, it } from 'vitest';
import { MESSAGES_ERREUR, messageErreur } from './erreurs';

const erreur400 = (message: string) => new Anthropic.BadRequestError(400, { type: 'error', error: { type: 'invalid_request_error', message } }, message, new Headers());

describe('le message quand l’assistant ne peut pas répondre', () => {
  it('une clé sans espace de travail : la clé est mal réglée, pas une panne', () => {
    expect(messageErreur(erreur400('This API key is not scoped to a workspace, so this request must include the anthropic-workspace-id header'))).toBe(MESSAGES_ERREUR.reglage);
  });
  it('une clé refusée : la clé est mal réglée', () => {
    expect(messageErreur(new Anthropic.AuthenticationError(401, undefined, 'invalid x-api-key', new Headers()))).toBe(MESSAGES_ERREUR.reglage);
  });
  it('plus de crédits', () => {
    expect(messageErreur(erreur400('Your credit balance is too low to access the Anthropic API'))).toBe(MESSAGES_ERREUR.credits);
  });
  it('trop de demandes, ou une vraie panne', () => {
    expect(messageErreur(new Anthropic.RateLimitError(429, undefined, 'rate limited', new Headers()))).toBe(MESSAGES_ERREUR.occupe);
    expect(messageErreur(new Error('réseau'))).toBe(MESSAGES_ERREUR.panne);
  });
});
