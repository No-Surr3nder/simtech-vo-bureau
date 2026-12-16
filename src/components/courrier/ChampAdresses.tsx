'use client';

import { useId, useMemo, useRef, useState } from 'react';
import { estCourriel } from '@/lib/courrier/nouveau';
import type { Suggestion } from '@/lib/courrier/nouveau-lecture';

const sansAccent = (t: string) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/**
 * Des adresses en pastilles : on tape un nom, un SDIS ou une adresse, l'appli propose les contacts.
 * Entrée, virgule ou point-virgule valident ; retour arrière dans un champ vide retire la dernière.
 */
export function ChampAdresses({ libelle, adresses, changer, suggestions, autoFocus = false }: {
  libelle: string; adresses: string[]; changer: (a: string[]) => void; suggestions: Suggestion[]; autoFocus?: boolean;
}) {
  const [saisie, setSaisie] = useState('');
  const [actif, setActif] = useState(0);
  const [ouvert, setOuvert] = useState(false);
  const champ = useRef<HTMLInputElement>(null);
  const idListe = useId();
  const idChamp = useId();
  const parAdresse = useMemo(() => new Map(suggestions.map((s) => [s.email, s])), [suggestions]);

  const proposees = useMemo(() => {
    const q = sansAccent(saisie.trim());
    if (!q) return [];
    return suggestions
      .filter((s) => !adresses.includes(s.email) && sansAccent(`${s.nom} ${s.detail} ${s.email}`).includes(q))
      .slice(0, 6);
  }, [saisie, suggestions, adresses]);

  const ajouter = (brut: string) => {
    const nouvelles = brut.split(/[,;\s]+/).map((x) => x.trim().toLowerCase()).filter(Boolean);
    if (!nouvelles.length) return;
    changer([...new Set([...adresses, ...nouvelles])]);
    setSaisie('');
    setActif(0);
  };
  const retirer = (a: string) => changer(adresses.filter((x) => x !== a));

  const touche = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown' && proposees.length) { e.preventDefault(); setOuvert(true); setActif((i) => (i + 1) % proposees.length); return; }
    if (e.key === 'ArrowUp' && proposees.length) { e.preventDefault(); setActif((i) => (i - 1 + proposees.length) % proposees.length); return; }
    if (e.key === 'Escape') { setOuvert(false); return; }
    if (e.key === 'Enter' || e.key === ',' || e.key === ';' || e.key === 'Tab') {
      const choisie = ouvert && proposees[actif];
      if (choisie) { e.preventDefault(); ajouter(choisie.email); return; }
      if (saisie.trim()) { if (e.key !== 'Tab') e.preventDefault(); ajouter(saisie); }
      return;
    }
    if (e.key === 'Backspace' && !saisie && adresses.length) retirer(adresses[adresses.length - 1]);
  };

  return (
    <div className="champ-adresses" onClick={() => champ.current?.focus()}>
      <label htmlFor={idChamp} className="champ-adresses-libelle">{libelle}</label>
      <ul className="contents">
        {adresses.map((a) => {
          const s = parAdresse.get(a);
          const faute = !estCourriel(a);
          return (
            <li key={a} className={`pastille-adresse${faute ? ' pastille-faute' : ''}`} title={a}>
              <span className="truncate">{s?.nom || a}</span>
              <button type="button" aria-label={`Retirer ${s?.nom || a}`} onClick={(e) => { e.stopPropagation(); retirer(a); }}>×</button>
            </li>
          );
        })}
      </ul>
      <div className="relative min-w-[8rem] flex-1">
        <input
          ref={champ} id={idChamp} type="text" inputMode="email" autoComplete="off" spellCheck={false} autoFocus={autoFocus}
          value={saisie} placeholder={adresses.length ? '' : 'Nom, SDIS ou adresse'}
          role="combobox" aria-expanded={ouvert && proposees.length > 0} aria-controls={idListe} aria-autocomplete="list"
          aria-activedescendant={ouvert && proposees[actif] ? `${idListe}-${actif}` : undefined}
          onChange={(e) => { setSaisie(e.target.value); setOuvert(true); setActif(0); }}
          onKeyDown={touche}
          onBlur={() => { setTimeout(() => setOuvert(false), 120); if (saisie.trim()) ajouter(saisie); }}
          className="champ-adresses-saisie"
        />
        {ouvert && proposees.length > 0 && (
          <ul id={idListe} role="listbox" className="propositions-adresses">
            {proposees.map((s, i) => (
              <li key={s.email} id={`${idListe}-${i}`} role="option" aria-selected={i === actif}
                onMouseDown={(e) => { e.preventDefault(); ajouter(s.email); }} onMouseEnter={() => setActif(i)}>
                <span className="block truncate font-medium">{s.nom}{s.detail && <span className="font-normal text-doux"> · {s.detail}</span>}</span>
                <span className="block truncate text-[13px] text-doux">{s.email}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
