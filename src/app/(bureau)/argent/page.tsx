import { Bientot } from '@/components/Elements';
import { exigerBureau } from '@/lib/membres/courant';

export default async function Argent() {
  await exigerBureau();
  return <Bientot titre="Argent" etape={5} ce={['Banque, à encaisser, à rembourser', 'Les frais des membres et des formateurs']} />;
}
