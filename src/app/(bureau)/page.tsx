import Link from 'next/link';
import { Avatar, Ligne, Liste, TitreSection } from '@/components/Elements';
import { ProposerCle } from '@/components/cles/ProposerCle';
import { LigneTache } from '@/components/taches/LigneTache';
import { phraseAccueil } from '@/lib/accueil/phrase';
import { dateDuJour } from '@/lib/format';
import { exigerMembre } from '@/lib/membres/courant';
import { estDuBureau } from '@/lib/roles';
import { aujourdhuiParis } from '@/lib/taches/dates';
import { lireTaches } from '@/lib/taches/lecture';
import { groupesAccueil, pointsDesTaches } from '@/lib/taches/tri';
import type { Tache } from '@/lib/taches/types';

const CHANTIER = [
  { titre: 'Agenda', detail: 'Réunions, formations, absences, dans ton calendrier', etape: 'Étape 2' },
  { titre: 'Messages entre nous', detail: 'Les discussions du bureau, en direct', etape: 'Étape 2' },
  { titre: 'Notifications et recherche', detail: 'Être prévenu, tout retrouver', etape: 'Étape 2' },
  { titre: 'Dossiers, devis, factures, mails de l’asso', detail: 'Une affaire, un responsable', etape: 'Étape 3' },
];

/** Au-delà, l'accueil renvoie à la page Tâches : il dit l'essentiel, pas tout. */
const MAX_PAR_GROUPE = 5;

export default async function Accueil() {
  const membre = await exigerMembre();
  const taches = await lireTaches();
  const aujourdhui = aujourdhuiParis();
  const bureau = estDuBureau(membre.role);
  const groupes = groupesAccueil(taches, membre.id);
  const phrase = phraseAccueil(pointsDesTaches(groupes));

  // Un seul lien « Toutes les tâches », sur le premier groupe affiché (ou « Les 8 » s'il en manque).
  const premier = [groupes.pourToi, groupes.aPrendre, groupes.enAttente].find((g) => g.length > 0);
  const groupe = (titre: string, liste: Tache[]) => liste.length > 0 && (
    <>
      <TitreSection lien={liste.length > MAX_PAR_GROUPE ? { href: '/taches', libelle: `Les ${liste.length}` } : liste === premier ? { href: '/taches', libelle: 'Toutes les tâches' } : undefined}>{titre}</TitreSection>
      <ul className="liste">
        {liste.slice(0, MAX_PAR_GROUPE).map((t) => <LigneTache key={t.id} tache={t} moi={membre.id} aujourdhui={aujourdhui} bureau={bureau} />)}
      </ul>
    </>
  );

  return (
    <div className="contenu contenu-etroit">
      <div className="flex items-center justify-between">
        <p className="meta">{dateDuJour()}</p>
        <Link href={bureau ? '/plus' : '/reglages'} className="lg:hidden" aria-label={bureau ? 'Plus : argent, documents, membres, réglages' : 'Réglages'}>
          <Avatar prenom={membre.prenom} taille="size-9" />
        </Link>
      </div>
      <div className="flex items-end justify-between gap-4">
        <h1 className="grand mt-1.5">
          {phrase.principal} {phrase.suite && <span>{phrase.suite}</span>}
        </h1>
        {bureau && <Link href="/taches/nouvelle" className="bouton bouton-secondaire bouton-petit hidden shrink-0 lg:inline-flex">+ Nouvelle tâche</Link>}
      </div>

      <ProposerCle />

      {groupe('Pour toi', groupes.pourToi)}
      {groupe('À prendre', groupes.aPrendre)}
      {groupe('En attente des autres', groupes.enAttente)}

      {taches.length === 0 && (
        <div className="carte mt-6 p-5">
          <p className="font-semibold">Aucune tâche en cours.</p>
          <p className="mt-1 text-doux">
            {bureau ? 'Une chose à faire pour l’asso ? Note-la ici : pour toi, pour un membre, ou à prendre.' : 'Les tâches qu’on te confie s’afficheront ici.'}
          </p>
          {bureau && <Link href="/taches/nouvelle" className="bouton bouton-principal mt-4">Créer une tâche</Link>}
        </div>
      )}
      {taches.length > 0 && groupes.pourToi.length + groupes.aPrendre.length + groupes.enAttente.length === 0 && (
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
