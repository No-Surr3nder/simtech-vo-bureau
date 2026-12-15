'use client';

import { useState } from 'react';
import { useAnnonce } from '@/components/Annonces';
import { envoyerOpsflowAction } from '@/lib/opsflow/actions';
import { CATEGORIES_OPSFLOW, LISTE_CATEGORIES, LONGUEURS, type CategorieOpsflow, type Comptes } from '@/lib/opsflow/types';

const pluriel = (n: number, mot: string) => `${n} ${mot}${n > 1 ? 's' : ''}`;

/** Écrire la notification, la voir comme sur le téléphone, puis l'envoyer (10 secondes pour annuler). */
export function EnvoyerOpsflow({ comptes, branche }: { comptes: Comptes; branche: boolean }) {
  const annoncer = useAnnonce();
  const [sujet, setSujet] = useState<CategorieOpsflow>('etude');
  const [titre, setTitre] = useState('');
  const [texte, setTexte] = useState('');
  const [ouvre, setOuvre] = useState<'site' | 'opsflow'>('site');
  const [lien, setLien] = useState('/');
  const [etat, setEtat] = useState<'pret' | 'attente' | 'envoi'>('pret');
  const [erreur, setErreur] = useState<string | null>(null);
  const cibles = comptes[sujet];

  const envoyer = (e: React.FormEvent) => {
    e.preventDefault();
    if (!titre.trim() || !texte.trim()) { setErreur('Il faut un titre et un texte.'); return; }
    setErreur(null);
    setEtat('attente');
    const d = { category: sujet, title: titre, body: texte, ouvre, lien };
    annoncer({
      texte: `« ${titre.trim()} » part chez ${pluriel(cibles, 'téléphone')} dans 10 secondes.`,
      annuler: () => setEtat('pret'),
      fin: async () => {
        setEtat('envoi');
        const r = await envoyerOpsflowAction(d);
        setEtat('pret');
        if (r.erreur) { setErreur(r.erreur); annoncer({ texte: r.erreur, erreur: true }); return; }
        setTitre('');
        setTexte('');
        annoncer({ texte: r.message ?? 'Envoyée.' });
      },
    });
  };

  return (
    <form onSubmit={envoyer} className="carte grid grid-cols-1 gap-4 p-4">
      <fieldset className="m-0 min-w-0 border-0 p-0">
        <legend className="etiquette">Sujet</legend>
        <div className="puces-choix">
          {LISTE_CATEGORIES.map((c) => (
            <label key={c} className="puce-choix">
              <input type="radio" name="category" value={c} checked={sujet === c} onChange={() => setSujet(c)} />
              <span>{CATEGORIES_OPSFLOW[c].nom} · {comptes[c]}</span>
            </label>
          ))}
        </div>
      </fieldset>
      <div>
        <label className="etiquette flex justify-between" htmlFor="titre">Titre <span className="font-normal text-doux">{titre.length}/{LONGUEURS.titre}</span></label>
        <input id="titre" className="champ" required maxLength={LONGUEURS.titre} value={titre} onChange={(e) => setTitre(e.target.value)} placeholder="Nouvelle fiche : la ventilation en parking" autoComplete="off" />
      </div>
      <div>
        <label className="etiquette flex justify-between" htmlFor="texte">Texte <span className="font-normal text-doux">{texte.length}/{LONGUEURS.texte}</span></label>
        <textarea id="texte" className="champ" required rows={3} maxLength={LONGUEURS.texte} value={texte} onChange={(e) => setTexte(e.target.value)} placeholder="Ce que dit l’étude, en une phrase." />
      </div>
      <fieldset className="m-0 min-w-0 border-0 p-0">
        <legend className="etiquette">Au toucher, ouvrir</legend>
        <div className="puces-choix">
          <label className="puce-choix"><input type="radio" name="ouvre" checked={ouvre === 'site'} onChange={() => setOuvre('site')} /><span>Une page du site</span></label>
          <label className="puce-choix"><input type="radio" name="ouvre" checked={ouvre === 'opsflow'} onChange={() => setOuvre('opsflow')} /><span>OpsFlow</span></label>
        </div>
        {ouvre === 'site' && (
          <div className="champ-prefixe mt-2">
            <span aria-hidden>simtech-vo.fr</span>
            <input aria-label="Page du site" value={lien} onChange={(e) => setLien(e.target.value)} placeholder="/veille/…" autoComplete="off" spellCheck={false} />
          </div>
        )}
      </fieldset>

      <div>
        <p className="etiquette">Sur le téléphone</p>
        <div className="apercu-notif" aria-label="Aperçu de la notification">
          <span className="apercu-notif-icone" aria-hidden>S</span>
          <span className="min-w-0 flex-1">
            <span className="flex justify-between gap-2 text-xs text-doux"><span>OPSFLOW · {CATEGORIES_OPSFLOW[sujet].court.toUpperCase()}</span><span>maintenant</span></span>
            <span className="block truncate font-semibold">{titre.trim() || 'Le titre'}</span>
            <span className="block text-sm">{texte.trim() || 'Le texte, en une phrase.'}</span>
          </span>
        </div>
      </div>

      {erreur && <p role="alert" className="erreur">{erreur}</p>}
      <div className="flex flex-wrap items-center gap-3">
        <button type="submit" className="bouton bouton-principal" disabled={!branche || etat !== 'pret'}>
          {etat === 'attente' ? 'Envoi dans 10 s…' : etat === 'envoi' ? 'Envoi…' : `Envoyer à ${pluriel(cibles, 'téléphone')}`}
        </button>
        {cibles === 0 && <span className="text-sm text-doux">Personne n’est abonné à ce sujet pour l’instant.</span>}
      </div>
    </form>
  );
}
