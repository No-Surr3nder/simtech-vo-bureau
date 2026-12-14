'use client';

import { useEffect, useRef, useState } from 'react';
import type { Lieu } from '@/lib/deplacement/types';

/**
 * Les lieux que l'IGN propose pour ce qui est tapé (dès 3 lettres, après une courte pause).
 * Rien n'est cherché tant que le champ est fermé, ni quand le texte est déjà le lieu choisi.
 */
export function useLieux(texte: string, ouvert: boolean, dejaChoisi: boolean) {
  const [lieux, setLieux] = useState<Lieu[]>([]);
  const [message, setMessage] = useState<string>();
  const demande = useRef(0);

  useEffect(() => {
    const q = texte.trim();
    if (!ouvert || q.length < 3 || /^https?:\/\//i.test(q) || dejaChoisi) return;
    const numero = ++demande.current;
    const minuteur = setTimeout(async () => {
      try {
        const reponse = await fetch(`/lieux?q=${encodeURIComponent(q)}`);
        const donnees = (await reponse.json()) as { lieux: Lieu[]; erreur?: string };
        if (numero !== demande.current) return;
        setLieux(donnees.lieux);
        setMessage(donnees.erreur);
      } catch {
        if (numero === demande.current) setMessage('La recherche de lieux ne répond pas. Tape l’adresse, elle sera cherchée à l’enregistrement.');
      }
    }, 250);
    return () => clearTimeout(minuteur);
  }, [texte, ouvert, dejaChoisi]);

  return { lieux, message, vider: () => setLieux([]) };
}
