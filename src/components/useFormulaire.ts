'use client';

import { useActionState, useEffect, useRef, useTransition, type FormEvent } from 'react';

/**
 * Comme useActionState, mais le formulaire garde sa saisie quand le serveur refuse (React vide les
 * champs après toute action passée à `<form action>`). À brancher sur `onSubmit`. `vider` : vider les
 * champs après une réussite (un formulaire d'ajout qui reste à l'écran).
 */
export function useFormulaire<Etat>(
  action: (etat: Awaited<Etat>, form: FormData) => Etat | Promise<Etat>,
  depart: Awaited<Etat>,
  options: { vider?: boolean } = {},
) {
  const [etat, envoyer, enCours] = useActionState<Etat, FormData>(action, depart);
  const [, demarrer] = useTransition();
  const dernier = useRef<HTMLFormElement | null>(null);

  const vider = options.vider === true;
  // Une fois par réponse du serveur : la soumission qui l'a demandée est oubliée aussitôt.
  useEffect(() => {
    const form = dernier.current;
    dernier.current = null;
    if (vider && form && !(etat as { erreur?: unknown } | null)?.erreur) form.reset();
  }, [etat, vider]);

  const soumettre = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    dernier.current = e.currentTarget;
    const donnees = new FormData(e.currentTarget, (e.nativeEvent as SubmitEvent).submitter);
    demarrer(() => envoyer(donnees));
  };
  return [etat, soumettre, enCours] as const;
}
