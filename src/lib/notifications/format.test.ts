import { describe, expect, it } from 'vitest';
import { contenuPush, detailNotification, estLienInterne, estServicePush, libelleNonLues, nomAppareil, sectionsParJour } from './format';
import type { Notification } from './types';

const notif = (id: string, le: string, autre: Partial<Notification> = {}): Notification => ({
  id, categorie: 'taches', titre: 'Loïc t’a confié une tâche', texte: 'Relancer le SDIS', lien: `/taches/${id}`, nombre: 1, le, lue: false, ...autre,
});

describe('sectionsParJour', () => {
  it('range par jour de Paris, le plus récent d’abord', () => {
    const sections = sectionsParJour([
      notif('a', '2026-12-13T09:00:00Z'),
      notif('b', '2026-12-14T08:00:00Z'),
      notif('c', '2026-12-14T23:30:00Z'), // 0 h 30 le 15 à Paris
      notif('d', '2026-12-10T12:00:00Z'),
    ], '2026-12-15');
    expect(sections.map((s) => [s.titre, s.notifications.map((n) => n.id)])).toEqual([
      ['Aujourd’hui', ['c']], ['Hier', ['b']], ['Dimanche 13 décembre', ['a']], ['Jeudi 10 décembre', ['d']],
    ]);
  });
});

describe('detailNotification', () => {
  it('dit le nombre de messages regroupés', () => {
    expect(detailNotification({ categorie: 'messages', texte: 'Loïc : ok', nombre: 3 })).toBe('3 nouveaux messages · Loïc : ok');
    expect(detailNotification({ categorie: 'messages', texte: 'Loïc : ok', nombre: 1 })).toBe('Loïc : ok');
    expect(detailNotification({ categorie: 'taches', texte: 'Devis : vu', nombre: 2 })).toBe('2 mots · Devis : vu');
    expect(detailNotification({ categorie: 'agenda', texte: null, nombre: 1 })).toBeNull();
  });
});

describe('libelleNonLues', () => {
  it('parle comme une personne', () => {
    expect(libelleNonLues(0)).toBe('Aucune nouveauté');
    expect(libelleNonLues(1)).toBe('1 nouveauté');
    expect(libelleNonLues(4)).toBe('4 nouveautés');
    expect(libelleNonLues(250)).toBe('99+ nouveautés');
  });
});

describe('estLienInterne', () => {
  it('refuse tout ce qui sort du Bureau', () => {
    expect(estLienInterne('/taches/5f0c')).toBe(true);
    expect(estLienInterne('//exemple.fr')).toBe(false);
    expect(estLienInterne('https://exemple.fr')).toBe(false);
    expect(estLienInterne('/taches?x=1')).toBe(false);
    expect(estLienInterne(null)).toBe(false);
  });
});

describe('contenuPush', () => {
  it('donne une étiquette par regroupement, sinon par notification', () => {
    const base = { notification: 'n1', titre: 'Général', texte: 'Loïc : salut', lien: '/messages/abc', nombre: 2 };
    expect(contenuPush({ ...base, regroupement: 'fil:abc' })).toEqual({
      titre: 'Général', corps: '2 nouveaux messages · Loïc : salut', lien: '/messages/abc', etiquette: 'fil:abc', categorie: 'messages',
    });
    expect(contenuPush({ ...base, lien: '/agenda/e1', regroupement: null }).etiquette).toBe('n1');
    expect(contenuPush({ ...base, lien: 'https://exemple.fr', regroupement: null }).lien).toBe('/');
  });
});

describe('nomAppareil', () => {
  it('reconnaît les appareils courants', () => {
    expect(nomAppareil('Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 Version/18.1 Mobile/15E148 Safari/604.1')).toBe('iPhone');
    expect(nomAppareil('Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 Chrome/131.0 Mobile Safari/537.36')).toBe('Android · Chrome');
    expect(nomAppareil('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Version/18.1 Safari/605.1.15')).toBe('Mac · Safari');
    expect(nomAppareil('Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/131.0 Safari/537.36 Edg/131.0')).toBe('PC Windows · Edge');
  });
});

describe('estServicePush', () => {
  it('accepte les services des navigateurs', () => {
    expect(estServicePush('https://fcm.googleapis.com/fcm/send/abc')).toBe(true);
    expect(estServicePush('https://web.push.apple.com/QGx')).toBe(true);
    expect(estServicePush('https://updates.push.services.mozilla.com/wpush/v2/x')).toBe(true);
    expect(estServicePush('https://wns2-par02p.notify.windows.com/w/?token=x')).toBe(true);
  });
  it('refuse tout le reste', () => {
    expect(estServicePush('https://exemple.fr/push')).toBe(false);
    expect(estServicePush('http://fcm.googleapis.com/fcm/send/abc')).toBe(false);
    expect(estServicePush('https://fcm.googleapis.com.exemple.fr/x')).toBe(false);
    expect(estServicePush('https://fcm.googleapis.com:8443/x')).toBe(false);
    expect(estServicePush('https://moi@fcm.googleapis.com/x')).toBe(false);
    expect(estServicePush('pas une adresse')).toBe(false);
  });
});
