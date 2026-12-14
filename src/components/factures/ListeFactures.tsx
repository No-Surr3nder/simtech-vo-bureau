import Link from 'next/link';
import { euros } from '@/lib/devis/calcul';
import { depuis } from '@/lib/dossiers/format';
import { LIBELLES_STATUT_FACTURE, type FactureResume, type StatutFacture } from '@/lib/factures/types';

const TON: Record<StatutFacture, 'attente' | 'neutre' | 'fini'> = {
  brouillon: 'attente', premier_avis: 'attente', validee: 'attente', envoyee: 'neutre', payee: 'fini', annulee: 'neutre',
};

/** Les factures d'un dossier ou d'un client : numéro, objet, montant, où elle en est (échue en rouge). */
export function ListeFactures({ factures, aujourdhui }: { factures: (FactureResume & { dossierTitre?: string })[]; aujourdhui: string }) {
  return (
    <ul className="liste">
      {factures.map((f) => {
        const echue = f.statut === 'envoyee' && f.echeance !== null && f.echeance < aujourdhui;
        return (
          <li key={f.id}>
            <Link href={`/factures/${f.id}`} className="ligne ligne-devis">
              <span className="min-w-0 flex-1">
                <b className="font-semibold">{f.numero ? `Facture ${f.numero}` : 'Facture en brouillon'}</b>
                <span className="block truncate text-sm text-doux">{f.dossierTitre ? `${f.dossierTitre} · ` : ''}{f.objet} · modifiée {depuis(f.majLe, aujourdhui)}</span>
              </span>
              <span className="grid justify-items-end gap-1">
                <span className="montant-devis">{f.total === null ? '—' : euros(f.total)}</span>
                <span className={`etat ${echue ? 'etat-retard' : `etat-${TON[f.statut]}`}`}>{echue ? 'Échue' : LIBELLES_STATUT_FACTURE[f.statut]}</span>
              </span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
