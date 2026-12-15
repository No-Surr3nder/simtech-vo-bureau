import Link from 'next/link';
import { TitreSection } from '@/components/Elements';
import { liensItineraire } from '@/lib/deplacement/calcul';
import { blocJour, horaire } from '@/lib/agenda/format';
import { debutSession, equipeEnPhrase, surPlace } from '@/lib/sessions/format';
import type { Session } from '@/lib/sessions/types';

/** Sur l'accueil d'un formateur : la prochaine session, en grand, avec de quoi y aller. */
export function CarteProchaineSession({ session: s, moi, aujourdhui, supports = 0 }: { session: Session; moi: string; aujourdhui: string; supports?: number }) {
  const jour = blocJour(s.jour < aujourdhui ? aujourdhui : s.jour);
  const itineraire = s.point ? liensItineraire(s.point.lat, s.point.lon).google
    : s.lieu && !/^https?:\/\//i.test(s.lieu) ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(s.lieu)}` : null;
  const h = horaire(s);
  return (
    <>
      <TitreSection lien={{ href: '/sessions', libelle: 'Toutes tes sessions' }}>Ta prochaine session</TitreSection>
      <div className="carte prochaine-session">
        <Link href={`/sessions/${s.id}`} className="flex items-start gap-3.5">
          <span className="bloc-jour" aria-hidden="true"><small>{jour.semaine}</small><b>{jour.numero}</b></span>
          <span className="min-w-0 flex-1">
            <span className="block text-[17px] font-semibold leading-snug">{s.titre}</span>
            <span className="mt-0.5 block text-doux">{debutSession(s, aujourdhui)}{h && s.heureFin ? ` · fin ${horaire({ heureDebut: s.heureFin, heureFin: null })}` : ''}</span>
            {s.lieu && <span className="mt-0.5 block truncate text-doux">{s.lieu}</span>}
          </span>
        </Link>
        <p className="equipe-session">{equipeEnPhrase(s.equipe, moi)}. {surPlace(s.equipe, moi)}</p>
        <div className="mt-3 flex flex-wrap gap-2">
          {itineraire && <a href={itineraire} target="_blank" rel="noopener noreferrer" className="bouton bouton-principal">Itinéraire</a>}
          {supports > 0 && <Link href={`/sessions/${s.id}#supports`} className="bouton bouton-secondaire">Supports · {supports}</Link>}
          <Link href={`/sessions/${s.id}`} className="bouton bouton-secondaire">Voir la session</Link>
        </div>
      </div>
    </>
  );
}
