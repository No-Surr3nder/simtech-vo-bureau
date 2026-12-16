import Link from 'next/link';
import { duree, evolution, lesPlusVus, nomAppareil, nomEcranSimflow, nomPays, nomSource, parJour, resume, variation } from '@/lib/statistiques/calcul';
import { LISTE_PROJETS, NOM_PERIODE, PERIODES, PROJETS, type Periode, type Projet, type Tableau, type TempsSimflow } from '@/lib/statistiques/types';
import { BarresClassees } from './BarresClassees';
import { BarresJours } from './BarresJours';
import { RetourPlus } from '@/components/RetourPlus';

const fr = (n: number) => n.toLocaleString('fr-FR');
type Indicateur = { nom: string; valeur: string; sens: string; evol?: number | null };

export type Probleme = 'non_branchees' | 'erreur' | null;

/** Les statistiques dites simplement : une phrase, les chiffres expliqués, une barre par jour, les classements. */
export function VueStatistiques({ projet, periode, t, temps, probleme, admin, titres = {} }: {
  projet: Projet; periode: Periode; t: Tableau | null; temps: TempsSimflow | null; probleme: Probleme; admin: boolean;
  /** Les titres des fiches les plus lues, lus sur le site. */
  titres?: Record<string, string>;
}) {
  const lien = (p: { projet?: Projet; p?: Periode }) => `/statistiques?projet=${p.projet ?? projet}&p=${p.p ?? periode}`;
  const vide = !t || t.total.pages === 0;
  const plusVus = t ? lesPlusVus(t, projet, titres) : [];
  const r = t && !vide ? resume(t, projet, periode, plusVus[0]) : null;
  const totalDe = (l: { visiteurs: number }[]) => l.reduce((n, x) => n + x.visiteurs, 0);
  const parPersonne = t && t.total.visiteurs ? (t.total.pages / t.total.visiteurs).toLocaleString('fr-FR', { maximumFractionDigits: 1 }) : '0';
  const tel = t ? t.appareils.find((a) => a.cle.toLowerCase() === 'mobile')?.visiteurs ?? 0 : 0;
  const indicateurs: Indicateur[] = t ? [
    { nom: 'Personnes venues', valeur: fr(t.total.visiteurs), sens: parJour(t.jours.map((j) => j.visiteurs)), evol: variation(t.total.visiteurs, t.avant.visiteurs) },
    ...(projet === 'site' ? [
      { nom: 'Pages ouvertes', valeur: fr(t.total.pages), sens: `${parPersonne} par personne`, evol: variation(t.total.pages, t.avant.pages) },
      { nom: 'Fiches lues', valeur: fr(t.fiches.pages), sens: 'ouvertures d’une fiche d’étude' },
      { nom: 'Demandes de contact', valeur: fr(t.contacts.pages), sens: 'formulaires envoyés' },
    ] : projet === 'opsflow' ? [
      { nom: 'Ouvertures', valeur: fr(t.ouvertures.pages), sens: 'de l’appli, téléphone connecté' },
      { nom: 'Installations', valeur: fr(t.installations.pages), sens: 'sur l’écran d’accueil' },
      { nom: 'Vers le site', valeur: fr(t.redirections.pages), sens: 'départs vers simtech-vo.fr' },
    ] : [
      { nom: 'Pages par personne', valeur: parPersonne, sens: 'plus c’est haut, plus l’outil sert' },
      { nom: 'Sur téléphone', valeur: `${totalDe(t.appareils) ? Math.round((tel / totalDe(t.appareils)) * 100) : 0} %`, sens: 'des personnes venues' },
    ]),
  ] : [];
  const evolTemps = temps ? evolution(variation(temps.minutes, temps.minutesAvant), periode) : null;

  return (
    <div className="contenu">
      <RetourPlus />
      <h1 className="titre-page">Statistiques</h1>
      <div className="mt-4 flex flex-wrap gap-2">
        <nav className="segment segment-liens" aria-label="Projet">
          {LISTE_PROJETS.map((p) => <Link key={p} href={lien({ projet: p })} aria-current={p === projet ? 'page' : undefined}>{PROJETS[p].nom}</Link>)}
        </nav>
        <nav className="segment segment-liens" aria-label="Période">
          {PERIODES.map((p) => <Link key={p} href={lien({ p })} aria-current={p === periode ? 'page' : undefined}>{NOM_PERIODE[p]}</Link>)}
        </nav>
      </div>

      {probleme === 'non_branchees' && (
        <div className="alerte mt-6"><b>Les chiffres de visite ne sont pas encore branchés.</b>{' '}
          {admin ? 'Range le jeton Vercel en lecture des statistiques (le même que RELECTURE_VERCEL_TOKEN sur le site, dans Bitwarden) dans Vercel, projet simtech-vo-bureau, sous le nom VERCEL_STATS_TOKEN, en type Sensitive.' : 'Un administrateur doit ranger le jeton Vercel dans les réglages du projet.'}
        </div>
      )}
      {probleme === 'erreur' && <p role="alert" className="erreur mt-6">Les chiffres ne se lisent pas pour l’instant. Réessaie dans un instant.</p>}

      {projet === 'simflow' && temps && (
        <section className="carte mt-6 p-4 sm:p-5" aria-labelledby="temps-titre">
          <h2 id="temps-titre" className="font-semibold">Temps passé sur SimFlow</h2>
          <p className="mt-0.5 text-sm text-doux">Minutes d’usage actif (onglet ouvert et utilisé), comptées par SimFlow, sans nom. Le bureau n’est pas compté.</p>
          <div className="mt-4 grid grid-cols-2 gap-3">
            <div><p className="text-sm text-doux">Temps total</p><p className="chiffre-fort">{duree(temps.minutes)}</p>{evolTemps && <p className={`evolution evolution-${evolTemps.ton}`}>{evolTemps.texte}</p>}</div>
            <div><p className="text-sm text-doux">Par ouverture</p><p className="chiffre-fort">{temps.visites ? duree(temps.minutes / temps.visites) : '–'}</p><p className="mt-1 text-xs text-doux">{fr(temps.visites)} ouverture{temps.visites > 1 ? 's' : ''}</p></div>
          </div>
          {temps.minutes > 0 ? (
            <div className="mt-5 grid gap-6 lg:grid-cols-2">
              <BarresJours jours={temps.jours.map((j) => ({ cle: j.jour, n: Math.round(j.minutes) }))} unite={['minute', 'minutes']} titre="Minutes d’usage par jour" />
              <div><p className="text-sm font-semibold">Ce qui sert vraiment</p><BarresClassees lignes={temps.ecrans.map((e) => ({ nom: `${nomEcranSimflow(e.ecran)} · ${duree(e.minutes)}`, n: e.minutes }))} unite={['minute', 'minutes']} total={temps.minutes} /></div>
            </div>
          ) : <p className="mt-4 text-sm text-doux">Pas encore de temps enregistré sur cette période.</p>}
        </section>
      )}

      {t && vide && (
        <p className="carte mt-6 p-4 text-doux">
          {projet === 'opsflow' ? 'Pas encore de chiffres pour OpsFlow sur cette période. La mesure d’audience doit être activée dans son projet Vercel (Analytics).'
            : projet === 'simflow' ? 'SimFlow n’envoie pas encore de statistiques de visite.'
            : 'Pas encore de visite enregistrée sur cette période.'}
        </p>
      )}

      {t && r && (
        <>
          <div className="carte mt-6 p-4 sm:p-5">
            <p className="text-[17px] font-semibold leading-snug sm:text-[19px]">{r.phrase}</p>
            {r.points.length > 0 && <ul className="points-cles mt-3">{r.points.map((x) => <li key={x}>{x}</li>)}</ul>}
          </div>
          <ul className="indicateurs mt-3">
            {indicateurs.map((i) => {
              const e = i.evol !== undefined ? evolution(i.evol, periode) : null;
              return (
                <li key={i.nom} className="carte p-4">
                  <p className="text-sm font-semibold">{i.nom}</p>
                  <p className="chiffre-fort">{i.valeur}</p>
                  <p className="mt-1 text-[13px] leading-snug text-doux">{i.sens}</p>
                  {e && <p className={`evolution evolution-${e.ton}`}>{e.texte}</p>}
                </li>
              );
            })}
          </ul>
          <section className="carte mt-3 p-4 sm:p-5">
            <h2 className="font-semibold">Combien de personnes chaque jour</h2>
            <BarresJours jours={t.jours.map((j) => ({ cle: j.cle, n: j.visiteurs }))} unite={['personne', 'personnes']} titre="Personnes venues chaque jour" />
          </section>
          <div className="mt-3 grid grid-cols-1 gap-3 lg:grid-cols-2">
            <section className="carte min-w-0 p-4 sm:p-5">
              <h2 className="font-semibold">{projet === 'site' ? 'Ce qu’ils lisent' : projet === 'opsflow' ? 'Ce qu’ils utilisent' : 'Les pages les plus ouvertes'}</h2>
              <BarresClassees lignes={plusVus.map((l) => ({ nom: l.nom, n: l.n, href: projet === 'site' ? `https://simtech-vo.fr${l.chemin}` : undefined }))} unite={projet === 'site' ? ['lecture', 'lectures'] : ['ouverture', 'ouvertures']} vide={projet === 'site' ? 'Aucune fiche lue sur cette période.' : undefined} />
            </section>
            <section className="carte min-w-0 p-4 sm:p-5">
              <h2 className="font-semibold">Comment ils arrivent</h2>
              <BarresClassees lignes={t.sources.map((x) => ({ nom: nomSource(x.cle), n: x.visiteurs }))} total={totalDe(t.sources)} unite={['personne', 'personnes']} />
            </section>
            <section className="carte min-w-0 p-4 sm:p-5">
              <h2 className="font-semibold">Sur quel appareil</h2>
              <BarresClassees lignes={t.appareils.map((x) => ({ nom: nomAppareil(x.cle), n: x.visiteurs }))} total={totalDe(t.appareils)} unite={['personne', 'personnes']} />
            </section>
            <section className="carte min-w-0 p-4 sm:p-5">
              <h2 className="font-semibold">D’où (pays)</h2>
              <BarresClassees lignes={t.pays.map((x) => ({ nom: nomPays(x.cle), n: x.visiteurs }))} total={totalDe(t.pays)} unite={['personne', 'personnes']} />
            </section>
          </div>
        </>
      )}

      <details className="mt-6 text-sm text-doux">
        <summary className="cursor-pointer font-medium text-[var(--texte)]">Comment c’est compté ?</summary>
        <p className="mt-2"><b>Une personne</b> = un téléphone ou un ordinateur, compté sans cookie : quelqu’un qui revient un autre jour compte deux fois.</p>
        <p className="mt-1"><b>Une page ouverte</b> = chaque page affichée, même deux fois par la même personne.</p>
        <p className="mt-1">Chiffres de Vercel Web Analytics, relus toutes les 5 minutes au plus.</p>
      </details>
    </div>
  );
}
