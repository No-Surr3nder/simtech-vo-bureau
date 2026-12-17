'use client';

import { useState, useTransition } from 'react';
import { enregistrerDepenseAction } from '@/lib/depenses/actions';
import { deposerFacture } from '@/lib/depenses/depot';
import { CATEGORIES_DEPENSE, LIBELLES_DEPENSE, LIBELLES_MOYEN, MOYENS_PAIEMENT, type Depense } from '@/lib/depenses/types';

/** Une dépense préremplie depuis un mouvement de la banque (objet, montant, date ; payée ce jour-là). */
export interface DepenseInitiale { objet: string; montant: number; le: string }

interface Props { aujourdhui: string; fournisseurs: string[]; depense?: Depense; initiale?: DepenseInitiale }

/**
 * Une dépense payée par l'asso : la facture en photo ou en PDF (ou pourquoi il n'y en a pas), le fournisseur,
 * ce que c'est, le montant, la date, et si elle est déjà payée. Un seul bouton : l'enregistrer.
 */
export function FormulaireDepense({ aujourdhui, fournisseurs, depense, initiale }: Props) {
  const [fichier, setFichier] = useState<File | null>(null);
  const [apercu, setApercu] = useState<string | null>(null);
  const [sansFacture, setSansFacture] = useState(depense ? !depense.justificatif : false);
  const [payee, setPayee] = useState(depense ? Boolean(depense.payeeLe) : true);
  const [erreur, setErreur] = useState<string | null>(null);
  const [enCours, demarrer] = useTransition();
  const correction = Boolean(depense);

  const choisir = (f: File | undefined) => {
    setErreur(null);
    if (apercu) URL.revokeObjectURL(apercu);
    setFichier(f ?? null);
    setApercu(f && f.type.startsWith('image/') ? URL.createObjectURL(f) : null);
  };
  const envoyer = (evenement: React.FormEvent<HTMLFormElement>) => {
    evenement.preventDefault();
    const form = new FormData(evenement.currentTarget);
    if (!correction && !sansFacture && !fichier) return setErreur('Ajoute la facture, ou dis pourquoi il n’y en a pas.');
    demarrer(async () => {
      setErreur(null);
      let chemin = depense?.justificatif ?? null;
      if (!correction && fichier && !sansFacture) {
        const depot = await deposerFacture(fichier);
        if ('erreur' in depot) return setErreur(depot.erreur);
        chemin = depot.chemin;
      }
      const r = await enregistrerDepenseAction(depense?.id ?? null, sansFacture && !correction ? null : chemin, form);
      if (r?.erreur) setErreur(r.erreur);
    });
  };

  return (
    <form onSubmit={envoyer} className="formulaire-frais">
      {!correction && (sansFacture ? (
        <div className="carte grid gap-2 p-4">
          <label className="etiquette" htmlFor="sans_justificatif">Pas de facture : pourquoi ?</label>
          <input id="sans_justificatif" name="sans_justificatif" required minLength={3} maxLength={300} autoFocus
                 placeholder="Facture à recevoir, achat en espèces sans ticket…" className="champ" />
          <button type="button" className="lien-discret justify-self-start" onClick={() => setSansFacture(false)}>J’ai la facture</button>
        </div>
      ) : (
        <>
          <label className={`photo-ticket ${apercu ? 'avec-photo' : ''}`}>
            {apercu
              // eslint-disable-next-line @next/next/no-img-element -- aperçu local (blob:), jamais envoyé tel quel
              ? <img src={apercu} alt="La facture choisie" />
              : <span>{fichier ? fichier.name : <><b>La facture</b><small>une photo, ou le PDF reçu</small></>}</span>}
            <input type="file" accept="image/*,application/pdf" className="sr-only" onChange={(e) => choisir(e.target.files?.[0])} />
          </label>
          {fichier
            ? <button type="button" className="lien-discret justify-self-start" onClick={() => choisir(undefined)}>Changer de fichier</button>
            : <button type="button" className="lien-discret justify-self-start" onClick={() => { setErreur(null); setSansFacture(true); }}>Pas de facture ?</button>}
        </>
      ))}
      {correction && !depense?.justificatif && (
        <div className="grid gap-1.5">
          <label className="etiquette" htmlFor="sans_justificatif">Pas de facture : pourquoi ?</label>
          <input id="sans_justificatif" name="sans_justificatif" required minLength={3} maxLength={300} defaultValue={depense?.sansJustificatif ?? ''} className="champ" />
        </div>
      )}

      <div className="deux-champs">
        <div>
          <label className="etiquette" htmlFor="fournisseur">Fournisseur</label>
          <input id="fournisseur" name="fournisseur" list="fournisseurs" required maxLength={160} autoComplete="off" className="champ"
                 placeholder="Assureur, boutique…" defaultValue={depense?.fournisseur ?? ''} />
          <datalist id="fournisseurs">{fournisseurs.map((f) => <option key={f} value={f} />)}</datalist>
        </div>
        <div>
          <label className="etiquette" htmlFor="categorie">Catégorie</label>
          <select id="categorie" name="categorie" className="champ" defaultValue={depense?.categorie ?? 'materiel'}>
            {CATEGORIES_DEPENSE.map((c) => <option key={c} value={c}>{LIBELLES_DEPENSE[c]}</option>)}
          </select>
        </div>
      </div>

      <label className="etiquette" htmlFor="objet">C’est…</label>
      <input id="objet" name="objet" required maxLength={200} className="champ" placeholder="Assurance, ventilateur, abonnement…"
             defaultValue={depense?.objet ?? initiale?.objet ?? ''} />

      <label className="etiquette" htmlFor="montant">Montant</label>
      <div className="champ-euros-grand">
        <input id="montant" name="montant" inputMode="decimal" autoComplete="off" placeholder="0,00" className="champ" required
               defaultValue={depense ? String(depense.montant).replace('.', ',') : initiale ? String(initiale.montant).replace('.', ',') : ''} />
        <span aria-hidden="true">€</span>
      </div>

      <div className="deux-champs">
        <div>
          <label className="etiquette" htmlFor="le">Date de la facture</label>
          <input id="le" name="le" type="date" max={aujourdhui} defaultValue={depense?.le ?? initiale?.le ?? aujourdhui} className="champ" required />
        </div>
        <div>
          <label className="etiquette" htmlFor="reference">N° de facture <span className="font-normal text-doux">(facultatif)</span></label>
          <input id="reference" name="reference" maxLength={60} className="champ" defaultValue={depense?.reference ?? ''} />
        </div>
      </div>

      <div className="carte grid gap-3 p-4">
        <label className="flex items-center gap-3">
          <span className="min-w-0 flex-1">
            <b className="block">Déjà payée</b>
            <span className="block text-sm text-doux">Par l’asso : carte, virement, prélèvement…</span>
          </span>
          <input type="checkbox" role="switch" name="payee" className="interrupteur" checked={payee} onChange={(e) => setPayee(e.target.checked)} />
        </label>
        {payee && (
          <div className="deux-champs">
            <div>
              <label className="etiquette" htmlFor="payee_le">Payée le</label>
              <input id="payee_le" name="payee_le" type="date" max={aujourdhui} defaultValue={depense?.payeeLe ?? depense?.le ?? initiale?.le ?? aujourdhui} className="champ" />
            </div>
            <div>
              <label className="etiquette" htmlFor="moyen">Par</label>
              <select id="moyen" name="moyen" className="champ" defaultValue={depense?.moyen ?? 'carte'}>
                {MOYENS_PAIEMENT.map((m) => <option key={m} value={m}>{LIBELLES_MOYEN[m]}</option>)}
              </select>
            </div>
          </div>
        )}
      </div>

      <label className="etiquette" htmlFor="note">Note <span className="font-normal text-doux">(facultatif)</span></label>
      <input id="note" name="note" maxLength={500} className="champ" defaultValue={depense?.note ?? ''} />

      {erreur && <p role="alert" className="erreur">{erreur}</p>}
      <button type="submit" className="bouton bouton-principal bouton-large" disabled={enCours}>
        {enCours ? 'Enregistrement…' : correction ? 'Enregistrer la correction' : 'Enregistrer la dépense'}
      </button>
    </form>
  );
}
