import Link from 'next/link';
import { TitreSection } from '@/components/Elements';
import { ApercuPdf } from '@/components/devis/ApercuPdf';
import { historiqueAvoir } from '@/lib/avoirs/format';
import { LIBELLES_STATUT_AVOIR, type Avoir, type StatutAvoir } from '@/lib/avoirs/types';
import { detailQuantite, euros, montant, quantite } from '@/lib/devis/calcul';
import { dateLongue } from '@/lib/pdf/format';
import { ActionsAvoir } from './ActionsAvoir';

interface Props {
  avoir: Avoir;
  dossier: { id: string; responsable: string | null };
  clientNom: string;
  personnePublique: boolean;
  peutEnvoyer: boolean;
  autres: string;
  contacts: { nom: string; email: string }[];
  messageParDefaut: string;
  moi: string;
}

const TON: Record<StatutAvoir, string> = { premier_avis: 'etat-attente', valide: 'etat-attente', envoye: 'etat-fini' };
const QUAND = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Paris' });
const negatif = (n: number | null) => (n === null || n === 0 ? n : -n);

/** Un avoir : il annule une facture en entier. Deux avis, puis l'envoi au client. */
export function VueAvoir({ avoir: a, dossier, clientNom, personnePublique, peutEnvoyer, autres, contacts, messageParDefaut, moi }: Props) {
  const pdf = `/avoirs/${a.id}/pdf?v=${encodeURIComponent(a.majLe)}`;
  return (
    <div className="ecran-devis">
      <div className="devis-saisie">
        <Link href={`/factures/${a.facture}`} className="retour">‹ Facture {a.factureNumero}</Link>
        <p className="meta flex flex-wrap items-center gap-x-2 gap-y-1">
          <span className="font-mono text-[12.5px]">{a.numero ? `Avoir ${a.numero}` : 'Avoir'}</span>
          <span aria-hidden="true">·</span>
          <span className={`etat ${TON[a.statut]}`}>{a.statut === 'valide' ? 'Validé, à envoyer' : LIBELLES_STATUT_AVOIR[a.statut]}</span>
        </p>
        <h1 className="titre-page mt-1">{clientNom}</h1>
        <p className="meta mt-0.5">
          Annule la facture {a.factureNumero}{a.factureEmiseLe ? ` du ${dateLongue(a.factureEmiseLe)}` : ''} · {euros(negatif(a.total) ?? 0)}
        </p>

        <div className="carte mt-4 p-4">
          <b className="block text-sm font-semibold text-doux">Motif</b>
          <span className="block">{a.motif}</span>
        </div>

        <ActionsAvoir
          avoir={{ id: a.id, numero: a.numero, statut: a.statut, factureNumero: a.factureNumero, envoyeLe: a.envoyeLe, envoyePar: a.envoyePar, envoyeA: a.envoyeA }}
          monAvoir={a.avis1.id === moi} avis1Prenom={a.avis1.prenom} autres={autres}
          peutEnvoyer={peutEnvoyer} responsable={dossier.responsable} personnePublique={personnePublique} contacts={contacts} messageParDefaut={messageParDefaut}
        />

        <TitreSection>Ce qu’il annule</TitreSection>
        <div className="carte table-devis">
          {a.lignes.map((l) => {
            const m = negatif(montant(quantite(l), l.prix));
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
          <div className="total-devis"><span>Montant de l’avoir</span><b>{euros(negatif(a.total) ?? 0)}</b></div>
        </div>

        <TitreSection>Historique</TitreSection>
        <ol className="liste historique-devis">
          {historiqueAvoir(a, moi).map((e) => (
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
            <b className="block font-semibold">{a.pdfEmpreinte ? 'Rangé pour de bon' : a.numero ? 'Rangé à la première ouverture' : 'Brouillon, en attente du 2ᵉ avis'}</b>
            <span className="block text-sm text-doux">
              {a.pdfEmpreinte
                ? <>Empreinte SHA-256 <span className="font-mono">{a.pdfEmpreinte.slice(0, 10)}…{a.pdfEmpreinte.slice(-6)}</span> : vérifiée à chaque ouverture. À garder 10 ans.</>
                : a.numero ? 'Il sera rangé avec son empreinte dès qu’on l’ouvre.' : 'Il prend son numéro et se range au second avis.'}
            </span>
          </span>
          <span className="flex gap-2">
            <a href={pdf} target="_blank" rel="noopener" className="bouton bouton-secondaire bouton-petit">Voir</a>
            <a href={`${pdf}&telecharger`} className="bouton bouton-secondaire bouton-petit">Télécharger</a>
          </span>
        </div>
        <p className="meta mt-4"><Link href={`/dossiers/${dossier.id}`} className="underline underline-offset-2">Voir le dossier</Link></p>
      </div>
      <ApercuPdf pdf={pdf} version={a.majLe} />
    </div>
  );
}
