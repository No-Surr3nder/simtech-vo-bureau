import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { z } from 'zod';
import { FilMessages } from '@/components/messages/FilMessages';
import { exigerMembre } from '@/lib/membres/courant';
import { lireFil } from '@/lib/messages/lecture';
import { aujourdhuiParis } from '@/lib/taches/dates';

export const metadata: Metadata = { title: 'Discussion' };

export default async function PageFil({ params }: PageProps<'/messages/[id]'>) {
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const moi = await exigerMembre();
  const lu = await lireFil(id);
  if (!lu) notFound();
  const prenoms = Object.fromEntries([...lu.fil.membres, ...lu.messages.map((m) => m.auteur)].map((p) => [p.id, p.prenom]));
  return <FilMessages key={id} fil={lu.fil} messages={lu.messages} moi={{ id: moi.id, prenom: moi.prenom }} aujourdhui={aujourdhuiParis()} prenoms={prenoms} />;
}
