import Link from 'next/link';
import { Icone } from '@/components/Icone';
import { libelleDepense } from '@/lib/depenses/format';
import type { Depense } from '@/lib/depenses/types';
import { jourEtMois } from '@/lib/taches/dates';

/** Une dépense dans une liste : montant et fournisseur, ce que c'est et la date, payée ou non. */
export function LigneDepense({ depense: d, aujourdhui }: { depense: Depense; aujourdhui: string }) {
  const sous = [d.objet, jourEtMois(d.le, aujourdhui), d.justificatif ? null : 'sans facture'].filter(Boolean).join(' · ');
  return (
    <li>
      <Link href={`/depenses/${d.id}`} className="ligne">
        <span className="icone-support" aria-hidden="true"><Icone nom="euro" /></span>
        <span className="min-w-0 flex-1">
          <span className="block truncate font-semibold">{libelleDepense(d)}</span>
          <span className="block truncate text-sm text-doux">{sous}</span>
        </span>
        <span className={`etat ${d.payeeLe ? 'etat-fini' : 'etat-attente'}`}>{d.payeeLe ? 'Payée' : 'À payer'}</span>
      </Link>
    </li>
  );
}
