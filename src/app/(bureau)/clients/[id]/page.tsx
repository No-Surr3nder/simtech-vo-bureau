import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { z } from 'zod';
import { VueClient } from '@/components/clients/VueClient';
import { lireTesteursDuClient } from '@/lib/beta/sdis';
import { lireDevisDuClient } from '@/lib/devis/lecture';
import { lireFacturesDuClient } from '@/lib/factures/lecture';
import { lireClient, lireContacts, lireDossiersDuClient } from '@/lib/dossiers/lecture';
import { exigerBureau } from '@/lib/membres/courant';
import { aujourdhuiParis } from '@/lib/taches/dates';

export const metadata: Metadata = { title: 'Client' };

export default async function PageClient({ params }: PageProps<'/clients/[id]'>) {
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const moi = await exigerBureau();
  const [client, contacts, dossiers, devis, factures, testeurs] = await Promise.all([lireClient(id), lireContacts(id), lireDossiersDuClient(id), lireDevisDuClient(id), lireFacturesDuClient(id), lireTesteursDuClient(id)]);
  if (!client) notFound();
  return <VueClient client={client} contacts={contacts} dossiers={dossiers} devis={devis} factures={factures} moi={moi.id} aujourdhui={aujourdhuiParis()} admin={moi.estAdmin} testeurs={testeurs} />;
}
