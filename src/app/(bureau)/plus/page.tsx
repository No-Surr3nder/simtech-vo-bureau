import { Ligne, Liste, TitreSection } from '@/components/Elements';
import { exigerBureau } from '@/lib/membres/courant';

export default async function Plus() {
  const membre = await exigerBureau();
  return (
    <div className="contenu contenu-etroit">
      <h1 className="titre-page">Plus</h1>
      <div className="mt-6" />
      <Liste>
        <Ligne titre="Répertoire" detail="Clients, collègues, partenaires, marques" href="/repertoire" />
        <Ligne titre="Argent" href="/argent" />
        <Ligne titre="Compta" detail="Journal, comptes, résultat, bilan, fichiers du comptable" href="/compta" />
        <Ligne titre="Documents" href="/documents" />
        <Ligne titre="Membres" detail={membre.estAdmin ? 'L’annuaire, et tu gères les accès' : 'L’annuaire'} href="/membres" />
        <Ligne titre="Réglages" href="/reglages" />
      </Liste>
      <TitreSection>Outils</TitreSection>
      <Liste>
        <Ligne titre="Testeurs SimFlow" detail="Inviter, suivre par SDIS, lire les retours" href="/simflow" />
        <Ligne titre="Notifications OpsFlow" detail="Prévenir les téléphones abonnés" href="/opsflow" />
        <Ligne titre="Statistiques" detail="Le site, SimFlow et OpsFlow : qui vient, ce qui sert" href="/statistiques" />
      </Liste>
    </div>
  );
}
