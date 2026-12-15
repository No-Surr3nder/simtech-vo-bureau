import type { Metadata } from 'next';
import { TitreSection } from '@/components/Elements';
import { EnvoyerOpsflow } from '@/components/opsflow/EnvoyerOpsflow';
import { Historique } from '@/components/opsflow/Historique';
import { exigerBureau } from '@/lib/membres/courant';
import { sourceOpsflow } from '@/lib/opsflow/source';
import type { Comptes, EnvoiOpsflow } from '@/lib/opsflow/types';

export const metadata: Metadata = { title: 'Notifications OpsFlow' };

type Lecture = { etat: 'ok'; comptes: Comptes; envois: EnvoiOpsflow[]; branche: boolean } | { etat: 'erreur' };

async function lire(): Promise<Lecture> {
  try {
    const source = sourceOpsflow();
    const [comptes, envois] = await Promise.all([source.comptes(), source.historique()]);
    return { etat: 'ok', comptes, envois, branche: source.branche };
  } catch (e) {
    console.error('OpsFlow', e instanceof Error ? e.message : e);
    return { etat: 'erreur' };
  }
}

/** Prévenir les téléphones abonnés dans OpsFlow (reprise de l'espace membres du site) : le bureau seul. */
export default async function NotificationsOpsflow() {
  const moi = await exigerBureau();
  const lecture = await lire();
  return (
    <div className="contenu contenu-etroit">
      <h1 className="titre-page">Notifications OpsFlow</h1>
      {lecture.etat === 'erreur' ? (
        <p className="carte mt-5 p-4">Les abonnés d’OpsFlow ne se lisent pas pour l’instant. Réessaie dans un instant.</p>
      ) : (
        <>
          <p className="mt-1 text-doux">
            {lecture.comptes.total === 0 ? 'Aucun téléphone abonné pour l’instant.' : `${lecture.comptes.total} téléphone${lecture.comptes.total > 1 ? 's' : ''} abonné${lecture.comptes.total > 1 ? 's' : ''}, chacun aux sujets qu’il a choisis dans OpsFlow.`}
          </p>
          {!lecture.branche && (
            <div className="alerte mt-4">
              <b>L’envoi n’est pas encore branché.</b>{' '}
              {moi.estAdmin
                ? 'Recopie OPSFLOW_VAPID_PUBLIC et OPSFLOW_VAPID_PRIVATE (les mêmes que sur le site, dans Bitwarden) dans Vercel, projet simtech-vo-bureau, en type Sensitive.'
                : 'Un administrateur doit ranger les clés d’OpsFlow dans Vercel.'}
            </div>
          )}
          <TitreSection>Prévenir</TitreSection>
          <EnvoyerOpsflow comptes={lecture.comptes} branche={lecture.branche} />
          <TitreSection>Déjà parties</TitreSection>
          <Historique envois={lecture.envois} />
        </>
      )}
    </div>
  );
}
