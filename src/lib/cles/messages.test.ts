import { describe, expect, it } from 'vitest';
import { messageErreurCle } from './messages';

describe('messageErreurCle', () => {
  it('reconnaît une annulation du navigateur', () => {
    expect(messageErreurCle({ name: 'NotAllowedError' })).toMatch(/annulé/);
  });
  it('explique une clé inconnue', () => {
    expect(messageErreurCle({ code: 'webauthn_credential_not_found' })).toMatch(/plus reconnu/);
  });
  it('dit quand Face ID n’est pas activé côté Supabase', () => {
    expect(messageErreurCle({ code: 'passkey_disabled' })).toMatch(/pas encore activé/);
  });
  it('a toujours une phrase de repli', () => {
    expect(messageErreurCle(undefined)).toMatch(/Réessaie/);
    expect(messageErreurCle(new Error('x'))).toMatch(/Réessaie/);
  });
});
