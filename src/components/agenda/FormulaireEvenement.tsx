'use client';

import { useState } from 'react';
import { useFormulaire } from '@/components/useFormulaire';
import Link from 'next/link';
import { enregistrerEvenementAction, type EtatFormulaire } from '@/lib/agenda/actions';
import type { Evenement, SorteEvenement } from '@/lib/agenda/types';
import type { MembreChoix } from '@/lib/taches/lecture';
import { ChampLieu } from '@/components/deplacement/ChampLieu';

interface Props {
  membres: MembreChoix[]; moi: string; aujourdhui: string; evenement?: Evenement; sorteInitiale?: SorteEvenement;
  /** Les dossiers ouverts, pour relier une formation à son affaire. */
  dossiers?: { id: string; nom: string }[];
  dossierInitial?: string;
  titreInitial?: string;
  /** Le jour proposé (AAAA-MM-JJ), depuis « Lire ce mail ». */
  jourInitial?: string;
  /** Une formation créée depuis un dossier reprend le lieu tapé dans son devis. */
  lieuInitial?: { libelle: string; point: { lon: number; lat: number } | null };
}

const SORTES: { cle: SorteEvenement; libelle: string }[] = [
  { cle: 'reunion', libelle: 'Réunion' }, { cle: 'formation', libelle: 'Formation' }, { cle: 'absence', libelle: 'Absence' },
];

/** Un événement : quoi, quand, où. Une absence : qui, du… au… */
export function FormulaireEvenement({ membres, moi, aujourdhui, evenement, sorteInitiale = 'reunion', dossiers = [], dossierInitial, titreInitial, jourInitial, lieuInitial }: Props) {
  const [etat, envoyer, enCours] = useFormulaire<EtatFormulaire>(enregistrerEvenementAction, {});
  const [sorte, setSorte] = useState<SorteEvenement>(evenement?.sorte ?? sorteInitiale);
  const [journee, setJournee] = useState(evenement ? !evenement.heureDebut : false);
  const [plusieursJours, setPlusieursJours] = useState(!!evenement?.jourFin);
  const absence = sorte === 'absence';
  const annuler = evenement ? `/agenda/${evenement.id}` : '/agenda';

  return (
    <form onSubmit={envoyer} className="formulaire-tache">
      {evenement && <input type="hidden" name="id" value={evenement.id} />}
      <fieldset>
        <legend className="etiquette">Quoi</legend>
        <div className="puces">
          {SORTES.map((s) => (
            <label key={s.cle} className="puce">
              <input type="radio" name="sorte" value={s.cle} checked={sorte === s.cle} onChange={() => setSorte(s.cle)} />{s.libelle}
            </label>
          ))}
        </div>
      </fieldset>

      {absence ? (
        <label className="grid gap-1.5">
          <span className="etiquette">Qui</span>
          <select name="membre" defaultValue={evenement?.membre?.id ?? moi} className="champ">
            {membres.filter((m) => !m.formateur).map((m) => <option key={m.id} value={m.id}>{m.id === moi ? 'Moi' : `${m.prenom} ${m.nom}`}</option>)}
          </select>
        </label>
      ) : (
        <label className="grid gap-1.5">
          <span className="etiquette">Titre</span>
          <input name="titre" required maxLength={160} defaultValue={evenement?.titre ?? titreInitial} autoFocus={!evenement} className="champ" autoComplete="off"
            placeholder={sorte === 'formation' ? 'Formation VO · SDIS (exemple)' : 'Réunion du bureau'} />
        </label>
      )}

      {!absence && dossiers.length > 0 && (
        <label className="grid gap-1.5">
          <span className="etiquette">Dossier <span className="font-normal text-doux">(facultatif)</span></span>
          <select name="dossier" defaultValue={evenement?.dossier ?? dossierInitial ?? ''} className="champ">
            <option value="">Aucun</option>
            {dossiers.map((d) => <option key={d.id} value={d.id}>{d.nom}</option>)}
          </select>
        </label>
      )}

      {!absence && (sorte === 'formation' ? (
            <div className="grid gap-1.5">
              <span className="etiquette">Où <span className="font-normal text-doux">(pour calculer le déplacement)</span></span>
              <ChampLieu valeurInitiale={evenement?.lieu ?? lieuInitial?.libelle ?? ''} pointInitial={evenement ? evenement.point ?? null : lieuInitial?.point ?? null} />
            </div>
          ) : (
            <label className="grid gap-1.5">
              <span className="etiquette">Où <span className="font-normal text-doux">(facultatif)</span></span>
              <input name="lieu" maxLength={300} defaultValue={evenement?.lieu ?? ''} className="champ" placeholder="Salle, adresse, ou lien de la visio" autoComplete="off" />
            </label>
          ))}

      <fieldset className="grid gap-2">
        <legend className="etiquette">Quand</legend>
        <div className="deux-champs">
          <label className="grid min-w-0 gap-1 text-sm text-doux">{absence || plusieursJours ? 'Du' : 'Le'}
            <input type="date" name="jour" required defaultValue={evenement?.jour ?? jourInitial ?? aujourdhui} className="champ" />
          </label>
          {(absence || plusieursJours) && (
            <label className="grid min-w-0 gap-1 text-sm text-doux">Au
              <input type="date" name="jour_fin" required={absence} defaultValue={evenement?.jourFin ?? undefined} className="champ" />
            </label>
          )}
        </div>
        {!absence && (
          <>
            <div className="flex flex-wrap gap-x-5 gap-y-2">
              <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="journee" checked={journee} onChange={(ev) => setJournee(ev.target.checked)} className="size-4" />Toute la journée</label>
              <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={plusieursJours} onChange={(ev) => setPlusieursJours(ev.target.checked)} className="size-4" />Sur plusieurs jours</label>
            </div>
            {!journee && (
              <div className="deux-champs">
                <label className="grid min-w-0 gap-1 text-sm text-doux">De<input type="time" name="heure_debut" required defaultValue={evenement?.heureDebut ?? undefined} className="champ" /></label>
                <label className="grid min-w-0 gap-1 text-sm text-doux">À<input type="time" name="heure_fin" defaultValue={evenement?.heureFin ?? undefined} className="champ" /></label>
              </div>
            )}
          </>
        )}
      </fieldset>

      {!absence && (
        <>
          <label className="flex items-start gap-2 text-sm">
            <input type="checkbox" name="a_confirmer" defaultChecked={evenement?.aConfirmer} className="mt-0.5 size-4" />
            <span>Date à confirmer <span className="block text-doux">Elle s’affiche en pointillé tant que ce n’est pas sûr.</span></span>
          </label>
        </>
      )}

      <label className="grid gap-1.5">
        <span className="etiquette">Note <span className="font-normal text-doux">(facultatif)</span></span>
        <textarea name="note" rows={3} maxLength={2000} defaultValue={evenement?.note ?? ''} className="champ"
          placeholder={absence ? 'Joignable par téléphone, par exemple' : 'Ordre du jour, ce qu’il faut apporter…'} />
      </label>

      {etat.erreur && <p role="alert" className="erreur">{etat.erreur}</p>}
      <div className="actions-formulaire">
        <button type="submit" className="bouton bouton-principal" disabled={enCours}>{enCours ? 'Un instant…' : evenement ? 'Enregistrer' : 'Ajouter à l’agenda'}</button>
        <Link href={annuler} className="bouton bouton-secondaire">Annuler</Link>
      </div>
    </form>
  );
}
