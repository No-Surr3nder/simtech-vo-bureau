import 'server-only';
import { ImapFlow, type MailboxLockObject } from 'imapflow';
import { piecesDeStructure, type PartieMail } from './piece-format';
import type { Boite } from './releve';

/** Au-delà, on ne télécharge pas le reste du mail : le texte est au début, les grosses pièces jointes après. */
const TAILLE_MAX = 2_000_000;

/**
 * La boîte de l'asso en IMAP, ouverte en lecture seule (EXAMINE) : le relevé ne supprime, ne
 * déplace ni ne marque lu aucun mail. Les téléphones qui lisent la boîte ne voient aucune différence.
 */
/** Les noms courants du dossier des envoyés, quand le serveur ne le signale pas (\Sent). */
const ENVOYES = ['Sent', 'INBOX.Sent', 'Sent Messages', 'Sent Items', 'Envoyés', 'INBOX.Envoyés'];

export interface AccesImap { hote: string; port: number; utilisateur: string; motDePasse: string }

const connexion = (p: AccesImap) => new ImapFlow({
  host: p.hote, port: p.port, secure: p.port === 993,
  auth: { user: p.utilisateur, pass: p.motDePasse },
  logger: false, disableAutoIdle: true,
  connectionTimeout: 15_000, greetingTimeout: 10_000, socketTimeout: 45_000,
});

/** Le dossier des envoyés : celui que le serveur signale (\Sent), sinon un nom courant. */
async function cheminEnvoyes(c: ImapFlow): Promise<string> {
  const dossiers = await c.list();
  const trouve = dossiers.find((d) => d.specialUse === '\\Sent') ?? dossiers.find((d) => ENVOYES.includes(d.path));
  if (!trouve) throw new Error('Dossier des envoyés introuvable');
  return trouve.path;
}

/**
 * Range une réponse partie de l'appli dans les envoyés de la boîte (marquée lue) : elle y est
 * comme si on l'avait écrite depuis Infomaniak Mail. Le relevé la reconnaîtra par son identifiant.
 */
export async function deposerDansEnvoyes(p: AccesImap, brut: Buffer, le = new Date()): Promise<void> {
  const c = connexion(p);
  await c.connect();
  try {
    await c.append(await cheminEnvoyes(c), brut, ['\\Seen'], le);
  } finally {
    if (c.usable) await c.logout();
    else c.close();
  }
}

/** Essaie la connexion (adresse et mot de passe) sans rien lire : pour brancher une boîte. */
export async function testerConnexion(p: AccesImap): Promise<void> {
  const c = connexion(p);
  await c.connect();
  if (c.usable) await c.logout();
  else c.close();
}

/** Au-delà, une pièce jointe n'est pas lue : le mail entier est téléchargé pour l'en extraire. */
export const TAILLE_MAX_MAIL_ENTIER = 35_000_000;

/**
 * Le mail entier (avec ses pièces jointes), retrouvé par son identifiant, en lecture seule : la boîte
 * n'est pas touchée. Les envoyés d'abord pour un mail parti, la réception d'abord pour un mail reçu.
 */
export async function lireMailEntier(p: AccesImap, messageId: string, sortant: boolean): Promise<Buffer | null> {
  const c = connexion(p);
  await c.connect();
  try {
    const envoyes = await cheminEnvoyes(c).catch(() => null);
    const dossiers = (sortant ? [envoyes, 'INBOX'] : ['INBOX', envoyes]).filter((d): d is string => !!d);
    for (const dossier of dossiers) {
      const verrou = await c.getMailboxLock(dossier, { readOnly: true });
      try {
        const uids = await c.search({ header: { 'message-id': messageId } }, { uid: true });
        const uid = Array.isArray(uids) ? uids[0] : undefined;
        if (!uid) continue;
        const m = await c.fetchOne(String(uid), { source: { maxLength: TAILLE_MAX_MAIL_ENTIER } }, { uid: true });
        if (m && m.source) return m.source;
      } finally {
        verrou.release();
      }
    }
    return null;
  } finally {
    if (c.usable) await c.logout();
    else c.close();
  }
}

export function boiteImap(p: AccesImap & { dossier?: 'INBOX' | 'ENVOYES' }): Boite {
  const c = connexion(p);
  let verrou: MailboxLockObject | null = null;
  return {
    async ouvrir() {
      await c.connect();
      const chemin = p.dossier === 'ENVOYES' ? await cheminEnvoyes(c) : 'INBOX';
      verrou = await c.getMailboxLock(chemin, { readOnly: true });
      const boite = c.mailbox;
      if (!boite) throw new Error('Boîte de réception introuvable');
      return { uidValidite: Number(boite.uidValidity), uidSuivant: boite.uidNext };
    },
    async chercher(critere) {
      const resultat = 'depuisUid' in critere
        ? await c.search({ uid: `${critere.depuisUid}:*` }, { uid: true })
        : await c.search({ since: critere.depuisDate }, { uid: true });
      return Array.isArray(resultat) ? resultat : [];
    },
    async *lire(uids) {
      if (uids.length === 0) return;
      for await (const m of c.fetch(uids.join(','), { uid: true, source: { maxLength: TAILLE_MAX }, internalDate: true, size: true, bodyStructure: true }, { uid: true })) {
        if (!m.source) continue;
        const interne = m.internalDate ? new Date(m.internalDate) : null;
        // Un mail plus gros que ce qu'on lit : ses pièces jointes se lisent dans sa structure.
        const tronque = (m.size ?? 0) > m.source.length;
        yield {
          uid: m.uid, source: m.source, dateInterne: interne && !Number.isNaN(interne.getTime()) ? interne : null,
          pieces: tronque && m.bodyStructure ? piecesDeStructure(m.bodyStructure as PartieMail) : undefined,
        };
      }
    },
    async fermer() {
      verrou?.release();
      verrou = null;
      if (c.usable) await c.logout();
      else c.close();
    },
  };
}
