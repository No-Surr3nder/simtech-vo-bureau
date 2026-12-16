import type { Metadata } from 'next';
import { VueStatistiques, type Probleme } from '@/components/statistiques/VueStatistiques';
import { exigerBureau } from '@/lib/membres/courant';
import { estPeriode, estProjet } from '@/lib/statistiques/calcul';
import { StatsNonBranchees, tableau, tempsSimflow, titresDesFiches } from '@/lib/statistiques/source';
import type { Periode, Projet, Tableau, TempsSimflow } from '@/lib/statistiques/types';

export const metadata: Metadata = { title: 'Statistiques' };

async function lire(projet: Projet, periode: Periode): Promise<{ t: Tableau | null; temps: TempsSimflow | null; probleme: Probleme }> {
  const [t, temps] = await Promise.allSettled([tableau(projet, periode), projet === 'simflow' ? tempsSimflow(periode) : Promise.resolve(null)]);
  if (t.status === 'rejected') (t.reason instanceof StatsNonBranchees ? console.warn : console.error)('Statistiques', t.reason instanceof Error ? t.reason.message : t.reason);
  if (temps.status === 'rejected' && !(temps.reason instanceof StatsNonBranchees)) console.warn('Temps SimFlow', temps.reason instanceof Error ? temps.reason.message : temps.reason);
  return {
    t: t.status === 'fulfilled' ? t.value : null,
    temps: temps.status === 'fulfilled' ? temps.value : null,
    probleme: t.status === 'fulfilled' ? null : t.reason instanceof StatsNonBranchees ? 'non_branchees' : 'erreur',
  };
}

/** La fréquentation du site, de SimFlow et d'OpsFlow (reprise de l'espace membres du site) : le bureau seul. */
export default async function Statistiques({ searchParams }: PageProps<'/statistiques'>) {
  const moi = await exigerBureau();
  const q = await searchParams;
  const projet: Projet = estProjet(q.projet) ? q.projet : 'site';
  const p = Number(q.p);
  const periode: Periode = estPeriode(p) ? p : 30;
  const { t, temps, probleme } = await lire(projet, periode);
  const titres = t && projet === 'site' ? await titresDesFiches(t.pages.map((p) => p.cle)) : {};
  return <VueStatistiques projet={projet} periode={periode} t={t} temps={temps} probleme={probleme} admin={moi.estAdmin} titres={titres} />;
}
