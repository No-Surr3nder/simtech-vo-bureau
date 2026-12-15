import { liensItineraire } from '@/lib/deplacement/calcul';
import type { Session } from '@/lib/sessions/types';

/** Ouvrir le lieu dans l'appli de navigation du téléphone. Sans point calculé : une recherche du lieu. */
export function Itineraire({ session: s }: { session: Pick<Session, 'lieu' | 'point'> }) {
  if (s.point) {
    const liens = liensItineraire(s.point.lat, s.point.lon);
    return (
      <div className="liens-itineraire">
        <span className="text-sm text-doux">Itinéraire dans</span>
        <a href={liens.plans} target="_blank" rel="noopener noreferrer" className="bouton bouton-secondaire bouton-petit">Plans</a>
        <a href={liens.google} target="_blank" rel="noopener noreferrer" className="bouton bouton-secondaire bouton-petit">Google Maps</a>
        <a href={liens.waze} target="_blank" rel="noopener noreferrer" className="bouton bouton-secondaire bouton-petit">Waze</a>
      </div>
    );
  }
  if (!s.lieu || /^https?:\/\//i.test(s.lieu)) return null;
  return (
    <div className="liens-itineraire">
      <a href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(s.lieu)}`} target="_blank" rel="noopener noreferrer"
        className="bouton bouton-secondaire bouton-petit">Chercher le lieu sur une carte</a>
    </div>
  );
}
