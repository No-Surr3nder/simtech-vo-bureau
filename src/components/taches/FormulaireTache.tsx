'use client';

import { useState } from 'react';
import { useFormulaire } from '@/components/useFormulaire';
import Link from 'next/link';
import { Puce } from '@/components/Puce';
import { creerTacheAction, modifierTacheAction, type EtatFormulaire } from '@/lib/taches/actions';
import { datesRapides } from '@/lib/taches/dates';
import type { MembreChoix } from '@/lib/taches/lecture';
import type { Tache } from '@/lib/taches/types';

interface Props {
  membres: MembreChoix[];
  moi: string;
  aujourdhui: string;
  /** Absente : création. Présente : modification. */
  tache?: Tache;
  retour: string;
  /** Créée depuis un dossier : elle lui appartient. */
  dossier?: { id: string; nom: string } | null;
  /** Titre et note proposés (depuis « Lire ce mail ») : à relire avant d'enregistrer. */
  titreInitial?: string;
  noteInitiale?: string;
}

type Pour = 'moi' | 'membre' | 'personne';

/** Une tâche en trois questions : quoi, pour qui, pour quand. */
export function FormulaireTache({ membres, moi, aujourdhui, tache, retour, dossier = null, titreInitial, noteInitiale }: Props) {
  const [etat, envoyer, enCours] = useFormulaire<EtatFormulaire>(tache ? modifierTacheAction : creerTacheAction, {});
  const rapides = datesRapides(aujourdhui);
  const autres = membres.filter((m) => m.id !== moi);

  const pourInitial: Pour = !tache ? 'moi' : !tache.responsable ? 'personne' : tache.responsable.id === moi ? 'moi' : 'membre';
  const quandInitial = !tache?.echeance ? '' : rapides.some((r) => r.valeur === tache.echeance) ? tache.echeance : 'choisir';
  const [pour, setPour] = useState<Pour>(pourInitial);
  const [quand, setQuand] = useState(quandInitial);
  const annuler = tache ? `/taches/${tache.id}` : dossier ? `/dossiers/${dossier.id}` : retour;

  return (
    <form onSubmit={envoyer} className="formulaire-tache">
      {tache && <input type="hidden" name="id" value={tache.id} />}
      <input type="hidden" name="retour" value={retour} />
      {dossier && <input type="hidden" name="dossier" value={dossier.id} />}
      {dossier && <p className="meta -mb-2">Pour le dossier <b className="font-semibold text-encre">{dossier.nom}</b></p>}

      <label className="grid gap-1.5">
        <span className="etiquette">Quoi</span>
        <input name="titre" required maxLength={160} autoFocus={!tache} defaultValue={tache?.titre ?? titreInitial}
          placeholder="Réserver la salle pour l’AG" className="champ" autoComplete="off" />
      </label>

      <fieldset>
        <legend className="etiquette">Pour qui</legend>
        <div className="puces">
          <Puce nom="pour" valeur="moi" coche={pour === 'moi'} onChange={() => setPour('moi')}>Moi</Puce>
          {autres.length > 0 && <Puce nom="pour" valeur="membre" coche={pour === 'membre'} onChange={() => setPour('membre')}>Un membre…</Puce>}
          <Puce nom="pour" valeur="personne" coche={pour === 'personne'} onChange={() => setPour('personne')}>À prendre</Puce>
        </div>
        {pour === 'membre' && (
          <select name="membre" required defaultValue={tache?.responsable?.id !== moi ? tache?.responsable?.id : undefined} className="champ mt-2" aria-label="Le membre">
            <option value="">Choisis…</option>
            {autres.map((m) => <option key={m.id} value={m.id}>{m.prenom} {m.nom}{m.formateur ? ' (formateur)' : ''}</option>)}
          </select>
        )}
        {pour === 'personne' && (
          <p className="aide">« À prendre » : elle s’affiche chez tout le monde, et le premier qui dit « Je prends » s’en occupe.</p>
        )}
      </fieldset>

      <fieldset>
        <legend className="etiquette">Pour quand</legend>
        <div className="puces">
          <Puce nom="echeance" valeur="" coche={quand === ''} onChange={() => setQuand('')}>Pas de date</Puce>
          {rapides.map((r) => (
            <Puce key={r.cle} nom="echeance" valeur={r.valeur} coche={quand === r.valeur} onChange={() => setQuand(r.valeur)}>{r.libelle}</Puce>
          ))}
          <Puce nom="echeance" valeur="choisir" coche={quand === 'choisir'} onChange={() => setQuand('choisir')}>Choisir…</Puce>
        </div>
        {quand === 'choisir' && (
          <input type="date" name="echeance_choisie" required min={aujourdhui} defaultValue={tache?.echeance ?? undefined} className="champ mt-2" aria-label="La date" />
        )}
      </fieldset>

      <label className="grid gap-1.5">
        <span className="etiquette">Note <span className="font-normal text-doux">(facultatif)</span></span>
        <textarea name="note" rows={3} maxLength={2000} defaultValue={tache?.note ?? noteInitiale ?? ''} className="champ" placeholder="Ce qu’il faut savoir pour s’y mettre" />
      </label>

      {etat.erreur && <p role="alert" className="erreur">{etat.erreur}</p>}
      <div className="actions-formulaire">
        <button type="submit" className="bouton bouton-principal" disabled={enCours}>
          {enCours ? 'Un instant…' : tache ? 'Enregistrer' : 'Créer la tâche'}
        </button>
        <Link href={annuler} className="bouton bouton-secondaire">Annuler</Link>
      </div>
    </form>
  );
}
