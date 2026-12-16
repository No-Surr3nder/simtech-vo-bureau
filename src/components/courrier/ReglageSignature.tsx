'use client';

import { useState, useTransition } from 'react';
import { useAnnonce } from '@/components/Annonces';
import { enregistrerSignatureAction } from '@/lib/courrier/nouveau-actions';

/** Ma signature : coller le HTML (ou ouvrir le fichier .html), la voir telle qu'elle partira, l'enregistrer. */
export function ReglageSignature({ actuelle }: { actuelle: string | null }) {
  const annoncer = useAnnonce();
  const [html, setHtml] = useState(actuelle ?? '');
  const [erreur, setErreur] = useState<string | null>(null);
  const [enCours, demarrer] = useTransition();
  const lireFichier = async (f: File | undefined) => {
    if (!f) return;
    if (f.size > 100_000) { setErreur('Fichier trop gros pour une signature.'); return; }
    setHtml(await f.text());
    setErreur(null);
  };
  const enregistrer = (valeur: string) => demarrer(async () => {
    const r = await enregistrerSignatureAction(valeur);
    setErreur(r.erreur ?? null);
    if (!r.erreur) annoncer({ texte: valeur.trim() ? 'Signature enregistrée.' : 'Signature effacée.' });
  });
  const corps = /<body[^>]*>([\s\S]*)<\/body>/i.exec(html)?.[1] ?? html;
  return (
    <div className="grid grid-cols-1 gap-4">
      <div>
        <p className="etiquette">Telle qu’elle partira</p>
        <div className="apercu-signature apercu-signature-grand">
          {corps.trim()
            ? <iframe title="Aperçu de ta signature" sandbox="" srcDoc={`<!doctype html><meta charset="utf-8"><body style="margin:12px;background:#fff">${corps}</body>`} />
            : <p className="p-4 text-sm text-doux">Pas encore de signature.</p>}
        </div>
      </div>
      <div>
        <label className="etiquette" htmlFor="html">Le code HTML</label>
        <textarea id="html" className="champ font-mono text-[13px]" rows={8} value={html} onChange={(e) => setHtml(e.target.value)} spellCheck={false} placeholder="Colle ici ta signature en HTML" />
        <label className="lien-discret mt-2 inline-block cursor-pointer">
          Ouvrir un fichier .html
          <input type="file" accept=".html,.htm,text/html" className="sr-only" onChange={(e) => lireFichier(e.target.files?.[0])} />
        </label>
      </div>
      {erreur && <p role="alert" className="erreur">{erreur}</p>}
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" className="bouton bouton-principal" disabled={enCours || !html.trim()} onClick={() => enregistrer(html)}>{enCours ? '…' : 'Enregistrer'}</button>
        {actuelle && <button type="button" className="lien-discret" disabled={enCours} onClick={() => { setHtml(''); enregistrer(''); }}>Effacer ma signature</button>}
      </div>
      <p className="text-sm text-doux">Elle s’ajoute à tes nouveaux mails (tu peux l’ôter au cas par cas). Du HTML simple : texte, liens, image ; jamais de script.</p>
    </div>
  );
}
