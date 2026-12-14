import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { z } from 'zod';
import { EditeurDevis, type Suggestion } from '@/components/devis/EditeurDevis';
import { VueDevisValide } from '@/components/devis/VueDevisValide';
import { messageEnvoi } from '@/lib/devis/format';
import { etatAsso, lireDecharge, lireIdentite } from '@/lib/asso/lecture';
import { libelleZone, zonePour } from '@/lib/deplacement/calcul';
import { lireReglesDeplacement } from '@/lib/deplacement/lecture';
import { lireDevis, lireFormationDuDossier, lirePrestations } from '@/lib/devis/lecture';
import { estModifiable } from '@/lib/devis/types';
import { lireClient, lireContacts, lireDossier } from '@/lib/dossiers/lecture';
import { exigerBureau } from '@/lib/membres/courant';
import { datesFormation } from '@/lib/pdf/format';
import { lireMembresActifs } from '@/lib/taches/lecture';

/** « Loïc, Edouard ou Vincent ». */
const ou = (noms: string[]) => (noms.length <= 1 ? noms.join('') : `${noms.slice(0, -1).join(', ')} ou ${noms.at(-1)}`);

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
  const [client, prestations, identite, decharge, formation, regles, membres] = await Promise.all([
    lireClient(dossier.client.id), lirePrestations(), lireIdentite(), lireDecharge(), lireFormationDuDossier(dossier.id), lireReglesDeplacement(), lireMembresActifs(),
  ]);
  if (!client) notFound();
  const texteFormation = formation ? [datesFormation(formation.jour, formation.jourFin), formation.lieu].filter(Boolean).join(' · ') : null;
  const responsable = dossier.responsable?.id === moi.id || moi.estAdmin;

  // Validé : figé. On l'envoie depuis l'adresse de l'asso, puis on note la réponse du client.
  if (!estModifiable(devis.statut)) {
    const contacts = (await lireContacts(client.id)).filter((c) => c.email).map((c) => ({ nom: [c.prenom, c.nom].filter(Boolean).join(' '), email: c.email as string }));
    return (
      <VueDevisValide
        devis={devis}
        dossier={{ id: dossier.id, titre: dossier.titre, responsable: dossier.responsable?.prenom ?? null }}
        clientNom={devis.clientFige?.nom ?? client.nom}
        formation={texteFormation}
        peutAgir={responsable}
        contacts={contacts}
        messageParDefaut={messageEnvoi({ numero: devis.numero ?? '', objet: devis.objet, annexe: devis.annexeDecharge, signataire: `${moi.prenom} ${moi.nom}` })}
        moi={moi.id}
      />
    );
  }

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
      formation={texteFormation}
      prestations={prestations.filter((p) => p.actif)}
      suggestions={suggestions}
      contexte={{
        asso: etatAsso(identite, decharge),
        client: { id: client.id, adresse: Boolean(client.adresse && client.codePostal && client.ville), personnePublique: client.personnePublique, siret: Boolean(client.siret), voEnPlace: client.voEnPlace },
      }}
      clientNom={client.nom}
      peutModifier={responsable && !dossier.closLe}
      moi={moi.id}
      responsableId={dossier.responsable?.id ?? null}
      autres={ou(membres.filter((m) => !m.formateur && m.id !== (devis.avis1?.id ?? dossier.responsable?.id)).map((m) => m.prenom))}
    />
  );
}
