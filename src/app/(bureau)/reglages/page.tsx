import type { Metadata } from 'next';
import { cookies } from 'next/headers';
import { ChoixApparence } from '@/components/apparence/ChoixApparence';
import { COOKIE_APPARENCE, lireApparence } from '@/lib/apparence/apparence';
import { Ligne, Liste, TitreSection } from '@/components/Elements';
import { GestionCles } from '@/components/cles/GestionCles';
import { FormulaireTelephone } from '@/components/membres/FormulaireTelephone';
import { supabaseServeur } from '@/lib/supabase/serveur';
import { deconnexionAction } from '@/app/connexion/actions';
import { exigerMembre } from '@/lib/membres/courant';
import { estDuBureau, libelleRole } from '@/lib/roles';
import { RetourPlus } from '@/components/RetourPlus';

export const metadata: Metadata = { title: 'Réglages' };

export default async function Reglages() {
  const membre = await exigerMembre();
  const supabase = await supabaseServeur();
  const { data: fiche } = await supabase.from('membres').select('telephone').eq('id', membre.id).maybeSingle();
  const apparence = lireApparence((await cookies()).get(COOKIE_APPARENCE)?.value);
  return (
    <div className="contenu contenu-etroit">
      {estDuBureau(membre.role) && <RetourPlus />}
      <h1 className="titre-page">Réglages</h1>
      <TitreSection>Toi</TitreSection>
      <Liste>
        <Ligne titre={`${membre.prenom} ${membre.nom}`} detail={`${libelleRole(membre.role)}${membre.estAdmin ? ' · administrateur' : ''}`} />
        <Ligne titre="Adresse de connexion" detail={membre.email} />
        <Ligne titre="Notifications" detail="Sur ce téléphone, heures calmes" href="/reglages/notifications" />
        {estDuBureau(membre.role) && <Ligne titre="Ma boîte mail" detail="Tes mails prénom@ dans Messages, toi seul les vois" href="/reglages/boite" />}
        {estDuBureau(membre.role) && <Ligne titre="Ma signature" detail="Ajoutée à tes mails écrits depuis l’appli" href="/reglages/signature" />}
        {estDuBureau(membre.role) && <Ligne titre="Assistant IA" detail="Ce qu’il lit, ce qu’il coûte ce mois-ci" href="/reglages/assistant" />}
      </Liste>
      <div className="mt-3"><FormulaireTelephone telephone={(fiche?.telephone as string | null | undefined) ?? null} /></div>
      <TitreSection>Apparence</TitreSection>
      <ChoixApparence initiale={apparence} />
      {estDuBureau(membre.role) && (
        <>
          <TitreSection>L’asso</TitreSection>
          <Liste>
            <Ligne titre="Membres" detail={membre.estAdmin ? 'L’annuaire, et tu gères les accès' : 'L’annuaire du bureau et des formateurs'} href="/membres" />
            <Ligne titre="L’asso" detail="Identité, mention TVA, assurance, décharge" href="/reglages/asso" />
            <Ligne titre="Catalogue des prestations" detail="Les prix votés, repris par les devis" href="/reglages/catalogue" />
            <Ligne titre="Frais de déplacement" detail="Forfaits votés, taux au km" href="/reglages/deplacement" />
          </Liste>
          <TitreSection>Outils</TitreSection>
          <Liste>
            <Ligne titre="Testeurs SimFlow" detail="Inviter, suivre par SDIS, lire les retours" href="/simflow" />
            <Ligne titre="Notifications OpsFlow" detail="Prévenir les téléphones abonnés" href="/opsflow" />
            <Ligne titre="Statistiques" detail="Le site, SimFlow et OpsFlow : qui vient, ce qui sert" href="/statistiques" />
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
