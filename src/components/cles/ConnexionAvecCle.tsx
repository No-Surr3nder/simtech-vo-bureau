'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { FormulaireConnexion } from '@/app/connexion/FormulaireConnexion';
import { appareilCompatible, CLE_LOCALE, lireDrapeau, messageErreurCle, poserDrapeau } from '@/lib/cles/messages';
import { supabaseNavigateur } from '@/lib/supabase/navigateur';

/**
 * L'écran de connexion : Face ID (ou l'empreinte) en premier si cet appareil en a déjà une,
 * sinon le code par mail, avec Face ID proposé en second quand l'appareil le permet.
 */
export function ConnexionAvecCle() {
  const router = useRouter();
  const [compatible, setCompatible] = useState(false);
  const [habitue, setHabitue] = useState(false);
  const [enCours, setEnCours] = useState(false);
  const [erreur, setErreur] = useState<string>();

  useEffect(() => {
    appareilCompatible().then((ok) => {
      setCompatible(ok);
      setHabitue(ok && lireDrapeau(CLE_LOCALE));
    });
  }, []);

  async function ouvrir() {
    setEnCours(true);
    setErreur(undefined);
    try {
      const { error } = await supabaseNavigateur().auth.signInWithPasskey();
      if (error) throw error;
    } catch (erreur) {
      setErreur(messageErreurCle(erreur));
      setEnCours(false);
      return;
    }
    poserDrapeau(CLE_LOCALE, true);
    router.replace('/');
    router.refresh();
  }

  const bouton = (
    <button type="button" onClick={ouvrir} disabled={enCours}
      className={`bouton bouton-large ${habitue ? 'bouton-principal' : 'bouton-secondaire'}`}>
      {enCours ? 'Vérification…' : 'Ouvrir avec Face ID ou l’empreinte'}
    </button>
  );

  return (
    <div className="flex flex-col gap-3">
      {compatible && habitue && (
        <>
          {bouton}
          {erreur && <p role="alert" className="erreur">{erreur}</p>}
          <p className="separateur">ou reçois un code</p>
        </>
      )}
      <FormulaireConnexion discret={habitue} />
      {compatible && !habitue && (
        <>
          <p className="separateur">ou</p>
          {bouton}
          {erreur && <p role="alert" className="erreur">{erreur}</p>}
        </>
      )}
    </div>
  );
}
