import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { z } from 'zod';
import { VueDossier } from '@/components/dossiers/VueDossier';
import { evenementsDesMails } from '@/lib/courrier/format';
import { lireMailsDuDossier } from '@/lib/courrier/lecture';
import { lireDevisDuDossier } from '@/lib/devis/lecture';
import { lireFacturesDuDossier } from '@/lib/factures/lecture';
import { filDeDossier } from '@/lib/dossiers/format';
import { lireFichiersDuDossier } from '@/lib/dossiers/fichiers';
import { lireDossier, lireFilDossier } from '@/lib/dossiers/lecture';
import { exigerBureau } from '@/lib/membres/courant';
import { aujourdhuiParis } from '@/lib/taches/dates';
import { lireMembresActifs, lireTachesDuDossier } from '@/lib/taches/lecture';

export const metadata: Metadata = { title: 'Dossier' };

export default async function PageDossier({ params }: PageProps<'/dossiers/[id]'>) {
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const moi = await exigerBureau();
  const [dossier, fil, taches, membres, devis, factures, mails, fichiers] = await Promise.all([
    lireDossier(id), lireFilDossier(id), lireTachesDuDossier(id), lireMembresActifs(), lireDevisDuDossier(id), lireFacturesDuDossier(id),
    lireMailsDuDossier(id), lireFichiersDuDossier(id),
  ]);
  if (!dossier) notFound();
  const prenoms = new Map(membres.map((m) => [m.id, m.prenom]));
  return (
    <VueDossier
      dossier={dossier}
      devis={devis}
      factures={factures}
      fichiers={fichiers}
      evenements={[...filDeDossier(fil.journal, fil.notes, prenoms, moi.id, fil.devis), ...evenementsDesMails(mails, moi.id)].sort((x, y) => (x.le < y.le ? -1 : x.le > y.le ? 1 : 0))}
      taches={taches}
      membres={membres}
      moi={{ id: moi.id, prenom: moi.prenom, admin: moi.estAdmin }}
      aujourdhui={aujourdhuiParis()}
    />
  );
}
