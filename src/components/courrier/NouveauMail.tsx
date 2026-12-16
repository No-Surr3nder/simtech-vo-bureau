'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { useAnnonce } from '@/components/Annonces';
import { LIMITES, preparerNouveauMail } from '@/lib/courrier/nouveau';
import { envoyerNouveauMailAction } from '@/lib/courrier/nouveau-actions';
import type { Suggestion } from '@/lib/courrier/nouveau-lecture';
import type { PieceAJoindre } from '@/lib/courrier/reponse';
import { ChampAdresses } from './ChampAdresses';

interface Props {
  depuis: 'asso' | 'boite';
  adresses: { asso: string | null; boite: string | null };
  suggestions: Suggestion[];
  dossiers: { id: string; titre: string; client: string | null }[];
  pieces: Record<string, PieceAJoindre[]>;
  signature: string | null;
  /** Pré-rempli depuis un dossier ou un contact. */
  initial?: { a?: string[]; dossier?: string | null; objet?: string };
}

const pluriel = (n: number, mot: string) => `${n} ${mot}${n > 1 ? 's' : ''}`;

/** Écrire un nouveau mail : de contact@ ou de ma boîte, À, Cc, Cci, dossier, pièces, signature ; 10 secondes pour annuler. */
export function NouveauMail({ depuis: depart, adresses, suggestions, dossiers, pieces, signature, initial = {} }: Props) {
  const annoncer = useAnnonce();
  const router = useRouter();
  const [depuis, setDepuis] = useState<'asso' | 'boite'>(depart === 'boite' && adresses.boite ? 'boite' : 'asso');
  const [a, setA] = useState<string[]>(initial.a ?? []);
  const [cc, setCc] = useState<string[]>([]);
  const [cci, setCci] = useState<string[]>([]);
  const [copies, setCopies] = useState(false);
  const [objet, setObjet] = useState(initial.objet ?? '');
  const [texte, setTexte] = useState('Bonjour,\n\n');
  const [dossier, setDossier] = useState<string>(initial.dossier && dossiers.some((d) => d.id === initial.dossier) ? initial.dossier : '');
  const [cles, setCles] = useState<string[]>([]);
  const [avecSignature, setAvecSignature] = useState(!!signature);
  const [etat, setEtat] = useState<'pret' | 'attente' | 'envoi'>('pret');
  const [erreur, setErreur] = useState<string | null>(null);

  const piecesDuDossier = dossier ? pieces[dossier] ?? [] : [];
  const basculer = (cle: string) => setCles((c) => (c.includes(cle) ? c.filter((x) => x !== cle) : [...c, cle]));
  const adresseDe = depuis === 'boite' ? adresses.boite : adresses.asso;
  const total = new Set([...a, ...cc, ...cci]).size;

  const envoyer = (e: React.FormEvent) => {
    e.preventDefault();
    const verifie = preparerNouveauMail({ a, cc, cci, objet, texte });
    if ('erreur' in verifie) { setErreur(verifie.erreur); return; }
    if (texte.replace(/\s+/g, ' ').trim() === 'Bonjour,') { setErreur('Écris ton message.'); return; }
    setErreur(null);
    setEtat('attente');
    const d = { depuis, a, cc, cci, objet, texte, dossier: dossier || null, cles: cles.filter((c) => piecesDuDossier.some((p) => p.cle === c)), signature: avecSignature };
    annoncer({
      texte: `Ton mail « ${verifie.objet} » part chez ${pluriel(total, 'personne')} dans 10 secondes.`,
      annuler: () => setEtat('pret'),
      fin: async () => {
        setEtat('envoi');
        const r = await envoyerNouveauMailAction(d);
        if (r.erreur) { setEtat('pret'); setErreur(r.erreur); annoncer({ texte: r.erreur, erreur: true }); return; }
        annoncer({ texte: r.avertissement ?? r.message ?? 'Mail envoyé.', erreur: !!r.avertissement && !r.message });
        router.push(r.lien ?? (depuis === 'boite' ? '/boite' : '/courrier'));
      },
    });
  };

  return (
    <form onSubmit={envoyer} className="grid grid-cols-1 gap-4">
      <div className="carte grid grid-cols-1">
        <p className="ligne-entete-mail">
          <label htmlFor="de" className="champ-adresses-libelle">De</label>
          {adresses.boite
            ? (
              <select id="de" className="select-de" value={depuis} onChange={(e) => setDepuis(e.target.value as 'asso' | 'boite')}>
                <option value="asso">{adresses.asso ?? 'contact@'} · l’asso</option>
                <option value="boite">{adresses.boite} · ma boîte</option>
              </select>
            )
            : <b id="de" className="min-w-0 truncate font-medium">{adresseDe ?? 'contact@'}</b>}
          {!copies && <button type="button" className="lien-discret ml-auto shrink-0" onClick={() => setCopies(true)}>Cc · Cci</button>}
        </p>
        <ChampAdresses libelle="À" adresses={a} changer={setA} suggestions={suggestions} autoFocus={!initial.a?.length} />
        {copies && <ChampAdresses libelle="Cc" adresses={cc} changer={setCc} suggestions={suggestions} />}
        {copies && <ChampAdresses libelle="Cci" adresses={cci} changer={setCci} suggestions={suggestions} />}
        <div className="champ-adresses">
          <label htmlFor="objet" className="champ-adresses-libelle">Objet</label>
          <input id="objet" className="champ-adresses-saisie" value={objet} maxLength={LIMITES.objet} onChange={(e) => setObjet(e.target.value)} placeholder="Formation à la ventilation opérationnelle" autoFocus={!!initial.a?.length} />
        </div>
        <label htmlFor="texte" className="sr-only">Message</label>
        <textarea id="texte" className="zone-mail" rows={12} value={texte} maxLength={LIMITES.texte} onChange={(e) => setTexte(e.target.value)} />
        {signature && avecSignature && (
          <div className="apercu-signature">
            <iframe title="Ta signature" sandbox="" srcDoc={`<!doctype html><meta charset="utf-8"><body style="margin:0;background:#fff">${signature}</body>`} />
          </div>
        )}
      </div>
      {copies && cci.length > 0 && <p className="-mt-2 text-sm text-doux">En Cci, personne ne voit les autres destinataires cachés. Pour démarcher plusieurs SDIS, un mail par personne passe mieux.</p>}

      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label className="etiquette" htmlFor="dossier">Dossier <span className="font-normal text-doux">(facultatif)</span></label>
          <select id="dossier" className="champ" value={dossier} onChange={(e) => { setDossier(e.target.value); setCles([]); }}>
            <option value="">Sans dossier</option>
            {dossiers.map((d) => <option key={d.id} value={d.id}>{d.client ? `${d.client} · ${d.titre}` : d.titre}</option>)}
          </select>
          {dossier && depuis === 'boite' && <p className="mt-1 text-sm text-doux">Rangé dans le dossier, ce mail sera visible du bureau.</p>}
        </div>
        <div>
          <p className="etiquette">Signature</p>
          {signature
            ? <label className="flex min-h-[46px] items-center gap-2"><input type="checkbox" checked={avecSignature} onChange={(e) => setAvecSignature(e.target.checked)} /> Ajouter ma signature</label>
            : <p className="flex min-h-[46px] items-center text-sm text-doux">Pas encore de signature.&nbsp;<Link href="/reglages/signature" className="lien-discret">La régler</Link></p>}
        </div>
      </div>
      {piecesDuDossier.length > 0 && (
        <fieldset className="m-0 min-w-0 border-0 p-0">
          <legend className="etiquette">Joindre</legend>
          <div className="puces-choix">
            {piecesDuDossier.map((p) => (
              <label key={p.cle} className="puce-choix">
                <input type="checkbox" checked={cles.includes(p.cle)} onChange={() => basculer(p.cle)} />
                <span>{p.libelle}{p.premierEnvoi ? ' (pas encore envoyé)' : ''}</span>
              </label>
            ))}
          </div>
        </fieldset>
      )}

      {erreur && <p role="alert" className="erreur">{erreur}</p>}
      <div className="flex flex-wrap items-center gap-3">
        <button type="submit" className="bouton bouton-principal" disabled={etat !== 'pret'}>
          {etat === 'attente' ? 'Envoi dans 10 s…' : etat === 'envoi' ? 'Envoi…' : total > 1 ? `Envoyer à ${pluriel(total, 'personne')}` : 'Envoyer'}
        </button>
        <span className="text-sm text-doux">Part de {adresseDe ?? 'contact@'}, avec ton nom, et se range dans ses envoyés.</span>
      </div>
    </form>
  );
}
