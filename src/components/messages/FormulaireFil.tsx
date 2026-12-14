'use client';

import { useActionState } from 'react';
import Link from 'next/link';
import { creerFilAction, type EtatFormulaire } from '@/lib/messages/actions';
import type { MembreChoix } from '@/lib/taches/lecture';

/** Une discussion avec quelques membres : un titre, les personnes, et le premier message. */
export function FormulaireFil({ membres, moi }: { membres: MembreChoix[]; moi: string }) {
  const [etat, envoyer, enCours] = useActionState<EtatFormulaire, FormData>(creerFilAction, {});
  const autres = membres.filter((m) => m.id !== moi);
  return (
    <form action={envoyer} className="formulaire-tache">
      <label className="grid gap-1.5">
        <span className="etiquette">Sujet</span>
        <input name="titre" required maxLength={120} autoFocus placeholder="Session du 17" className="champ" autoComplete="off" />
      </label>
      <fieldset>
        <legend className="etiquette">Avec qui</legend>
        {autres.length === 0 ? <p className="aide">Personne d’autre n’a encore accès au Bureau.</p> : (
          <ul className="liste">
            {autres.map((m) => (
              <li key={m.id}>
                <label className="ligne cursor-pointer">
                  <input type="checkbox" name="membres" value={m.id} className="size-4" />
                  <span className="flex-1 font-semibold">{m.prenom} {m.nom}</span>
                  {m.formateur && <span className="text-sm text-doux">Formateur</span>}
                </label>
              </li>
            ))}
          </ul>
        )}
        <p className="aide">Seules ces personnes et toi verront la discussion. Pour tout le bureau, écris dans « Général ».</p>
      </fieldset>
      <label className="grid gap-1.5">
        <span className="etiquette">Premier message <span className="font-normal text-doux">(facultatif)</span></span>
        <textarea name="premier" rows={3} maxLength={4000} className="champ" placeholder="RDV 8 h au CIS, je prends le ventilateur." />
      </label>
      {etat.erreur && <p role="alert" className="erreur">{etat.erreur}</p>}
      <div className="actions-formulaire">
        <button type="submit" className="bouton bouton-principal" disabled={enCours}>{enCours ? 'Un instant…' : 'Ouvrir la discussion'}</button>
        <Link href="/messages" className="bouton bouton-secondaire">Annuler</Link>
      </div>
    </form>
  );
}
