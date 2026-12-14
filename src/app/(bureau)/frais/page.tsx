import { Bientot } from '@/components/Elements';
import { exigerMembre } from '@/lib/membres/courant';

export default async function Frais() {
  await exigerMembre();
  return <Bientot titre="Frais" etape={4} ce={['Déposer un frais en photo', 'Suivre son remboursement']} />;
}
