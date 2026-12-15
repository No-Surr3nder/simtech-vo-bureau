'use client';

import { useId, useRef, useState, useSyncExternalStore } from 'react';
import { useAnnonce } from '@/components/Annonces';
import { Icone } from '@/components/Icone';
import { repondreMailAction } from '@/lib/courrier/actions';
import { avecPieces, reponseVide, type PieceAJoindre } from '@/lib/courrier/reponse';

interface Props {
  /** Le mail auquel on répond (le dernier reçu de la conversation). */
  id: string;
  a: string;
  aNom: string;
  objet: string;
  modele: string;
  /** Les pièces du dossier qu'on peut joindre (devis, factures numérotés). */
  pieces?: PieceAJoindre[];
  /** D'où part la réponse : contact@ (l'asso) ou ta propre adresse (ma boîte). */
  de?: string;
}

type Etat = 'ferme' | 'brouillon' | 'attente' | 'envoi';

const cle = (id: string) => `reponse:${id}`;
const lire = (id: string) => { try { return localStorage.getItem(cle(id)); } catch { return null; } };
const garder = (id: string, texte: string | null) => {
  try {
    if (texte === null) localStorage.removeItem(cle(id));
    else localStorage.setItem(cle(id), texte);
  } catch { /* navigation privée : le brouillon vit le temps de la page */ }
};
const abonner = (suivre: () => void) => {
  window.addEventListener('storage', suivre);
  return () => window.removeEventListener('storage', suivre);
};

/**
 * Répondre sans quitter l'appli. La réponse part de contact@ avec ton nom, 10 secondes après
 * « Envoyer » : le temps de dire « Annuler ». Le brouillon est gardé sur cet appareil.
 */
export function RepondreMail({ id, a, aNom, objet, modele, pieces = [], de }: Props) {
  const annoncer = useAnnonce();
  const [etat, setEtat] = useState<Etat>('ferme');
  const [texte, setTexte] = useState(modele);
  const [erreur, setErreur] = useState<string | null>(null);
  // Une pièce validée pas encore envoyée est jointe d'office : répondre, c'est souvent l'envoyer.
  const [jointes, setJointes] = useState<string[]>(() => pieces.filter((p) => p.premierEnvoi).map((p) => p.cle));
  const basculer = (cle: string) => setJointes((j) => (j.includes(cle) ? j.filter((x) => x !== cle) : [...j, cle]));
  const zone = useRef<HTMLTextAreaElement>(null);
  const champ = useId();

  // Un brouillon laissé sur cet appareil : on le reprend en ouvrant.
  const garde = useSyncExternalStore(abonner, () => lire(id), () => null);
  const aReprendre = garde !== null && !reponseVide(garde, modele);

  const ouvrir = () => {
    if (aReprendre) setTexte(garde);
    setEtat('brouillon');
    requestAnimationFrame(() => {
      const z = zone.current;
      if (!z) return;
      z.focus();
      const place = z.value.indexOf('\n\n') + 2;
      if (place > 1 && reponseVide(z.value, modele)) z.setSelectionRange(place, place);
    });
  };

  const envoyer = () => {
    if (reponseVide(texte, modele)) {
      setErreur('Écris ta réponse avant de l’envoyer.');
      zone.current?.focus();
      return;
    }
    setErreur(null);
    setEtat('attente');
    const texteEnvoye = texte;
    const cles = jointes.filter((c) => pieces.some((p) => p.cle === c));
    const avec = avecPieces(pieces.filter((p) => cles.includes(p.cle)).map((p) => p.libelle));
    annoncer({
      texte: `Ta réponse à ${aNom}${avec ? ` ${avec}` : ''} part dans 10 secondes.`,
      annuler: () => setEtat('brouillon'),
      fin: async () => {
        setEtat('envoi');
        const r = await repondreMailAction(id, texteEnvoye, cles);
        if (r.erreur) {
          setEtat('brouillon');
          setErreur(r.erreur);
          annoncer({ texte: r.erreur, erreur: true });
          return;
        }
        garder(id, null);
        setTexte(modele);
        setEtat('ferme');
        annoncer({ texte: r.avertissement ?? r.message ?? 'Réponse envoyée. La conversation est réglée.', erreur: !!r.avertissement && !r.message });
      },
    });
  };

  if (etat === 'ferme') {
    return (
      <button type="button" className="carte repondre-ferme" onClick={ouvrir}>
        {aReprendre ? `Reprendre ta réponse à ${aNom}…` : `Répondre à ${aNom}…`}
      </button>
    );
  }

  const bloque = etat === 'attente' || etat === 'envoi';
  return (
    <form className="carte repondre" onSubmit={(e) => { e.preventDefault(); envoyer(); }} aria-busy={etat === 'envoi'}>
      <div className="repondre-entete">
        {de && <p className="truncate"><span className="text-doux">De</span> {de}</p>}
        <p className="truncate"><span className="text-doux">À</span> {a}</p>
        <p className="truncate"><span className="text-doux">Objet</span> {objet}</p>
      </div>
      <label htmlFor={champ} className="sr-only">Ta réponse</label>
      <textarea
        id={champ}
        ref={zone}
        className="repondre-texte"
        value={texte}
        disabled={bloque}
        rows={10}
        onChange={(e) => { setTexte(e.target.value); garder(id, e.target.value); if (erreur) setErreur(null); }}
        onKeyDown={(e) => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); envoyer(); } }}
      />
      {pieces.length > 0 && (
        <div className="repondre-pieces" role="group" aria-label="Pièces du dossier à joindre">
          <span className="text-doux">Joindre</span>
          {pieces.map((p) => (
            <button key={p.cle} type="button" className="piece-a-joindre" aria-pressed={jointes.includes(p.cle)} disabled={bloque} onClick={() => basculer(p.cle)}>
              <Icone nom={jointes.includes(p.cle) ? 'coche' : 'trombone'} className="size-3.5 shrink-0" />
              {p.libelle}{p.premierEnvoi && <small>pas encore envoyé{p.libelle.startsWith('Facture') ? 'e' : ''}</small>}
            </button>
          ))}
        </div>
      )}
      {erreur && <p className="erreur mx-4 mb-3" role="alert">{erreur}</p>}
      <div className="repondre-pied">
        <button type="submit" className="bouton bouton-principal" disabled={bloque}>
          {etat === 'attente' ? 'Envoi dans 10 s…' : etat === 'envoi' ? 'Envoi…' : 'Envoyer'}
        </button>
        {!bloque && <button type="button" className="bouton bouton-secondaire" onClick={() => setEtat('ferme')}>Plus tard</button>}
        <p className="aide m-0 min-w-0 basis-full sm:basis-0 sm:flex-1">{de ? `Part de ${de}.` : 'Part de contact@ avec ton nom.'} Le mail cité est ajouté en dessous.</p>
      </div>
    </form>
  );
}
