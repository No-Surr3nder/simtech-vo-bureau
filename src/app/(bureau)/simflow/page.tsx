import type { Metadata } from 'next';
import { PageBeta } from '@/components/beta/PageBeta';
import { lireChoixSdis, lireSdisDesTesteurs } from '@/lib/beta/sdis';
import { BetaNonBranchee, sourceBeta } from '@/lib/beta/source';
import { calculerUsage } from '@/lib/beta/format';
import type { Invitation, Retour, Testeur, UsageTesteur } from '@/lib/beta/types';
import { aujourdhuiParis } from '@/lib/taches/dates';
import { exigerBureau } from '@/lib/membres/courant';
import { RetourPlus } from '@/components/RetourPlus';

export const metadata: Metadata = { title: 'Testeurs SimFlow' };

type Lecture = { etat: 'ok'; invitations: Invitation[]; testeurs: Testeur[]; retours: Retour[]; usage: Record<string, UsageTesteur> } | { etat: 'non_branchee' | 'erreur' };

async function lire(): Promise<Lecture> {
  try {
    const source = sourceBeta();
    const depuis = new Date(Date.now() - 365 * 86_400_000).toLocaleDateString('sv-SE', { timeZone: 'Europe/Paris' });
    // L'usage est un plus : s'il ne se lit pas, la page s'affiche quand même.
    const [invitations, testeurs, retours, lignes] = await Promise.all([source.invitations(), source.testeurs(), source.retours(), source.usage(depuis).catch(() => [])]);
    return { etat: 'ok', invitations, testeurs, retours, usage: calculerUsage(lignes) };
  } catch (e) {
    if (e instanceof BetaNonBranchee) { console.warn('Testeurs SimFlow : pas branché'); return { etat: 'non_branchee' }; }
    console.error('Testeurs SimFlow', e instanceof Error ? e.message : e);
    return { etat: 'erreur' };
  }
}

/** Les testeurs de SimFlow, repris de l'espace membres du site : le bureau seul (la clé de SimFlow reste au serveur). */
export default async function TesteursSimflow() {
  const moi = await exigerBureau();
  const [lecture, sdis, clients] = await Promise.all([lire(), lireSdisDesTesteurs(), lireChoixSdis()]);
  return (
    <div className="contenu contenu-etroit">
      <RetourPlus />
      <h1 className="titre-page">Testeurs SimFlow</h1>
      {lecture.etat === 'ok' ? (
        <PageBeta invitations={lecture.invitations} testeurs={lecture.testeurs} retours={lecture.retours} maintenant={new Date()} sdis={sdis} clients={clients} usage={lecture.usage} aujourdhui={aujourdhuiParis()} />
      ) : (
        <div className="carte mt-5 p-4">
          <p className="font-semibold">{lecture.etat === 'non_branchee' ? 'Testeurs SimFlow n’est pas encore branché.' : 'SimFlow ne répond pas.'}</p>
          <p className="mt-1 text-sm text-doux">{lecture.etat === 'non_branchee'
            ? (moi.estAdmin ? 'Recopie SIMFLOW_SUPABASE_SECRET (la même clé que sur le site, dans Bitwarden) dans Vercel, projet simtech-vo-bureau, en type Sensitive.' : 'Un administrateur doit ranger la clé de SimFlow dans Vercel.')
            : 'Réessaie dans un instant.'}</p>
        </div>
      )}
    </div>
  );
}
