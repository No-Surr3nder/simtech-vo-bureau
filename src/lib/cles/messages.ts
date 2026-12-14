/**
 * Face ID, empreinte, Touch ID… : techniquement des « clés d'accès » (passkeys, WebAuthn).
 * Les erreurs viennent du navigateur ou de Supabase ; on les traduit en une phrase utile.
 */
export function messageErreurCle(erreur: unknown): string {
  const e = (erreur ?? {}) as { name?: string; code?: string; message?: string };
  const code = e.code ?? '';
  const nom = e.name ?? '';
  if (nom === 'NotAllowedError' || nom === 'AbortError' || code === 'webauthn_cancelled') {
    return 'C’est annulé. Tu peux réessayer, ou recevoir un code par mail.';
  }
  if (code === 'passkey_disabled') return 'Face ID n’est pas encore activé pour le Bureau. Reçois un code par mail.';
  if (code === 'webauthn_credential_not_found') return 'Ce téléphone n’est plus reconnu. Reçois un code, puis réactive Face ID dans les Réglages.';
  if (code === 'webauthn_credential_exists' || nom === 'InvalidStateError') return 'Face ID est déjà activé sur cet appareil.';
  if (code === 'too_many_passkeys') return 'Trop d’appareils enregistrés. Retires-en un dans les Réglages.';
  if (code === 'webauthn_challenge_expired' || code === 'webauthn_challenge_not_found') return 'Le délai est dépassé. Réessaie.';
  if (code === 'user_banned') return 'Ton accès au Bureau est fermé. Demande à un administrateur.';
  return 'Ça n’a pas marché. Réessaie, ou reçois un code par mail.';
}

/** Mémoire locale : cet appareil a une clé, donc on propose Face ID en premier. */
export const CLE_LOCALE = 'bureau-cle-active';
export const PROPOSITION_FERMEE = 'bureau-cle-proposition-fermee';

export function lireDrapeau(nom: string): boolean {
  try {
    return localStorage.getItem(nom) === 'oui';
  } catch {
    return false;
  }
}

export function poserDrapeau(nom: string, valeur: boolean): void {
  try {
    if (valeur) localStorage.setItem(nom, 'oui');
    else localStorage.removeItem(nom);
  } catch {
    // Navigation privée ou stockage bloqué : on s'en passe.
  }
}

/** L'appareil sait-il ouvrir avec Face ID, Touch ID, l'empreinte ou Windows Hello ? */
export async function appareilCompatible(): Promise<boolean> {
  try {
    if (typeof window === 'undefined' || !window.PublicKeyCredential) return false;
    return await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable();
  } catch {
    return false;
  }
}
