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

export function boiteImap(p: { hote: string; port: number; utilisateur: string; motDePasse: string; dossier?: 'INBOX' | 'ENVOYES' }): Boite {
  const client = new ImapFlow({
    host: p.hote, port: p.port, secure: p.port === 993,
    auth: { user: p.utilisateur, pass: p.motDePasse },
    logger: false, disableAutoIdle: true,
    connectionTimeout: 15_000, greetingTimeout: 10_000, socketTimeout: 45_000,
  });
  let verrou: MailboxLockObject | null = null;
  return {
    async ouvrir() {
      await client.connect();
      let chemin = 'INBOX';
      if (p.dossier === 'ENVOYES') {
        const dossiers = await client.list();
        const trouve = dossiers.find((d) => d.specialUse === '\\Sent') ?? dossiers.find((d) => ENVOYES.includes(d.path));
        if (!trouve) throw new Error('Dossier des envoyés introuvable');
        chemin = trouve.path;
      }
      verrou = await client.getMailboxLock(chemin, { readOnly: true });
      const boite = client.mailbox;
      if (!boite) throw new Error('Boîte de réception introuvable');
      return { uidValidite: Number(boite.uidValidity), uidSuivant: boite.uidNext };
    },
    async chercher(critere) {
      const resultat = 'depuisUid' in critere
        ? await client.search({ uid: `${critere.depuisUid}:*` }, { uid: true })
        : await client.search({ since: critere.depuisDate }, { uid: true });
      return Array.isArray(resultat) ? resultat : [];
    },
    async *lire(uids) {
      if (uids.length === 0) return;
      for await (const m of client.fetch(uids.join(','), { uid: true, source: { maxLength: TAILLE_MAX }, internalDate: true }, { uid: true })) {
        if (!m.source) continue;
        const interne = m.internalDate ? new Date(m.internalDate) : null;
        yield { uid: m.uid, source: m.source, dateInterne: interne && !Number.isNaN(interne.getTime()) ? interne : null };
      }
    },
    async fermer() {
      verrou?.release();
      verrou = null;
      if (client.usable) await client.logout();
      else client.close();
    },
  };
}
