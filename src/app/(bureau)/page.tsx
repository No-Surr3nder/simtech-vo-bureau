import Link from 'next/link';
import { Avatar, TitreSection } from '@/components/Elements';
import { ProposerCle } from '@/components/cles/ProposerCle';
import { Cloche } from '@/components/notifications/Cloche';
import { BoutonChercher } from '@/components/recherche/Recherche';
import { LigneAgenda } from '@/components/agenda/LigneAgenda';
import { LigneReponse } from '@/components/agenda/LigneReponse';
import { LigneTache } from '@/components/taches/LigneTache';
import { LigneDossier } from '@/components/dossiers/LigneDossier';
import { LignePointDossier } from '@/components/dossiers/LignePointDossier';
import { LignePointDevis } from '@/components/devis/LignePointDevis';
import { CarteProchaineSession } from '@/components/sessions/CarteProchaineSession';
import { phraseFormateur, prochaineSession } from '@/lib/sessions/format';
import { lireMesSessions } from '@/lib/sessions/lecture';
import { lireMesSupports } from '@/lib/supports/lecture';
import { euros } from '@/lib/devis/calcul';
import { pointsDesFrais, totauxAnnee } from '@/lib/frais/format';
import { lireFrais, traiteLesFrais } from '@/lib/frais/lecture';
import type { SupportSession } from '@/lib/supports/types';
import type { Session } from '@/lib/sessions/types';
import { pointsDesAvoirs } from '@/lib/avoirs/format';
import { lireAvoirsEnCours } from '@/lib/avoirs/lecture';
import type { AvoirEnCours } from '@/lib/avoirs/types';
import { conversations, pointsDeMaBoite, pointsDuCourrier } from '@/lib/courrier/format';
import { lireCourrierEnCours } from '@/lib/courrier/lecture';
import type { Mail } from '@/lib/courrier/types';
import { pointsDesDevis } from '@/lib/devis/format';
import { lireDevisEnCours } from '@/lib/devis/lecture';
import { pointsDesFactures } from '@/lib/factures/format';
import { lireFacturesEnCours } from '@/lib/factures/lecture';
import type { FactureEnCours } from '@/lib/factures/types';
import type { DevisEnCours } from '@/lib/devis/types';
import { lireEvenementsAVenir, lirePresences } from '@/lib/agenda/lecture';
import { elementsAVenir, pointsDeLAgenda, reponsesAttendues } from '@/lib/agenda/regroupement';
import type { Evenement, Presence } from '@/lib/agenda/types';
import { phraseAccueil } from '@/lib/accueil/phrase';
import { dateDuJour } from '@/lib/format';
import { pointsDesDossiers, suitLeDossier } from '@/lib/dossiers/format';
import { lireDossiers } from '@/lib/dossiers/lecture';
import type { Dossier } from '@/lib/dossiers/types';
import { exigerMembre } from '@/lib/membres/courant';
import { nombreNonLues } from '@/lib/notifications/lecture';
import { estDuBureau } from '@/lib/roles';
import { ajouterJours, aujourdhuiParis } from '@/lib/taches/dates';
import { lireTaches } from '@/lib/taches/lecture';
import { groupesAccueil, pointsDesTaches } from '@/lib/taches/tri';
import type { Tache } from '@/lib/taches/types';

/** Au-delà, l'accueil renvoie à la page Tâches : il dit l'essentiel, pas tout. */
const MAX_PAR_GROUPE = 5;

