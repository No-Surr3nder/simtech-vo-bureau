import { Bientot } from '@/components/Elements';
import { exigerMembre } from '@/lib/membres/courant';

export default async function Messages() {
  await exigerMembre();
  return <Bientot titre="Messages" etape={2} ce={['Les discussions entre nous', 'Plus tard, les mails de contact@ au même endroit']} />;
}
