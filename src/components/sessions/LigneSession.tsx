import Link from 'next/link';
import { blocJour } from '@/lib/agenda/format';
import { debutSession } from '@/lib/sessions/format';
import type { Session } from '@/lib/sessions/types';

/** Une session dans la liste : le jour, le titre, quand et où. */
export function LigneSession({ session: s, aujourdhui }: { session: Session; aujourdhui: string }) {
  const jour = blocJour(s.jour < aujourdhui && (s.jourFin ?? s.jour) >= aujourdhui ? aujourdhui : s.jour);
  const sous = [s.annule ? 'Annulée' : debutSession(s, aujourdhui), s.client].filter(Boolean).join(' · ');
  return (
    <li className={`ligne-agenda ${s.annule ? 'annule' : ''} ${s.aConfirmer ? 'provisoire' : ''}`}>
      <Link href={`/sessions/${s.id}`} className="flex min-w-0 flex-1 items-center gap-3.5">
        <span className="bloc-jour" aria-hidden="true"><small>{jour.semaine}</small><b>{jour.numero}</b></span>
        <span className="min-w-0 flex-1">
          <span className="titre-agenda block truncate font-semibold">{s.titre}</span>
          <span className="block truncate text-sm text-doux">{sous}</span>
        </span>
        {s.responsable && !s.annule && <span className="etat etat-fini">Responsable</span>}
      </Link>
    </li>
  );
}
