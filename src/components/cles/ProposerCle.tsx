'use client';

import { useEffect, useState } from 'react';
import { appareilCompatible, CLE_LOCALE, lireDrapeau, messageErreurCle, poserDrapeau, PROPOSITION_FERMEE } from '@/lib/cles/messages';
import { supabaseNavigateur } from '@/lib/supabase/navigateur';

/** Sur l'accueil, une seule fois par appareil : « Face ID la prochaine fois ? » */
export function ProposerCle() {
  const [visible, setVisible] = useState(false);
  const [enCours, setEnCours] = useState(false);
  const [message, setMessage] = useState<{ type: 'erreur' | 'succes'; texte: string }>();

  useEffect(() => {
    appareilCompatible().then((ok) => setVisible(ok && !lireDrapeau(CLE_LOCALE) && !lireDrapeau(PROPOSITION_FERMEE)));
  }, []);

  if (!visible) return null;

  async function activer() {
    setEnCours(true);
    try {
      const { error } = await supabaseNavigateur().auth.registerPasskey();
      if (error) throw error;
    } catch (erreur) {
      setMessage({ type: 'erreur', texte: messageErreurCle(erreur) });
      return;
    } finally {
      setEnCours(false);
    }
    poserDrapeau(CLE_LOCALE, true);
    setMessage({ type: 'succes', texte: 'C’est activé. La prochaine fois, un regard suffit.' });
  }

  function plusTard() {
    poserDrapeau(PROPOSITION_FERMEE, true);
    setVisible(false);
  }

  return (
    <section className="carte mt-6 p-4" aria-labelledby="proposer-cle">
      <h2 id="proposer-cle" className="font-semibold">Face ID la prochaine fois ?</h2>
      <p className="mt-1 text-doux">Plus besoin de code : un regard ou ton empreinte suffit pour ouvrir le Bureau.</p>
      {message && <p role={message.type === 'erreur' ? 'alert' : 'status'} className={`${message.type} mt-3`}>{message.texte}</p>}
      {message?.type !== 'succes' && (
        <div className="mt-3 flex gap-2">
          <button type="button" className="bouton bouton-principal" onClick={activer} disabled={enCours}>{enCours ? 'Activation…' : 'Activer'}</button>
          <button type="button" className="bouton bouton-secondaire" onClick={plusTard}>Plus tard</button>
        </div>
      )}
    </section>
  );
}
