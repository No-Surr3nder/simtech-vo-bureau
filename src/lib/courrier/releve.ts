import { analyserMail, type MailDecode, type MailRecu } from './analyse';

/** La boîte aux lettres, vue du relevé : ouverte en lecture seule (rien n'est supprimé ni marqué lu). */
export interface Boite {
  ouvrir(): Promise<{ uidValidite: number; uidSuivant: number }>;
  /** Les numéros (UID) des mails à partir de `depuisUid`, ou reçus depuis `depuisDate` (premier relevé). */
  chercher(critere: { depuisUid: number } | { depuisDate: Date }): Promise<number[]>;
  lire(uids: number[]): AsyncIterable<{ uid: number; source: Buffer; dateInterne: Date | null; pieces?: MailRecu['pieces'] }>;
  fermer(): Promise<void>;
}

/** Où va le relevé : la base (fonctions réservées au serveur). */
export interface Depot {
  etat(): Promise<{ uidValidite: number; dernierUid: number } | null>;
  ranger(mails: MailRecu[]): Promise<{ ajoutes: number; ranges: number }>;
  noter(etat: { uidValidite: number; dernierUid: number } | null, erreur: string | null): Promise<void>;
}

export interface Bilan { lus: number; ajoutes: number; ranges: number; restants: number; illisibles: number }

/** Au premier relevé, on reprend les mails de cette période ; ensuite, seulement les nouveaux. */
export const REPRISE_JOURS = 365;
/** Par relevé : de quoi finir largement dans la minute impartie. */
export const LOT = 40;

/**
 * Relève les nouveaux mails, les analyse et les range. Reprend où le dernier relevé s'est arrêté
 * (UID) ; si la boîte a été recréée (UIDVALIDITY), repart de la période de reprise. Un mail
 * illisible est passé (il ne bloque pas les suivants) ; une panne de connexion est notée.
 */
export async function releverCourrier(p: {
  boite: Boite; depot: Depot; adresseAsso: string;
  /** Le nom du relevé : « INBOX » (réception) ou « ENVOYES ». */
  nom?: string;
  decoder: (source: Buffer) => Promise<MailDecode>;
  maintenant?: Date; lot?: number;
}): Promise<Bilan> {
  const maintenant = p.maintenant ?? new Date();
  const lot = p.lot ?? LOT;
  try {
    const info = await p.boite.ouvrir();
    const etat = await p.depot.etat();
    const reprise = !etat || etat.uidValidite !== info.uidValidite;
    const dernier = reprise ? 0 : etat.dernierUid;
    const trouves = await p.boite.chercher(reprise
      ? { depuisDate: new Date(maintenant.getTime() - REPRISE_JOURS * 86_400_000) }
      : { depuisUid: dernier + 1 });
    // « n:* » rend toujours le dernier mail, même déjà lu : on ne garde que les nouveaux.
    const uids = [...new Set(trouves)].filter((u) => u > dernier).sort((a, b) => a - b);
    const aLire = uids.slice(0, lot);
    const mails: MailRecu[] = [];
    let illisibles = 0;
    for await (const { uid, source, dateInterne, pieces } of p.boite.lire(aLire)) {
      try {
        const m = analyserMail(await p.decoder(source), { uid, uidValidite: info.uidValidite, adresseAsso: p.adresseAsso, dateInterne, maintenant, boite: p.nom });
        // Un mail lu en partie (trop gros) : la liste et la taille des pièces viennent de sa structure.
        if (m && pieces) m.pieces = pieces;
        if (m) mails.push(m);
        else illisibles++;
      } catch (erreur) {
        console.error(`Mail ${uid} illisible`, erreur);
        illisibles++;
      }
    }
    let ajoutes = 0;
    let ranges = 0;
    for (let i = 0; i < mails.length; i += 100) {
      const paquet = mails.slice(i, i + 100);
      try {
        const r = await p.depot.ranger(paquet);
        ajoutes += r.ajoutes;
        ranges += r.ranges;
      } catch {
        // La base refuse le paquet : on range mail par mail, pour qu'un seul mail ne bloque pas le relevé.
        for (const m of paquet) {
          try {
            const r = await p.depot.ranger([m]);
            ajoutes += r.ajoutes;
            ranges += r.ranges;
          } catch (erreur) {
            console.error(`Mail ${m.uid} refusé par la base`, erreur instanceof Error ? erreur.message : erreur);
            illisibles++;
          }
        }
      }
    }
    // Rien de nouveau au premier relevé : on part du bout de la boîte, pour ne plus chercher par date.
    const fin = aLire.length ? aLire[aLire.length - 1] : reprise ? Math.max(info.uidSuivant - 1, 0) : dernier;
    await p.depot.noter({ uidValidite: info.uidValidite, dernierUid: fin }, null);
    return { lus: aLire.length, ajoutes, ranges, restants: uids.length - aLire.length, illisibles };
  } catch (erreur) {
    const message = erreur instanceof Error ? erreur.message : String(erreur);
    await p.depot.noter(null, `Relevé impossible : ${message}`.slice(0, 300)).catch(() => undefined);
    throw erreur;
  } finally {
    await p.boite.fermer().catch(() => undefined);
  }
}
