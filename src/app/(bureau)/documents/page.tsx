import { Bientot } from '@/components/Elements';
import { exigerBureau } from '@/lib/membres/courant';

export default async function Documents() {
  await exigerBureau();
  return <Bientot titre="Documents" etape={5} ce={['Statuts, comptes rendus, attestations', 'Supports de formation']} />;
}
