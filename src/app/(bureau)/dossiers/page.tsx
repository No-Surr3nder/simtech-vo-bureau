import type { Metadata } from 'next';

export const metadata: Metadata = { title: 'Dossiers' };

/** Sur ordinateur, à droite de la liste tant qu'aucun dossier n'est ouvert. */
export default function Dossiers() {
  return (
    <div className="vide-detail">
      <p className="font-semibold">Choisis un dossier dans la liste.</p>
      <p className="text-doux">Tu verras où il en est, la prochaine chose à faire et tout son fil.</p>
    </div>
  );
}
