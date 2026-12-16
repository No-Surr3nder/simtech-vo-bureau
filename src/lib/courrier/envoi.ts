import 'server-only';
import { promises as fs } from 'node:fs';
import MailComposer from 'nodemailer/lib/mail-composer';
import { envServeur } from '@/lib/env';
import { transportSmtp } from '@/lib/mail';
import { deposerDansEnvoyes } from './imap';

export interface Reponse {
  /** « Julien Decarreaux · SimTech-VO » */
  nomExpediteur: string;
  /** D'où part la réponse : contact@, ou l'adresse d'une boîte perso. */
  adresseAsso: string;
  a: string;
  objet: string;
  texte: string;
  html: string;
  messageId: string;
  inReplyTo: string;
  references: string[];
  /** Les pièces du dossier jointes (PDF archivés). */
  pieces?: { nom: string; contenu: Buffer; type: string }[];
  /** Une boîte perso : son compte (sinon, celui de contact@). */
  compte?: { utilisateur: string; motDePasse: string };
}

/** Le mail tel qu'il part : les mêmes octets sont envoyés et rangés dans les envoyés. */
export async function fabriquerReponse(r: Reponse, le = new Date()): Promise<Buffer> {
  return new MailComposer({
    from: { name: r.nomExpediteur, address: r.adresseAsso },
    replyTo: r.adresseAsso,
    to: r.a,
    subject: r.objet,
    text: r.texte,
    html: r.html,
    messageId: r.messageId,
    inReplyTo: r.inReplyTo,
    references: r.references,
    date: le,
    attachments: r.pieces?.map((p) => ({ filename: p.nom, content: p.contenu, contentType: p.type })),
  }).compile().build();
}

/**
 * Envoie la réponse depuis l'adresse de l'asso, puis la range dans les envoyés de la boîte.
 * Si le rangement échoue, la réponse est quand même partie : on le dit, sans échouer.
 * En local et dans les tests (BUREAU_MAILS_LOCAL) : rien ne part, le mail est noté dans le fichier.
 */
export async function envoyerReponse(r: Reponse): Promise<{ rangee: boolean }> {
  const env = envServeur();
  const le = new Date();
  const brut = await fabriquerReponse(r, le);
  if (env.mailsLocaux) {
    await fs.appendFile(env.mailsLocaux, `${JSON.stringify({ a: r.a, sujet: r.objet, texte: r.texte, messageId: r.messageId, inReplyTo: r.inReplyTo, pieces: r.pieces?.map((p) => ({ nom: p.nom, octets: p.contenu.length })), le: le.toISOString() })}\n`);
    return { rangee: false };
  }
  await transportSmtp(r.compte).sendMail({ envelope: { from: r.adresseAsso, to: [r.a] }, raw: brut });
  const utilisateur = r.compte?.utilisateur ?? env.smtpUtilisateur;
  const motDePasse = r.compte?.motDePasse ?? env.smtpMotDePasse;
  if (!utilisateur || !motDePasse) return { rangee: false };
  try {
    await deposerDansEnvoyes({ hote: env.imapHote, port: env.imapPort, utilisateur, motDePasse }, brut, le);
    return { rangee: true };
  } catch (erreur) {
    console.error('Réponse partie, mais pas rangée dans les envoyés', erreur);
    return { rangee: false };
  }
}

export interface NouveauMail {
  nomExpediteur: string;
  /** contact@, ou l'adresse de ma boîte. */
  adresse: string;
  a: string[]; cc: string[]; cci: string[];
  objet: string; texte: string; html: string; messageId: string;
  pieces?: { nom: string; contenu: Buffer; type: string }[];
  compte?: { utilisateur: string; motDePasse: string };
}

/**
 * Le nouveau mail en deux versions : celle qui part (sans la copie cachée : les destinataires ne la voient pas)
 * et celle rangée dans les envoyés (avec, pour l'envoyeur). Mêmes identifiant et date.
 */
export async function fabriquerNouveau(n: NouveauMail, le = new Date()): Promise<{ part: Buffer; garde: Buffer }> {
  const mail = {
    from: { name: n.nomExpediteur, address: n.adresse },
    replyTo: n.adresse,
    to: n.a, cc: n.cc.length ? n.cc : undefined, bcc: n.cci.length ? n.cci : undefined,
    subject: n.objet, text: n.texte, html: n.html, messageId: n.messageId, date: le,
    attachments: n.pieces?.map((p) => ({ filename: p.nom, content: p.contenu, contentType: p.type })),
  };
  const part = await new MailComposer(mail).compile().build();
  const racine = new MailComposer(mail).compile();
  racine.keepBcc = true;
  return { part, garde: await racine.build() };
}

/** Envoie le nouveau mail (À, Cc et Cci dans l'enveloppe), puis le range dans les envoyés de la boîte. */
export async function envoyerNouveau(n: NouveauMail): Promise<{ rangee: boolean }> {
  const env = envServeur();
  const le = new Date();
  const { part, garde } = await fabriquerNouveau(n, le);
  if (env.mailsLocaux) {
    await fs.appendFile(env.mailsLocaux, `${JSON.stringify({ a: n.a, cc: n.cc, cci: n.cci, sujet: n.objet, texte: n.texte, messageId: n.messageId, pieces: n.pieces?.map((p) => ({ nom: p.nom, octets: p.contenu.length })), le: le.toISOString() })}\n`);
    return { rangee: false };
  }
  await transportSmtp(n.compte).sendMail({ envelope: { from: n.adresse, to: [...n.a, ...n.cc, ...n.cci] }, raw: part });
  const utilisateur = n.compte?.utilisateur ?? env.smtpUtilisateur;
  const motDePasse = n.compte?.motDePasse ?? env.smtpMotDePasse;
  if (!utilisateur || !motDePasse) return { rangee: false };
  try {
    await deposerDansEnvoyes({ hote: env.imapHote, port: env.imapPort, utilisateur, motDePasse }, garde, le);
    return { rangee: true };
  } catch (erreur) {
    console.error('Mail parti, mais pas rangé dans les envoyés', erreur);
    return { rangee: false };
  }
}
