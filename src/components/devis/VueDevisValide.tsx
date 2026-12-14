import Link from 'next/link';
import { TitreSection } from '@/components/Elements';
import { detailQuantite, euros, montant, quantite } from '@/lib/devis/calcul';
import { historiqueDevis } from '@/lib/devis/format';
import { LIBELLES_STATUT, type Devis, type StatutDevis } from '@/lib/devis/types';
import { ActionsDevisValide } from './ActionsDevisValide';
import { ApercuPdf } from './ApercuPdf';

interface Props {
  devis: Devis;
  dossier: { id: string; titre: string; responsable: string | null };
  clientNom: string;
  formation: string | null;
  peutAgir: boolean;
  contacts: { nom: string; email: string }[];
  messageParDefaut: string;
  moi: string;
}

const TON: Record<StatutDevis, string> = {
  brouillon: 'etat-attente', premier_avis: 'etat-attente', valide: 'etat-attente', envoye: 'etat-neutre', accepte: 'etat-fini', refuse: 'etat-neutre', annule: 'etat-neutre',
};
const QUAND = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Paris' });

/** Un devis validé : figé, numéroté, son PDF rangé. On l'envoie, puis on note la réponse du client. */
export function VueDevisValide({ devis, dossier, clientNom, formation, peutAgir, contacts, messageParDefaut, moi }: Props) {
  const pdf = `/devis/${devis.id}/pdf?v=${encodeURIComponent(devis.majLe)}`;
  const historique = historiqueDevis(devis, moi);
  return (
    <div className="ecran-devis">
      <div className="devis-saisie">
        <Link href={`/dossiers/${dossier.id}`} className="retour">‹ Dossier</Link>
        <p className="meta flex flex-wrap items-center gap-x-2 gap-y-1">
          <span className="font-mono text-[12.5px]">Devis {devis.numero}</span>
          <span aria-hidden="true">·</span>
          <span className={`etat ${TON[devis.statut]}`}>{devis.statut === 'valide' ? 'Validé, à envoyer' : LIBELLES_STATUT[devis.statut]}</span>
        </p>
        <h1 className="titre-page mt-1">{clientNom}</h1>
        <p className="meta mt-0.5">{devis.objet}{formation ? ` · ${formation}` : ''}</p>

        {devis.statut === 'accepte' && (
          <p className="bandeau-succes mt-4">Accepté. Le dossier est passé à l’étape Formation. <Link href={`/dossiers/${dossier.id}`} className="font-semibold underline underline-offset-2">Voir le dossier</Link></p>
        )}
        {devis.statut === 'refuse' && <p className="bandeau-clos mt-4">Refusé par le client. Un autre devis se prépare depuis le dossier.</p>}
        {devis.statut === 'annule' && <p className="bandeau-clos mt-4">Devis annulé. Il garde son numéro : la suite des devis n’a pas de trou.</p>}

        <ActionsDevisValide
          devis={{ id: devis.id, numero: devis.numero ?? '', statut: devis.statut, envoyeLe: devis.envoyeLe, envoyeA: devis.envoyeA }}
          peutAgir={peutAgir} responsable={dossier.responsable} contacts={contacts} messageParDefaut={messageParDefaut}
        />

        <TitreSection>Prestations</TitreSection>
        <div className="carte table-devis">
          {devis.lignes.map((l) => {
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
          <div className="total-devis"><span>Net à payer</span><b>{devis.total === null ? '—' : euros(devis.total)}</b></div>
        </div>

        <TitreSection>Historique</TitreSection>
        <ol className="liste historique-devis">
          {historique.map((e) => (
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
            <b className="block font-semibold">{devis.pdfEmpreinte ? 'Rangé pour de bon' : 'Rangé à la première ouverture'}</b>
            <span className="block text-sm text-doux">
              {devis.pdfEmpreinte
                ? <>Empreinte SHA-256 <span className="font-mono">{devis.pdfEmpreinte.slice(0, 10)}…{devis.pdfEmpreinte.slice(-6)}</span> : vérifiée à chaque ouverture.</>
                : 'Il sera rangé avec son empreinte dès qu’on l’ouvre.'}
            </span>
          </span>
          <span className="flex gap-2">
            <a href={pdf} target="_blank" rel="noopener" className="bouton bouton-secondaire bouton-petit">Voir</a>
            <a href={`${pdf}&telecharger`} className="bouton bouton-secondaire bouton-petit">Télécharger</a>
          </span>
        </div>
      </div>
      <ApercuPdf pdf={pdf} version={devis.majLe} />
    </div>
  );
}
