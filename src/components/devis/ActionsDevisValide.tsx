'use client';

import { useState, useTransition } from 'react';
import { useAnnonce } from '@/components/Annonces';
import { deciderDevisAction, envoyerDevisAction, marquerEnvoyeAction } from '@/lib/devis/actions';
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
        <FormulaireEnvoi devisId={devis.id} contacts={contacts} message={messageParDefaut} onEnvoye={() => setRenvoyer(false)} />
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

/** Le mail au client : depuis l'adresse de l'asso, avec le PDF archivé en pièce jointe. */
function FormulaireEnvoi({ devisId, contacts, message, onEnvoye }: { devisId: string; contacts: { nom: string; email: string }[]; message: string; onEnvoye: () => void }) {
  const annoncer = useAnnonce();
  const [enCours, demarrer] = useTransition();
  const [choix, setChoix] = useState(contacts[0]?.email ?? 'autre');
  const [autre, setAutre] = useState('');
  const [texte, setTexte] = useState(message);
  const [copie, setCopie] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const a = choix === 'autre' ? autre : choix;
  const envoyer = (e: React.FormEvent) => {
    e.preventDefault();
    demarrer(async () => {
      const r = await envoyerDevisAction(devisId, { a, message: texte, copieMoi: copie });
      setErreur(r.erreur ?? null);
      if (!r.erreur) {
        annoncer({ texte: `Devis envoyé à ${a}.` });
        onEnvoye();
      }
    });
  };
  return (
    <form onSubmit={envoyer} className="carte grid gap-4 p-4">
      <b className="font-semibold">Envoyer au client</b>
      <label className="grid gap-1.5">
        <span className="etiquette">À</span>
        <select className="champ" value={choix} onChange={(e) => setChoix(e.target.value)}>
          {contacts.map((c) => <option key={c.email} value={c.email}>{c.nom} · {c.email}</option>)}
          <option value="autre">Une autre adresse…</option>
        </select>
      </label>
      {choix === 'autre' && (
        <input type="email" className="champ" value={autre} onChange={(e) => setAutre(e.target.value)} placeholder="prenom.nom@sdis.fr" aria-label="Adresse du destinataire" required autoComplete="off" />
      )}
      <label className="grid gap-1.5">
        <span className="etiquette">Message</span>
        <textarea className="champ" rows={9} value={texte} onChange={(e) => setTexte(e.target.value)} maxLength={4000} required />
      </label>
      <label className="flex items-center gap-2 text-[15px]">
        <input type="checkbox" checked={copie} onChange={(e) => setCopie(e.target.checked)} /> M’en envoyer une copie
      </label>
      <p className="aide">Part de l’adresse de l’asso, avec le PDF en pièce jointe. Une copie reste dans la boîte de l’asso, et les réponses y arrivent.</p>
      {erreur && <p role="alert" className="erreur">{erreur}</p>}
      <div><button type="submit" className="bouton bouton-principal" disabled={enCours || !a}>{enCours ? 'Envoi…' : 'Envoyer le devis'}</button></div>
    </form>
  );
}
