import { separateurDeJour } from '@/lib/messages/format';
import type { Categorie, Notification } from './types';

export interface SectionNotifications { titre: string; notifications: Notification[] }

/** Les notifications rangées par jour, la plus récente d'abord : « Aujourd'hui », « Hier », « Lundi 14 décembre ». */
export function sectionsParJour(notifications: Notification[], aujourdhui: string): SectionNotifications[] {
  const sections: SectionNotifications[] = [];
  for (const n of [...notifications].sort((a, b) => Date.parse(b.le) - Date.parse(a.le))) {
    const titre = separateurDeJour(n.le, aujourdhui);
    const derniere = sections.at(-1);
    if (derniere?.titre === titre) derniere.notifications.push(n);
    else sections.push({ titre, notifications: [n] });
  }
  return sections;
}

/** Sous le titre : le texte, et le nombre quand plusieurs messages se sont regroupés. */
export function detailNotification(n: Pick<Notification, 'categorie' | 'texte' | 'nombre'>): string | null {
  if (n.categorie === 'messages' && n.nombre > 1) return `${n.nombre} nouveaux messages · ${n.texte ?? ''}`.trim();
  if (n.categorie === 'taches' && n.nombre > 1) return `${n.nombre} mots · ${n.texte ?? ''}`.trim();
  if (n.categorie === 'dossiers' && n.nombre > 1) return `${n.nombre} notes · ${n.texte ?? ''}`.trim();
  if (n.categorie === 'courrier' && n.nombre > 1) return `${n.nombre} mails · ${n.texte ?? ''}`.trim();
  return n.texte;
}

/** « 3 nouveautés », pour la cloche et les lecteurs d'écran. */
export function libelleNonLues(nombre: number): string {
  if (nombre === 0) return 'Aucune nouveauté';
  return nombre === 1 ? '1 nouveauté' : `${nombre > 99 ? '99+' : nombre} nouveautés`;
}

/** Un lien de notification ne mène que dans le Bureau (jamais ailleurs, jamais « //site »). */
export function estLienInterne(lien: unknown): lien is string {
  return typeof lien === 'string' && /^\/[a-z0-9/_-]*$/.test(lien) && !lien.startsWith('//');
}

export interface ContenuPush { titre: string; corps: string; lien: string; etiquette: string; categorie: Categorie }

/**
 * Ce qui s'affiche sur l'écran verrouillé. L'étiquette fait remplacer la notification précédente
 * du même regroupement (une seule par discussion) au lieu d'en empiler.
 */
export function contenuPush(n: { notification: string; titre: string; texte: string | null; lien: string; nombre: number; regroupement: string | null; categorie?: Categorie }): ContenuPush {
  const categorie = n.categorie ?? (n.lien.startsWith('/messages') ? 'messages' : n.lien.startsWith('/agenda') ? 'agenda' : n.lien.startsWith('/dossiers') ? 'dossiers' : n.lien.startsWith('/courrier') ? 'courrier' : n.lien.startsWith('/frais') ? 'frais' : 'taches');
  return {
    titre: n.titre,
    corps: detailNotification({ categorie, texte: n.texte, nombre: n.nombre }) ?? '',
    lien: estLienInterne(n.lien) ? n.lien : '/',
    etiquette: n.regroupement ?? n.notification,
    categorie,
  };
}

/** Un nom lisible pour l'appareil qui reçoit les notifications : « iPhone », « Mac · Safari »… */
export function nomAppareil(agent: string): string {
  const systeme = /iPhone/.test(agent) ? 'iPhone' : /iPad/.test(agent) ? 'iPad' : /Android/.test(agent) ? 'Android'
    : /Macintosh|Mac OS X/.test(agent) ? 'Mac' : /Windows/.test(agent) ? 'PC Windows' : /Linux/.test(agent) ? 'Linux' : 'Appareil';
  if (systeme === 'iPhone' || systeme === 'iPad') return systeme;
  const navigateur = /Edg\//.test(agent) ? 'Edge' : /Firefox\//.test(agent) ? 'Firefox' : /Chrome\//.test(agent) ? 'Chrome' : /Safari\//.test(agent) ? 'Safari' : null;
  return navigateur ? `${systeme} · ${navigateur}` : systeme;
}

/**
 * Seuls les services de notification des navigateurs reçoivent nos envois : une adresse
 * « d'appareil » ne peut pas faire écrire le serveur ailleurs.
 */
export function estServicePush(adresse: string): boolean {
  let url: URL;
  try {
    url = new URL(adresse);
  } catch {
    return false;
  }
  if (url.protocol !== 'https:' || url.port !== '' || url.username || url.password) return false;
  const hote = url.hostname;
  return hote === 'fcm.googleapis.com' || hote === 'android.googleapis.com' || hote === 'web.push.apple.com'
    || hote.endsWith('.push.apple.com') || hote === 'updates.push.services.mozilla.com' || hote.endsWith('.notify.windows.com');
}
