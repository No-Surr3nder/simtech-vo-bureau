import Link from 'next/link';
import { TitreSection } from '@/components/Elements';
import { SupprimerPourDeBon } from '@/components/SupprimerPourDeBon';
import { euros } from '@/lib/devis/calcul';
import { annulerFraisAction, donnerFraisAction, rouvrirFraisAction } from '@/lib/frais/actions';
import { etatFrais } from '@/lib/frais/format';
import { LIBELLES_FRAIS, type Frais } from '@/lib/frais/types';
import { jourEtMois } from '@/lib/taches/dates';
import { TraiterFrais } from './TraiterFrais';

const TON = { envoye: 'etat-attente', rembourse: 'etat-fini', refuse: 'etat-retard', don: 'etat-fini' } as const;

interface Props { frais: Frais; moi: string; aujourdhui: string; traite: boolean; justificatif: string | null; aTelecharger?: string | null; bureau: boolean; envoye: boolean }

/** Un frais ouvert : le montant, le ticket, où il en est ; le geste qui va avec la personne. */
export function VueFrais({ frais: f, moi, aujourdhui, traite, justificatif, aTelecharger = null, bureau, envoye }: Props) {
  const mien = f.membre.id === moi;
  const peutTraiter = traite && !mien;
  const pdf = f.justificatif?.endsWith('.pdf') ?? false;
  return (
    <div className="contenu contenu-etroit">
      <Link href={bureau && !mien ? '/argent' : '/frais'} className="retour">‹ {bureau && !mien ? 'Argent' : 'Mes frais'}</Link>
      {envoye && (
        <p className="bandeau-succes mt-3" role="status">
          {f.etat === 'don' ? 'Merci : ce frais est un don à l’asso. Le bureau est prévenu.' : 'Envoyé. Ceux qui remboursent sont prévenus ; tu le seras quand ce sera remboursé.'}
        </p>
      )}
      <p className="meta mt-3 flex items-center gap-2"><span className={`etat ${TON[f.etat]}`}>{etatFrais(f)}</span>{!mien && <span>frais de {f.membre.prenom}</span>}</p>
      <h1 className="titre-page mt-1.5">{euros(f.montant)}</h1>
      <p className="mt-1 text-[15.5px]">{LIBELLES_FRAIS[f.categorie]} · {jourEtMois(f.le, aujourdhui)}</p>
      {f.session && <p className="mt-0.5 text-doux">{f.session.titre}</p>}
      {f.note && <p className="mt-2">{f.note}</p>}
      {f.etat === 'refuse' && f.motifRefus && <p className="alerte mt-4">Non remboursé : {f.motifRefus}</p>}
      {f.etat === 'don' && !envoye && <p className="mt-4 text-doux">{mien ? 'Tu as laissé ce frais à l’asso : pas de remboursement. Il compte dans les dons de l’année.' : `${f.membre.prenom} a laissé ce frais à l’asso : pas de remboursement.`}</p>}

      {f.etat === 'envoye' && peutTraiter && <div className="mt-5"><TraiterFrais frais={f.id} prenom={f.membre.prenom} /></div>}
      {f.etat !== 'envoye' && peutTraiter && (
        <form action={rouvrirFraisAction.bind(null, f.id)} className="mt-3">
          <button type="submit" className="lien-discret">Annuler : remettre en attente</button>
        </form>
      )}
      {f.etat === 'envoye' && mien && traite && <p className="mt-4 text-sm text-doux">Tes propres frais : un autre membre qui rembourse (trésorier ou administrateur) s’en occupe.</p>}

      <TitreSection>Justificatif</TitreSection>
      {!f.justificatif ? (
        <p className="alerte">Sans justificatif{f.sansJustificatif ? ` : ${f.sansJustificatif}` : ''}</p>
      ) : justificatif ? (
        pdf ? <a href={justificatif} target="_blank" rel="noopener noreferrer" className="bouton bouton-secondaire">Ouvrir le PDF</a>
          : (
            <a href={justificatif} target="_blank" rel="noopener noreferrer" className="justificatif">
              {/* eslint-disable-next-line @next/next/no-img-element -- lien signé de 5 minutes, pas d'optimisation d'image */}
              <img src={justificatif} alt={`Ticket : ${LIBELLES_FRAIS[f.categorie]}, ${euros(f.montant)}`} />
            </a>
          )
      ) : <p className="carte p-4 text-doux">Le justificatif ne répond pas. Réessaie dans un instant.</p>}
      {aTelecharger && <p className="mt-3"><a href={aTelecharger} download className="bouton bouton-secondaire bouton-petit">Télécharger</a></p>}

      {f.etat === 'envoye' && mien && (
        <form action={donnerFraisAction.bind(null, f.id)} className="carte mt-8 grid gap-2 p-4">
          <p className="font-semibold">Tu ne veux pas être remboursé ?</p>
          <p className="text-sm text-doux">Laisse ce frais à l’asso : il compte comme un don. Le bureau est prévenu et peut le remettre en attente.</p>
          <button type="submit" className="bouton bouton-secondaire bouton-petit justify-self-start">En faire un don à l’asso</button>
        </form>
      )}
      {f.etat === 'envoye' && mien && (
        <div className="mt-8">
          <SupprimerPourDeBon quoi="ce frais" explication="Une erreur, un doublon ? Le frais et sa photo sont retirés ; personne ne le remboursera."
            supprimer={annulerFraisAction.bind(null, f.id)} />
        </div>
      )}
    </div>
  );
}
