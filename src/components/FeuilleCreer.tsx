'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { Icone } from './Icone';

const CHOIX = [
  { href: '/taches/nouvelle', titre: 'Une tâche', detail: 'Pour toi, pour un membre, ou à prendre', icone: 'tache' as const },
  { href: '/dossiers/nouveau', titre: 'Un dossier', detail: 'Une demande d’un client, ou un projet du bureau', icone: 'dossier' as const },
  { href: '/agenda/nouveau', titre: 'Un événement', detail: 'Réunion, formation, absence', icone: 'agenda' as const },
  { href: '/messages/nouveau', titre: 'Un message', detail: 'À quelques membres ; pour tous, « Général »', icone: 'message' as const },
  { href: '/repertoire/nouveau', titre: 'Un contact', detail: 'Un collègue, une marque, un partenaire : au répertoire', icone: 'repertoire' as const },
  { href: '/courrier/nouveau', titre: 'Un mail', detail: 'À un SDIS, un partenaire : de contact@ ou de ta boîte', icone: 'enveloppe' as const },
  { href: '/frais/nouveau', titre: 'Un frais', detail: 'Péage, essence, repas : la photo du ticket', icone: 'euro' as const },
  { href: '/depenses/nouvelle', titre: 'Une dépense', detail: 'Payée par l’asso : la facture du fournisseur', icone: 'euro' as const },
];

/** Le bouton « Créer » flottant, sur téléphone : il ouvre le choix de ce qu'on crée. */
export function BoutonCreer({ libelle }: { libelle: string }) {
  const [ouvert, setOuvert] = useState(false);
  const premier = useRef<HTMLAnchorElement>(null);

  useEffect(() => {
    if (!ouvert) return;
    premier.current?.focus();
    const echap = (e: KeyboardEvent) => e.key === 'Escape' && setOuvert(false);
    window.addEventListener('keydown', echap);
    return () => window.removeEventListener('keydown', echap);
  }, [ouvert]);

  return (
    <>
      <button type="button" className="bouton-creer" aria-label={libelle} aria-haspopup="dialog" aria-expanded={ouvert} onClick={() => setOuvert(true)}>
        <Icone nom="ajouter" className="size-[26px]" />
      </button>
      {ouvert && (
        <div className="feuille-fond" onClick={() => setOuvert(false)}>
          <div role="dialog" aria-modal="true" aria-label="Créer" className="feuille" onClick={(e) => e.stopPropagation()}>
            <span className="poignee" aria-hidden="true" />
            <ul className="liste">
              {CHOIX.map((c, i) => (
                <li key={c.href}>
                  <Link ref={i === 0 ? premier : undefined} href={c.href} className="ligne" onClick={() => setOuvert(false)}>
                    <span className={`icone-choix ${i === 0 ? 'sombre' : ''}`}><Icone nom={c.icone} /></span>
                    <span><b className="block font-semibold">{c.titre}</b><span className="text-sm text-doux">{c.detail}</span></span>
                  </Link>
                </li>
              ))}
            </ul>
            <button type="button" className="bouton bouton-secondaire bouton-large mt-3" onClick={() => setOuvert(false)}>Fermer</button>
          </div>
        </div>
      )}
    </>
  );
}
