import { Bientot } from '@/components/Elements';
import { exigerMembre } from '@/lib/membres/courant';

export default async function Sessions() {
  await exigerMembre();
  return <Bientot titre="Sessions" etape={4} ce={['Tes sessions : date, lieu, équipe, programme', 'Les supports, même sans réseau']} />;
}
