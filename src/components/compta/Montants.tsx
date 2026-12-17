import Link from 'next/link';
import { euros } from '@/lib/devis/calcul';
import { jourCourt, montantOuTiret } from '@/lib/compta/format';
import type { Ecriture, Poste } from '@/lib/compta/types';
import { JOURNAUX } from '@/lib/compta/types';

/** Un poste : numéro de compte, intitulé, montant (cliquable vers son grand livre). */
export function LignePoste({ poste, annee, fort = false }: { poste: Poste; annee: number; fort?: boolean }) {
  return (
    <li>
      <Link href={`/compta/comptes/${poste.compte}?annee=${annee}`} className="rang-compta">
        <span className="numero-compte">{poste.compte}</span>
        <span className="min-w-0 flex-1 truncate">{poste.libelle}</span>
        <span className={`montant ${fort ? 'font-bold' : ''}`}>{euros(poste.montant)}</span>
      </Link>
    </li>
  );
}

export function LigneTotal({ libelle, montant }: { libelle: string; montant: number }) {
  return (
    <li className="rang-compta rang-total">
      <span className="min-w-0 flex-1">{libelle}</span>
      <span className="montant">{euros(montant)}</span>
    </li>
  );
}

/** Une écriture : son numéro, sa date, son libellé, ses lignes au débit et au crédit. */
export function CarteEcriture({ ecriture: e, annee }: { ecriture: Ecriture; annee: number }) {
  return (
    <article id={`e${e.numero}`} className={`carte ecriture ${e.annulee ? 'annulee' : ''}`}>
      <header className="ecriture-tete">
        <span className="numero-ecriture">N° {e.numero}</span>
        <span className="min-w-0 flex-1">
          <b className="block truncate">{e.libelle}</b>
          <span className="block text-sm text-doux">
            {jourCourt(e.le)} · {JOURNAUX[e.journal] ?? e.journal}{e.pieceRef ? ` · ${e.pieceRef}` : ''}
          </span>
        </span>
        {e.annulee && <span className="etat etat-neutre">Contre-passée</span>}
        {e.contrepassation && <span className="etat etat-neutre">Contre-passation</span>}
      </header>
      <ul>
        {e.lignes.map((l) => (
          <li key={l.id}>
            <Link href={`/compta/comptes/${l.compte}?annee=${annee}`} className="rang-ecriture">
              <span className="numero-compte">{l.compte}</span>
              <span className="min-w-0 flex-1 truncate text-doux">{l.tiersLibelle ?? l.libelle ?? ''}</span>
              <span className="montant">{l.debit ? montantOuTiret(l.debit) : ''}</span>
              <span className="montant">{l.credit ? montantOuTiret(l.credit) : ''}</span>
            </Link>
          </li>
        ))}
      </ul>
    </article>
  );
}
