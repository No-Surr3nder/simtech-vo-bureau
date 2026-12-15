'use client';

import Link from 'next/link';
import { Icone, type NomTrace } from '@/components/Icone';
import { heureCourte } from '@/lib/messages/format';
import { marquerLueAction } from '@/lib/notifications/actions';
import { detailNotification } from '@/lib/notifications/format';
import type { Categorie, Notification } from '@/lib/notifications/types';

const ICONES: Record<Categorie, NomTrace> = { dossiers: 'dossier', courrier: 'enveloppe', taches: 'tache', agenda: 'agenda', messages: 'message', frais: 'euro' };

/** Une notification : la toucher l'ouvre et la marque lue. */
export function LigneNotification({ notification: n }: { notification: Notification }) {
  const detail = detailNotification(n);
  return (
    <li className={`ligne-notif ${n.lue ? '' : 'non-lue'}`}>
      <Link href={n.lien} className="ligne" onClick={() => { if (!n.lue) void marquerLueAction(n.id); }}>
        <span className={`icone-notif cat-${n.categorie}`}><Icone nom={ICONES[n.categorie]} className="size-[17px]" /></span>
        <span className="min-w-0 flex-1">
          <span className="titre-notif">{n.titre}</span>
          {detail && <span className="detail-notif">{detail}</span>}
        </span>
        <span className="flex flex-none flex-col items-end gap-1.5 self-start pt-0.5">
          <time dateTime={n.le} className="text-[12.5px] text-doux">{heureCourte(n.le)}</time>
          {!n.lue && <span className="point-non-lu" aria-label="Non lue" />}
        </span>
      </Link>
    </li>
  );
}
