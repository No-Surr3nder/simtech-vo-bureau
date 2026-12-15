import 'server-only';
import { ImapFlow, type MailboxLockObject } from 'imapflow';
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
      for await (const m of c.fetch(uids.join(','), { uid: true, source: { maxLength: TAILLE_MAX }, internalDate: true }, { uid: true })) {
        if (!m.source) continue;
        const interne = m.internalDate ? new Date(m.internalDate) : null;
        yield { uid: m.uid, source: m.source, dateInterne: interne && !Number.isNaN(interne.getTime()) ? interne : null };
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