export default async function Accueil() {
  const membre = await exigerMembre();
  const bureau = estDuBureau(membre.role);
  // L'agenda est au bureau ; un formateur voit ses sessions.
  const [taches, evenements, nouveautes, dossiers, devisEnCours, facturesEnCours, avoirsEnCours, mails, mesMails, sessions, mesSupports, frais, traite] = await Promise.all([
    lireTaches(), bureau ? lireEvenementsAVenir() : Promise.resolve<Evenement[]>([]), nombreNonLues(),
    bureau ? lireDossiers() : Promise.resolve<Dossier[]>([]),
    bureau ? lireDevisEnCours() : Promise.resolve<DevisEnCours[]>([]),
    bureau ? lireFacturesEnCours() : Promise.resolve<FactureEnCours[]>([]),
    bureau ? lireAvoirsEnCours() : Promise.resolve<AvoirEnCours[]>([]),
    bureau ? lireCourrierEnCours() : Promise.resolve<Mail[]>([]),
    bureau ? lireCourrierEnCours(membre.id) : Promise.resolve<Mail[]>([]),
    bureau ? Promise.resolve<Session[]>([]) : lireMesSessions(),
    bureau ? Promise.resolve<SupportSession[]>([]) : lireMesSupports(),
    lireFrais(), traiteLesFrais(),
  ]);
  const presences: Presence[] = await lirePresences(evenements.map((e) => e.id));
  const aujourdhui = aujourdhuiParis();
  const groupes = groupesAccueil(taches, membre.id);
  const attendues = reponsesAttendues(evenements, presences, membre.id, aujourdhui);
  // Les devis, factures et avoirs qui attendent un avis, un envoi ou une relance passent avec les dossiers.
  const pointsDossiers = [
    ...pointsDesDossiers(dossiers, membre.id, aujourdhui), ...pointsDesDevis(devisEnCours, membre.id, aujourdhui),
    ...pointsDesFactures(facturesEnCours, membre.id, aujourdhui), ...pointsDesAvoirs(avoirsEnCours, membre.id),
    ...pointsDuCourrier(conversations(mails), membre.id, suiveurs(dossiers), aujourdhui),
    ...pointsDeMaBoite(conversations(mesMails), aujourdhui),
    ...pointsDesFrais(frais, membre.id, traite),
  ];
  const phrase = bureau ? phraseAccueil([...pointsDeLAgenda(attendues, aujourdhui), ...pointsDossiers, ...pointsDesTaches(groupes)])
    : phraseFormateur(sessions, aujourdhui);
  const prochaine = bureau ? null : prochaineSession(sessions, aujourdhui);
  const tesDossiers = dossiers.filter((d) => !d.closLe && suitLeDossier(d, membre.id));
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
  const lignesDossiers = (pour: 'moi' | 'a_prendre' | 'autres') => pointsDossiers.filter((p) => p.pour === pour)
    .map((p) => (p.lien ? <LignePointDevis key={p.id} point={p} /> : <LignePointDossier key={p.id} point={p} />));
  const pourToiAvant = [...attendues.map((e) => <LigneReponse key={e.id} evenement={e} aujourdhui={aujourdhui} />), ...lignesDossiers('moi')];
  const aPrendreAvant = lignesDossiers('a_prendre');
  const enAttenteAvant = lignesDossiers('autres');
  const reponses = pourToiAvant.length > 0 ? pourToiAvant : null;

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

      {prochaine && <CarteProchaineSession session={prochaine} moi={membre.id} aujourdhui={aujourdhui} supports={mesSupports.filter((s) => s.evenement === prochaine.id).length} />}

      {groupe('Pour toi', groupes.pourToi, reponses)}
      {groupe('À prendre', groupes.aPrendre, aPrendreAvant.length > 0 ? aPrendreAvant : null)}
      {groupe('En attente des autres', groupes.enAttente, enAttenteAvant.length > 0 ? enAttenteAvant : null)}

      {!bureau && <TesFrais totaux={totauxAnnee(frais, membre.id, aujourdhui.slice(0, 4))} annee={aujourdhui.slice(0, 4)} />}

      {semaine.length > 0 && (
        <>
          <TitreSection lien={{ href: '/agenda', libelle: 'Agenda' }}>Cette semaine</TitreSection>
          <ul className="liste">{semaine.map((e) => <LigneAgenda key={e.cle} element={e} aujourdhui={aujourdhui} pastille={false} />)}</ul>
        </>
      )}

      {tesDossiers.length > 0 && (
        <>
          <TitreSection lien={{ href: '/dossiers', libelle: 'Tous les dossiers' }}>Tes dossiers</TitreSection>
          <ul className="liste">{tesDossiers.slice(0, MAX_PAR_GROUPE).map((d) => <LigneDossier key={d.id} dossier={d} moi={membre.id} aujourdhui={aujourdhui} />)}</ul>
        </>
      )}

      {!prochaine && taches.length === 0 && attendues.length === 0 && pointsDossiers.length === 0 && tesDossiers.length === 0 && (
        <div className="carte mt-6 p-5">
          <p className="font-semibold">Rien en cours.</p>
          <p className="mt-1 text-doux">
            {bureau ? 'Une demande arrive ? Ouvre un dossier : il suivra l’affaire jusqu’au paiement. Une chose à faire ? Note une tâche.' : 'Les tâches qu’on te confie s’afficheront ici, comme tes sessions.'}
          </p>
          {bureau && (
            <div className="mt-4 flex flex-wrap gap-2">
              <Link href="/dossiers/nouveau" className="bouton bouton-principal">Ouvrir un dossier</Link>
              <Link href="/taches/nouvelle" className="bouton bouton-secondaire">Créer une tâche</Link>
            </div>
          )}
        </div>
      )}
      {(taches.length > 0 || dossiers.length > 0) && attendues.length + pointsDossiers.length + groupes.pourToi.length + groupes.aPrendre.length + groupes.enAttente.length === 0 && (
        <p className="mt-6 text-doux">Rien pour toi. <Link href="/taches" className="font-semibold text-encre">Voir les tâches du bureau ›</Link></p>
      )}

    </div>
  );
}

/** Pour chaque dossier ouvert, les membres qui le suivent : un mail de leur dossier est pour eux. */
function suiveurs(dossiers: Dossier[]): Map<string, string[]> {
  return new Map(dossiers.filter((d) => !d.closLe).map((d) => [d.id, [d.responsable?.id, d.binome?.id].filter((x): x is string => !!x)]));
}

/** Pour un formateur : ses frais de l'année, et le geste pour en envoyer un. */
function TesFrais({ totaux, annee }: { totaux: { rembourse: number; enAttente: number }; annee: string }) {
  return (
    <>
      <TitreSection lien={{ href: '/frais', libelle: 'Mes frais' }}>{`Tes frais ${annee}`}</TitreSection>
      <Link href="/frais/nouveau" className="carte chiffres-frais">
        <div><b>{euros(totaux.rembourse)}</b><span>remboursés</span></div>
        <div><b>{euros(totaux.enAttente)}</b><span>en attente</span></div>
        <div className="ajout-frais"><b>+</b><span>Un ticket</span></div>
      </Link>
    </>
  );
}
