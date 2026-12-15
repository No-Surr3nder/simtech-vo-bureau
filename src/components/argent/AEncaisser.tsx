import Link from 'next/link';
import { TitreSection } from '@/components/Elements';
import { enRetard } from '@/lib/banque/rapprochement';
import type { FactureAEncaisser, Rapprochement } from '@/lib/banque/types';
import { euros } from '@/lib/devis/calcul';
import { jourEtMois } from '@/lib/taches/dates';
import { MarquerPayee } from './MarquerPayee';

/** Les factures envoyées qui attendent leur paiement ; un virement qui semble les payer est proposé. */
export function AEncaisser({ factures, rapprochements, aujourdhui }: { factures: FactureAEncaisser[]; rapprochements: Rapprochement[]; aujourdhui: string }) {
  const total = factures.reduce((t, f) => t + f.total, 0);
  return (
    <>
      <TitreSection>À encaisser {factures.length > 0 && <span className="sous-titre">{euros(total)} · {factures.length} facture{factures.length > 1 ? 's' : ''}</span>}</TitreSection>
      {factures.length === 0 ? (
        <p className="carte p-4 text-doux">Rien à encaisser. Les factures envoyées arrivent ici jusqu’à leur paiement.</p>
      ) : (
        <ul className="liste">
          {factures.map((f) => {
            const r = rapprochements.find((x) => x.facture === f.id);
            const retard = enRetard(f, aujourdhui);
            return (
              <li key={f.id} className="ligne ligne-encaisser">
                <Link href={`/factures/${f.id}`} className="min-w-0 flex-1">
                  <span className="block truncate font-semibold">{euros(f.total)} · {f.client}</span>
                  <span className="block truncate text-sm text-doux">
                    <span className="reference">{f.numero}</span>
                    {/* L'échéance dit l'essentiel ; sans elle, la date d'envoi. */}
                    {f.echeance
                      ? <span className={retard ? 'ton-retard' : ''}> · {retard ? 'échue le' : 'échéance'} {jourEtMois(f.echeance, aujourdhui)}</span>
                      : f.envoyeeLe && ` · envoyée le ${jourEtMois(f.envoyeeLe.slice(0, 10), aujourdhui)}`}
                  </span>
                </Link>
                {r && (
                  <div className="virement-trouve">
                    <span className="min-w-0 flex-1 text-sm">
                      <b>Virement reçu le {jourEtMois(r.mouvement.le, aujourdhui)}</b>
                      <span className="block truncate text-doux">{r.certitude === 'reference' ? 'Il cite la facture' : 'Même montant'} · « {r.mouvement.libelle} »</span>
                    </span>
                    <MarquerPayee facture={f.id} le={r.mouvement.le} libelle={r.mouvement.libelle} />
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
