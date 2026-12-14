import Link from 'next/link';
import { euros } from '@/lib/devis/calcul';
import { LIBELLES_STATUT, type DevisResume, type StatutDevis } from '@/lib/devis/types';
import { depuis } from '@/lib/dossiers/format';

const TON: Record<StatutDevis, 'attente' | 'neutre' | 'fini'> = {
  brouillon: 'attente', premier_avis: 'attente', valide: 'neutre', envoye: 'neutre', accepte: 'fini', refuse: 'neutre', annule: 'neutre',
};

/** Les devis d'un dossier, ou de tous les dossiers d'un client : numéro, objet, montant, où il en est. */
export function ListeDevis({ devis, aujourdhui }: { devis: (DevisResume & { dossierTitre?: string })[]; aujourdhui: string }) {
  return (
    <ul className="liste">
      {devis.map((d) => (
        <li key={d.id}>
          <Link href={`/devis/${d.id}`} className="ligne ligne-devis">
            <span className="min-w-0 flex-1">
              <span className="flex items-baseline gap-2">
                <b className="font-semibold">{d.numero ? `Devis ${d.numero}` : 'Devis en brouillon'}</b>
              </span>
              <span className="block truncate text-sm text-doux">
                {d.dossierTitre ? `${d.dossierTitre} · ` : ''}{d.objet} · modifié {depuis(d.majLe, aujourdhui)}
              </span>
            </span>
            <span className="grid justify-items-end gap-1">
              <span className="montant-devis">{d.total === null ? '—' : euros(d.total)}</span>
              <span className={`etat etat-${TON[d.statut]}`}>{LIBELLES_STATUT[d.statut]}</span>
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
