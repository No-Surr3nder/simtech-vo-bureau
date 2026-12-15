import { quandEnvoi } from '@/lib/opsflow/format';
import { CATEGORIES_OPSFLOW, type EnvoiOpsflow } from '@/lib/opsflow/types';

/** Les dernières notifications parties : qui, quand, combien de téléphones. */
export function Historique({ envois }: { envois: EnvoiOpsflow[] }) {
  if (envois.length === 0) return <p className="carte p-4 text-doux">Rien n’est encore parti depuis le Bureau.</p>;
  return (
    <ul className="liste">
      {envois.map((e) => (
        <li key={e.id} className="ligne items-start">
          <span className="min-w-0 flex-1">
            <span className="flex flex-wrap items-center gap-2">
              <b className="min-w-0 truncate">{e.title}</b>
              <span className="etat etat-neutre">{CATEGORIES_OPSFLOW[e.category]?.court ?? e.category}</span>
            </span>
            <span className="mt-0.5 block text-sm">{e.body}</span>
            <span className="mt-1 block text-sm text-doux">
              {e.par} · {quandEnvoi(e.ajouteLe)} · {e.cibles === 0 ? 'aucun abonné' : `${e.envoyes}/${e.cibles} téléphone${e.cibles > 1 ? 's' : ''}`}
            </span>
          </span>
        </li>
      ))}
    </ul>
  );
}
