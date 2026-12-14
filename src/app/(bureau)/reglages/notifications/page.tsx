import type { Metadata } from 'next';
import Link from 'next/link';
import { TitreSection } from '@/components/Elements';
import { NotificationsAppareil } from '@/components/notifications/NotificationsAppareil';
import { ReglagesSonnerie } from '@/components/notifications/ReglagesSonnerie';
import { exigerMembre } from '@/lib/membres/courant';
import { lireAppareils, lirePreferences } from '@/lib/notifications/lecture';

export const metadata: Metadata = { title: 'Notifications' };

export default async function ReglagesNotifications() {
  await exigerMembre();
  const [preferences, appareils] = await Promise.all([lirePreferences(), lireAppareils()]);
  return (
    <div className="contenu contenu-etroit">
      <Link href="/reglages" className="lien-discret">‹ Réglages</Link>
      <h1 className="titre-page mt-2">Notifications</h1>
      <p className="meta mt-1">Le Bureau te prévient de ce qui te concerne. Tout reste aussi dans <Link href="/activite" className="font-semibold text-encre">Activité</Link>.</p>

      <TitreSection>Sur cet appareil</TitreSection>
      <NotificationsAppareil appareils={appareils} />

      <TitreSection>Ce qui sonne sur tes appareils</TitreSection>
      <ReglagesSonnerie preferences={preferences} />
      <p className="aide">Tu n’es jamais prévenu de tes propres gestes. Plusieurs messages d’une même discussion tiennent dans une seule notification.</p>
    </div>
  );
}
