'use client';

import { useActionState } from 'react';
import Link from 'next/link';
import { ChoixVo } from '@/components/dossiers/FormulaireDossier';
import { enregistrerClientAction, type EtatFormulaire } from '@/lib/dossiers/actions';
import type { Client } from '@/lib/dossiers/types';

/** La fiche d'un client : ce qu'il faut pour un devis et une facture, rien de plus. */
export function FormulaireClient({ client }: { client?: Client }) {
  const [etat, envoyer, enCours] = useActionState<EtatFormulaire, FormData>(enregistrerClientAction, {});
  return (
    <form action={envoyer} className="formulaire-tache">
      {client && <input type="hidden" name="id" value={client.id} />}
      <label className="grid gap-1.5">
        <span className="etiquette">Nom</span>
        <input name="nom" required maxLength={160} defaultValue={client?.nom} autoFocus={!client} placeholder="SDIS 77" className="champ" autoComplete="organization" />
      </label>
      <label className="grid gap-1.5">
        <span className="etiquette">Service <span className="font-normal text-doux">(facultatif)</span></span>
        <input name="service" maxLength={160} defaultValue={client?.service ?? ''} placeholder="Groupement formation" className="champ" autoComplete="off" />
      </label>
      <label className="grid gap-1.5">
        <span className="etiquette">Adresse <span className="font-normal text-doux">(pour le devis et la facture)</span></span>
        <input name="adresse" maxLength={300} defaultValue={client?.adresse ?? ''} className="champ" autoComplete="street-address" />
      </label>
      <div className="deux-champs" style={{ gridTemplateColumns: 'minmax(0, 0.6fr) minmax(0, 1.4fr)' }}>
        <label className="grid gap-1.5">
          <span className="etiquette">Code postal</span>
          <input name="code_postal" maxLength={10} defaultValue={client?.codePostal ?? ''} className="champ" inputMode="numeric" autoComplete="postal-code" />
        </label>
        <label className="grid gap-1.5">
          <span className="etiquette">Ville</span>
          <input name="ville" maxLength={120} defaultValue={client?.ville ?? ''} className="champ" autoComplete="address-level2" />
        </label>
      </div>
      <label className="grid gap-1.5">
        <span className="etiquette">SIRET <span className="font-normal text-doux">(14 chiffres, sur leur bon de commande)</span></span>
        <input name="siret" maxLength={20} defaultValue={client?.siret ?? ''} className="champ font-mono" inputMode="numeric" autoComplete="off" />
      </label>
      <fieldset>
        <legend className="etiquette">La VO est-elle déjà en place chez eux ?</legend>
        <ChoixVo nom="vo" valeur={client?.voEnPlace ?? null} />
        <p className="aide">La grille votée ne vaut que si oui. Sinon, tout est sur devis.</p>
      </fieldset>
      <label className="flex items-center gap-2 text-[15px]">
        <input type="checkbox" name="prive" defaultChecked={client ? !client.personnePublique : false} /> Ce n’est pas une personne publique (pas de Chorus Pro)
      </label>
      <label className="grid gap-1.5">
        <span className="etiquette">Note <span className="font-normal text-doux">(facultatif)</span></span>
        <textarea name="note" rows={3} maxLength={2000} defaultValue={client?.note ?? ''} className="champ" placeholder="Ce qu’il faut savoir pour travailler avec eux" />
      </label>
      {etat.erreur && <p role="alert" className="erreur">{etat.erreur}</p>}
      <div className="actions-formulaire">
        <button type="submit" className="bouton bouton-principal" disabled={enCours}>{enCours ? 'Un instant…' : client ? 'Enregistrer' : 'Créer le client'}</button>
        <Link href={client ? `/clients/${client.id}` : '/clients'} className="bouton bouton-secondaire">Annuler</Link>
      </div>
    </form>
  );
}
