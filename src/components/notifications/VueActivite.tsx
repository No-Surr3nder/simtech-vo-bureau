import Link from 'next/link';
import { TitreSection } from '@/components/Elements';
import { toutMarquerLuAction } from '@/lib/notifications/actions';
import { libelleNonLues, sectionsParJour } from '@/lib/notifications/format';
import type { Notification } from '@/lib/notifications/types';
import { LigneNotification } from './LigneNotification';

/** L'écran Activité : les notifications des 30 derniers jours, rangées par jour. */
export function VueActivite({ notifications, aujourdhui }: { notifications: Notification[]; aujourdhui: string }) {
  const nonLues = notifications.filter((n) => !n.lue).length;
  const sections = sectionsParJour(notifications, aujourdhui);
  return (
    <div className="contenu contenu-etroit">
      <Link href="/" className="retour lg:hidden">‹ Accueil</Link>
      <div className="flex items-end justify-between gap-4">
        <div>
          <h1 className="titre-page">Activité</h1>
          <p className="meta mt-1">{nonLues > 0 ? libelleNonLues(nonLues) : 'Tout est lu'}</p>
        </div>
        {nonLues > 0 && (
          <form action={toutMarquerLuAction}>
            <button type="submit" className="bouton bouton-secondaire bouton-petit">Tout marquer lu</button>
          </form>
        )}
      </div>

      {sections.map((s) => (
        <section key={s.titre} aria-label={s.titre}>
          <TitreSection>{s.titre}</TitreSection>
          <ul className="liste">
            {s.notifications.map((n) => <LigneNotification key={n.id} notification={n} />)}
          </ul>
        </section>
      ))}

      {notifications.length === 0 && (
        <div className="carte mt-6 p-5">
          <p className="font-semibold">Rien de neuf.</p>
          <p className="mt-1 text-doux">Ce qui te concerne arrivera ici : une tâche qu’on te confie, une réunion ajoutée ou déplacée, un message.</p>
        </div>
      )}

      <p className="aide mt-6">
        L’activité garde 30 jours. <Link href="/reglages/notifications" className="font-semibold text-encre">Régler les notifications ›</Link>
      </p>
    </div>
  );
}
