'use client';

import { useState, useTransition } from 'react';
import { useAnnonce } from '@/components/Annonces';
import { deciderDevisAction, envoyerDevisAction, marquerEnvoyeAction } from '@/lib/devis/actions';
import { FormulaireEnvoi } from './FormulaireEnvoi';
import type { StatutDevis } from '@/lib/devis/types';

interface Props {
  devis: { id: string; numero: string; statut: StatutDevis; envoyeLe: string | null; envoyeA: string | null };
  peutAgir: boolean;
  responsable: string | null;
  /** Les personnes du client qui ont une adresse. */
  contacts: { nom: string; email: string }[];
  messageParDefaut: string;
}

const QUAND = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'long', timeZone: 'Europe/Paris' });

/** Ce qu'on fait d'un devis validé : l'envoyer, puis noter la réponse du client. */
export function ActionsDevisValide({ devis, peutAgir, responsable, contacts, messageParDefaut }: Props) {
  const annoncer = useAnnonce();
  const [enCours, demarrer] = useTransition();
  const [renvoyer, setRenvoyer] = useState(false);

  if (!peutAgir) {
    return <p className="bandeau-clos mt-4">C’est {responsable ?? 'le responsable du dossier'} qui envoie le devis et note la réponse du client.</p>;
  }
  const decider = (issue: 'accepte' | 'refuse' | 'annule', texte: string) => demarrer(async () => {
    const r = await deciderDevisAction(devis.id, issue);
    annoncer(r.erreur ? { texte: r.erreur, erreur: true } : { texte });
  });
  const autrement = () => demarrer(async () => {
    const r = await marquerEnvoyeAction(devis.id);
    annoncer(r.erreur ? { texte: r.erreur, erreur: true } : { texte: 'Devis noté comme envoyé.' });
  });
  const annulerDevis = (
    <button type="button" className="ls-lien" onClick={() => decider('annule', `Devis ${devis.numero} annulé. Il garde son numéro.`)} disabled={enCours}>
      Annuler ce devis (il garde son numéro)
    </button>
  );

  if (devis.statut === 'valide' || (devis.statut === 'envoye' && renvoyer)) {
    return (
      <div className="mt-6">
        <FormulaireEnvoi
          titre="Envoyer au client" bouton="Envoyer le devis" contacts={contacts} message={messageParDefaut}
          envoyer={(donnees) => envoyerDevisAction(devis.id, donnees)} onEnvoye={() => setRenvoyer(false)}
        />
        <div className="mt-3 flex flex-wrap gap-x-5 gap-y-2">
          {devis.statut === 'valide'
            ? <button type="button" className="ls-lien" onClick={autrement} disabled={enCours}>Je l’ai envoyé autrement</button>
            : <button type="button" className="ls-lien" onClick={() => setRenvoyer(false)}>Ne pas renvoyer</button>}
          {annulerDevis}
        </div>
      </div>
    );
  }
  if (devis.statut === 'envoye') {
    return (
      <div className="mt-6">
        <p className="carte p-4">
          <b className="block font-semibold">{devis.envoyeA ? `Envoyé à ${devis.envoyeA}` : 'Envoyé par un autre chemin'}{devis.envoyeLe ? `, le ${QUAND.format(new Date(devis.envoyeLe))}` : ''}.</b>
          <span className="block text-doux">Le client a répondu ? Note-le : accepté, le dossier passe à la formation.</span>
        </p>
        <div className="actions-devis">
          <button type="button" className="bouton bouton-principal" onClick={() => decider('accepte', 'Devis accepté. Le dossier passe à la formation.')} disabled={enCours}>Le client a accepté</button>
          <button type="button" className="bouton bouton-secondaire" onClick={() => decider('refuse', 'Devis noté refusé.')} disabled={enCours}>Il a refusé</button>
        </div>
        <div className="mt-1 flex flex-wrap gap-x-5 gap-y-2">
          <button type="button" className="ls-lien" onClick={() => setRenvoyer(true)}>Renvoyer le devis</button>
          {annulerDevis}
        </div>
      </div>
    );
  }
  return null;
}
