'use client';

import { useState, useTransition } from 'react';
import { useAnnonce } from '@/components/Annonces';
import { reglerNotificationsAction } from '@/lib/notifications/actions';
import { CATEGORIES, DETAILS_CATEGORIE, LIBELLES_CATEGORIE, type Categorie, type Preferences } from '@/lib/notifications/types';

/** Ce qui sonne sur le téléphone. Chaque interrupteur s'enregistre tout seul. */
export function ReglagesSonnerie({ preferences }: { preferences: Preferences }) {
  const annoncer = useAnnonce();
  const [, demarrer] = useTransition();
  const [affiche, setAffiche] = useState(preferences);

  function enregistrer(suivant: Preferences) {
    const avant = affiche;
    setAffiche(suivant);
    demarrer(async () => {
      const { erreur } = await reglerNotificationsAction(suivant);
      if (erreur) {
        setAffiche(avant);
        annoncer({ texte: erreur, erreur: true });
      }
    });
  }
  const basculer = (c: Categorie) => enregistrer({ ...affiche, telephone: { ...affiche.telephone, [c]: !affiche.telephone[c] } });

  return (
    <>
      <ul className="liste">
        {CATEGORIES.map((c) => (
          <li key={c}>
            <label className="ligne cursor-pointer">
              <span className="min-w-0 flex-1">
                <span className="block font-semibold">{LIBELLES_CATEGORIE[c]}</span>
                <span className="block text-sm text-doux">{DETAILS_CATEGORIE[c]}</span>
              </span>
              <input type="checkbox" role="switch" className="interrupteur" checked={affiche.telephone[c]} onChange={() => basculer(c)} />
            </label>
          </li>
        ))}
      </ul>
      <ul className="liste mt-3">
        <li>
          <label className="ligne cursor-pointer">
            <span className="min-w-0 flex-1">
              <span className="block font-semibold">Heures calmes</span>
              <span className="block text-sm text-doux">Rien ne sonne de 21 h à 7 h, ni le dimanche. Tout t’attend dans Activité.</span>
            </span>
            <input type="checkbox" role="switch" className="interrupteur" checked={affiche.heuresCalmes} onChange={() => enregistrer({ ...affiche, heuresCalmes: !affiche.heuresCalmes })} />
          </label>
        </li>
      </ul>
    </>
  );
}
