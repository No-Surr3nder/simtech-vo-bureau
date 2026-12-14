import Link from 'next/link';
import { Avatar } from '@/components/Elements';
import { jourEtMois, libelleEcheance } from '@/lib/taches/dates';
import type { Tache } from '@/lib/taches/types';
import { BoutonPrendre } from './BoutonPrendre';
import { CaseTache } from './CaseTache';

interface Props {
  tache: Tache;
  moi: string;
  aujourdhui: string;
  /** Du bureau : peut prendre une tâche et agir sur toutes. */
  bureau: boolean;
  selectionnee?: boolean;
}

/** Une ligne de tâche : la case, le titre, l'échéance, et à droite qui s'en occupe ou « Je prends ». */
export function LigneTache({ tache, moi, aujourdhui, bureau, selectionnee = false }: Props) {
  const finie = tache.etat === 'fini';
  const peutCocher = !!tache.responsable && (bureau || tache.responsable.id === moi);
  const echeance = tache.echeance ? libelleEcheance(tache.echeance, aujourdhui) : null;

  const sous: React.ReactNode[] = [];
  if (finie) sous.push(tache.finiLe ? `Finie le ${jourEtMois(tache.finiLe.slice(0, 10), aujourdhui)}` : 'Finie');
  else if (echeance) sous.push(<span key="e" className={echeance.retard ? 'retard' : undefined}>{echeance.texte}</span>);
  else sous.push('Pas de date');
  if (!tache.responsable && tache.creePar && tache.creePar.id !== moi) sous.push(`proposée par ${tache.creePar.prenom}`);

  let droite: React.ReactNode = null;
  if (!finie && !tache.responsable && bureau) droite = <BoutonPrendre id={tache.id} />;
  else if (tache.responsable && tache.responsable.id !== moi) {
    droite = <span className="qui"><Avatar prenom={tache.responsable.prenom} taille="size-5" />{tache.responsable.prenom}</span>;
  } else if (tache.etat === 'en_cours') droite = <span className="etat etat-neutre">En cours</span>;

  return (
    <li className={`ligne-tache ${selectionnee ? 'selectionnee' : ''} ${finie ? 'finie' : ''}`}>
      {peutCocher ? <CaseTache id={tache.id} titre={tache.titre} finie={finie} /> : <span className="case case-vide" aria-hidden="true" />}
      <Link href={`/taches/${tache.id}`} className="min-w-0 flex-1" aria-current={selectionnee ? 'page' : undefined}>
        <span className="titre-tache block font-semibold">{tache.titre}</span>
        <span className="block text-sm text-doux">
          {sous.map((s, i) => <span key={i}>{i > 0 && ' · '}{s}</span>)}
        </span>
      </Link>
      {droite}
    </li>
  );
}
