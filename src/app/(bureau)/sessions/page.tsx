import type { Metadata } from 'next';
import { TitreSection } from '@/components/Elements';
import { BandeauHorsLigne } from '@/components/HorsLigne';
import { LigneSession } from '@/components/sessions/LigneSession';
import { exigerMembre } from '@/lib/membres/courant';
import { sessionsAVenir, sessionsPassees } from '@/lib/sessions/format';
import { lireMesSessions } from '@/lib/sessions/lecture';
import { aujourdhuiParis } from '@/lib/taches/dates';

export const metadata: Metadata = { title: 'Sessions' };

/** Mes sessions : celles à venir, puis les dernières passées. */
export default async function Sessions() {
  await exigerMembre();
  const sessions = await lireMesSessions();
  const aujourdhui = aujourdhuiParis();
  const aVenir = sessionsAVenir(sessions, aujourdhui);
  const passees = sessionsPassees(sessions, aujourdhui).slice(0, 10);
  return (
    <div className="contenu contenu-etroit">
      <BandeauHorsLigne />
      <h1 className="titre-page">Sessions</h1>
      {aVenir.length > 0 ? (
        <>
          <TitreSection>À venir</TitreSection>
          <ul className="liste">{aVenir.map((s) => <LigneSession key={s.id} session={s} aujourdhui={aujourdhui} />)}</ul>
        </>
      ) : (
        <div className="carte mt-6 p-5">
          <p className="font-semibold">Aucune session prévue.</p>
          <p className="mt-1 text-doux">Quand le bureau t’ajoute à l’équipe d’une formation, elle s’affiche ici, avec l’itinéraire. Tu reçois aussi une notification.</p>
        </div>
      )}
      {passees.length > 0 && (
        <>
          <TitreSection>Passées</TitreSection>
          <ul className="liste">{passees.map((s) => <LigneSession key={s.id} session={s} aujourdhui={aujourdhui} />)}</ul>
        </>
      )}
    </div>
  );
}
