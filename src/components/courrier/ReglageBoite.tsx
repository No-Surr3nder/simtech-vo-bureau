'use client';

import { useState, useTransition } from 'react';
import { useFormulaire } from '@/components/useFormulaire';
import { TitreSection } from '@/components/Elements';
import { Icone } from '@/components/Icone';
import { brancherBoiteAction, debrancherBoiteAction, type EtatBoite } from '@/lib/courrier/boite-actions';

export interface Branchee { adresse: string; releve: string | null; erreur: string | null; mails: number }

/** Brancher ma boîte prénom@ : l'adresse et son mot de passe, gardé chiffré ; personne d'autre ne voit rien. */
export function ReglageBoite({ branchee, domaine }: { branchee: Branchee | null; domaine: string }) {
  const [changer, setChanger] = useState(false);
  const [debrancher, setDebrancher] = useState(false);
  const [erreurDebranchement, setErreurDebranchement] = useState<string | null>(null);
  const [enCours, demarrer] = useTransition();
  const [etat, envoyer, envoi] = useFormulaire<EtatBoite>(async (avant, form) => {
    const r = await brancherBoiteAction(avant, form);
    if (r.branchee) setChanger(false);
    return r;
  }, {});

  const formulaire = (
    <form onSubmit={envoyer} className="carte grid gap-4 p-4">
      {!branchee && <p className="text-[15px]">Tes mails arrivent dans Messages › Ma boîte, et tu réponds depuis l’appli, avec ton adresse. Toi seul les vois.</p>}
      <div>
        <label className="etiquette" htmlFor="boite-adresse">Ton adresse de l’asso</label>
        <input id="boite-adresse" name="adresse" className="champ" type="email" required defaultValue={branchee?.adresse ?? ''} placeholder={`prenom.nom@${domaine}`} autoComplete="email" readOnly={!!branchee} />
      </div>
      <div>
        <label className="etiquette" htmlFor="boite-mdp">{branchee ? 'Nouveau mot de passe de cette boîte' : 'Mot de passe de cette boîte'}</label>
        <input id="boite-mdp" name="mot_de_passe" className="champ" type="password" required autoComplete="off" />
        <p className="aide">Le mieux : dans Infomaniak Mail, ajoute un appareil « Bureau SimTech-VO » à ton adresse ; il te donne un mot de passe pour lui seul, que tu peux couper sans toucher au reste.</p>
      </div>
      {etat.erreur && <p className="erreur" role="alert">{etat.erreur}</p>}
      <div className="flex flex-wrap items-center gap-3">
        <button type="submit" className="bouton bouton-principal" disabled={envoi}>{envoi ? 'Connexion à la boîte…' : branchee ? 'Tester et enregistrer' : 'Tester et brancher'}</button>
        {branchee
          ? <button type="button" className="bouton bouton-secondaire" onClick={() => setChanger(false)}>Garder l’ancien</button>
          : <span className="text-sm text-doux">L’appli essaie d’abord de lire et d’envoyer.</span>}
      </div>
    </form>
  );

  return (
    <>
      {!branchee || changer ? formulaire : (
        <div className="carte p-4">
          <div className="flex items-start gap-3">
            <span className={`point-verif ${branchee.erreur ? 'ko' : 'ok'} mt-0.5`}><Icone nom={branchee.erreur ? 'croix' : 'coche'} className="size-3.5" /></span>
            <div className="min-w-0 flex-1">
              <p className="truncate font-semibold">{branchee.adresse}</p>
              <p className="text-sm text-doux">
                {branchee.erreur
                  ? 'Le dernier relevé n’a pas marché. Si tu as changé le mot de passe de la boîte, enregistre le nouveau.'
                  : branchee.releve ? `Branchée · relevée ${branchee.releve}, toutes les 5 minutes · ${branchee.mails} mail${branchee.mails > 1 ? 's' : ''}` : 'Branchée · le premier relevé arrive dans les 5 minutes (les 12 derniers mois).'}
              </p>
            </div>
          </div>
          {debrancher
            ? (
              <div className="mt-4 grid gap-3">
                <p className="text-sm"><b className="font-semibold">Débrancher ta boîte ?</b> Ses mails quittent l’appli (ceux partagés dans un dossier y restent) et le mot de passe est effacé du coffre. Tes mails restent dans ta boîte Infomaniak.</p>
                {erreurDebranchement && <p className="erreur" role="alert">{erreurDebranchement}</p>}
                <div className="flex flex-wrap gap-2">
                  <button type="button" className="bouton bouton-danger bouton-petit" disabled={enCours}
                    onClick={() => demarrer(async () => { const r = await debrancherBoiteAction(); if (r.erreur) setErreurDebranchement(r.erreur); else setDebrancher(false); })}>
                    {enCours ? 'Un instant…' : 'Débrancher'}
                  </button>
                  <button type="button" className="bouton bouton-secondaire bouton-petit" onClick={() => setDebrancher(false)}>Garder</button>
                </div>
              </div>
            )
            : (
              <div className="mt-4 flex flex-wrap gap-2">
                <button type="button" className="bouton bouton-secondaire bouton-petit" onClick={() => setChanger(true)}>Changer le mot de passe</button>
                <button type="button" className="bouton bouton-secondaire bouton-petit lien-danger" onClick={() => setDebrancher(true)}>Débrancher</button>
              </div>
            )}
        </div>
      )}

      <TitreSection>Ta vie privée</TitreSection>
      <ul className="liste">
        <li className="ligne items-start"><Icone nom="cadenas" className="mt-0.5 size-4 shrink-0" /><span><b className="font-semibold">Toi seul vois ta boîte.</b> Ni les autres membres, ni un administrateur, ni le journal du bureau.</span></li>
        <li className="ligne items-start"><Icone nom="cadenas" className="mt-0.5 size-4 shrink-0" /><span><b className="font-semibold">Le mot de passe est gardé chiffré</b> dans le coffre de la base. Personne ne peut le lire ni le recopier.</span></li>
        <li className="ligne items-start"><Icone nom="coche" className="mt-0.5 size-4 shrink-0" /><span><b className="font-semibold">Ta boîte reste intacte.</b> L’appli lit sans rien supprimer ni marquer lu ; elle n’écrit que tes réponses, dans tes envoyés.</span></li>
        <li className="ligne items-start"><Icone nom="dossier" className="mt-0.5 size-4 shrink-0" /><span><b className="font-semibold">Tu partages ce que tu veux.</b> Un mail d’affaire se partage dans son dossier : le bureau voit cette conversation, rien d’autre.</span></li>
      </ul>
    </>
  );
}
