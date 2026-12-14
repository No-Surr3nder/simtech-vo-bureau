'use client';

import { useSelectedLayoutSegment } from 'next/navigation';

/**
 * Sur ordinateur : la liste à gauche, la tâche ouverte à droite.
 * Sur téléphone : l'un ou l'autre, selon l'adresse.
 */
export function PanneauTaches({ liste, children }: { liste: React.ReactNode; children: React.ReactNode }) {
  const ouverte = useSelectedLayoutSegment() !== null;
  return (
    <div className="panneaux">
      <div className={`panneau-liste ${ouverte ? 'sur-ordinateur' : ''}`}>{liste}</div>
      <div className={`panneau-detail ${ouverte ? '' : 'sur-ordinateur'}`}>{children}</div>
    </div>
  );
}
