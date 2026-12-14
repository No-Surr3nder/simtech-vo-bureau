import { Ligne, Liste } from '@/components/Elements';
import { exigerBureau } from '@/lib/membres/courant';

export default async function Plus() {
  const membre = await exigerBureau();
  return (
    <div className="contenu contenu-etroit">
      <h1 className="titre-page">Plus</h1>
      <div className="mt-6" />
      <Liste>
        <Ligne titre="Argent" href="/argent" />
        <Ligne titre="Documents" href="/documents" />
        <Ligne titre="Membres et accès" detail={membre.estAdmin ? 'Tu gères les accès' : undefined} href="/membres" />
        <Ligne titre="Réglages" href="/reglages" />
      </Liste>
    </div>
  );
}
