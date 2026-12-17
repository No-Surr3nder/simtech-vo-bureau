import Link from 'next/link';
import { TitreSection } from '@/components/Elements';
import { SupprimerPourDeBon } from '@/components/SupprimerPourDeBon';
import { euros } from '@/lib/devis/calcul';
import { retirerDepenseAction } from '@/lib/depenses/actions';
import { etatDepense } from '@/lib/depenses/format';
import { LIBELLES_DEPENSE, type Depense } from '@/lib/depenses/types';
import { jourEtMois } from '@/lib/taches/dates';
import { ReglerDepense } from './ReglerDepense';

interface Props { depense: Depense; aujourdhui: string; facture: string | null; aTelecharger: string | null; peutCorriger: boolean; nouvelle: boolean }

/** Une dépense ouverte : le montant, la facture, payée ou non ; la corriger ou la retirer (son auteur, le trésorier, un administrateur). */
export function VueDepense({ depense: d, aujourdhui, facture, aTelecharger, peutCorriger, nouvelle }: Props) {
  const pdf = d.justificatif?.endsWith('.pdf') ?? false;
  return (
    <div className="contenu contenu-etroit">
      <Link href="/depenses" className="retour">‹ Dépenses</Link>
      {nouvelle && <p className="bandeau-succes mt-3" role="status">Enregistrée. Elle est dans la compta ; le trésorier et les administrateurs sont prévenus.</p>}
      <p className="meta mt-3 flex items-center gap-2">
        <span className={`etat ${d.payeeLe ? 'etat-fini' : 'etat-attente'}`}>{etatDepense(d)}</span>
        <span>notée par {d.creePar.prenom}</span>
      </p>
      <h1 className="titre-page mt-1.5">{euros(d.montant)}</h1>
      <p className="mt-1 text-[15.5px]"><b>{d.fournisseur}</b> · {d.objet}</p>
      <p className="mt-0.5 text-doux">{LIBELLES_DEPENSE[d.categorie]} · facture du {jourEtMois(d.le, aujourdhui)}{d.reference ? ` · n° ${d.reference}` : ''}</p>
      {d.note && <p className="mt-2">{d.note}</p>}

      {peutCorriger && <div className="mt-5"><ReglerDepense depense={d.id} payee={Boolean(d.payeeLe)} /></div>}

      <TitreSection>Facture</TitreSection>
      {!d.justificatif ? (
        <p className="alerte">Sans facture{d.sansJustificatif ? ` : ${d.sansJustificatif}` : ''}</p>
      ) : facture ? (
        pdf ? <a href={facture} target="_blank" rel="noopener noreferrer" className="bouton bouton-secondaire">Ouvrir le PDF</a>
          : (
            <a href={facture} target="_blank" rel="noopener noreferrer" className="justificatif">
              {/* eslint-disable-next-line @next/next/no-img-element -- lien signé de 5 minutes, pas d'optimisation d'image */}
              <img src={facture} alt={`Facture : ${d.fournisseur}, ${euros(d.montant)}`} />
            </a>
          )
      ) : <p className="carte p-4 text-doux">La facture ne répond pas. Réessaie dans un instant.</p>}
      {aTelecharger && <p className="mt-3"><a href={aTelecharger} download className="bouton bouton-secondaire bouton-petit">Télécharger</a></p>}

      {peutCorriger && (
        <div className="mt-8 grid gap-4">
          <Link href={`/depenses/${d.id}/modifier`} className="lien-discret justify-self-start">Corriger la dépense</Link>
          <SupprimerPourDeBon quoi="cette dépense" explication="Une erreur, un doublon ? La dépense et sa facture sont retirées ; la compta l’annule par une écriture inverse."
            supprimer={retirerDepenseAction.bind(null, d.id)} />
        </div>
      )}
    </div>
  );
}
