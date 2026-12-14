'use client';

import { useState, useTransition } from 'react';
import { useAnnonce } from '@/components/Annonces';
import { FormulaireEnvoi } from '@/components/devis/FormulaireEnvoi';
import { envoyerAvoirAction, marquerAvoirEnvoyeAction, retirerAvoirAction, validerAvoirAction } from '@/lib/avoirs/actions';
import type { EnvoiAvoir, StatutAvoir } from '@/lib/avoirs/types';

interface Props {
  avoir: { id: string; numero: string | null; statut: StatutAvoir; factureNumero: string | null; envoyeLe: string | null; envoyePar: EnvoiAvoir | null; envoyeA: string | null };
  /** Celui qui a préparé l'avoir (premier avis) : c'est moi ? */
  monAvoir: boolean;
  avis1Prenom: string;
  /** Les membres qui peuvent donner le second avis, en toutes lettres : « Loïc, Edouard ou Vincent ». */
  autres: string;
  peutEnvoyer: boolean;
  responsable: string | null;
  personnePublique: boolean;
  contacts: { nom: string; email: string }[];
  messageParDefaut: string;
}

const QUAND = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'long', timeZone: 'Europe/Paris' });
const ENVOI: Record<EnvoiAvoir, string> = { mail: 'Envoyé par mail', chorus: 'Déposé sur Chorus Pro', autre: 'Envoyé par un autre chemin' };

/** Ce qu'on fait d'un avoir : le second avis (un autre membre), puis l'envoi au client. */
export function ActionsAvoir({ avoir: a, monAvoir, avis1Prenom, autres, peutEnvoyer, responsable, personnePublique, contacts, messageParDefaut }: Props) {
  const annoncer = useAnnonce();
  const [enCours, demarrer] = useTransition();
  const [renvoyer, setRenvoyer] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const facture = a.factureNumero ?? 'la facture';

  if (a.statut === 'premier_avis') {
    if (monAvoir) {
      const retirer = () => demarrer(async () => {
        const r = await retirerAvoirAction(a.id);
        if (r?.erreur) annoncer({ texte: r.erreur, erreur: true });
      });
      return (
        <div className="mt-6 grid gap-2">
          <p className="bandeau-avis">
            <b className="block font-semibold">Ton avoir attend un 2ᵉ avis.</b>
            <span className="block">{autres ? `${autres} peut le valider.` : 'Un autre membre du bureau le valide.'} D’ici là, {facture} reste due.</span>
          </p>
          <div><button type="button" className="ls-lien" onClick={retirer} disabled={enCours}>{enCours ? 'Un instant…' : 'Annuler l’avoir'}</button></div>
        </div>
      );
    }
    const valider = () => demarrer(async () => {
      const r = await validerAvoirAction(a.id);
      setErreur(r.erreur ?? null);
      if (!r.erreur) annoncer({ texte: `Avoir ${r.numero ?? ''} validé. ${facture} est annulée.` });
    });
    return (
      <div className="carte mt-6 grid gap-3 p-4">
        <span>
          <b className="block font-semibold">{avis1Prenom} veut annuler {facture}.</b>
          <span className="block text-sm text-doux">Relis le motif et les montants. En validant, l’avoir prend son numéro et {facture} est annulée pour de bon.</span>
        </span>
        {erreur && <p role="alert" className="erreur">{erreur}</p>}
        <div><button type="button" className="bouton bouton-principal" onClick={valider} disabled={enCours}>{enCours ? 'Un instant…' : 'Valider l’avoir (2ᵉ avis)'}</button></div>
      </div>
    );
  }

  if (!peutEnvoyer) return <p className="bandeau-clos mt-4">C’est {responsable ?? 'le responsable du dossier'} qui envoie l’avoir au client.</p>;
  const marquer = (par: 'chorus' | 'autre') => demarrer(async () => {
    const r = await marquerAvoirEnvoyeAction(a.id, par);
    annoncer(r.erreur ? { texte: r.erreur, erreur: true } : { texte: par === 'chorus' ? 'Avoir noté déposé sur Chorus Pro.' : 'Avoir noté envoyé.' });
  });

  if (a.statut === 'valide' || renvoyer) {
    return (
      <div className="mt-6 grid gap-3">
        {personnePublique && (
          <div className="carte grid gap-2 p-4">
            <b className="font-semibold">Personne publique : dépôt sur Chorus Pro</b>
            <span className="text-sm text-doux">Télécharge le PDF et dépose-le sur chorus-pro.gouv.fr comme un avoir de {facture}, puis note-le ici.</span>
            <div className="flex flex-wrap gap-2">
              <a href="https://chorus-pro.gouv.fr" target="_blank" rel="noopener" className="bouton bouton-secondaire bouton-petit">Ouvrir Chorus Pro ↗</a>
              <button type="button" className="bouton bouton-principal bouton-petit" onClick={() => marquer('chorus')} disabled={enCours}>Je l’ai déposé sur Chorus Pro</button>
            </div>
          </div>
        )}
        <FormulaireEnvoi
          titre={personnePublique ? 'Ou l’envoyer par mail' : 'Envoyer au client'} bouton="Envoyer l’avoir" contacts={contacts} message={messageParDefaut}
          envoyer={(donnees) => envoyerAvoirAction(a.id, donnees)} onEnvoye={() => setRenvoyer(false)}
        />
        <div className="flex flex-wrap gap-x-5 gap-y-2">
          {a.statut === 'valide'
            ? <button type="button" className="ls-lien" onClick={() => marquer('autre')} disabled={enCours}>Je l’ai envoyé autrement</button>
            : <button type="button" className="ls-lien" onClick={() => setRenvoyer(false)}>Ne pas renvoyer</button>}
        </div>
      </div>
    );
  }
  return (
    <div className="mt-6 grid gap-3">
      <p className="carte p-4">
        <b className="block font-semibold">{a.envoyePar ? ENVOI[a.envoyePar] : 'Envoyé'}{a.envoyeA ? ` à ${a.envoyeA}` : ''}{a.envoyeLe ? `, le ${QUAND.format(new Date(a.envoyeLe))}` : ''}.</b>
        <span className="block text-sm text-doux">Le client sait que {facture} n’est plus à payer.</span>
      </p>
      <div><button type="button" className="ls-lien" onClick={() => setRenvoyer(true)}>Renvoyer l’avoir</button></div>
    </div>
  );
}
