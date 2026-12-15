import Link from 'next/link';
import { Avatar, TitreSection } from '@/components/Elements';
import { annulerEvenementAction, repondrePresenceAction } from '@/lib/agenda/actions';
import { estPasse, quand } from '@/lib/agenda/format';
import { LIBELLES_SORTE, type Evenement, type Presence } from '@/lib/agenda/types';
import type { ReglesDeplacement } from '@/lib/deplacement/types';
import { BlocDeplacement } from '@/components/deplacement/BlocDeplacement';
import { BlocEquipe } from '@/components/sessions/BlocEquipe';
import { BlocSupportsFormation } from '@/components/supports/BlocSupportsFormation';
import type { Support } from '@/lib/supports/types';
import { composerEquipeAction } from '@/lib/sessions/actions';
import type { EquipeFormation } from '@/lib/sessions/types';
import type { MembreChoix } from '@/lib/taches/lecture';
import type { Personne } from '@/lib/taches/types';
import { Pastille } from './Pastille';

interface Props {
  evenement: Evenement; presences: Presence[]; bureau: MembreChoix[]; moi: Personne; aujourdhui: string; regles: ReglesDeplacement | null;
  dossier?: { id: string; nom: string } | null;
  /** Une formation : son équipe, et tous les membres actifs (bureau et formateurs) pour la composer. */
  equipe?: EquipeFormation | null; membres?: MembreChoix[];
  /** Une formation : ses supports, et la bibliothèque où en choisir d'autres. */
  supports?: { choisis: Support[]; bibliotheque: Support[] } | null;
}

