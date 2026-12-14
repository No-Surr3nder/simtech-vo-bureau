'use client';

import { useEffect, useId, useRef, useState } from 'react';
import type { Lieu } from '@/lib/deplacement/types';

/**
 * « Où » d'une formation : on tape une commune ou une adresse, l'IGN propose des lieux.
 * Le point choisi part avec le formulaire, pour un trajet juste. Sans choix, le serveur cherchera.
 */
export function ChampLieu({ valeurInitiale, pointInitial }: { valeurInitiale: string; pointInitial: { lon: number; lat: number } | null }) {
  const [texte, setTexte] = useState(valeurInitiale);
  const [choisi, setChoisi] = useState<{ libelle: string; lon: number; lat: number } | null>(pointInitial ? { libelle: valeurInitiale, ...pointInitial } : null);
  const [lieux, setLieux] = useState<Lieu[]>([]);
  const [actif, setActif] = useState(-1);
  const [ouvert, setOuvert] = useState(false);
  const [message, setMessage] = useState<string>();
  const liste = useId();
  const demande = useRef(0);

  useEffect(() => {
    const q = texte.trim();
    if (!ouvert || q.length < 3 || /^https?:\/\//i.test(q) || choisi?.libelle === texte) return;
    const numero = ++demande.current;
    const minuteur = setTimeout(async () => {
      try {
        const reponse = await fetch(`/lieux?q=${encodeURIComponent(q)}`);
        const donnees = (await reponse.json()) as { lieux: Lieu[]; erreur?: string };
        if (numero !== demande.current) return;
        setLieux(donnees.lieux);
        setMessage(donnees.erreur);
        setActif(-1);
      } catch {
        if (numero === demande.current) setMessage('La recherche de lieux ne répond pas. Tape l’adresse, elle sera cherchée à l’enregistrement.');
      }
    }, 250);
    return () => clearTimeout(minuteur);
  }, [texte, ouvert, choisi]);

  function choisir(l: Lieu) {
    setTexte(l.libelle);
    setChoisi({ libelle: l.libelle, lon: l.lon, lat: l.lat });
    setLieux([]);
    setOuvert(false);
  }

  const visibles = ouvert && texte.trim().length >= 3 ? lieux : [];
  return (
    <div>
      <div className="relative">
      <input name="lieu" value={texte} maxLength={300} autoComplete="off" className="champ"
        placeholder="SDIS, commune ou adresse" role="combobox" aria-expanded={visibles.length > 0} aria-controls={liste} aria-autocomplete="list"
        aria-activedescendant={actif >= 0 ? `${liste}-${actif}` : undefined}
        onChange={(e) => { setTexte(e.target.value); setOuvert(true); }}
        onFocus={() => setOuvert(true)}
        onBlur={() => setTimeout(() => setOuvert(false), 150)}
        onKeyDown={(e) => {
          if (!visibles.length) return;
          if (e.key === 'ArrowDown') { e.preventDefault(); setActif((a) => Math.min(a + 1, visibles.length - 1)); }
          if (e.key === 'ArrowUp') { e.preventDefault(); setActif((a) => Math.max(a - 1, 0)); }
          if (e.key === 'Enter' && actif >= 0) { e.preventDefault(); choisir(visibles[actif]); }
          if (e.key === 'Escape') setOuvert(false);
        }} />
      <input type="hidden" name="lieu_choisi" value={choisi?.libelle ?? ''} />
      <input type="hidden" name="lieu_lon" value={choisi?.lon ?? ''} />
      <input type="hidden" name="lieu_lat" value={choisi?.lat ?? ''} />
      {visibles.length > 0 && (
        <ul id={liste} role="listbox" className="propositions">
          {visibles.map((l, i) => (
            <li key={`${l.lon},${l.lat}`} id={`${liste}-${i}`} role="option" aria-selected={i === actif}
              onMouseDown={(e) => { e.preventDefault(); choisir(l); }}>
              <span className="block">{l.libelle}</span>
              <span className="block text-[12.5px] text-doux">{l.detail}</span>
            </li>
          ))}
        </ul>
      )}
      </div>
      {message && <p className="aide">{message}</p>}
      {!message && <p className="aide">Une commune suffit. Une adresse précise donne un temps de route plus juste.</p>}
    </div>
  );
}
