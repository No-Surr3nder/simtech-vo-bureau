import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { z } from 'zod';
import { VueMail } from '@/components/courrier/VueMail';
import { conversations } from '@/lib/courrier/format';
import { lireConversation, lireDossiersOuverts } from '@/lib/courrier/lecture';
import { adresseAsso } from '@/lib/mail';
import { exigerBureau } from '@/lib/membres/courant';
import { libelleRole } from '@/lib/roles';
import { aujourdhuiParis } from '@/lib/taches/dates';

export const metadata: Metadata = { title: 'Mail' };

export default async function PageMail({ params }: PageProps<'/courrier/[id]'>) {
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const moi = await exigerBureau();
  const [lu, dossiers] = await Promise.all([lireConversation(id), lireDossiersOuverts()]);
  if (!lu) notFound();
  const [conversation] = conversations(lu.fil);
  return (
    <VueMail
      key={id}
      mail={lu.mail}
      conversation={conversation!}
      fil={lu.fil}
      dossiers={dossiers}
      moi={{ id: moi.id, admin: moi.estAdmin, prenom: moi.prenom, nom: moi.nom, fonction: libelleRole(moi.role) }}
      adresseAsso={adresseAsso() ?? null}
      aujourdhui={aujourdhuiParis()}
    />
  );
}
