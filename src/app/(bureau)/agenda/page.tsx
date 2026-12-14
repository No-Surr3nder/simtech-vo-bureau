import { Bientot } from '@/components/Elements';
import { exigerBureau } from '@/lib/membres/courant';

export default async function Agenda() {
  await exigerBureau();
  return <Bientot titre="Agenda" etape={2} ce={['Les formations, réunions et échéances', 'Dans le calendrier de ton téléphone']} />;
}
