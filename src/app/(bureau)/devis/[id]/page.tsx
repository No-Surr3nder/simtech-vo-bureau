import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { z } from 'zod';
import { EditeurDevis, type Suggestion } from '@/components/devis/EditeurDevis';
import { VueDevisValide } from '@/components/devis/VueDevisValide';
import { messageEnvoi } from '@/lib/devis/format';
import { etatAsso, lireDecharge, lireIdentite } from '@/lib/asso/lecture';
import type { IdeeLieu } from '@/components/devis/ChampLieuDevis';
import { lireReglesDeplacement } from '@/lib/deplacement/lecture';
import { texteFormationDevis } from '@/lib/devis/deplacement';
import { lireDevis, lireFormationDuDossier, lirePrestations } from '@/lib/devis/lecture';
import { estModifiable } from '@/lib/devis/types';
import { quiSuit, suitLeDossier } from '@/lib/dossiers/format';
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
  // En parallèle : le droit et le devis (la base ne le rend qu'au bureau), puis tout ce qui dépend du dossier.
  const [moi, devis] = await Promise.all([exigerBureau(), lireDevis(id)]);
  if (!devis) notFound();
  const dossier = await lireDossier(devis.dossier);
  if (!dossier?.client) notFound();
  const valide = !estModifiable(devis.statut);
  const [client, prestations, identite, decharge, formation, regles, membres, tousContacts] = await Promise.all([
    lireClient(dossier.client.id), lirePrestations(), lireIdentite(), lireDecharge(), lireFormationDuDossier(dossier.id), lireReglesDeplacement(), lireMembresActifs(),
    valide ? lireContacts(dossier.client.id) : Promise.resolve([]),
  ]);
  if (!client) notFound();
  const texteFormation = texteFormationDevis(formation ? datesFormation(formation.jour, formation.jourFin) : null, devis.lieu ?? formation?.lieu ?? null);
  const responsable = suitLeDossier(dossier, moi.id) || moi.estAdmin;

  // Validé : figé. On l'envoie depuis l'adresse de l'asso, puis on note la réponse du client.
  if (valide) {
    const contacts = tousContacts.filter((c) => c.email).map((c) => ({ nom: [c.prenom, c.nom].filter(Boolean).join(' '), email: c.email as string }));
    return (
      <VueDevisValide
        devis={devis}
        dossier={{ id: dossier.id, titre: dossier.titre, responsable: quiSuit(dossier) }}
        clientNom={devis.clientFige?.nom ?? client.nom}
        formation={texteFormation}
        peutAgir={responsable}
        contacts={contacts}
        messageParDefaut={messageEnvoi({ numero: devis.numero ?? '', objet: devis.objet, annexe: devis.annexeDecharge, signataire: `${moi.prenom} ${moi.nom}` })}
        moi={moi.id}
      />
    );
  }

  // Le déplacement suit le lieu tapé dans le devis ; les nuitées viennent de la formation à l'agenda.
  const suggestions: Suggestion[] = [];
  if (formation && formation.nuitees > 0) {
    suggestions.push({ code: 'HEBERG', texte: `${formation.nuitees} nuitée${formation.nuitees > 1 ? 's' : ''}`, detail: 'Le SDIS ne loge pas les formateurs', quantite: formation.nuitees });
  }

  return (
    <EditeurDevis
      devis={devis}
      dossier={{ id: dossier.id, titre: dossier.titre, responsable: quiSuit(dossier) }}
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
      suiveurs={[dossier.responsable?.id, dossier.binome?.id].filter((x): x is string => !!x)}
      autres={ou(membres.filter((m) => !m.formateur && m.id !== (devis.avis1?.id ?? (suitLeDossier(dossier, moi.id) ? moi.id : dossier.responsable?.id))).map((m) => m.prenom))}
      ideesLieu={ideesLieu(client, formation)}
      deplacement={regles ? { depart: regles.depart.libelle, zones: regles.zones } : null}
    />
  );
}

/** Avant de taper : le lieu déjà à l'agenda (avec son point), puis l'adresse du client. */
function ideesLieu(
  client: { adresse: string | null; codePostal: string | null; ville: string | null },
  formation: { lieu: string | null; point: { lon: number; lat: number } | null } | null,
): IdeeLieu[] {
  const idees: IdeeLieu[] = [];
  if (formation?.lieu && !/^https?:\/\//i.test(formation.lieu)) {
    idees.push({ libelle: formation.lieu, detail: 'Le lieu de la formation à l’agenda', lon: formation.point?.lon ?? null, lat: formation.point?.lat ?? null });
  }
  const adresse = [client.adresse, [client.codePostal, client.ville].filter(Boolean).join(' ')].filter((x) => x?.trim()).join(', ');
  if (adresse && adresse !== formation?.lieu) idees.push({ libelle: adresse, detail: 'L’adresse du client', lon: null, lat: null });
  return idees;
}
