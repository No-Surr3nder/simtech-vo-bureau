import Link from 'next/link';
import { TitreSection } from '@/components/Elements';
import { FilEvenements } from '@/components/FilEvenements';
import { LigneTache } from '@/components/taches/LigneTache';
import { ListeDevis } from '@/components/devis/ListeDevis';
import type { DevisResume } from '@/lib/devis/types';
import { ListeFactures } from '@/components/factures/ListeFactures';
import type { FactureResume } from '@/lib/factures/types';
import { boutonPrincipal, quandFormation } from '@/lib/dossiers/format';
import type { Dossier } from '@/lib/dossiers/types';
import { jourEtMois } from '@/lib/taches/dates';
import type { EvenementFil } from '@/lib/taches/fil';
import type { MembreChoix } from '@/lib/taches/lecture';
import type { Personne, Tache } from '@/lib/taches/types';
import { BarreEtapes } from './BarreEtapes';
import { BoutonDossier } from './BoutonDossier';
import { FormulaireNoteDossier } from './FormulaireNoteDossier';
import { MenuDossier } from './MenuDossier';

interface Props {
  dossier: Dossier;
  devis: DevisResume[];
  factures: FactureResume[];
  evenements: EvenementFil[];
  taches: Tache[];
  membres: MembreChoix[];
  moi: Personne & { admin: boolean };
  aujourdhui: string;
}

/** Un dossier : où on en est, la prochaine chose à faire, le fil, et l'essentiel à droite. */
export function VueDossier({ dossier: d, devis, factures, evenements, taches, membres, moi, aujourdhui }: Props) {
  const bouton = boutonPrincipal(d, moi.id, moi.admin, devis, factures, aujourdhui);
  const peutAgir = d.responsable?.id === moi.id || moi.admin;
  const responsable = !d.responsable ? 'à prendre' : d.responsable.id === moi.id ? 'toi' : d.responsable.prenom;
  const f = d.formation && !d.formation.annule ? d.formation : null;

  return (
    <div className="contenu detail-tache">
      <Link href="/dossiers" className="retour lg:hidden">‹ Dossiers</Link>
      <div className="entete-detail">
        <div className="min-w-0">
          <p className="meta">
            {d.client ? <Link href={`/clients/${d.client.id}`} className="hover:text-encre">{d.client.nom}</Link> : 'Projet du bureau'}
            {' · responsable : '}<b className="font-semibold text-encre">{responsable}</b>
          </p>
          <h1 className="titre-page mt-0.5">{d.titre}</h1>
          {f && <p className="meta mt-1">{quandFormation(f)}</p>}
        </div>
        <div className="flex items-center gap-2">
          {bouton && <BoutonDossier id={d.id} bouton={bouton} />}
          <MenuDossier dossier={d} peutAgir={peutAgir} membres={membres} moi={moi.id} etapeDansMenu={bouton?.sorte === 'devis' || bouton?.sorte === 'facture'} />
        </div>
      </div>

      {d.sorte === 'affaire' && d.etape && <BarreEtapes etape={d.etape} clos={!!d.closLe} />}
      {d.closLe && (
        <p className="bandeau-clos">
          Dossier clos le {jourEtMois(d.closLe.slice(0, 10), aujourdhui)} · {d.issue === 'sans_suite' ? 'sans suite' : 'affaire terminée'}.
        </p>
      )}

      <div className="colonnes-detail">
        <div className="min-w-0">
          {d.note && (
            <>
              <TitreSection>Description</TitreSection>
              <p className="carte whitespace-pre-line p-4">{d.note}</p>
            </>
          )}
          <TitreSection>Le fil du dossier</TitreSection>
          <FilEvenements evenements={evenements} moi={moi} aujourdhui={aujourdhui} />
          <FormulaireNoteDossier id={d.id} />
        </div>

        <aside>
          <TitreSection>En bref</TitreSection>
          <dl className="liste details">
            {d.client && <div><dt>Client</dt><dd><Link href={`/clients/${d.client.id}`} className="lien-detail">{d.client.service ?? d.client.nom} ›</Link></dd></div>}
            {d.client && <div><dt>Facturation</dt><dd>{d.client.personnePublique ? 'Chorus Pro' : 'Facture par mail'}</dd></div>}
            {d.client && (
              <div>
                <dt>Grille votée</dt>
                <dd>{d.client.voEnPlace === true ? 'S’applique (VO en place)' : d.client.voEnPlace === false ? 'Sur devis (pas de VO)' : <span className="a-completer">VO en place ? à vérifier</span>}</dd>
              </div>
            )}
            <div><dt>Responsable</dt><dd>{responsable === 'à prendre' ? 'À prendre' : responsable === 'toi' ? 'Toi' : responsable}</dd></div>
            <div><dt>Ouvert le</dt><dd>{jourEtMois(d.creeLe.slice(0, 10), aujourdhui)}{d.creePar ? ` par ${d.creePar.id === moi.id ? 'toi' : d.creePar.prenom}` : ''}</dd></div>
          </dl>

          {d.sorte === 'affaire' && (
            <>
              <TitreSection>Devis</TitreSection>
              {devis.length > 0
                ? <ListeDevis devis={devis} aujourdhui={aujourdhui} />
                : <p className="carte p-4 text-doux">Pas encore de devis.{peutAgir && !d.closLe ? ' « Préparer le devis » le commence.' : ''}</p>}
              {factures.length > 0 && (
                <>
                  <TitreSection>Factures</TitreSection>
                  <ListeFactures factures={factures} aujourdhui={aujourdhui} />
                </>
              )}
            </>
          )}

          {d.sorte === 'affaire' && (
            <>
              <TitreSection lien={!d.closLe ? { href: `/agenda/nouveau?sorte=formation&dossier=${d.id}`, libelle: f ? 'Une autre' : 'Ajouter' } : undefined}>Formation</TitreSection>
              {f
                ? <Link href={`/agenda/${f.id}`} className="carte block p-4"><b className="block font-semibold">{quandFormation(f)}</b><span className="text-sm text-doux">Voir dans l’agenda ›</span></Link>
                : <p className="carte p-4 text-doux">Pas encore de date à l’agenda.</p>}
            </>
          )}

          <TitreSection lien={!d.closLe ? { href: `/taches/nouvelle?dossier=${d.id}`, libelle: 'Ajouter' } : undefined}>Tâches</TitreSection>
          {taches.length > 0
            ? <ul className="liste">{taches.map((t) => <LigneTache key={t.id} tache={t} moi={moi.id} aujourdhui={aujourdhui} bureau />)}</ul>
            : <p className="carte p-4 text-doux">Aucune tâche pour ce dossier.</p>}
        </aside>
      </div>
    </div>
  );
}
