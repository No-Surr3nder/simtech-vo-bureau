import type { Metadata } from 'next';
import { VueActivite } from '@/components/notifications/VueActivite';
import { exigerMembre } from '@/lib/membres/courant';
import { lireNotifications } from '@/lib/notifications/lecture';
import { aujourdhuiParis } from '@/lib/taches/dates';

export const metadata: Metadata = { title: 'Activité' };

export default async function Activite() {
  await exigerMembre();
  return <VueActivite notifications={await lireNotifications()} aujourdhui={aujourdhuiParis()} />;
}
