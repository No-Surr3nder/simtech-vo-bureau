'use client';

import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';

interface Annonce { id: number; texte: string; erreur?: boolean; annuler?: () => void | Promise<void>; fin?: () => void }
type Montrer = (annonce: Omit<Annonce, 'id'>) => void;

const Contexte = createContext<Montrer>(() => {});

/** Pour annoncer un geste (« Tâche finie. Annuler ») depuis n'importe quel écran du Bureau. */
export function useAnnonce(): Montrer {
  return useContext(Contexte);
}

const DUREE_MS = 10_000;

/** Une seule annonce à la fois, en bas de l'écran, 10 secondes, avec « Annuler » si on peut. */
export function Annonces({ children }: { children: React.ReactNode }) {
  const [annonce, setAnnonce] = useState<Annonce | null>(null);
  const courante = useRef<Annonce | null>(null);
  const minuteur = useRef<ReturnType<typeof setTimeout>>(undefined);
  const compteur = useRef(0);

  const fermer = useCallback((executerFin: boolean) => {
    clearTimeout(minuteur.current);
    const fermee = courante.current;
    courante.current = null;
    setAnnonce(null);
    if (executerFin) fermee?.fin?.();
  }, []);

  const montrer = useCallback<Montrer>((nouvelle) => {
    clearTimeout(minuteur.current);
    const ancienne = courante.current;
    const suivante = { ...nouvelle, id: ++compteur.current };
    courante.current = suivante;
    setAnnonce(suivante);
    ancienne?.fin?.();
    minuteur.current = setTimeout(() => fermer(true), DUREE_MS);
  }, [fermer]);

  async function annuler() {
    const annulee = courante.current;
    fermer(false);
    await annulee?.annuler?.();
  }

  useEffect(() => () => clearTimeout(minuteur.current), []);

  return (
    <Contexte.Provider value={montrer}>
      {children}
      <div className="annonces" aria-live="polite">
        {annonce && (
          <div key={annonce.id} className={`annonce ${annonce.erreur ? 'annonce-erreur' : ''}`} role={annonce.erreur ? 'alert' : 'status'}>
            <span className="min-w-0 flex-1">{annonce.texte}</span>
            {annonce.annuler && (
              <button type="button" className="annonce-action" onClick={annuler}>
                Annuler
              </button>
            )}
            <button type="button" className="annonce-fermer" aria-label="Fermer" onClick={() => fermer(true)}>×</button>
          </div>
        )}
      </div>
    </Contexte.Provider>
  );
}
