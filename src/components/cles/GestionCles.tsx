'use client';

import { useEffect, useState } from 'react';
import type { PasskeyListItem } from '@supabase/supabase-js';
import { appareilCompatible, CLE_LOCALE, messageErreurCle, poserDrapeau } from '@/lib/cles/messages';
import { supabaseNavigateur } from '@/lib/supabase/navigateur';

/** Liste des appareils ; une panne (réseau, configuration) devient une erreur lisible. */
async function lireCles() {
  try {
    return await supabaseNavigateur().auth.passkey.list();
  } catch (erreur) {
    return { data: null, error: erreur as Error };
  }
}

const JOUR = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });

/** Réglages : les appareils qui ouvrent le Bureau avec Face ID ou l'empreinte. */
export function GestionCles() {
  const [cles, setCles] = useState<PasskeyListItem[] | null>(null);
  const [compatible, setCompatible] = useState(false);
  const [message, setMessage] = useState<{ type: 'erreur' | 'succes'; texte: string }>();
  const [enCours, setEnCours] = useState(false);

  function appliquer({ data, error }: Awaited<ReturnType<typeof lireCles>>) {
    if (error) {
      setCles([]);
      setMessage({ type: 'erreur', texte: messageErreurCle(error) });
      return;
    }
    setCles(data ?? []);
  }

  const charger = () => lireCles().then(appliquer);

  useEffect(() => {
    let actif = true;
    Promise.all([appareilCompatible(), lireCles()]).then(([ok, resultat]) => {
      if (!actif) return;
      setCompatible(ok);
      appliquer(resultat);
    });
    return () => {
      actif = false;
    };
  }, []);

  async function activer() {
    setEnCours(true);
    setMessage(undefined);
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
    charger();
  }

  async function retirer(cle: PasskeyListItem) {
    try {
      const { error } = await supabaseNavigateur().auth.passkey.delete({ passkeyId: cle.id });
      if (error) throw error;
    } catch (erreur) {
      setMessage({ type: 'erreur', texte: messageErreurCle(erreur) });
      return;
    }
    setMessage({ type: 'succes', texte: `${cle.friendly_name ?? 'L’appareil'} est retiré. Tu peux le réactiver quand tu veux.` });
    charger();
  }

  return (
    <div className="flex flex-col gap-3">
      <ul className="liste" aria-busy={cles === null}>
        {cles === null && <li className="ligne text-doux">Chargement…</li>}
        {cles?.length === 0 && <li className="ligne text-doux">Aucun appareil pour l’instant : tu te connectes avec un code.</li>}
        {cles?.map((cle) => (
          <li key={cle.id} className="ligne">
            <span className="min-w-0 flex-1">
              <span className="block font-semibold">{cle.friendly_name ?? 'Appareil'}</span>
              <span className="block text-sm text-doux">
                Ajouté le {JOUR.format(new Date(cle.created_at))}
                {cle.last_used_at ? ` · utilisé le ${JOUR.format(new Date(cle.last_used_at))}` : ''}
              </span>
            </span>
            <button type="button" className="bouton bouton-secondaire bouton-petit" onClick={() => retirer(cle)}>Retirer</button>
          </li>
        ))}
      </ul>
      {message && <p role={message.type === 'erreur' ? 'alert' : 'status'} className={message.type}>{message.texte}</p>}
      {compatible ? (
        <button type="button" className="bouton bouton-principal self-start" onClick={activer} disabled={enCours}>
          {enCours ? 'Activation…' : 'Activer sur cet appareil'}
        </button>
      ) : (
        <p className="text-sm text-doux">Cet appareil ne propose ni Face ID ni empreinte. Le code par mail reste disponible.</p>
      )}
    </div>
  );
}
