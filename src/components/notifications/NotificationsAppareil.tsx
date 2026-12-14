'use client';

import { useEffect, useState, useTransition } from 'react';
import { TitreSection } from '@/components/Elements';
import { Icone } from '@/components/Icone';
import { cleEnOctets, possibilite, type Possibilite } from '@/lib/notifications/appareil';
import { enregistrerAppareilAction, essaiAction, retirerAppareilAction } from '@/lib/notifications/actions';
import type { Appareil } from '@/lib/notifications/types';

type Etat = 'verification' | Exclude<Possibilite, 'possible'> | 'inactif' | 'actif';
type Message = { type: 'erreur' | 'succes'; texte: string } | undefined;

const JOUR = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'long', timeZone: 'Europe/Paris' });

function capacites() {
  const n = navigator as Navigator & { standalone?: boolean };
  return {
    agent: n.userAgent,
    installe: n.standalone === true || window.matchMedia('(display-mode: standalone)').matches,
    serviceWorker: 'serviceWorker' in n,
    push: 'PushManager' in window,
    notification: 'Notification' in window,
    permission: 'Notification' in window ? Notification.permission : null,
  };
}

async function abonnementLocal(): Promise<PushSubscription | null> {
  const enregistrement = await navigator.serviceWorker.getRegistration('/');
  return (await enregistrement?.pushManager.getSubscription()) ?? null;
}

/**
 * « Sur cet appareil » et « Tes appareils » : activer les notifications ici, les essayer,
 * les couper ; voir et retirer les autres appareils.
 */
