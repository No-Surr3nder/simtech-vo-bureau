'use client';

import { useState, useTransition } from 'react';
import { useAnnonce } from '@/components/Annonces';
import { FormulaireEnvoi } from '@/components/devis/FormulaireEnvoi';
import { envoyerFactureAction, marquerFactureEnvoyeeAction, marquerFacturePayeeAction } from '@/lib/factures/actions';
import type { EnvoiFacture, StatutFacture } from '@/lib/factures/types';

interface Props {
  facture: { id: string; numero: string; statut: StatutFacture; envoyeeLe: string | null; envoyeePar: EnvoiFacture | null; envoyeeA: string | null; echeance: string | null };
  peutAgir: boolean;
  responsable: string | null;
  personnePublique: boolean;
  contacts: { nom: string; email: string }[];
  messageParDefaut: string;
  aujourdhui: string;
}

const QUAND = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'long', timeZone: 'Europe/Paris' });
const JOUR = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'long', timeZone: 'UTC' });
const ENVOI: Record<EnvoiFacture, string> = { mail: 'Envoyée par mail', chorus: 'Déposée sur Chorus Pro', autre: 'Envoyée par un autre chemin' };

/** Ce qu'on fait d'une facture validée : l'envoyer (mail ou Chorus Pro), puis noter le paiement. */
export function ActionsFactureValidee({ facture: f, peutAgir, responsable, personnePublique, contacts, messageParDefaut, aujourdhui }: Props) {
  const annoncer = useAnnonce();
  const [enCours, demarrer] = useTransition();
  const [renvoyer, setRenvoyer] = useState(false);
  const [payeeLe, setPayeeLe] = useState(aujourdhui);
  const [paiement, setPaiement] = useState('Virement');

  if (!peutAgir) return <p className="bandeau-clos mt-4">C’est {responsable ?? 'le responsable du dossier'} qui envoie la facture et note le paiement.</p>;
  const marquer = (par: 'chorus' | 'autre') => demarrer(async () => {
    const r = await marquerFactureEnvoyeeAction(f.id, par);
    annoncer(r.erreur ? { texte: r.erreur, erreur: true } : { texte: par === 'chorus' ? 'Facture notée déposée sur Chorus Pro.' : 'Facture notée envoyée.' });
  });
  const payer = (e: React.FormEvent) => {
    e.preventDefault();
    demarrer(async () => {
      const r = await marquerFacturePayeeAction(f.id, payeeLe, paiement);
      annoncer(r.erreur ? { texte: r.erreur, erreur: true } : { texte: 'Facture payée. Le dossier passe à « Payé ».' });
    });
  };

  if (f.statut === 'validee' || (f.statut === 'envoyee' && renvoyer)) {
    return (
      <div className="mt-6 grid gap-3">
        {personnePublique && (
          <div className="carte grid gap-2 p-4">
            <b className="font-semibold">Personne publique : dépôt sur Chorus Pro</b>
            <span className="text-sm text-doux">
              Télécharge le PDF, dépose-le sur chorus-pro.gouv.fr (SIRET du client, et le code service ou le numéro d’engagement s’il y en a), puis note-le ici.
            </span>
            <div className="flex flex-wrap gap-2">
              <a href="https://chorus-pro.gouv.fr" target="_blank" rel="noopener" className="bouton bouton-secondaire bouton-petit">Ouvrir Chorus Pro ↗</a>
              <button type="button" className="bouton bouton-principal bouton-petit" onClick={() => marquer('chorus')} disabled={enCours}>Je l’ai déposée sur Chorus Pro</button>
            </div>
          </div>
        )}
        <FormulaireEnvoi
          titre={personnePublique ? 'Ou l’envoyer par mail' : 'Envoyer au client'} bouton="Envoyer la facture" contacts={contacts} message={messageParDefaut}
          envoyer={(donnees) => envoyerFactureAction(f.id, donnees)} onEnvoye={() => setRenvoyer(false)}
        />
        <div className="flex flex-wrap gap-x-5 gap-y-2">
          {f.statut === 'validee'
            ? <button type="button" className="ls-lien" onClick={() => marquer('autre')} disabled={enCours}>Je l’ai envoyée autrement</button>
            : <button type="button" className="ls-lien" onClick={() => setRenvoyer(false)}>Ne pas renvoyer</button>}
        </div>
      </div>
    );
  }
  if (f.statut === 'envoyee') {
    const enRetard = f.echeance && f.echeance < aujourdhui;
    return (
      <div className="mt-6 grid gap-3">
        <p className={enRetard ? 'bandeau-avis' : 'carte p-4'}>
          <b className="block font-semibold">
            {f.envoyeePar ? ENVOI[f.envoyeePar] : 'Envoyée'}{f.envoyeeA ? ` à ${f.envoyeeA}` : ''}{f.envoyeeLe ? `, le ${QUAND.format(new Date(f.envoyeeLe))}` : ''}.
          </b>
          <span className="block">{f.echeance ? (enRetard ? `Échue le ${JOUR.format(new Date(`${f.echeance}T12:00:00Z`))} : un mot de relance ?` : `À payer au plus tard le ${JOUR.format(new Date(`${f.echeance}T12:00:00Z`))}.`) : ''}</span>
        </p>
        <form onSubmit={payer} className="carte grid gap-3 p-4">
          <b className="font-semibold">Le paiement est arrivé ?</b>
          <div className="deux-champs">
            <label className="grid gap-1.5 text-sm font-medium">Reçu le
              <input type="date" className="champ" value={payeeLe} max={aujourdhui} onChange={(e) => setPayeeLe(e.target.value)} required />
            </label>
            <label className="grid gap-1.5 text-sm font-medium">Comment
              <input className="champ" value={paiement} onChange={(e) => setPaiement(e.target.value)} maxLength={200} placeholder="Virement, mandat administratif…" />
            </label>
          </div>
          <div><button type="submit" className="bouton bouton-principal" disabled={enCours}>{enCours ? 'Un instant…' : 'Noter le paiement'}</button></div>
        </form>
        <div><button type="button" className="ls-lien" onClick={() => setRenvoyer(true)}>Renvoyer la facture</button></div>
      </div>
    );
  }
  return null;
}
