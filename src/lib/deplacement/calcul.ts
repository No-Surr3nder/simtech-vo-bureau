import type { Zone } from './types';

/** La zone d'un trajet : la première dont la limite n'est pas atteinte (« moins de 50 km », etc.). */
export function zonePour(km: number, zones: Zone[]): Zone {
  const triees = [...zones].sort((a, b) => a.numero - b.numero);
  return triees.find((z) => z.jusqua_km === null || km < z.jusqua_km) ?? triees[triees.length - 1];
}

export function libelleZone(zone: Zone, zones: Zone[]): string {
  const triees = [...zones].sort((a, b) => a.numero - b.numero);
  const avant = triees[triees.indexOf(triees.find((z) => z.numero === zone.numero)!) - 1];
  if (!avant) return `moins de ${zone.jusqua_km} km`;
  if (zone.jusqua_km === null) return `plus de ${avant.jusqua_km} km`;
  return `${avant.jusqua_km} à ${zone.jusqua_km} km`;
}

/** « 2 h 36 », « 45 min ». */
export function duree(minutes: number): string {
  const m = Math.round(minutes);
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60);
  const r = m % 60;
  return r ? `${h} h ${String(r).padStart(2, '0')}` : `${h} h`;
}

export const MARGE_MINUTES = 15;

/**
 * L'heure de départ pour être à l'heure, arrondie aux 5 minutes d'avant, avec une marge.
 * Rend null s'il faudrait partir avant 4 h : mieux vaut dormir sur place la veille.
 */
export function heureDepart(heureDebut: string, minutesDeRoute: number, marge = MARGE_MINUTES): string | null {
  const [h, m] = heureDebut.split(':').map(Number);
  const depart = Math.floor((h * 60 + m - Math.ceil(minutesDeRoute) - marge) / 5) * 5;
  if (depart < 4 * 60) return null;
  const hh = Math.floor(depart / 60);
  const mm = depart % 60;
  return mm ? `${hh} h ${String(mm).padStart(2, '0')}` : `${hh} h`;
}

export interface CoutReel {
  /** Aller-retour × voitures × taux ; null tant que le taux n'est pas voté. */
  route: number | null;
  peages: number | null;
  nuitees: number;
  total: number | null;
  /** Le forfait facturé couvre-t-il les frais ? null si on ne peut pas le dire. */
  couvre: boolean | null;
}

export function coutReel(p: { km: number; voitures: number; tauxKm: number | null; peages: number | null; nuitees: number; prixNuitee: number; forfait: number }): CoutReel {
  const route = p.tauxKm === null ? null : arrondi(p.km * 2 * p.voitures * p.tauxKm);
  const nuitees = p.nuitees * p.prixNuitee;
  const total = route === null ? null : arrondi(route + (p.peages ?? 0) + nuitees);
  // Les nuitées sont facturées à part au SDIS : on compare le forfait à la route et aux péages.
  const couvre = route === null ? null : p.forfait >= route + (p.peages ?? 0);
  return { route, peages: p.peages, nuitees, total, couvre };
}

const arrondi = (n: number) => Math.round(n * 100) / 100;

const EUROS = new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR', maximumFractionDigits: 2, minimumFractionDigits: 0 });
/** « 350 € », « 516,4 € » : espace insécable, pour ne jamais couper le montant. */
export const euros = (n: number) => EUROS.format(n).replace(/\u202f/g, '\u00a0');

/** Les liens d'itinéraire vers les applis du téléphone, depuis la position de la personne. */
export function liensItineraire(lat: number, lon: number) {
  const point = `${lat.toFixed(6)},${lon.toFixed(6)}`;
  return {
    plans: `https://maps.apple.com/?daddr=${point}&dirflg=d`,
    google: `https://www.google.com/maps/dir/?api=1&destination=${point}&travelmode=driving`,
    waze: `https://waze.com/ul?ll=${point}&navigate=yes`,
  };
}
