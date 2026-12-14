import Link from 'next/link';
import { TitreSection } from '@/components/Elements';
import { AnnulerParAvoir } from '@/components/avoirs/AnnulerParAvoir';
import { ApercuPdf } from '@/components/devis/ApercuPdf';
import { LIBELLES_STATUT_AVOIR, type AvoirResume } from '@/lib/avoirs/types';
import { detailQuantite, euros, montant, quantite } from '@/lib/devis/calcul';
import { historiqueFacture } from '@/lib/factures/format';
import { LIBELLES_STATUT_FACTURE, type Facture, type StatutFacture } from '@/lib/factures/types';
import { dateLongue } from '@/lib/pdf/format';
import { ActionsFactureValidee } from './ActionsFactureValidee';

interface Props {
  facture: Facture;
  dossier: { id: string; titre: string; responsable: string | null };
  clientNom: string;
  personnePublique: boolean;
  peutAgir: boolean;
  contacts: { nom: string; email: string }[];
  messageParDefaut: string;
  moi: string;
  aujourdhui: string;
  /** L'avoir qui annule (ou va annuler) cette facture. */
  avoir: AvoirResume | null;
}

const TON: Record<StatutFacture, string> = {
  brouillon: 'etat-attente', premier_avis: 'etat-attente', validee: 'etat-attente', envoyee: 'etat-neutre', payee: 'etat-fini', annulee: 'etat-neutre',
};
const QUAND = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Paris' });

/** Une facture validée : figée, numérotée, son PDF rangé. On l'envoie, puis on note le paiement. */
export function VueFactureValidee({ facture: f, dossier, clientNom, personnePublique, peutAgir, contacts, messageParDefaut, moi, aujourdhui, avoir }: Props) {
  const pdf = `/factures/${f.id}/pdf?v=${encodeURIComponent(f.majLe)}`;
  return (
    <div className="ecran-devis">
      <div className="devis-saisie">
        <Link href={`/dossiers/${dossier.id}`} className="retour">‹ Dossier</Link>
        <p className="meta flex flex-wrap items-center gap-x-2 gap-y-1">
          <span className="font-mono text-[12.5px]">Facture {f.numero}</span>
          <span aria-hidden="true">·</span>
          <span className={`etat ${TON[f.statut]}`}>{f.statut === 'validee' ? 'Validée, à envoyer' : LIBELLES_STATUT_FACTURE[f.statut]}</span>
        </p>
        <h1 className="titre-page mt-1">{clientNom}</h1>
        <p className="meta mt-0.5">{f.objet}{f.total !== null ? ` · ${euros(f.total)}` : ''}{f.echeance && f.statut !== 'payee' ? ` · échéance le ${dateLongue(f.echeance)}` : ''}</p>

        {f.statut === 'payee' && (
          <p className="bandeau-succes mt-4">Payée le {f.payeeLe ? dateLongue(f.payeeLe) : ''}{f.paiement ? ` (${f.paiement})` : ''}. <Link href={`/dossiers/${dossier.id}`} className="font-semibold underline underline-offset-2">Clore le dossier</Link></p>
        )}
        {f.statut === 'annulee' && (
          <p className="bandeau-clos mt-4">
            Facture annulée{avoir?.numero ? ` par l’avoir ${avoir.numero}` : ' par un avoir'}. Elle garde son numéro.
            {avoir && <> <Link href={`/avoirs/${avoir.id}`} className="font-semibold underline underline-offset-2">Voir l’avoir</Link></>}
          </p>
        )}
        {f.statut !== 'annulee' && avoir && (
          <p className="bandeau-avis mt-4">
            Un avoir est en préparation pour annuler cette facture ({LIBELLES_STATUT_AVOIR[avoir.statut]}).{' '}
            <Link href={`/avoirs/${avoir.id}`} className="font-semibold underline underline-offset-2">Voir l’avoir</Link>
          </p>
        )}

        <ActionsFactureValidee
          facture={{ id: f.id, numero: f.numero ?? '', statut: f.statut, envoyeeLe: f.envoyeeLe, envoyeePar: f.envoyeePar, envoyeeA: f.envoyeeA, echeance: f.echeance }}
          peutAgir={peutAgir} responsable={dossier.responsable} personnePublique={personnePublique} contacts={contacts} messageParDefaut={messageParDefaut} aujourdhui={aujourdhui}
        />

        {peutAgir && !avoir && f.statut !== 'annulee' && <AnnulerParAvoir facture={f.id} numero={f.numero ?? ''} />}

        <TitreSection>Lignes</TitreSection>
        <div className="carte table-devis">
          {f.lignes.map((l) => {
            const m = montant(quantite(l), l.prix);
            return (
              <div key={l.ordre} className="flex items-start justify-between gap-4 border-b border-[var(--trait)] px-4 py-3">
                <span className="min-w-0">
                  <b className="block font-semibold leading-snug">{l.libelle}</b>
                  <span className="block text-sm text-doux">{[detailQuantite(l), l.prix !== null ? `${euros(l.prix)} l’unité` : null, l.detail].filter(Boolean).join(' · ')}</span>
                </span>
                <span className="shrink-0 font-semibold tabular-nums">{m === null ? '—' : euros(m)}</span>
              </div>
            );
          })}
          <div className="total-devis"><span>Net à payer</span><b>{f.total === null ? '—' : euros(f.total)}</b></div>
        </div>

        <TitreSection>Historique</TitreSection>
        <ol className="liste historique-devis">
          {historiqueFacture(f, moi).map((e) => (
            <li key={e.cle} className="ligne">
              <span className="point-historique" aria-hidden="true" />
              <span className="min-w-0 flex-1">
                <b className="block font-semibold">{e.titre}</b>
                {e.detail && <span className="block text-sm text-doux">{e.detail}</span>}
              </span>
              <time dateTime={e.le} className="shrink-0 text-sm text-doux">{QUAND.format(new Date(e.le))}</time>
            </li>
          ))}
        </ol>

        <TitreSection>Le PDF</TitreSection>
        <div className="carte flex flex-wrap items-center justify-between gap-3 p-4">
          <span className="min-w-0">
            <b className="block font-semibold">{f.pdfEmpreinte ? 'Rangé pour de bon' : 'Rangé à la première ouverture'}</b>
            <span className="block text-sm text-doux">
              {f.pdfEmpreinte
                ? <>Empreinte SHA-256 <span className="font-mono">{f.pdfEmpreinte.slice(0, 10)}…{f.pdfEmpreinte.slice(-6)}</span> : vérifiée à chaque ouverture. À garder 10 ans.</>
                : 'Il sera rangé avec son empreinte dès qu’on l’ouvre.'}
            </span>
          </span>
          <span className="flex gap-2">
            <a href={pdf} target="_blank" rel="noopener" className="bouton bouton-secondaire bouton-petit">Voir</a>
            <a href={`${pdf}&telecharger`} className="bouton bouton-secondaire bouton-petit">Télécharger</a>
          </span>
        </div>
      </div>
      <ApercuPdf pdf={pdf} version={f.majLe} />
    </div>
  );
}
