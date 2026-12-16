import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { z } from 'zod';
import { VueAvoir } from '@/components/avoirs/VueAvoir';
import { messageAvoir } from '@/lib/avoirs/format';
import { lireAvoir } from '@/lib/avoirs/lecture';
import { quiSuit, suitLeDossier } from '@/lib/dossiers/format';
import { lireClient, lireContacts, lireDossier } from '@/lib/dossiers/lecture';
import { exigerBureau } from '@/lib/membres/courant';
import { lireMembresActifs } from '@/lib/taches/lecture';

export const metadata: Metadata = { title: 'Avoir' };

const ou = (noms: string[]) => (noms.length <= 1 ? noms.join('') : `${noms.slice(0, -1).join(', ')} ou ${noms.at(-1)}`);

/** Un avoir : le second avis, puis l'envoi au client. */
export default async function PageAvoir({ params }: PageProps<'/avoirs/[id]'>) {
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const [moi, avoir] = await Promise.all([exigerBureau(), lireAvoir(id)]);
  if (!avoir) notFound();
  const dossier = await lireDossier(avoir.dossier);
  if (!dossier?.client) notFound();
  const [client, membres, contacts] = await Promise.all([lireClient(dossier.client.id), lireMembresActifs(), lireContacts(dossier.client.id)]);
  if (!client) notFound();
  return (
    <VueAvoir
      avoir={avoir} dossier={{ id: dossier.id, responsable: quiSuit(dossier) }}
      clientNom={avoir.clientFige?.nom ?? client.nom} personnePublique={avoir.clientFige?.personne_publique ?? client.personnePublique}
      peutEnvoyer={suitLeDossier(dossier, moi.id) || moi.estAdmin}
      autres={ou(membres.filter((m) => !m.formateur && m.id !== avoir.avis1.id).map((m) => m.prenom))}
      contacts={contacts.filter((c) => c.email).map((c) => ({ nom: [c.prenom, c.nom].filter(Boolean).join(' '), email: c.email as string }))}
      messageParDefaut={messageAvoir({ numero: avoir.numero ?? '', facture: avoir.factureNumero ?? '', motif: avoir.motif, signataire: `${moi.prenom} ${moi.nom}` })}
      moi={moi.id}
    />
  );
}
