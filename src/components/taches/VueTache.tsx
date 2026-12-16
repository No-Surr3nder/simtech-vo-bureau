import Link from 'next/link';
import { TitreSection } from '@/components/Elements';
import { jourEtMois, libelleEcheance } from '@/lib/taches/dates';
import type { EvenementFil } from '@/lib/taches/fil';
import { LIBELLES_ETAT, type Personne, type Tache } from '@/lib/taches/types';
import { FilEvenements } from '@/components/FilEvenements';
import { BoutonPrendre } from './BoutonPrendre';
import { EtatTacheDirect } from './EtatTacheDirect';
import { FormulaireMot } from './FormulaireMot';

interface Props { tache: Tache; evenements: EvenementFil[]; moi: Personne; bureau: boolean; aujourdhui: string; dossier?: { id: string; nom: string } | null }

/** Une tâche ouverte : un seul bouton principal, l'état, le fil, les détails. */
export function VueTache({ tache, evenements, moi, bureau, aujourdhui, dossier = null }: Props) {
  const peutAgir = bureau || tache.responsable?.id === moi.id;
  const echeance = tache.echeance ? libelleEcheance(tache.echeance, aujourdhui) : null;
  const dateEcheance = !tache.echeance || !echeance ? 'Pas de date'
    : echeance.texte.startsWith('Le ') ? jourEtMois(tache.echeance, aujourdhui)
    : `${jourEtMois(tache.echeance, aujourdhui)} · ${echeance.texte.toLowerCase()}`;
  const nomDe = (p: { id: string; prenom: string } | null) => (!p ? null : p.id === moi.id ? 'Toi' : p.prenom);
  const creation = `${tache.creePar ? `créée par ${tache.creePar.id === moi.id ? 'toi' : tache.creePar.prenom}` : 'créée'} le ${jourEtMois(tache.creeLe.slice(0, 10), aujourdhui)}`;

  let principal: React.ReactNode = null;
  if (!tache.responsable && bureau) principal = <BoutonPrendre id={tache.id} principal />;
  else if (peutAgir) principal = <EtatTacheDirect key={`p:${tache.etat}`} id={tache.id} etat={tache.etat} responsable={tache.responsable} moi={moi.id} partie="principal" />;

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
        <EtatTacheDirect key={`s:${tache.etat}`} id={tache.id} etat={tache.etat} responsable={tache.responsable} moi={moi.id} partie="segment" />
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
          <FilEvenements evenements={evenements} moi={moi} aujourdhui={aujourdhui} />
          <FormulaireMot id={tache.id} />
        </div>

        <aside>
          <TitreSection>Détails</TitreSection>
          <dl className="liste details">
            <div><dt>Pour</dt><dd>{nomDe(tache.responsable) ?? 'À prendre'}</dd></div>
            <div><dt>Échéance</dt><dd className={echeance?.retard ? 'retard' : undefined}>{dateEcheance}</dd></div>
            <div><dt>État</dt><dd>{LIBELLES_ETAT[tache.etat]}</dd></div>
            <div><dt>Créée par</dt><dd>{nomDe(tache.creePar) ?? '—'}</dd></div>
            {dossier && <div><dt>Dossier</dt><dd><Link href={`/dossiers/${dossier.id}`} className="lien-detail">{dossier.nom} ›</Link></dd></div>}
          </dl>
          {bureau && <Link href={`/taches/${tache.id}/modifier`} className="bouton bouton-secondaire mt-3">Modifier ou confier</Link>}
        </aside>
      </div>
    </div>
  );
}
