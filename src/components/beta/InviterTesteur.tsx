'use client';

import { useState } from 'react';
import { useFormulaire } from '@/components/useFormulaire';
import { inviterTesteurAction, type ResultatInvitation } from '@/lib/beta/actions';
import { messageInvitation } from '@/lib/beta/format';
import type { SdisAccole } from '@/lib/beta/sdis';
import { DUREES } from '@/lib/beta/types';

/** Inviter un testeur : son nom, son adresse, son SDIS (facultatif), la durée ; puis le message prêt à envoyer. */
export function InviterTesteur({ clients }: { clients: SdisAccole[] }) {
  const [etat, inviter, enCours] = useFormulaire<ResultatInvitation>(inviterTesteurAction, {}, { vider: true });
  const [copie, setCopie] = useState(false);
  const message = etat.invitation ? messageInvitation(etat.invitation) : null;
  const copier = async () => {
    if (!message) return;
    try {
      await navigator.clipboard.writeText(message);
      setCopie(true);
      setTimeout(() => setCopie(false), 3000);
    } catch {
      window.prompt('Copie ce message :', message);
    }
  };
  return (
    <>
      <form onSubmit={inviter} className="carte grid gap-3 p-4">
        <div className="deux-champs">
          <div>
            <label className="etiquette" htmlFor="label">Nom</label>
            <input id="label" name="label" required maxLength={120} placeholder="Paul Exemple" className="champ" />
          </div>
          <div>
            <label className="etiquette" htmlFor="email">Adresse</label>
            <input id="email" name="email" type="email" required className="champ" placeholder="paul@exemple.fr" />
          </div>
        </div>
        <div>
          <label className="etiquette" htmlFor="client">SDIS <span className="font-normal text-doux">(facultatif)</span></label>
          <select id="client" name="client" className="champ" defaultValue="">
            <option value="">Sans SDIS</option>
            {clients.map((c) => <option key={c.id} value={c.id}>{c.nom}</option>)}
          </select>
          {clients.length === 0 && <p className="mt-1 text-sm text-doux">Ajoute d’abord le SDIS dans Clients pour l’accoler ici.</p>}
        </div>
        <fieldset className="m-0 border-0 p-0">
          <legend className="etiquette">Durée</legend>
          <div className="puces-choix">
            {DUREES.map((d) => (
              <label key={d} className="puce-choix"><input type="radio" name="duree" value={d} defaultChecked={d === 15} /><span>{d} jours</span></label>
            ))}
          </div>
        </fieldset>
        <div><button type="submit" className="bouton bouton-principal" disabled={enCours}>{enCours ? '…' : 'Créer le lien'}</button></div>
        {etat.erreur && <p role="alert" className="erreur">{etat.erreur}</p>}
      </form>
      {message && etat.invitation && (
        <div className="bandeau-succes mt-3 grid gap-3" role="status">
          <p><b>Le lien de {etat.invitation.label} est prêt.</b> Il marche une fois, avec son adresse. Envoie-lui ce message :</p>
          <p className="message-invitation">{message}</p>
          <div className="flex flex-wrap gap-2">
            <button type="button" className="bouton bouton-principal bouton-petit" onClick={copier}>{copie ? 'Copié ✓' : 'Copier le message'}</button>
            <a className="bouton bouton-secondaire bouton-petit" href={`https://wa.me/?text=${encodeURIComponent(message)}`} target="_blank" rel="noopener noreferrer">WhatsApp</a>
            <a className="bouton bouton-secondaire bouton-petit" href={`sms:?&body=${encodeURIComponent(message)}`}>SMS</a>
            <a className="bouton bouton-secondaire bouton-petit" href={`mailto:${etat.invitation.email}?subject=${encodeURIComponent('Ton accès à SimFlow')}&body=${encodeURIComponent(message)}`}>Mail</a>
          </div>
        </div>
      )}
    </>
  );
}
