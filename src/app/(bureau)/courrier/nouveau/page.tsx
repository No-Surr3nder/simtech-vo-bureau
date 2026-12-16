import type { Metadata } from 'next';
import { PageNouveauMail } from '@/components/courrier/PageNouveauMail';

export const metadata: Metadata = { title: 'Nouveau mail' };

export default function NouveauMailAsso({ searchParams }: PageProps<'/courrier/nouveau'>) {
  return <PageNouveauMail depuis="asso" searchParams={searchParams} />;
}
