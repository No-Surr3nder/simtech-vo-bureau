import Link from 'next/link';
import { Icone } from '@/components/Icone';
import { ReponsePresence } from './ReponsePresence';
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
      <ReponsePresence evenement={evenement.id} vient={null} allure="ligne" />
    </li>
  );
}
