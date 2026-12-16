import type { Metadata } from 'next';
import { PageNouveauMail } from '@/components/courrier/PageNouveauMail';

export const metadata: Metadata = { title: 'Nouveau mail' };

export default function NouveauMailBoite({ searchParams }: PageProps<'/boite/nouveau'>) {
  return <PageNouveauMail depuis="boite" searchParams={searchParams} />;
}
