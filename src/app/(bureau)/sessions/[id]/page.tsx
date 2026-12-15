import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { z } from 'zod';
import { FicheSession } from '@/components/sessions/FicheSession';
import { exigerMembre } from '@/lib/membres/courant';
import { lireMaSession } from '@/lib/sessions/lecture';
import { aujourdhuiParis } from '@/lib/taches/dates';

export const metadata: Metadata = { title: 'Session' };

export default async function PageSession({ params }: PageProps<'/sessions/[id]'>) {
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const moi = await exigerMembre();
  const session = await lireMaSession(id);
  if (!session) notFound();
  return <FicheSession session={session} moi={moi.id} aujourdhui={aujourdhuiParis()} />;
}
