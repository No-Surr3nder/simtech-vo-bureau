'use client';

import Link from 'next/link';
import { useState } from 'react';
import { useFormulaire } from '@/components/useFormulaire';
import { ListeGrades } from '@/components/clients/Contacts';
import { enregistrerPersonneAction, type EtatPersonne } from '@/lib/repertoire/actions';
import { CATEGORIES, LIBELLES_CATEGORIE, LONGUEURS, type Categorie, type Personne } from '@/lib/repertoire/types';

export interface PreRempli { categorie?: Categorie; client?: string; email?: string; nom?: string; prenom?: string; grade?: string; fonction?: string; telephone?: string; organisme?: string }

/** Ajouter ou corriger une personne du répertoire. */
export function FormulairePersonne({ personne, clients, structures, preRempli = {} }: {
  personne?: Personne;
  clients: { id: string; nom: string }[];
  structures: string[];
  preRempli?: PreRempli;
}) {
  const [etat, envoyer, enCours] = useFormulaire<EtatPersonne>(enregistrerPersonneAction, {});
  const [categorie, setCategorie] = useState<Categorie>(personne?.categorie ?? preRempli.categorie ?? (preRempli.client ? 'client' : 'pompier'));
  const retour = personne ? `/repertoire/${personne.id}` : '/repertoire';
  return (
    <form onSubmit={envoyer} className="formulaire-personne grid gap-5">
      {personne && <input type="hidden" name="id" value={personne.id} />}

      <fieldset>
        <legend className="etiquette">Qui est-ce ?</legend>
        <div className="puces-choix">
          {CATEGORIES.map((c) => (
            <label key={c} className="puce-choix">
              <input type="radio" name="categorie" value={c} checked={categorie === c} onChange={() => setCategorie(c)} />
              <span>{LIBELLES_CATEGORIE[c].une}</span>
            </label>
          ))}
        </div>
        <p className="aide mt-2">{LIBELLES_CATEGORIE[categorie].exemple}.</p>
      </fieldset>

      <div hidden={categorie !== 'client'}>
        <label className="etiquette" htmlFor="client">Client</label>
        {clients.length > 0 ? (
          <select id="client" name="client" className="champ" required={categorie === 'client'} defaultValue={personne?.client?.id ?? preRempli.client ?? ''}>
            <option value="" disabled>Choisis…</option>
            {clients.map((c) => <option key={c.id} value={c.id}>{c.nom}</option>)}
          </select>
        ) : (
          <p className="aide">Aucun client pour l’instant : un client naît avec son premier dossier. Range cette personne en « Pompier » en attendant.</p>
        )}
      </div>
      <div hidden={categorie === 'client'}>
        <label className="etiquette" htmlFor="organisme">Structure <span className="font-normal text-doux">· facultatif</span></label>
        <input id="organisme" name="organisme" className="champ" maxLength={LONGUEURS.organisme} list="structures-repertoire" autoComplete="off"
               defaultValue={personne?.organisme ?? preRempli.organisme ?? ''} placeholder="SDIS 33, ENSOSP, nom de la marque…" />
        <datalist id="structures-repertoire">{structures.map((s) => <option key={s} value={s} />)}</datalist>
      </div>

      <div>
        <span className="etiquette">Nom</span>
        <div className="deux-champs">
          <input name="prenom" maxLength={LONGUEURS.prenom} defaultValue={personne?.prenom ?? preRempli.prenom ?? ''} placeholder="Prénom" aria-label="Prénom" className="champ" autoComplete="off" autoFocus={!personne} />
          <input name="nom" required maxLength={LONGUEURS.nom} defaultValue={personne?.nom ?? preRempli.nom ?? ''} placeholder="Nom" aria-label="Nom" className="champ" autoComplete="off" />
        </div>
      </div>
      <div className="champs-adaptes">
        <div>
          <label className="etiquette" htmlFor="grade">Grade <span className="font-normal text-doux">· facultatif</span></label>
          <input id="grade" name="grade" maxLength={LONGUEURS.grade} defaultValue={personne?.grade ?? preRempli.grade ?? ''} placeholder="Capitaine…" className="champ" autoComplete="off" list="grades-pompiers" />
          <ListeGrades />
        </div>
        <div>
          <label className="etiquette" htmlFor="fonction">Fonction</label>
          <input id="fonction" name="fonction" maxLength={LONGUEURS.fonction} defaultValue={personne?.fonction ?? preRempli.fonction ?? ''} placeholder="Chef de groupement, commercial…" className="champ" autoComplete="off" />
        </div>
      </div>
      <div className="champs-adaptes">
        <div>
          <label className="etiquette" htmlFor="email">Mail</label>
          <input id="email" name="email" type="email" maxLength={LONGUEURS.email} defaultValue={personne?.email ?? preRempli.email ?? ''} placeholder="prenom.nom@exemple.fr" className="champ" autoComplete="off" />
        </div>
        <div>
          <label className="etiquette" htmlFor="telephone">Téléphone</label>
          <input id="telephone" name="telephone" type="tel" maxLength={LONGUEURS.telephone} defaultValue={personne?.telephone ?? preRempli.telephone ?? ''} placeholder="06 12 34 56 78" className="champ" autoComplete="off" />
        </div>
      </div>
      <div>
        <label className="etiquette" htmlFor="note">Note du bureau <span className="font-normal text-doux">· facultatif</span></label>
        <textarea id="note" name="note" rows={3} maxLength={LONGUEURS.note} defaultValue={personne?.note ?? ''} className="champ"
                  placeholder="Où vous vous êtes connus, de quoi vous parlez." />
        <p className="aide mt-1">Le bureau seul la lit. Pas de donnée sensible (santé, opinions, vie privée).</p>
      </div>

      {etat.erreur && <p role="alert" className="erreur">{etat.erreur}</p>}
      <div className="flex flex-wrap items-center gap-3">
        <button type="submit" className="bouton bouton-principal" disabled={enCours}>{enCours ? 'Enregistrement…' : personne ? 'Enregistrer' : 'Ajouter au répertoire'}</button>
        <Link href={retour} className="lien-discret">Annuler</Link>
      </div>
    </form>
  );
}
