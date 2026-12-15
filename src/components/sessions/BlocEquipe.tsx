import { Avatar, TitreSection } from '@/components/Elements';
import { composerEquipeAction, retirerDeLEquipeAction } from '@/lib/sessions/actions';
import type { EquipeFormation } from '@/lib/sessions/types';
import type { MembreChoix } from '@/lib/taches/lecture';
import { AjouterALEquipe } from './AjouterALEquipe';
import { ReglagesSession } from './ReglagesSession';

interface Props { evenement: string; equipe: EquipeFormation; membres: MembreChoix[]; moi: string; modifiable: boolean }

/** L'équipe d'une formation (bureau) : qui y va, qui est responsable sur place, ce qu'il faut leur dire. */
export function BlocEquipe({ evenement, equipe, membres, moi, modifiable }: Props) {
  const formateurs = new Set(membres.filter((m) => m.formateur).map((m) => m.id));
  const libres = membres.filter((m) => !equipe.equipe.some((q) => q.id === m.id));
  return (
    <>
      <TitreSection>L’équipe · {equipe.equipe.length}</TitreSection>
      <ul className="liste">
        {equipe.equipe.map((m) => (
          <li key={m.id} className="ligne">
            <Avatar prenom={m.prenom} taille="size-7" />
            <span className="min-w-0 flex-1">
              <span className="font-semibold">{m.id === moi ? 'Toi' : m.prenom}</span>
              {formateurs.has(m.id) && <span className="text-sm text-doux"> · formateur</span>}
            </span>
            {m.responsable
              ? <span className="etat etat-fini">Responsable sur place</span>
              : modifiable && (
                <form action={composerEquipeAction.bind(null, evenement, m.id, true)}>
                  <button type="submit" className="lien-discret">Nommer responsable</button>
                </form>
              )}
            {modifiable && (
              <form action={retirerDeLEquipeAction.bind(null, evenement, m.id)}>
                <button type="submit" className="lien-discret" aria-label={`Retirer ${m.id === moi ? 'toi' : m.prenom} de l’équipe`}>Retirer</button>
              </form>
            )}
          </li>
        ))}
        {equipe.equipe.length === 0 && (
          <li className="ligne text-doux">Personne pour l’instant. Ajoute les formateurs : ils verront la session sur leur téléphone, avec l’itinéraire.</li>
        )}
      </ul>
      {modifiable && libres.length > 0 && (
        <AjouterALEquipe evenement={evenement} membres={libres} proposerResponsable={!equipe.equipe.some((m) => m.responsable)} />
      )}
      {modifiable && (
        <>
          <TitreSection>Pour l’équipe <span className="sous-titre">visible des formateurs</span></TitreSection>
          <ReglagesSession evenement={evenement} stagiaires={equipe.stagiaires} consignes={equipe.consignes} />
        </>
      )}
    </>
  );
}
