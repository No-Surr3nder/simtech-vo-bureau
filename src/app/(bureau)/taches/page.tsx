import type { Metadata } from 'next';

export const metadata: Metadata = { title: 'Tâches' };

/** Sur ordinateur, à droite de la liste tant qu'aucune tâche n'est ouverte. */
export default function Taches() {
  return (
    <div className="vide-detail">
      <p className="font-semibold">Choisis une tâche dans la liste.</p>
      <p className="text-doux">Tu verras son fil, qui s’en occupe et pour quand.</p>
    </div>
  );
}
