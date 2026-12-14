import Link from 'next/link';
import { Avatar, Ligne, Liste, TitreSection } from '@/components/Elements';
import { ProposerCle } from '@/components/cles/ProposerCle';
import { phraseAccueil, type PointARegler } from '@/lib/accueil/phrase';
import { dateDuJour } from '@/lib/format';
import { exigerMembre } from '@/lib/membres/courant';

const CHANTIER = [
  { titre: 'Connexion par code', detail: 'Ton adresse, puis un code reçu par mail', fait: true },
  { titre: 'Membres et accès', detail: 'Qui entre dans le Bureau', fait: true },
  { titre: 'Face ID ou empreinte', detail: 'Ouvrir le Bureau d’un regard', fait: true },
  { titre: 'Tâches, agenda, messages entre nous', detail: 'Étape 2', fait: false },
  { titre: 'Dossiers, devis, factures, mails de l’asso', detail: 'Étape 3', fait: false },
  { titre: 'Formations et accès des formateurs', detail: 'Étape 4', fait: false },
  { titre: 'Argent et documents', detail: 'Étape 5', fait: false },
];

export default async function Accueil() {
  const membre = await exigerMembre();
  // Chaque espace fournira ses points à régler à partir de l'étape 2.
  const points: PointARegler[] = [];
  const phrase = phraseAccueil(points);

  return (
    <div className="contenu contenu-etroit">
      <div className="flex items-center justify-between">
        <p className="meta">{dateDuJour()}</p>
        <Link href="/reglages" className="lg:hidden" aria-label="Réglages"><Avatar prenom={membre.prenom} taille="size-9" /></Link>
      </div>
      <h1 className="grand mt-1.5">
        {phrase.principal} {phrase.suite && <span>{phrase.suite}</span>}
      </h1>

      <ProposerCle />

      <TitreSection>Le Bureau se construit</TitreSection>
      <Liste>
        {CHANTIER.map((c) => (
          <Ligne key={c.titre} titre={c.titre} detail={c.detail}
            droite={<span className={`etat ${c.fait ? 'etat-fini' : 'etat-attente'}`}>{c.fait ? 'Prêt' : 'À venir'}</span>} />
        ))}
      </Liste>
    </div>
  );
}
