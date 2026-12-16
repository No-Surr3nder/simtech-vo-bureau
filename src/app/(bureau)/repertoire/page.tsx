import type { Metadata } from 'next';

export const metadata: Metadata = { title: 'Répertoire' };

/** Sur ordinateur, à droite de la liste tant que personne n'est ouvert. */
export default function Repertoire() {
  return (
    <div className="vide-detail">
      <p className="font-semibold">Choisis une personne dans la liste.</p>
      <p className="text-doux">Tu verras comment la joindre, la note du bureau et vos derniers mails.</p>
    </div>
  );
}
