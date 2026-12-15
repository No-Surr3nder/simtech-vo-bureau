import { CATEGORIES_OPSFLOW, LISTE_CATEGORIES, LONGUEURS, ORIGINE_OPSFLOW, ORIGINE_SITE, type AbonneOpsflow, type CategorieOpsflow, type Comptes, type NotificationOpsflow } from './types';

export const estCategorie = (c: unknown): c is CategorieOpsflow => typeof c === 'string' && Object.hasOwn(CATEGORIES_OPSFLOW, c);

/** Les racines de la table partagée : un aperçu (préproduction) n'écrit jamais chez les vrais abonnés. */
export const racines = (envVercel: string | undefined) => {
  const p = envVercel === 'production' ? '' : 'apercu-';
  return { abonnes: `${p}opsflow-abonnes`, envois: `${p}opsflow-envois` };
};

/** Lien ouvert au toucher : une page publique du site ou OpsFlow, rien d'autre (jamais l'espace membres). */
export function lienValide(url: string) {
  try {
    const u = new URL(url);
    return u.protocol === 'https:' && (u.origin === ORIGINE_SITE || u.origin === ORIGINE_OPSFLOW) && !u.pathname.startsWith('/relecture');
  } catch { return false; }
}

/** « /veille/fiche » → https://simtech-vo.fr/veille/fiche ; « opsflow » → l'accueil d'OpsFlow. */
export function adresseDuLien(ouvre: string, chemin: string) {
  if (ouvre === 'opsflow') return `${ORIGINE_OPSFLOW}/`;
  const c = chemin.trim() || '/';
  return c.startsWith('https://') ? c : `${ORIGINE_SITE}${c.startsWith('/') ? '' : '/'}${c}`;
}

/** Formulaire → notification prête, ou la raison du refus. */
export function preparerEnvoi(d: { category?: string; title?: string; body?: string; ouvre?: string; lien?: string }): NotificationOpsflow | { erreur: string } {
  const title = (d.title ?? '').trim();
  const body = (d.body ?? '').trim();
  if (!estCategorie(d.category)) return { erreur: 'Choisis le sujet.' };
  if (!title || title.length > LONGUEURS.titre) return { erreur: `Un titre de ${LONGUEURS.titre} signes au plus.` };
  if (!body || body.length > LONGUEURS.texte) return { erreur: `Un texte de ${LONGUEURS.texte} signes au plus.` };
  const url = adresseDuLien(d.ouvre ?? 'site', d.lien ?? '/');
  if (!lienValide(url)) return { erreur: 'Le lien doit mener au site (hors espace membres) ou à OpsFlow.' };
  return { category: d.category, title, body, url };
}

/** Appareils abonnés, au total et par sujet. */
export function compter(abonnes: readonly Pick<AbonneOpsflow, 'categories'>[]): Comptes {
  const par = Object.fromEntries(LISTE_CATEGORIES.map((c) => [c, abonnes.filter((a) => a.categories.includes(c)).length]));
  return { total: abonnes.length, ...par } as Comptes;
}

/** Ce que reçoit le téléphone (le service d'OpsFlow l'affiche et le range). */
export const charge = (id: string, n: NotificationOpsflow, date: string) => JSON.stringify({ id, category: n.category, title: n.title, body: n.body, url: n.url, date });

const JOUR = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'long', timeZone: 'Europe/Paris' });
const HEURE = new Intl.DateTimeFormat('fr-FR', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'Europe/Paris' });
/** « 15 décembre à 18 h 02 ». */
export function quandEnvoi(iso: string) {
  const d = new Date(iso);
  const [h, m] = HEURE.format(d).split(':');
  return `${JOUR.format(d)} à ${Number(h)} h ${m}`;
}
