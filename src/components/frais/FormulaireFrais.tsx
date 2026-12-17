'use client';

import { useState, useTransition } from 'react';
import { declarerFraisAction } from '@/lib/frais/actions';
import { deposerJustificatif } from '@/lib/frais/depot';
import { CATEGORIES_FRAIS, LIBELLES_FRAIS } from '@/lib/frais/types';

interface Props {
  membre: string;
  aujourdhui: string;
  sessions: { id: string; titre: string; quand: string }[];
  sessionChoisie: string | null;
  tresorier: string | null;
}

/**
 * Un frais en photo : le ticket, le montant, ce que c'est, la session. Un seul bouton : l'envoyer.
 * Sans ticket (perdu, péage sans ticket), on dit pourquoi : le trésorier le voit.
 */
export function FormulaireFrais({ membre, aujourdhui, sessions, sessionChoisie, tresorier }: Props) {
  const [fichier, setFichier] = useState<File | null>(null);
  const [apercu, setApercu] = useState<string | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  const [sansTicket, setSansTicket] = useState(false);
  const [don, setDon] = useState(false);
  const [enCours, demarrer] = useTransition();

  const choisir = (f: File | undefined) => {
    setErreur(null);
    if (apercu) URL.revokeObjectURL(apercu);
    setFichier(f ?? null);
    setApercu(f && f.type.startsWith('image/') ? URL.createObjectURL(f) : null);
  };
  const envoyer = (evenement: React.FormEvent<HTMLFormElement>) => {
    evenement.preventDefault();
    const form = new FormData(evenement.currentTarget);
    if (sansTicket) {
      demarrer(async () => {
        setErreur(null);
        const r = await declarerFraisAction(null, form);
        if (r?.erreur) setErreur(r.erreur);
      });
      return;
    }
    if (!fichier) return setErreur('Ajoute la photo du ticket, ou dis pourquoi il n’y en a pas.');
    demarrer(async () => {
      setErreur(null);
      const depot = await deposerJustificatif(fichier, membre);
      if ('erreur' in depot) return setErreur(depot.erreur);
      const r = await declarerFraisAction(depot.chemin, form);
      if (r?.erreur) setErreur(r.erreur);
    });
  };

  return (
    <form onSubmit={envoyer} className="formulaire-frais">
      {sansTicket ? (
        <div className="carte grid gap-2 p-4">
          <label className="etiquette" htmlFor="sans_justificatif">Pas de justificatif : pourquoi ?</label>
          <input id="sans_justificatif" name="sans_justificatif" required minLength={3} maxLength={300} autoFocus
                 placeholder="Ticket perdu, péage sans ticket…" className="champ" />
          <p className="text-sm text-doux">Le trésorier le verra. Si tu as une autre trace (relevé de carte, mail), garde-la.</p>
          <button type="button" className="lien-discret justify-self-start" onClick={() => setSansTicket(false)}>J’ai un justificatif</button>
        </div>
      ) : (
        <>
          <label className={`photo-ticket ${apercu ? 'avec-photo' : ''}`}>
            {apercu
              // eslint-disable-next-line @next/next/no-img-element -- aperçu local (blob:), jamais envoyé tel quel
              ? <img src={apercu} alt="Le ticket choisi" />
              : <span>{fichier ? fichier.name : <><b>Photographier le ticket</b><small>ou choisir une photo, un PDF</small></>}</span>}
            <input type="file" accept="image/*,application/pdf" className="sr-only" onChange={(e) => choisir(e.target.files?.[0])} />
          </label>
          {fichier
            ? <button type="button" className="lien-discret justify-self-start" onClick={() => choisir(undefined)}>Changer de photo</button>
            : <button type="button" className="lien-discret justify-self-start" onClick={() => { setErreur(null); setSansTicket(true); }}>Pas de justificatif ?</button>}
        </>
      )}

      <label className="etiquette" htmlFor="montant">Montant</label>
      <div className="champ-euros-grand">
        <input id="montant" name="montant" inputMode="decimal" autoComplete="off" placeholder="0,00" className="champ" required />
        <span aria-hidden="true">€</span>
      </div>

      <fieldset>
        <legend className="etiquette">C’est…</legend>
        <div className="puces-choix">
          {CATEGORIES_FRAIS.map((c, i) => (
            <label key={c} className="puce-choix">
              <input type="radio" name="categorie" value={c} defaultChecked={i === 0} />
              <span>{LIBELLES_FRAIS[c]}</span>
            </label>
          ))}
        </div>
      </fieldset>

      <div className="deux-champs">
        <div>
          <label className="etiquette" htmlFor="le">Date du ticket</label>
          <input id="le" name="le" type="date" max={aujourdhui} defaultValue={aujourdhui} className="champ" required />
        </div>
        {sessions.length > 0 && (
          <div>
            <label className="etiquette" htmlFor="session">Session</label>
            <select id="session" name="session" className="champ" defaultValue={sessionChoisie ?? ''}>
              <option value="">Aucune</option>
              {sessions.map((s) => <option key={s.id} value={s.id}>{s.titre} · {s.quand}</option>)}
            </select>
          </div>
        )}
      </div>

      <label className="etiquette" htmlFor="note">Note <span className="font-normal text-doux">(facultatif)</span></label>
      <input id="note" name="note" maxLength={500} placeholder="A6 aller-retour, repas de l’équipe…" className="champ" />

      <label className="carte flex items-center gap-3 p-4">
        <span className="min-w-0 flex-1">
          <b className="block">Don à l’asso</b>
          <span className="block text-sm text-doux">Je ne demande pas de remboursement : ce frais compte comme un don.</span>
        </span>
        <input type="checkbox" role="switch" name="don" className="interrupteur" checked={don} onChange={(e) => setDon(e.target.checked)} />
      </label>

      {erreur && <p role="alert" className="erreur">{erreur}</p>}
      <button type="submit" className="bouton bouton-principal bouton-large" disabled={enCours}>
        {enCours ? 'Envoi…' : don ? 'Enregistrer le don' : tresorier ? `Envoyer à ${tresorier}` : 'Envoyer au trésorier'}
      </button>
    </form>
  );
}
