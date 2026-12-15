import type { Metadata } from 'next';

export const metadata: Metadata = { title: 'Ma boîte' };

export default function Boite() {
  return (
    <div className="vide-detail">
      <p className="font-semibold">Choisis un mail.</p>
      <p className="text-doux">Ta boîte ne regarde que toi. Un mail d’affaire se partage dans son dossier.</p>
    </div>
  );
}
