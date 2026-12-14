import { describe, expect, it } from 'vitest';
import { cleEnOctets, possibilite, type Capacites } from './appareil';

const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 Version/18.1 Mobile/15E148 Safari/604.1';
const ANDROID = 'Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 Chrome/131.0 Mobile Safari/537.36';
const tout: Omit<Capacites, 'agent'> = { installe: false, serviceWorker: true, push: true, notification: true, permission: 'default' };

describe('possibilite', () => {
  it('sur iPhone, demande d’installer le Bureau sur l’écran d’accueil', () => {
    expect(possibilite({ ...tout, agent: IPHONE })).toBe('installer');
    expect(possibilite({ ...tout, agent: IPHONE, installe: true })).toBe('possible');
  });
  it('reconnaît un iPad qui se dit Mac', () => {
    expect(possibilite({ ...tout, agent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Version/18.1 Safari/605.1.15' }, 5)).toBe('installer');
  });
  it('Android : possible tout de suite, sauf si bloqué', () => {
    expect(possibilite({ ...tout, agent: ANDROID })).toBe('possible');
    expect(possibilite({ ...tout, agent: ANDROID, permission: 'denied' })).toBe('bloque');
  });
  it('navigateur sans notifications', () => {
    expect(possibilite({ ...tout, agent: ANDROID, push: false })).toBe('impossible');
  });
});

describe('cleEnOctets', () => {
  it('décode une clé base64url sans remplissage', () => {
    expect(Array.from(cleEnOctets('AQID_-8'))).toEqual([1, 2, 3, 255, 239]);
  });
});
