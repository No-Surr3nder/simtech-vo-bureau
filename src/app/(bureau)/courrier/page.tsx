import type { Metadata } from 'next';

export const metadata: Metadata = { title: 'Courrier de l’asso' };

export default function Courrier() {
  return (
    <div className="vide-detail">
      <p className="font-semibold">Choisis un mail.</p>
      <p className="text-doux">Dis « Je m’en occupe » : les autres voient que c’est pris, et personne ne répond deux fois.</p>
    </div>
  );
}
