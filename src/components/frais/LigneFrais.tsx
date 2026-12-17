import Link from 'next/link';
import { Icone } from '@/components/Icone';
import { jourEtMois } from '@/lib/taches/dates';
import { libelleFrais } from '@/lib/frais/format';
import type { Frais } from '@/lib/frais/types';

const TON = { envoye: 'etat-attente', rembourse: 'etat-fini', refuse: 'etat-retard', don: 'etat-fini' } as const;
// Dans une liste, l'état tient en un mot ; la date du remboursement est sur la fiche.
const COURT = { envoye: 'En attente', rembourse: 'Remboursé', refuse: 'Non remboursé', don: 'Don' } as const;

/** Un frais dans une liste : montant et sorte, date et session, où il en est. */
export function LigneFrais({ frais: f, aujourdhui, avecPrenom = false, moi }: { frais: Frais; aujourdhui: string; avecPrenom?: boolean; moi: string }) {
  const sous = [avecPrenom ? (f.membre.id === moi ? 'Toi' : f.membre.prenom) : null, jourEtMois(f.le, aujourdhui), f.session?.titre,
    f.justificatif ? null : 'sans justificatif'].filter(Boolean).join(' · ');
  return (
    <li>
      <Link href={`/frais/${f.id}`} className="ligne">
        <span className="icone-support" aria-hidden="true"><Icone nom="euro" /></span>
        <span className="min-w-0 flex-1">
          <span className="block truncate font-semibold">{libelleFrais(f)}</span>
          <span className="block truncate text-sm text-doux">{sous}</span>
        </span>
        <span className={`etat ${TON[f.etat]}`}>{COURT[f.etat]}</span>
      </Link>
    </li>
  );
}
