'use client';

/**
 * Les supports gardés sur ce téléphone (Cache Storage, lu par le service de l'appli quand il n'y a pas
 * de réseau). Un petit magasin partagé : chaque ligne l'écoute, sans effet ni état en double.
 */
export const CACHE_SUPPORTS = 'bureau-supports-v1';
export const CACHES_HORS_LIGNE = ['bureau-pages-v1', 'bureau-statique-v1', CACHE_SUPPORTS];
export const cleHorsLigne = (id: string) => `/hors-ligne/supports/${id}`;

type Etat = Map<string, string>; // id → version gardée (maj_le)
let etat: Etat = new Map();
let charge = false;
const ecouteurs = new Set<() => void>();
const prevenir = () => ecouteurs.forEach((e) => e());
const disponible = () => typeof window !== 'undefined' && 'caches' in window;

async function charger() {
  if (!disponible()) return;
  const cache = await caches.open(CACHE_SUPPORTS);
  const suivant: Etat = new Map();
  for (const requete of await cache.keys()) {
    const id = new URL(requete.url).pathname.split('/').pop();
    const reponse = await cache.match(requete);
    if (id && reponse) suivant.set(id, reponse.headers.get('X-Version') ?? '');
  }
  etat = suivant;
  prevenir();
}

export function abonner(ecouteur: () => void): () => void {
  ecouteurs.add(ecouteur);
  if (!charge) {
    charge = true;
    void charger();
  }
  return () => ecouteurs.delete(ecouteur);
}

/** La version gardée d'un support, « » s'il n'est pas sur ce téléphone, null côté serveur. */
export const versionGardee = (id: string) => etat.get(id) ?? '';

/** Télécharger le fichier et le garder sur ce téléphone. */
export async function garder(s: { id: string; nomFichier: string; typeMime: string | null; majLe: string }): Promise<void> {
  if (!disponible()) throw new Error('Ce navigateur ne sait pas garder de fichiers.');
  const lien = await fetch(`/supports/${s.id}?lien=1`, { cache: 'no-store' });
  if (!lien.ok) throw new Error('Le lien du fichier n’a pas pu être obtenu.');
  const { url } = (await lien.json()) as { url: string };
  const fichier = await fetch(url);
  if (!fichier.ok) throw new Error('Le fichier n’a pas pu être téléchargé.');
  const contenu = await fichier.blob();
  const cache = await caches.open(CACHE_SUPPORTS);
  await cache.put(cleHorsLigne(s.id), new Response(contenu, {
    headers: {
      'Content-Type': s.typeMime || contenu.type || 'application/octet-stream',
      'Content-Disposition': `inline; filename*=UTF-8''${encodeURIComponent(s.nomFichier)}`,
      'Content-Length': String(contenu.size),
      'X-Version': s.majLe,
    },
  }));
  etat = new Map(etat).set(s.id, s.majLe);
  prevenir();
}

export async function oublier(id: string): Promise<void> {
  if (!disponible()) return;
  await (await caches.open(CACHE_SUPPORTS)).delete(cleHorsLigne(id));
  const suivant = new Map(etat);
  suivant.delete(id);
  etat = suivant;
  prevenir();
}

/** À la connexion (déconnexion, changement de compte) : rien de l'ancienne session ne reste sur l'appareil. */
export async function toutOublier(): Promise<void> {
  if (!disponible()) return;
  await Promise.all(CACHES_HORS_LIGNE.map((nom) => caches.delete(nom)));
  etat = new Map();
  prevenir();
}
