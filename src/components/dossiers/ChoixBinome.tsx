import { choisirBinomeAction } from '@/lib/dossiers/actions';
import type { Dossier } from '@/lib/dossiers/types';
import type { MembreChoix } from '@/lib/taches/lecture';

/** Le second membre du dossier : quelqu'un qui peut prendre le relais (absence, maladie). */
export function ChoixBinome({ dossier: d, membres, moi }: { dossier: Dossier; membres: MembreChoix[]; moi: string }) {
  const possibles = membres.filter((m) => !m.formateur && m.id !== d.responsable?.id);
  if (possibles.length === 0) return null;
  return (
    <form action={choisirBinomeAction.bind(null, d.id)} className="grid gap-2 p-4">
      <label className="etiquette" htmlFor={`binome-${d.id}`}>{d.binome ? 'Changer le second membre' : 'Ajouter un second membre'}</label>
      <div className="flex gap-2">
        <select id={`binome-${d.id}`} name="binome" className="champ" defaultValue={d.binome?.id ?? ''}>
          <option value="" disabled>Choisis…</option>
          {possibles.map((m) => <option key={m.id} value={m.id}>{m.id === moi ? 'Moi' : `${m.prenom} ${m.nom}`}</option>)}
          {d.binome && <option value="personne">Personne en second</option>}
        </select>
        <button type="submit" className="bouton bouton-secondaire bouton-petit">OK</button>
      </div>
      <p className="aide">Il a les mêmes droits que le responsable et reçoit les mêmes alertes : il prend le relais si besoin.</p>
    </form>
  );
}
