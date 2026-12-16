import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { z } from 'zod';
import { FormulairePersonne } from '@/components/repertoire/FormulairePersonne';
import { RetirerPersonne } from '@/components/repertoire/RetirerPersonne';
import { lireClients } from '@/lib/dossiers/lecture';
import { exigerBureau } from '@/lib/membres/courant';
import { nomComplet } from '@/lib/repertoire/format';
import { lirePersonne, lireStructures } from '@/lib/repertoire/lecture';

export const metadata: Metadata = { title: 'Modifier un contact' };

export default async function ModifierPersonne({ params }: PageProps<'/repertoire/[id]/modifier'>) {
  await exigerBureau();
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const [personne, clients, structures] = await Promise.all([lirePersonne(id), lireClients(), lireStructures()]);
  if (!personne) notFound();
  return (
    <div className="contenu detail-tache detail-personne">
      <Link href={`/repertoire/${id}`} className="retour">‹ {nomComplet(personne)}</Link>
      <h1 className="titre-page">Modifier</h1>
      <div className="mt-6">
        <FormulairePersonne personne={personne} clients={clients.map((c) => ({ id: c.id, nom: c.nom }))} structures={structures} />
      </div>
      <RetirerPersonne id={id} nom={[personne.prenom, personne.nom].filter(Boolean).join(' ')} />
    </div>
  );
}