export function NotificationsAppareil({ appareils }: { appareils: Appareil[] }) {
  const [etat, setEtat] = useState<Etat>('verification');
  const [ici, setIci] = useState<string | null>(null);
  const [message, setMessage] = useState<Message>();
  const [enCours, demarrer] = useTransition();

  useEffect(() => {
    let actif = true;
    (async () => {
      const p = possibilite(capacites(), navigator.maxTouchPoints);
      if (p !== 'possible') {
        if (actif) setEtat(p);
        return;
      }
      const abonnement = await abonnementLocal().catch(() => null);
      if (!actif) return;
      setIci(abonnement?.endpoint ?? null);
      setEtat(abonnement && appareils.some((a) => a.endpoint === abonnement.endpoint) ? 'actif' : 'inactif');
    })();
    return () => {
      actif = false;
    };
  }, [appareils]);

  function activer() {
    setMessage(undefined);
    demarrer(async () => {
      try {
        // D'abord la question au téléphone, tant que le geste est « frais » (Safari l'exige).
        const permission = await Notification.requestPermission();
        if (permission !== 'granted') {
          setEtat(permission === 'denied' ? 'bloque' : 'inactif');
          return;
        }
        const enregistrement = await navigator.serviceWorker.register('/sw.js', { scope: '/', updateViaCache: 'none' });
        await navigator.serviceWorker.ready;
        const reponse = await fetch('/push/cle');
        if (!reponse.ok) throw new Error('cle');
        const { cle } = (await reponse.json()) as { cle: string };
        const options = { userVisibleOnly: true, applicationServerKey: cleEnOctets(cle) };
        let abonnement: PushSubscription;
        try {
          abonnement = await enregistrement.pushManager.subscribe(options);
        } catch {
          // Un ancien abonnement avec une autre clé : on le remplace.
          await (await enregistrement.pushManager.getSubscription())?.unsubscribe();
          abonnement = await enregistrement.pushManager.subscribe(options);
        }
        const { erreur } = await enregistrerAppareilAction(abonnement.toJSON());
        if (erreur) throw new Error(erreur);
        setIci(abonnement.endpoint);
        setEtat('actif');
        setMessage({ type: 'succes', texte: 'C’est activé. Touche « M’envoyer un essai » pour voir.' });
      } catch (erreur) {
        console.error(erreur);
        setMessage({ type: 'erreur', texte: erreur instanceof Error && erreur.message.length > 12 ? erreur.message : 'L’activation n’a pas marché. Réessaie dans un instant.' });
      }
    });
  }

  function essayer() {
    if (!ici) return;
    setMessage(undefined);
    demarrer(async () => {
      const { erreur } = await essaiAction(ici);
      setMessage(erreur ? { type: 'erreur', texte: erreur } : { type: 'succes', texte: 'Essai envoyé. Il arrive dans quelques secondes.' });
    });
  }

  function retirer(endpoint: string) {
    setMessage(undefined);
    demarrer(async () => {
      if (endpoint === ici) {
        await (await abonnementLocal().catch(() => null))?.unsubscribe().catch(() => false);
        setIci(null);
        setEtat('inactif');
      }
      await retirerAppareilAction(endpoint);
    });
  }

  return (
    <>
      <div className="carte carte-appareil" aria-busy={etat === 'verification'}>
        <span className={`icone-appareil ${etat === 'actif' ? 'actif' : ''}`}><Icone nom="telephone" className="size-5" /></span>
        <div className="min-w-0 flex-1">
          {etat === 'verification' && <p className="text-doux">Vérification de cet appareil…</p>}
          {etat === 'actif' && (
            <>
              <p className="font-semibold">Activées sur cet appareil</p>
              <p className="text-sm text-doux">Tu es prévenu ici, même Bureau fermé.</p>
              <div className="mt-3 flex flex-wrap items-center gap-3">
                <button type="button" className="bouton bouton-secondaire bouton-petit" onClick={essayer} disabled={enCours}>M’envoyer un essai</button>
                <button type="button" className="lien-discret" onClick={() => ici && retirer(ici)} disabled={enCours}>Couper sur cet appareil</button>
              </div>
            </>
          )}
          {etat === 'inactif' && (
            <>
              <p className="font-semibold">Être prévenu sur cet appareil</p>
              <p className="text-sm text-doux">Une tâche pour toi, une réunion déplacée, un message : tu es prévenu, même Bureau fermé.</p>
              <button type="button" className="bouton bouton-principal mt-3" onClick={activer} disabled={enCours}>
                {enCours ? 'Activation…' : 'Activer les notifications'}
              </button>
            </>
          )}
          {etat === 'installer' && (
            <>
              <p className="font-semibold">D’abord, installe le Bureau sur l’écran d’accueil</p>
              <p className="text-sm text-doux">Sur iPhone, Apple ne donne les notifications qu’aux applis installées.</p>
              <ol className="etapes">
                <li>Dans Safari, touche <b>Partager</b> <span aria-hidden="true">(le carré avec la flèche)</span>.</li>
                <li>Choisis <b>Sur l’écran d’accueil</b>, puis <b>Ajouter</b>.</li>
                <li>Ouvre le Bureau depuis son icône et reviens ici.</li>
              </ol>
            </>
          )}
          {etat === 'bloque' && (
            <>
              <p className="font-semibold">Les notifications sont bloquées pour le Bureau</p>
              <p className="text-sm text-doux">
                Autorise-les dans les réglages de l’appareil (sur iPhone : Réglages, Notifications, Bureau ; sur ordinateur : le cadenas à gauche de l’adresse), puis recharge la page.
              </p>
            </>
          )}
          {etat === 'impossible' && (
            <>
              <p className="font-semibold">Ce navigateur ne reçoit pas les notifications</p>
              <p className="text-sm text-doux">Tout reste dans Activité. Sur téléphone, installe le Bureau sur l’écran d’accueil.</p>
            </>
          )}
        </div>
      </div>
      {message && <p role={message.type === 'erreur' ? 'alert' : 'status'} className={`mt-3 ${message.type}`}>{message.texte}</p>}

      {appareils.length > 0 && (
        <>
          <TitreSection>Tes appareils</TitreSection>
          <ul className="liste">
            {appareils.map((a) => (
              <li key={a.endpoint} className="ligne">
                <span className="min-w-0 flex-1">
                  <span className="block font-semibold">{a.nom}{a.endpoint === ici && <span className="sous-titre">Cet appareil</span>}</span>
                  <span className="block text-sm text-doux">Ajouté le {JOUR.format(new Date(a.le))}</span>
                </span>
                <button type="button" className="bouton bouton-secondaire bouton-petit" onClick={() => retirer(a.endpoint)} disabled={enCours}>Retirer</button>
              </li>
            ))}
          </ul>
        </>
      )}
    </>
  );
}
