import Link from 'next/link';
import { Avatar, TitreSection } from '@/components/Elements';
import { changerEtatFormAction } from '@/lib/taches/actions';
import { jourEtMois, libelleEcheance } from '@/lib/taches/dates';
import type { EvenementFil } from '@/lib/taches/fil';
import { ETATS_TACHE, LIBELLES_ETAT, type Personne, type Tache } from '@/lib/taches/types';
import { BoutonPrendre } from './BoutonPrendre';
import { FormulaireMot } from './FormulaireMot';

interface Props { tache: Tache; evenements: EvenementFil[]; moi: Personne; bureau: boolean; aujourdhui: string }

/** Une tâche ouverte : un seul bouton principal, l'état, le fil, les détails. */
export function VueTache({ tache, evenements, moi, bureau, aujourdhui }: Props) {
  const peutAgir = bureau || tache.responsable?.id === moi.id;
  const echeance = tache.echeance ? libelleEcheance(tache.echeance, aujourdhui) : null;
  const dateEcheance = !tache.echeance || !echeance ? 'Pas de date'
    : echeance.texte.startsWith('Le ') ? jourEtMois(tache.echeance, aujourdhui)
    : `${jourEtMois(tache.echeance, aujourdhui)} · ${echeance.texte.toLowerCase()}`;
  const nomDe = (p: { id: string; prenom: string } | null) => (!p ? null : p.id === moi.id ? 'Toi' : p.prenom);
  const creation = `${tache.creePar ? `créée par ${tache.creePar.id === moi.id ? 'toi' : tache.creePar.prenom}` : 'créée'} le ${jourEtMois(tache.creeLe.slice(0, 10), aujourdhui)}`;

  let principal: React.ReactNode = null;
  if (!tache.responsable && bureau) principal = <BoutonPrendre id={tache.id} principal />;
  else if (peutAgir && tache.etat !== 'fini') {
    principal = <form action={changerEtatFormAction.bind(null, tache.id, 'fini')}><button type="submit" className="bouton bouton-principal">C’est fait</button></form>;
  } else if (peutAgir) {
    principal = <form action={changerEtatFormAction.bind(null, tache.id, 'a_faire')}><button type="submit" className="bouton bouton-secondaire">Rouvrir</button></form>;
  }

  return (
    <div className="contenu detail-tache">
      <Link href="/taches" className="retour lg:hidden">‹ Tâches</Link>
      <div className="entete-detail">
        <div className="min-w-0">
          <p className="meta">Tâche · {creation}</p>
          <h1 className="titre-page mt-0.5">{tache.titre}</h1>
        </div>
        {principal}
      </div>

      {peutAgir && tache.responsable && (
        <form className="segment mt-4" aria-label="État de la tâche">
          {ETATS_TACHE.map((e) => (
            <button key={e} type="submit" formAction={changerEtatFormAction.bind(null, tache.id, e)} aria-pressed={tache.etat === e}>
              {e === 'en_cours' && tache.etat === e && <Avatar prenom={tache.responsable!.prenom} taille="size-[18px]" />}
              {LIBELLES_ETAT[e]}{e === 'en_cours' && tache.etat === e ? ` · ${tache.responsable!.id === moi.id ? 'toi' : tache.responsable!.prenom}` : ''}
            </button>
          ))}
        </form>
      )}

      <div className="colonnes-detail">
        <div className="min-w-0">
          {tache.note && (
            <>
              <TitreSection>Note</TitreSection>
              <p className="carte whitespace-pre-line p-4">{tache.note}</p>
            </>
          )}
          <TitreSection>Fil</TitreSection>
          <ul className="liste fil">
            {evenements.length === 0 && <li className="ligne text-doux">Rien pour l’instant.</li>}
            {evenements.map((e) => (
              <li key={e.cle} className="evenement">
                {e.mot && e.auteur ? <Avatar prenom={e.titre === 'Toi' ? moi.prenom : e.titre} taille="size-7" /> : <span className="point-fil" aria-hidden="true" />}
                <span className="min-w-0 flex-1">
                  <span className="flex justify-between gap-3">
                    <b className="font-semibold">{e.titre}</b>
                    <time className="shrink-0 text-[12.5px] text-doux" dateTime={e.le}>{jourEtMois(e.le.slice(0, 10), aujourdhui)}</time>
                  </span>
                  {e.texte && <span className="block whitespace-pre-line text-texte">{e.texte}</span>}
                </span>
              </li>
            ))}
          </ul>
          <FormulaireMot id={tache.id} />
        </div>

        <aside>
          <TitreSection>Détails</TitreSection>
          <dl className="liste details">
            <div><dt>Pour</dt><dd>{nomDe(tache.responsable) ?? 'À prendre'}</dd></div>
            <div><dt>Échéance</dt><dd className={echeance?.retard ? 'retard' : undefined}>{dateEcheance}</dd></div>
            <div><dt>État</dt><dd>{LIBELLES_ETAT[tache.etat]}</dd></div>
            <div><dt>Créée par</dt><dd>{nomDe(tache.creePar) ?? '—'}</dd></div>
          </dl>
          {bureau && <Link href={`/taches/${tache.id}/modifier`} className="bouton bouton-secondaire mt-3">Modifier ou confier</Link>}
        </aside>
      </div>
    </div>
  );
}
