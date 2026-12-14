/** Ce que cet appareil permet, avant de proposer d'activer les notifications. */
export type Possibilite = 'possible' | 'installer' | 'impossible' | 'bloque';

export interface Capacites {
  agent: string;
  /** Ouvert depuis l'écran d'accueil (appli installée). */
  installe: boolean;
  serviceWorker: boolean;
  push: boolean;
  notification: boolean;
  permission: NotificationPermission | null;
}

export const estIphoneOuIpad = (agent: string, pointsDeContact = 0) =>
  /iPhone|iPad|iPod/.test(agent) || (/Macintosh/.test(agent) && pointsDeContact > 1);

/**
 * Sur iPhone, Apple ne donne les notifications web qu'aux applis installées sur l'écran
 * d'accueil (iOS 16.4 et après) : on le dit avant tout le reste.
 */
export function possibilite(c: Capacites, pointsDeContact = 0): Possibilite {
  if (estIphoneOuIpad(c.agent, pointsDeContact) && !c.installe) return 'installer';
  if (!c.serviceWorker || !c.push || !c.notification) return 'impossible';
  if (c.permission === 'denied') return 'bloque';
  return 'possible';
}

/** La clé publique d'envoi, du format texte (base64url) au format attendu par le navigateur. */
export function cleEnOctets(base64url: string): Uint8Array<ArrayBuffer> {
  const base64 = (base64url + '='.repeat((4 - (base64url.length % 4)) % 4)).replace(/-/g, '+').replace(/_/g, '/');
  const brut = atob(base64);
  const octets = new Uint8Array(new ArrayBuffer(brut.length));
  for (let i = 0; i < brut.length; i += 1) octets[i] = brut.charCodeAt(i);
  return octets;
}
