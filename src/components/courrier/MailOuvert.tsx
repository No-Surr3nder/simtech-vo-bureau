import { notFound, redirect } from 'next/navigation';
import { conversations } from '@/lib/courrier/format';
import { lireDemandeSite } from '@/lib/courrier/formulaire';
import { lireClients } from '@/lib/dossiers/lecture';
import { sansAccent } from '@/lib/recherche/texte';
import { lireConversation, lireDossiersOuverts, lireMaBoite } from '@/lib/courrier/lecture';
import { piecesAJoindre } from '@/lib/courrier/reponse';
import { lireDevisDuDossier } from '@/lib/devis/lecture';
import { lireFacturesDuDossier } from '@/lib/factures/lecture';
import { lirePiecesRangees } from '@/lib/dossiers/fichiers';
import { cleAssistant } from '@/lib/env';
import { adresseAsso } from '@/lib/mail';
import { exigerBureau } from '@/lib/membres/courant';
import { ficheDeLAdresse } from '@/lib/repertoire/lecture';
import { libelleRole } from '@/lib/roles';
import { aujourdhuiParis } from '@/lib/taches/dates';
import { VueMail } from './VueMail';

/**
 * Un mail ouvert, de contact@ (/courrier) ou de ma boîte (/boite). Chaque mail s'ouvre à sa place ;
 * un mail de la boîte d'un autre membre, partagé dans un dossier, se lit sans rien pouvoir y faire.
 */
export async function MailOuvert({ id, ou }: { id: string; ou: 'courrier' | 'boite' }) {
  const moi = await exigerBureau();
  const lu = await lireConversation(id);
  if (!lu) notFound();
  const proprietaire = lu.mail.boite;
  if (proprietaire?.id === moi.id && ou !== 'boite') redirect(`/boite/${id}`);
  if (!proprietaire && ou !== 'courrier') redirect(`/courrier/${id}`);
  if (proprietaire && proprietaire.id !== moi.id && ou !== 'courrier') redirect(`/courrier/${id}`);

  const [conversation] = conversations(lu.fil);
  const dossier = conversation?.dossier?.id;
  const adresse = lu.mail.sortant ? lu.mail.a[0] : lu.mail.deAdresse;
  // Une conversation ouverte par le formulaire du site : de quoi enregistrer la personne.
  const demande = lu.fil.map((m) => lireDemandeSite(m.objet, m.texte)).find((d) => d) ?? null;
  const [dossiers, devis, factures, maBoite, fiche, clients, rangees] = await Promise.all([
    lireDossiersOuverts(),
    dossier ? lireDevisDuDossier(dossier) : Promise.resolve([]),
    dossier ? lireFacturesDuDossier(dossier) : Promise.resolve([]),
    proprietaire?.id === moi.id ? lireMaBoite(moi.id) : Promise.resolve(null),
    lu.mail.publicite ? Promise.resolve(null) : ficheDeLAdresse(adresse),
    demande?.structure ? lireClients() : Promise.resolve([]),
    lu.fil.some((m) => m.pieces.length > 0) ? lirePiecesRangees(lu.fil.map((m) => m.id)) : Promise.resolve(new Map<string, string>()),
  ]);
  const memeNom = (a: string) => sansAccent(a).replace(/[^a-z0-9]+/g, ' ').trim();
  const client = demande?.structure ? clients.find((c) => memeNom(c.nom) === memeNom(demande.structure!)) : undefined;
  return (
    <VueMail
      key={id}
      mail={lu.mail}
      conversation={conversation!}
      fil={lu.fil}
      dossiers={dossiers}
      moi={{ id: moi.id, admin: moi.estAdmin, prenom: moi.prenom, nom: moi.nom, fonction: libelleRole(moi.role) }}
      adresseAsso={adresseAsso() ?? null}
      aujourdhui={aujourdhuiParis()}
      pieces={piecesAJoindre(devis, factures)}
      perso={maBoite ? { adresse: maBoite.adresse } : undefined}
      partagePar={proprietaire && proprietaire.id !== moi.id ? proprietaire.prenom : undefined}
      repertoire={lu.mail.publicite || !adresse ? undefined : { fiche, adresse, nom: lu.mail.sortant ? null : lu.mail.deNom }}
      demandeSite={demande ? { demande, client: client ? { id: client.id, nom: client.nom } : null, fiche: demande.email === adresse ? fiche : null } : undefined}
      assistant={!maBoite && !lu.mail.publicite && !!cleAssistant()}
      rangees={rangees}
    />
  );
}
