import Link from 'next/link';
import { Icone } from '@/components/Icone';
import { repondrePresenceAction } from '@/lib/agenda/actions';
import { quand } from '@/lib/agenda/format';
import type { Evenement } from '@/lib/agenda/types';

/** Sur l'accueil : une réunion proche où tu n'as pas dit si tu viens, avec les deux réponses. */
export function LigneReponse({ evenement, aujourdhui }: { evenement: Evenement; aujourdhui: string }) {
  return (
    <li className="ligne-tache">
      <span className="case-agenda" aria-hidden="true"><Icone nom="agenda" className="size-3.5" /></span>
      <Link href={`/agenda/${evenement.id}`} className="min-w-0 flex-1">
        <span className="block font-semibold">{evenement.titre} : tu viens ?</span>
        <span className="block text-sm text-doux">{quand(evenement, aujourdhui)}</span>
      </Link>
      <span className="flex shrink-0 gap-1.5">
        <form action={repondrePresenceAction.bind(null, evenement.id, true)}><button type="submit" className="bouton bouton-principal bouton-petit">Oui</button></form>
        <form action={repondrePresenceAction.bind(null, evenement.id, false)}><button type="submit" className="bouton bouton-secondaire bouton-petit">Non</button></form>
      </span>
    </li>
  );
}
