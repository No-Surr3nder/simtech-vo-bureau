import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { z } from 'zod';
import { EditeurFacture } from '@/components/factures/EditeurFacture';
import { VueFactureValidee } from '@/components/factures/VueFactureValidee';
import { lireIdentite } from '@/lib/asso/lecture';
import { lireAvoirDeLaFacture } from '@/lib/avoirs/lecture';
import { quiSuit, suitLeDossier } from '@/lib/dossiers/format';
import { lireClient, lireContacts, lireDossier } from '@/lib/dossiers/lecture';
import { messageFacture } from '@/lib/factures/format';
import { lireFacture } from '@/lib/factures/lecture';
import { estFactureModifiable } from '@/lib/factures/types';
import { exigerBureau } from '@/lib/membres/courant';
import { aujourdhuiParis } from '@/lib/taches/dates';
import { lireMembresActifs } from '@/lib/taches/lecture';

export const metadata: Metadata = { title: 'Facture' };

const ou = (noms: string[]) => (noms.length <= 1 ? noms.join('') : `${noms.slice(0, -1).join(', ')} ou ${noms.at(-1)}`);
const rempli = (v?: string | null) => Boolean(v?.trim());

/** Une facture : en brouillon, le formulaire et le PDF ; validée, l'envoi et le paiement. */
export default async function PageFacture({ params }: PageProps<'/factures/[id]'>) {
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  // En parallèle : le droit et la facture (la base ne la rend qu'au bureau), puis tout ce qui dépend du dossier.
  const [moi, facture] = await Promise.all([exigerBureau(), lireFacture(id)]);
  if (!facture) notFound();
  const dossier = await lireDossier(facture.dossier);
  if (!dossier?.client) notFound();
  const valide = !estFactureModifiable(facture.statut);
  const [client, identite, membres, tous, avoir] = await Promise.all([
    lireClient(dossier.client.id), lireIdentite(), lireMembresActifs(),
    valide ? lireContacts(dossier.client.id) : Promise.resolve([]), valide ? lireAvoirDeLaFacture(facture.id) : Promise.resolve(null),
  ]);
  if (!client) notFound();
  const responsable = suitLeDossier(dossier, moi.id) || moi.estAdmin;
  const infosDossier = { id: dossier.id, titre: dossier.titre, responsable: quiSuit(dossier) };

  if (valide) {
    const contacts = tous.filter((c) => c.email).map((c) => ({ nom: [c.prenom, c.nom].filter(Boolean).join(' '), email: c.email as string }));
    return (
      <VueFactureValidee
        facture={facture} dossier={infosDossier} clientNom={facture.clientFige?.nom ?? client.nom}
        personnePublique={facture.clientFige?.personne_publique ?? client.personnePublique} peutAgir={responsable} contacts={contacts}
        messageParDefaut={messageFacture({ numero: facture.numero ?? '', objet: facture.objet, echeance: facture.echeance, signataire: `${moi.prenom} ${moi.nom}` })}
        moi={moi.id} aujourdhui={aujourdhuiParis()} avoir={avoir}
      />
    );
  }
  return (
    <EditeurFacture
      facture={facture} dossier={infosDossier} clientNom={client.nom}
      contexte={{
        asso: { siret: rempli(identite?.siret), mentionTva: rempli(identite?.tva.mention), iban: rempli(identite?.banque.iban) && rempli(identite?.banque.bic) },
        client: { id: client.id, adresse: Boolean(client.adresse && client.codePostal && client.ville), personnePublique: client.personnePublique, siret: Boolean(client.siret) },
      }}
      peutModifier={responsable && !dossier.closLe} moi={moi.id} suiveurs={[dossier.responsable?.id, dossier.binome?.id].filter((x): x is string => !!x)}
      autres={ou(membres.filter((m) => !m.formateur && m.id !== (facture.avis1?.id ?? (suitLeDossier(dossier, moi.id) ? moi.id : dossier.responsable?.id))).map((m) => m.prenom))}
    />
  );
}
