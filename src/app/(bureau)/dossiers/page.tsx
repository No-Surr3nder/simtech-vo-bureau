import { Bientot } from '@/components/Elements';
import { exigerBureau } from '@/lib/membres/courant';

export default async function Dossiers() {
  await exigerBureau();
  return <Bientot titre="Dossiers" etape={3} ce={['Une affaire = un dossier, du premier mail au paiement', 'Un responsable par dossier', 'Devis et factures validés par deux membres']} />;
}
