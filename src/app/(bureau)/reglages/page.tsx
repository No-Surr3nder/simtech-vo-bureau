import type { Metadata } from 'next';
import { Ligne, Liste, TitreSection } from '@/components/Elements';
import { GestionCles } from '@/components/cles/GestionCles';
import { deconnexionAction } from '@/app/connexion/actions';
import { exigerMembre } from '@/lib/membres/courant';
import { estDuBureau, libelleRole } from '@/lib/roles';

export const metadata: Metadata = { title: 'Réglages' };

export default async function Reglages() {
  const membre = await exigerMembre();
  return (
    <div className="contenu contenu-etroit">
      <h1 className="titre-page">Réglages</h1>
      <TitreSection>Toi</TitreSection>
      <Liste>
        <Ligne titre={`${membre.prenom} ${membre.nom}`} detail={`${libelleRole(membre.role)}${membre.estAdmin ? ' · administrateur' : ''}`} />
        <Ligne titre="Adresse de connexion" detail={membre.email} />
        <Ligne titre="Notifications" detail="Sur ce téléphone, heures calmes" href="/reglages/notifications" />
      </Liste>
      {estDuBureau(membre.role) && (
        <>
          <TitreSection>L’asso</TitreSection>
          <Liste>
            <Ligne titre="Membres et accès" detail={membre.estAdmin ? 'Tu gères les accès' : 'Qui entre dans le Bureau'} href="/membres" />
            <Ligne titre="Frais de déplacement" detail="Forfaits votés, taux au km" href="/reglages/deplacement" />
          </Liste>
        </>
      )}
      <TitreSection>Face ID ou empreinte</TitreSection>
      <GestionCles />
      <form action={deconnexionAction} className="mt-6">
        <button type="submit" className="bouton bouton-secondaire">Se déconnecter</button>
      </form>
    </div>
  );
}
