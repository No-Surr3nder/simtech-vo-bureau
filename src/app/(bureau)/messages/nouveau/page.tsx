import type { Metadata } from 'next';
import Link from 'next/link';
import { FormulaireFil } from '@/components/messages/FormulaireFil';
import { exigerBureau } from '@/lib/membres/courant';
import { lireMembresActifs } from '@/lib/taches/lecture';

export const metadata: Metadata = { title: 'Nouvelle discussion' };

export default async function NouvelleDiscussion() {
  const moi = await exigerBureau();
  const membres = await lireMembresActifs();
  return (
    <div className="contenu contenu-formulaire">
      <Link href="/messages" className="retour lg:hidden">‹ Messages</Link>
      <h1 className="titre-page">Nouvelle discussion</h1>
      <FormulaireFil membres={membres} moi={moi.id} />
    </div>
  );
}
