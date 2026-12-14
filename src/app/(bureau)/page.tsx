import Link from 'next/link';
import { Avatar, Ligne, Liste, TitreSection } from '@/components/Elements';
import { ProposerCle } from '@/components/cles/ProposerCle';
import { Cloche } from '@/components/notifications/Cloche';
import { BoutonChercher } from '@/components/recherche/Recherche';
import { LigneAgenda } from '@/components/agenda/LigneAgenda';
import { LigneReponse } from '@/components/agenda/LigneReponse';
import { LigneTache } from '@/components/taches/LigneTache';
import { lireEvenementsAVenir, lirePresences } from '@/lib/agenda/lecture';
import { elementsAVenir, pointsDeLAgenda, reponsesAttendues } from '@/lib/agenda/regroupement';
import type { Evenement, Presence } from '@/lib/agenda/types';
import { phraseAccueil } from '@/lib/accueil/phrase';
import { dateDuJour } from '@/lib/format';
import { exigerMembre } from '@/lib/membres/courant';
import { nombreNonLues } from '@/lib/notifications/lecture';
import { estDuBureau } from '@/lib/roles';
import { ajouterJours, aujourdhuiParis } from '@/lib/taches/dates';
import { lireTaches } from '@/lib/taches/lecture';
import { groupesAccueil, pointsDesTaches } from '@/lib/taches/tri';
import type { Tache } from '@/lib/taches/types';

const CHANTIER = [
  { titre: 'Dossiers, devis, factures, mails de l’asso', detail: 'Une affaire, un responsable', etape: 'Étape 3' },
];

/** Au-delà, l'accueil renvoie à la page Tâches : il dit l'essentiel, pas tout. */
const MAX_PAR_GROUPE = 5;

export default async function Accueil() {
  const membre = await exigerMembre();
  const bureau = estDuBureau(membre.role);
  // L'agenda est au bureau (les formateurs auront leurs sessions à l'étape 4).
  const [taches, evenements, nouveautes] = await Promise.all([
    lireTaches(), bureau ? lireEvenementsAVenir() : Promise.resolve<Evenement[]>([]), nombreNonLues(),
  ]);
  const presences: Presence[] = await lirePresences(evenements.map((e) => e.id));
  const aujourdhui = aujourdhuiParis();
  const groupes = groupesAccueil(taches, membre.id);
  const attendues = reponsesAttendues(evenements, presences, membre.id, aujourdhui);
  const phrase = phraseAccueil([...pointsDeLAgenda(attendues, aujourdhui), ...pointsDesTaches(groupes)]);
  const semaine = elementsAVenir(evenements, taches, presences, membre.id, aujourdhui)
    .filter((e) => e.jour < ajouterJours(aujourdhui, 7) && e.sorte !== 'echeance' && !e.annule).slice(0, 5);

  // Un seul lien « Toutes les tâches », sur le premier groupe affiché (ou « Les 8 » s'il en manque).
  const premier = [groupes.pourToi, groupes.aPrendre, groupes.enAttente].find((g) => g.length > 0);
  const groupe = (titre: string, liste: Tache[], avant: React.ReactNode = null) => (liste.length > 0 || avant) && (
    <>
      <TitreSection lien={liste.length > MAX_PAR_GROUPE ? { href: '/taches', libelle: `Les ${liste.length}` } : liste === premier ? { href: '/taches', libelle: 'Toutes les tâches' } : undefined}>{titre}</TitreSection>
      <ul className="liste">
        {avant}
        {liste.slice(0, MAX_PAR_GROUPE).map((t) => <LigneTache key={t.id} tache={t} moi={membre.id} aujourdhui={aujourdhui} bureau={bureau} />)}
      </ul>
    </>
  );
  const reponses = attendues.length > 0 ? attendues.map((e) => <LigneReponse key={e.id} evenement={e} aujourdhui={aujourdhui} />) : null;

  return (
    <div className="contenu contenu-etroit">
      <div className="flex items-center justify-between">
        <p className="meta">{dateDuJour()}</p>
        <div className="flex items-center gap-1 lg:hidden">
          <Cloche nombre={nouveautes} />
          <Link href={bureau ? '/plus' : '/reglages'} aria-label={bureau ? 'Plus : argent, documents, membres, réglages' : 'Réglages'}>
            <Avatar prenom={membre.prenom} taille="size-9" />
          </Link>
        </div>
      </div>
      <div className="flex items-end justify-between gap-4">
        <h1 className="grand mt-1.5">
          {phrase.principal} {phrase.suite && <span>{phrase.suite}</span>}
        </h1>
        {bureau && <Link href="/taches/nouvelle" className="bouton bouton-secondaire bouton-petit hidden shrink-0 lg:inline-flex">+ Nouvelle tâche</Link>}
      </div>

      <BoutonChercher className="mt-4 lg:hidden" libelle="Chercher dans le Bureau" />

      <ProposerCle />

      {groupe('Pour toi', groupes.pourToi, reponses)}
      {groupe('À prendre', groupes.aPrendre)}
      {groupe('En attente des autres', groupes.enAttente)}

      {semaine.length > 0 && (
        <>
          <TitreSection lien={{ href: '/agenda', libelle: 'Agenda' }}>Cette semaine</TitreSection>
          <ul className="liste">{semaine.map((e) => <LigneAgenda key={e.cle} element={e} aujourdhui={aujourdhui} pastille={false} />)}</ul>
        </>
      )}

      {taches.length === 0 && attendues.length === 0 && (
        <div className="carte mt-6 p-5">
          <p className="font-semibold">Aucune tâche en cours.</p>
          <p className="mt-1 text-doux">
            {bureau ? 'Une chose à faire pour l’asso ? Note-la ici : pour toi, pour un membre, ou à prendre.' : 'Les tâches qu’on te confie s’afficheront ici.'}
          </p>
          {bureau && <Link href="/taches/nouvelle" className="bouton bouton-principal mt-4">Créer une tâche</Link>}
        </div>
      )}
      {taches.length > 0 && attendues.length + groupes.pourToi.length + groupes.aPrendre.length + groupes.enAttente.length === 0 && (
        <p className="mt-6 text-doux">Rien pour toi. <Link href="/taches" className="font-semibold text-encre">Voir les tâches du bureau ›</Link></p>
      )}

      {bureau && (
        <>
          <TitreSection>Bientôt dans le Bureau</TitreSection>
          <Liste>
            {CHANTIER.map((c) => (
              <Ligne key={c.titre} titre={c.titre} detail={c.detail} droite={<span className="etat etat-attente">{c.etape}</span>} />
            ))}
          </Liste>
        </>
      )}
    </div>
  );
}
