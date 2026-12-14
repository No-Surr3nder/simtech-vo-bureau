import Link from 'next/link';
import { ajouterJours } from '@/lib/taches/dates';
import { lundiDe, moisEtAnnee } from '@/lib/agenda/format';
import type { Evenement } from '@/lib/agenda/types';

const JOURS = ['L', 'M', 'M', 'J', 'V', 'S', 'D'];

/** Le mois en grille : un point sous chaque jour où il se passe quelque chose. */
export function Mois({ premier, evenements, aujourdhui }: { premier: string; evenements: Evenement[]; aujourdhui: string }) {
  const annee = Number(premier.slice(0, 4));
  const mois = Number(premier.slice(5, 7));
  const dernier = new Date(Date.UTC(annee, mois, 0)).toISOString().slice(0, 10);
  const precedent = new Date(Date.UTC(annee, mois - 2, 1)).toISOString().slice(0, 7);
  const suivant = new Date(Date.UTC(annee, mois, 1)).toISOString().slice(0, 7);
  const debutGrille = lundiDe(premier);
  const cases: string[] = [];
  for (let j = debutGrille; j <= dernier || cases.length % 7 !== 0; j = ajouterJours(j, 1)) cases.push(j);

  const sortesDuJour = (j: string) => new Set(evenements
    .filter((e) => !e.annule && e.jour <= j && (e.jourFin ?? e.jour) >= j)
    .map((e) => (e.sorte === 'absence' ? 'absence' : e.sorte === 'formation' ? 'formation' : 'reunion')));

  return (
    <div className="carte mois">
      <div className="flex items-center justify-between">
        <h2 className="font-semibold">{moisEtAnnee(premier)}</h2>
        <span className="flex gap-1">
          <Link href={`/agenda?mois=${precedent}`} className="fleche" aria-label="Mois précédent">‹</Link>
          <Link href={`/agenda?mois=${suivant}`} className="fleche" aria-label="Mois suivant">›</Link>
        </span>
      </div>
      <div className="grille-mois" role="grid" aria-label={moisEtAnnee(premier)}>
        {JOURS.map((j, i) => <span key={i} className="entete-jour" aria-hidden="true">{j}</span>)}
        {cases.map((j) => {
          const sortes = sortesDuJour(j);
          return (
            <span key={j} role="gridcell" className={`jour-mois ${j.slice(0, 7) !== premier.slice(0, 7) ? 'hors-mois' : ''} ${j === aujourdhui ? 'aujourdhui' : ''}`}>
              {Number(j.slice(8))}
              {sortes.size > 0 && <span className="points" aria-label={`${sortes.size} événement${sortes.size > 1 ? 's' : ''}`}>{[...sortes].map((s) => <i key={s} className={`point-${s}`} />)}</span>}
            </span>
          );
        })}
      </div>
    </div>
  );
}
