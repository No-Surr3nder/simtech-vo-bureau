import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { z } from 'zod';
import { MailOuvert } from '@/components/courrier/MailOuvert';

export const metadata: Metadata = { title: 'Mail' };

export default async function PageMail({ params }: PageProps<'/courrier/[id]'>) {
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  return <MailOuvert id={id} ou="courrier" />;
}
