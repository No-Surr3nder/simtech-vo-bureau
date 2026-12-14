import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { z } from 'zod';
import { EditeurDevis, type Suggestion } from '@/components/devis/EditeurDevis';
import { etatAsso, lireDecharge, lireIdentite } from '@/lib/asso/lecture';
import { libelleZone, zonePour } from '@/lib/deplacement/calcul';
import { lireReglesDeplacement } from '@/lib/deplacement/lecture';
import { lireDevis, lireFormationDuDossier, lirePrestations } from '@/lib/devis/lecture';
import { estModifiable } from '@/lib/devis/types';
import { lireClient, lireDossier } from '@/lib/dossiers/lecture';
import { exigerBureau } from '@/lib/membres/courant';
import { datesFormation } from '@/lib/pdf/format';

export const metadata: Metadata = { title: 'Devis' };

/** Un devis : le formulaire et le PDF côte à côte (maquette 05). */
export default async function PageDevis({ params }: PageProps<'/devis/[id]'>) {
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const moi = await exigerBureau();
  const devis = await lireDevis(id);
  if (!devis) notFound();
  const dossier = await lireDossier(devis.dossier);
  if (!dossier?.client) notFound();
  const [client, prestations, identite, decharge, formation, regles] = await Promise.all([
    lireClient(dossier.client.id), lirePrestations(), lireIdentite(), lireDecharge(), lireFormationDuDossier(dossier.id), lireReglesDeplacement(),
  ]);
  if (!client) notFound();

  // Le déplacement, déjà calculé par l'IGN sur la formation : on le propose en un geste.
  const suggestions: Suggestion[] = [];
  if (formation?.trajetKm != null && regles) {
    const zone = zonePour(formation.trajetKm, regles.zones);
    suggestions.push({ code: `DEPL-Z${zone.numero}`, texte: `Déplacement zone ${zone.numero}`, detail: `${Math.round(formation.trajetKm)} km de ${regles.depart.libelle}, ${libelleZone(zone, regles.zones)}`, quantite: 1 });
  }
  if (formation && formation.nuitees > 0) {
    suggestions.push({ code: 'HEBERG', texte: `${formation.nuitees} nuitée${formation.nuitees > 1 ? 's' : ''}`, detail: 'Le SDIS ne loge pas les formateurs', quantite: formation.nuitees });
  }

  return (
    <EditeurDevis
      devis={devis}
      dossier={{ id: dossier.id, titre: dossier.titre, responsable: dossier.responsable?.prenom ?? null }}
      formation={formation ? [datesFormation(formation.jour, formation.jourFin), formation.lieu].filter(Boolean).join(' · ') : null}
      prestations={prestations.filter((p) => p.actif)}
      suggestions={suggestions}
      contexte={{
        asso: etatAsso(identite, decharge),
        client: { id: client.id, adresse: Boolean(client.adresse && client.codePostal && client.ville), personnePublique: client.personnePublique, siret: Boolean(client.siret), voEnPlace: client.voEnPlace },
      }}
      clientNom={client.nom}
      peutModifier={(dossier.responsable?.id === moi.id || moi.estAdmin) && estModifiable(devis.statut) && !dossier.closLe}
    />
  );
}