/** Un événement ouvert : quand, où, qui vient ; un seul geste principal : dire si tu viens. */
export function VueEvenement({ evenement: e, presences, bureau, moi, aujourdhui, regles, dossier = null, equipe = null, membres = [], supports = null }: Props) {
  const passe = estPasse(e, aujourdhui);
  // Une réunion : chacun dit s'il vient. Une formation : on compose son équipe.
  const avecPresence = e.sorte === 'reunion';
  const dansLEquipe = equipe?.equipe.some((m) => m.id === moi.id) ?? false;
  const mienne = presences.find((p) => p.membre === moi.id);
  const viennent = presences.filter((p) => p.vient).length;
  const lien = e.lieu && /^https?:\/\//i.test(e.lieu) ? e.lieu : null;
  const auteur = e.creePar ? (e.creePar.id === moi.id ? 'toi' : e.creePar.prenom) : null;

  return (
    <div className="contenu detail-tache">
      <Link href="/agenda" className="retour lg:hidden">‹ Agenda</Link>
      <div className="entete-detail">
        <div className="min-w-0">
          <p className="meta flex items-center gap-2"><Pastille sorte={e.sorte} aConfirmer={e.aConfirmer} />{auteur && <span>créé par {auteur}</span>}</p>
          <h1 className={`titre-page mt-1.5 ${e.annule ? 'barre' : ''}`}>{e.titre}</h1>
          <p className="mt-1 text-[15.5px]">{quand(e, aujourdhui)}</p>
          {e.lieu && (lien
            ? <a href={lien} target="_blank" rel="noopener noreferrer" className="lieu">Ouvrir le lien de la visio ›</a>
            : <p className="lieu">{e.lieu}</p>)}
        </div>
        {avecPresence && !e.annule && !passe && !mienne && (
          <div className="flex gap-2" role="group" aria-label="Tu viens ?">
            <form action={repondrePresenceAction.bind(null, e.id, true)}><button type="submit" className="bouton bouton-principal">Je viens</button></form>
            <form action={repondrePresenceAction.bind(null, e.id, false)}><button type="submit" className="bouton bouton-secondaire">Je ne peux pas</button></form>
          </div>
        )}
        {e.sorte === 'formation' && equipe && !e.annule && !passe && !dansLEquipe && (
          <form action={composerEquipeAction.bind(null, e.id, moi.id, false)}><button type="submit" className="bouton bouton-principal">J’en suis</button></form>
        )}
        {avecPresence && !e.annule && !passe && mienne && (
          <div className="segment" role="group" aria-label="Ta réponse, que tu peux changer">
            <form action={repondrePresenceAction.bind(null, e.id, true)}>
              <button type="submit" aria-pressed={mienne?.vient === true}>{mienne?.vient === true ? '✓ Je viens' : 'Je viens'}</button>
            </form>
            <form action={repondrePresenceAction.bind(null, e.id, false)}>
              <button type="submit" aria-pressed={mienne?.vient === false}>Je ne peux pas</button>
            </form>
          </div>
        )}
      </div>
      {e.annule && <p className="alerte mt-4">Cet événement est annulé. Il reste dans l’agenda pour mémoire.</p>}

      <div className="colonnes-detail">
        <div className="min-w-0">
          {e.sorte === 'formation' && equipe && <BlocEquipe evenement={e.id} equipe={equipe} membres={membres} moi={moi.id} modifiable={!e.annule && !passe} />}
          {e.sorte === 'formation' && supports && (
            <BlocSupportsFormation evenement={e.id} choisis={supports.choisis} bibliotheque={supports.bibliotheque} modifiable={!e.annule && !passe} />
          )}
          {e.sorte === 'formation' && regles && !e.annule && <BlocDeplacement evenement={e} regles={regles} />}
          {e.note && (
            <>
              <TitreSection>Note</TitreSection>
              <p className="carte whitespace-pre-line p-4">{e.note}</p>
            </>
          )}
          {avecPresence && (
            <>
              <TitreSection>Qui vient · {viennent} sur {bureau.length}</TitreSection>
              <ul className="liste">
                {bureau.map((m) => {
                  const p = presences.find((x) => x.membre === m.id);
                  return (
                    <li key={m.id} className="ligne">
                      <Avatar prenom={m.prenom} taille="size-7" />
                      <span className="flex-1 font-semibold">{m.id === moi.id ? 'Toi' : m.prenom}</span>
                      <span className={p?.vient ? 'reponse-oui' : 'text-sm text-doux'}>{!p ? 'Pas répondu' : p.vient ? 'Vient' : 'Ne vient pas'}</span>
                    </li>
                  );
                })}
              </ul>
            </>
          )}
          {e.sorte === 'absence' && e.membre && (
            <p className="carte mt-6 p-4">{e.membre.id === moi.id ? 'Tu es absent' : `${e.membre.prenom} est absent`} : évite de lui confier une tâche ou une date pendant ce temps.</p>
          )}
        </div>
        <aside>
          <TitreSection>Détails</TitreSection>
          <dl className="liste details">
            <div><dt>Sorte</dt><dd>{LIBELLES_SORTE[e.sorte]}</dd></div>
            {e.aConfirmer && <div><dt>Date</dt><dd>À confirmer</dd></div>}
            {e.lieu && !lien && <div><dt>Lieu</dt><dd>{e.lieu}</dd></div>}
            <div><dt>Créé par</dt><dd>{auteur ? (auteur === 'toi' ? 'Toi' : auteur) : '—'}</dd></div>
            {dossier && <div><dt>Dossier</dt><dd><Link href={`/dossiers/${dossier.id}`} className="lien-detail">{dossier.nom} ›</Link></dd></div>}
          </dl>
          <div className="mt-3 flex flex-wrap gap-2">
            <Link href={`/agenda/${e.id}/modifier`} className="bouton bouton-secondaire">Modifier</Link>
            <form action={annulerEvenementAction.bind(null, e.id, !e.annule)}>
              <button type="submit" className="bouton bouton-secondaire">{e.annule ? 'Rétablir' : e.sorte === 'absence' ? 'Retirer l’absence' : 'Annuler l’événement'}</button>
            </form>
          </div>
        </aside>
      </div>
    </div>
  );
}
