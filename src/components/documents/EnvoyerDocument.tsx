'use client';

import { useRef, useState, useTransition } from 'react';
import { enregistrerDocumentAction } from '@/lib/documents/actions';
import { deposerDocument } from '@/lib/documents/depot';
import { LIBELLES_SORTE_DOCUMENT, SORTES_DOCUMENT, type SorteDocument } from '@/lib/documents/types';
import { tailleLisible, titreDepuisNom } from '@/lib/supports/format';
import { Icone } from '@/components/Icone';

/** Ajouter un document officiel : le fichier, son titre, son rayon, sa date. */
export function EnvoyerDocument() {
  const champ = useRef<HTMLInputElement>(null);
  const [fichier, setFichier] = useState<File | null>(null);
  const [titre, setTitre] = useState('');
  const [sorte, setSorte] = useState<SorteDocument>('compte_rendu');
  const [le, setLe] = useState('');
  const [erreur, setErreur] = useState<string | null>(null);
  const [enCours, demarrer] = useTransition();

  const choisir = (f: File | undefined) => {
    setErreur(null);
    setFichier(f ?? null);
    if (f) setTitre(titreDepuisNom(f.name));
    if (!f && champ.current) champ.current.value = '';
  };
  const envoyer = () => demarrer(async () => {
    if (!fichier) return;
    setErreur(null);
    const depot = await deposerDocument(fichier);
    if ('erreur' in depot) return setErreur(depot.erreur);
    const r = await enregistrerDocumentAction(depot.id, { chemin: depot.chemin, titre, sorte, le });
    if (r.erreur) return setErreur(r.erreur);
    choisir(undefined);
    setLe('');
  });

  return (
    <div className="envoi-support">
      <input ref={champ} type="file" accept="application/pdf,image/jpeg,image/png,image/webp" className="sr-only" id="fichier-document"
        onChange={(e) => choisir(e.target.files?.[0])} />
      {!fichier ? (
        <label htmlFor="fichier-document" className="bouton bouton-principal bouton-nouveau"><Icone nom="ajouter" className="size-[18px]" />Ajouter un document</label>
      ) : (
        <div className="carte grid gap-3 p-4">
          <p className="text-sm text-doux">{fichier.name} · {tailleLisible(fichier.size)}</p>
          <label className="etiquette" htmlFor="titre-document">Titre</label>
          <input id="titre-document" className="champ -mt-2" value={titre} maxLength={160} onChange={(e) => setTitre(e.target.value)} />
          <div className="deux-champs">
            <div>
              <label className="etiquette" htmlFor="sorte-document">Rayon</label>
              <select id="sorte-document" className="champ" value={sorte} onChange={(e) => setSorte(e.target.value as SorteDocument)}>
                {SORTES_DOCUMENT.map((s) => <option key={s} value={s}>{LIBELLES_SORTE_DOCUMENT[s]}</option>)}
              </select>
            </div>
            <div>
              <label className="etiquette" htmlFor="date-document">Date du document</label>
              <input id="date-document" type="date" className="champ" value={le} onChange={(e) => setLe(e.target.value)} />
            </div>
          </div>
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
