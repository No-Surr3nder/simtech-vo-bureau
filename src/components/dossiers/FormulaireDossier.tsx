'use client';

import { useState } from 'react';
import { useFormulaire } from '@/components/useFormulaire';
import Link from 'next/link';
import { Puce } from '@/components/Puce';
import { creerDossierAction, modifierDossierAction, type EtatFormulaire } from '@/lib/dossiers/actions';
import type { ClientResume, Dossier } from '@/lib/dossiers/types';
import type { MembreChoix } from '@/lib/taches/lecture';

interface Props {
  clients: ClientResume[];
  membres: MembreChoix[];
  moi: string;
  /** Absent : nouveau dossier. Présent : modification. */
  dossier?: Dossier;
  /** Client choisi d'avance (depuis la fiche d'un client). */
  clientInitial?: string;
  /** Titre et note proposés (depuis « Lire ce mail ») : à relire avant d'enregistrer. */
  titreInitial?: string;
  noteInitiale?: string;
}

type Pour = 'moi' | 'membre' | 'personne';

/** Un dossier en quatre questions : quoi, pour qui, de quoi il s'agit, qui s'en occupe. */
export function FormulaireDossier({ clients, membres, moi, dossier, clientInitial, titreInitial, noteInitiale }: Props) {
  const [etat, envoyer, enCours] = useFormulaire<EtatFormulaire>(dossier ? modifierDossierAction : creerDossierAction, {});
  const [sorte, setSorte] = useState<'affaire' | 'projet'>(dossier?.sorte ?? 'affaire');
  const [client, setClient] = useState<string>(dossier?.client?.id ?? clientInitial ?? (clients.length ? '' : 'nouveau'));
  const [pour, setPour] = useState<Pour>('moi');
  const autres = membres.filter((m) => m.id !== moi && !m.formateur);

  return (
    <form onSubmit={envoyer} className="formulaire-tache">
      {dossier && <input type="hidden" name="id" value={dossier.id} />}

      {!dossier && (
        <fieldset>
          <legend className="etiquette">C’est…</legend>
          <div className="puces">
            <Puce nom="sorte" valeur="affaire" coche={sorte === 'affaire'} onChange={() => setSorte('affaire')}>Une affaire avec un client</Puce>
            <Puce nom="sorte" valeur="projet" coche={sorte === 'projet'} onChange={() => setSorte('projet')}>Un projet du bureau</Puce>
          </div>
          {sorte === 'projet' && <p className="aide">Une AG, le site, une démarche : un projet a des tâches, pas de devis ni de facture.</p>}
        </fieldset>
      )}

      {sorte === 'affaire' && (
        <fieldset>
          <legend className="etiquette">Pour quel client</legend>
          {clients.length > 0 && (
            <select name="client" value={client} onChange={(e) => setClient(e.target.value)} className="champ" required aria-label="Le client">
              <option value="" disabled>Choisis…</option>
              {clients.map((c) => <option key={c.id} value={c.id}>{c.nom}{c.service ? ` · ${c.service}` : ''}</option>)}
              {!dossier && <option value="nouveau">+ Un nouveau client</option>}
            </select>
          )}
          {client === 'nouveau' && !dossier && (
            <div className="carte mt-2 grid gap-3 p-4">
              {clients.length === 0 && <input type="hidden" name="client" value="nouveau" />}
              <label className="grid gap-1.5">
                <span className="etiquette">Nom</span>
                <input name="client_nom" required maxLength={160} placeholder="SDIS 77" className="champ" autoComplete="off" />
              </label>
              <div className="deux-champs">
                <label className="grid gap-1.5">
                  <span className="etiquette">Service <span className="font-normal text-doux">(facultatif)</span></span>
                  <input name="client_service" maxLength={160} placeholder="Groupement formation" className="champ" autoComplete="off" />
                </label>
                <label className="grid gap-1.5">
                  <span className="etiquette">Ville <span className="font-normal text-doux">(facultatif)</span></span>
                  <input name="client_ville" maxLength={120} className="champ" autoComplete="off" />
                </label>
              </div>
              <fieldset>
                <legend className="etiquette">La VO est-elle déjà en place chez eux ?</legend>
                <ChoixVo nom="client_vo" />
                <p className="aide">La grille votée ne vaut que pour les SDIS qui ont déjà la VO (formateurs ou doctrine). Sinon, tout est sur devis.</p>
              </fieldset>
              <label className="flex items-center gap-2 text-[15px]">
                <input type="checkbox" name="client_prive" /> Ce n’est pas une personne publique (pas de Chorus Pro)
              </label>
              <p className="aide mt-0">Adresse, SIRET et contacts se complètent ensuite sur la fiche du client.</p>
            </div>
          )}
        </fieldset>
      )}

      <label className="grid gap-1.5">
        <span className="etiquette">{sorte === 'affaire' ? 'Ce qu’ils demandent' : 'Le projet'}</span>
        <input name="titre" required maxLength={160} defaultValue={dossier?.titre ?? titreInitial} autoFocus={!!dossier}
          placeholder={sorte === 'affaire' ? 'Formation chef d’agrès, 12 stagiaires' : 'Assemblée générale 2027'} className="champ" autoComplete="off" />
      </label>

      {!dossier && (
        <fieldset>
          <legend className="etiquette">Qui s’en occupe</legend>
          <div className="puces">
            <Puce nom="pour" valeur="moi" coche={pour === 'moi'} onChange={() => setPour('moi')}>Moi</Puce>
            {autres.length > 0 && <Puce nom="pour" valeur="membre" coche={pour === 'membre'} onChange={() => setPour('membre')}>Un membre…</Puce>}
            <Puce nom="pour" valeur="personne" coche={pour === 'personne'} onChange={() => setPour('personne')}>À prendre</Puce>
          </div>
          {pour === 'membre' && (
            <select name="membre" required defaultValue="" className="champ mt-2" aria-label="Le membre">
              <option value="" disabled>Choisis…</option>
              {autres.map((m) => <option key={m.id} value={m.id}>{m.prenom} {m.nom}</option>)}
            </select>
          )}
          <p className="aide">Celui qui prend la demande la suit jusqu’au paiement. Absent ? « Passer le dossier » le confie à un autre.</p>
        </fieldset>
      )}

      <label className="grid gap-1.5">
        <span className="etiquette">Description <span className="font-normal text-doux">(facultatif)</span></span>
        <textarea name="note" rows={4} maxLength={4000} defaultValue={dossier?.note ?? noteInitiale ?? ''} className="champ"
          placeholder={sorte === 'affaire' ? 'La demande telle qu’elle est arrivée : public, nombre de stagiaires, dates souhaitées…' : 'Ce qu’il faut faire, pour quand'} />
      </label>

      {etat.erreur && <p role="alert" className="erreur">{etat.erreur}</p>}
      <div className="actions-formulaire">
        <button type="submit" className="bouton bouton-principal" disabled={enCours}>
          {enCours ? 'Un instant…' : dossier ? 'Enregistrer' : 'Ouvrir le dossier'}
        </button>
        <Link href={dossier ? `/dossiers/${dossier.id}` : '/dossiers'} className="bouton bouton-secondaire">Annuler</Link>
      </div>
    </form>
  );
}

/** Oui, non, ou on ne sait pas encore. */
export function ChoixVo({ nom, valeur = null }: { nom: string; valeur?: boolean | null }) {
  const [choix, setChoix] = useState(valeur === true ? 'oui' : valeur === false ? 'non' : '');
  return (
    <div className="puces">
      <Puce nom={nom} valeur="oui" coche={choix === 'oui'} onChange={() => setChoix('oui')}>Oui</Puce>
      <Puce nom={nom} valeur="non" coche={choix === 'non'} onChange={() => setChoix('non')}>Non</Puce>
      <Puce nom={nom} valeur="" coche={choix === ''} onChange={() => setChoix('')}>Je ne sais pas</Puce>
    </div>
  );
}
