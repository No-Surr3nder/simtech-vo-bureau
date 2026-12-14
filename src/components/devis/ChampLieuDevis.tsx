'use client';

import { useId, useRef, useState } from 'react';
import { useLieux } from '@/components/deplacement/useLieux';

export interface LieuChoisi { libelle: string; lon: number | null; lat: number | null }
/** Une idée de lieu, avant même de taper : l'adresse du client, le lieu déjà à l'agenda. */
export interface IdeeLieu extends LieuChoisi { detail: string }

interface Props {
  lieu: string | null;
  idees: IdeeLieu[];
  enCours: boolean;
  desactive: boolean;
  choisir: (choix: LieuChoisi) => void;
}

/**
 * Le lieu de la formation, dans le devis : on tape une commune ou une adresse, l'IGN propose,
 * on choisit, et le devis calcule tout seul la route et le forfait. Champ vide : des idées.
 */
export function ChampLieuDevis({ lieu, idees, enCours, desactive, choisir: transmettre }: Props) {
  const [texte, setTexte] = useState(lieu ?? '');
  const [ouvert, setOuvert] = useState(false);
  const [actif, setActif] = useState(-1);
  const liste = useId();
  // Le dernier lieu transmis : un choix suivi d'une sortie du champ ne part qu'une fois.
  const envoye = useRef(lieu ?? '');
  const { lieux, message, vider } = useLieux(texte, ouvert, texte === (lieu ?? ''));

  const vide = texte.trim().length === 0;
  const propositions = !ouvert ? [] : vide ? idees : texte.trim().length >= 3 ? lieux.map((l) => ({ ...l })) : [];
  const choisir = (c: LieuChoisi) => {
    setTexte(c.libelle);
    vider();
    setOuvert(false);
    setActif(-1);
    if (c.libelle.trim() === envoye.current) return;
    envoye.current = c.libelle.trim();
    transmettre(c);
  };
  // Tapé sans choisir une proposition : le serveur cherchera le lieu lui-même.
  const valider = () => {
    if (texte.trim() !== envoye.current) choisir({ libelle: texte.trim(), lon: null, lat: null });
  };

  return (
    <div>
      <div className="relative">
        <input value={texte} maxLength={300} autoComplete="off" className="champ" disabled={desactive}
          placeholder="Commune, adresse ou centre de secours" aria-label="Lieu de la formation"
          role="combobox" aria-expanded={propositions.length > 0} aria-controls={liste} aria-autocomplete="list" aria-busy={enCours || undefined}
          aria-activedescendant={actif >= 0 ? `${liste}-${actif}` : undefined}
          onChange={(e) => { setTexte(e.target.value); setOuvert(true); setActif(-1); }}
          onFocus={() => setOuvert(true)}
          onBlur={() => setTimeout(() => { setOuvert(false); valider(); }, 150)}
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown' && propositions.length) { e.preventDefault(); setActif((a) => Math.min(a + 1, propositions.length - 1)); }
            else if (e.key === 'ArrowUp' && propositions.length) { e.preventDefault(); setActif((a) => Math.max(a - 1, 0)); }
            else if (e.key === 'Enter') { e.preventDefault(); if (actif >= 0 && propositions[actif]) choisir(propositions[actif]); else valider(); }
            else if (e.key === 'Escape') setOuvert(false);
          }} />
        {propositions.length > 0 && (
          <ul id={liste} role="listbox" className="propositions" aria-label={vide ? 'Idées de lieu' : 'Lieux proposés par l’IGN'}>
            {propositions.map((p, i) => (
              <li key={`${p.libelle}-${i}`} id={`${liste}-${i}`} role="option" aria-selected={i === actif}
                onMouseDown={(e) => { e.preventDefault(); choisir({ libelle: p.libelle, lon: p.lon, lat: p.lat }); }}>
                <span className="block">{p.libelle}</span>
                <span className="block text-[12.5px] text-doux">{p.detail}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
      {message && ouvert && <p className="aide">{message}</p>}
    </div>
  );
}
