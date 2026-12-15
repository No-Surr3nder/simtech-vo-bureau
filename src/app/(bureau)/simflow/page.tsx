import type { Metadata } from 'next';
import { PageBeta } from '@/components/beta/PageBeta';
import { BetaNonBranchee, sourceBeta } from '@/lib/beta/source';
import type { Invitation, Retour, Testeur } from '@/lib/beta/types';
import { exigerBureau } from '@/lib/membres/courant';

export const metadata: Metadata = { title: 'Bêta SimFlow' };

type Lecture = { etat: 'ok'; invitations: Invitation[]; testeurs: Testeur[]; retours: Retour[] } | { etat: 'non_branchee' | 'erreur' };

async function lire(): Promise<Lecture> {
  try {
    const source = sourceBeta();
    const [invitations, testeurs, retours] = await Promise.all([source.invitations(), source.testeurs(), source.retours()]);
    return { etat: 'ok', invitations, testeurs, retours };
  } catch (e) {
    console.error('Bêta SimFlow', e instanceof Error ? e.message : e);
    return { etat: e instanceof BetaNonBranchee ? 'non_branchee' : 'erreur' };
  }
}

/** La Bêta de SimFlow, reprise de l'espace membres du site : le bureau seul (la clé de SimFlow reste au serveur). */
export default async function BetaSimflow() {
  const moi = await exigerBureau();
  const lecture = await lire();
  return (
    <div className="contenu contenu-etroit">
      <h1 className="titre-page">Bêta SimFlow</h1>
      {lecture.etat === 'ok' ? (
        <PageBeta invitations={lecture.invitations} testeurs={lecture.testeurs} retours={lecture.retours} maintenant={new Date()} />
      ) : (
        <div className="carte mt-5 p-4">
          <p className="font-semibold">{lecture.etat === 'non_branchee' ? 'La Bêta n’est pas encore branchée.' : 'SimFlow ne répond pas.'}</p>
          <p className="mt-1 text-sm text-doux">{lecture.etat === 'non_branchee'
            ? (moi.estAdmin ? 'Recopie SIMFLOW_SUPABASE_SECRET (la même clé que sur le site, dans Bitwarden) dans Vercel, projet simtech-vo-bureau, en type Sensitive.' : 'Un administrateur doit ranger la clé de SimFlow dans Vercel.')
            : 'Réessaie dans un instant.'}</p>
        </div>
      )}
    </div>
  );
}
