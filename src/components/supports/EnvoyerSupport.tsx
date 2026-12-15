'use client';

import { useRef, useState, useTransition } from 'react';
import { enregistrerSupportAction } from '@/lib/supports/actions';
import { deposerFichier } from '@/lib/supports/depot';
import { tailleLisible, titreDepuisNom } from '@/lib/supports/format';

/** Ajouter un support : choisir le fichier, vérifier le titre, envoyer. Avec une formation : il y est choisi d'office. */
export function EnvoyerSupport({ evenement = null, libelle = 'Ajouter un support' }: { evenement?: string | null; libelle?: string }) {
  const champ = useRef<HTMLInputElement>(null);
  const [fichier, setFichier] = useState<File | null>(null);
  const [titre, setTitre] = useState('');
  const [erreur, setErreur] = useState<string | null>(null);
  const [enCours, demarrer] = useTransition();

  const choisir = (f: File | undefined) => {
    setErreur(null);
    setFichier(f ?? null);
    if (f) setTitre(titreDepuisNom(f.name));
  };
  const envoyer = () => demarrer(async () => {
    if (!fichier) return;
    setErreur(null);
    const depot = await deposerFichier(fichier);
    if ('erreur' in depot) {
      setErreur(depot.erreur);
      return;
    }
    const r = await enregistrerSupportAction(depot.id, depot.chemin, titre, evenement);
    if (r.erreur) {
      setErreur(r.erreur);
      return;
    }
    setFichier(null);
    setTitre('');
    if (champ.current) champ.current.value = '';
  });

  return (
    <div className="envoi-support">
      <input ref={champ} type="file" className="sr-only" id={`fichier-support-${evenement ?? 'bibliotheque'}`}
        onChange={(e) => choisir(e.target.files?.[0])} />
      {!fichier ? (
        <label htmlFor={`fichier-support-${evenement ?? 'bibliotheque'}`} className="bouton bouton-secondaire">{libelle}</label>
      ) : (
        <div className="carte grid gap-3 p-4">
          <p className="text-sm text-doux">{fichier.name} · {tailleLisible(fichier.size)}</p>
          <label className="etiquette" htmlFor={`titre-support-${evenement ?? 'bibliotheque'}`}>Titre</label>
          <input id={`titre-support-${evenement ?? 'bibliotheque'}`} className="champ -mt-2" value={titre} maxLength={160} onChange={(e) => setTitre(e.target.value)} />
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
            <button type="button" className="bouton bouton-principal" onClick={envoyer} disabled={enCours || !titre.trim()}>{enCours ? 'Envoi…' : 'Envoyer'}</button>
            <button type="button" className="lien-discret" disabled={enCours} onClick={() => choisir(undefined)}>Annuler</button>
          </div>
        </div>
      )}
      {erreur && <p role="alert" className="erreur mt-2">{erreur}</p>}
    </div>
  );
}
