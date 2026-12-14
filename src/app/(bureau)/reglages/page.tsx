import type { Metadata } from 'next';
import { Ligne, Liste, TitreSection } from '@/components/Elements';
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
      </Liste>
      {estDuBureau(membre.role) && (
        <>
          <TitreSection>L’asso</TitreSection>
          <Liste>
            <Ligne titre="Membres et accès" detail={membre.estAdmin ? 'Tu gères les accès' : 'Qui entre dans le Bureau'} href="/membres" />
          </Liste>
        </>
      )}
      <TitreSection>Connexion</TitreSection>
      <Liste>
        <Ligne titre="Face ID ou empreinte" detail="Bientôt : ouvrir le Bureau d’un regard, sans code." droite={<span className="etat etat-attente">À venir</span>} />
      </Liste>
      <form action={deconnexionAction} className="mt-6">
        <button type="submit" className="bouton bouton-secondaire">Se déconnecter</button>
      </form>
    </div>
  );
}
