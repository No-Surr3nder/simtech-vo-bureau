import 'server-only';
import type { Lieu, Trajet } from './types';

/**
 * La Géoplateforme de l'IGN : géocodage (adresse → point) et itinéraire en voiture.
 * Service public français, sans clé ; on n'y envoie que le lieu cherché, jamais un nom de personne.
 */
const BASE = 'https://data.geopf.fr';
const DELAI_MS = 8000;

interface ReponseGeocodage {
  features?: { geometry: { coordinates: [number, number] }; properties: { label?: string; type?: string; context?: string; postcode?: string } }[];
}

const TYPES: Record<string, string> = { municipality: 'Commune', street: 'Rue', housenumber: 'Adresse', locality: 'Lieu-dit' };

export async function chercherLieux(texte: string, limite = 5): Promise<Lieu[]> {
  const q = texte.trim().slice(0, 200);
  if (q.length < 3) return [];
  const url = `${BASE}/geocodage/search?${new URLSearchParams({ q, limit: String(limite), autocomplete: '1', index: 'address' })}`;
  const reponse = await fetch(url, { signal: AbortSignal.timeout(DELAI_MS), headers: { accept: 'application/json' } });
  if (!reponse.ok) throw new Error(`Géocodage IGN : ${reponse.status}`);
  const donnees = (await reponse.json()) as ReponseGeocodage;
  return (donnees.features ?? []).map((f) => {
    const [lon, lat] = f.geometry.coordinates;
    const departement = f.properties.context?.split(',').slice(0, 2).map((s) => s.trim()).reverse().join(' (') ?? '';
    return {
      libelle: f.properties.label ?? q,
      detail: [TYPES[f.properties.type ?? ''] ?? 'Lieu', departement ? `${departement})` : ''].filter(Boolean).join(' · '),
      lon, lat,
    };
  });
}

/** Distance et durée en voiture, au plus rapide, d'un point à un autre. */
export async function calculerTrajet(depart: { lon: number; lat: number }, arrivee: { lon: number; lat: number }): Promise<Trajet> {
  const parametres = new URLSearchParams({
    resource: 'bdtopo-osrm', profile: 'car', optimization: 'fastest',
    start: `${depart.lon},${depart.lat}`, end: `${arrivee.lon},${arrivee.lat}`,
    distanceUnit: 'kilometer', timeUnit: 'minute', getSteps: 'false', geometryFormat: 'polyline',
  });
  const reponse = await fetch(`${BASE}/navigation/itineraire?${parametres}`, { signal: AbortSignal.timeout(DELAI_MS), headers: { accept: 'application/json' } });
  if (!reponse.ok) throw new Error(`Itinéraire IGN : ${reponse.status}`);
  const d = (await reponse.json()) as { distance?: number; duration?: number };
  if (typeof d.distance !== 'number' || typeof d.duration !== 'number') throw new Error('Itinéraire IGN : réponse incomplète');
  return { km: Math.round(d.distance * 10) / 10, minutes: Math.round(d.duration) };
}
