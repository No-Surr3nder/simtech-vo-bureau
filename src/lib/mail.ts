import 'server-only';
import { promises as fs } from 'node:fs';
import nodemailer from 'nodemailer';
import { envServeur } from '@/lib/env';

export interface Mail {
  a: string;
  sujet: string;
  texte: string;
  html: string;
  /** Nom affiché de l'expéditeur ; par défaut « SimTech-VO Bureau » (mails de l'appli). */
  nomExpediteur?: string;
  /** Copies cachées : l'adresse de l'asso (trace dans sa boîte), la personne qui envoie. */
  copiesCachees?: string[];
  pieces?: { nom: string; contenu: Buffer; type: string }[];
}

/** Le serveur d'envoi d'Infomaniak, avec le compte de la boîte de l'asso, ou celui d'une boîte perso. */
export function transportSmtp(compte?: { utilisateur: string; motDePasse: string }) {
  const env = envServeur();
  const utilisateur = compte?.utilisateur ?? env.smtpUtilisateur;
  const motDePasse = compte?.motDePasse ?? env.smtpMotDePasse;
  if (!utilisateur || !motDePasse) throw new Error('SMTP_USER ou SMTP_PASS manquant');
  return nodemailer.createTransport({
    host: env.smtpHote,
    port: env.smtpPort,
    secure: env.smtpPort === 465,
    auth: { user: utilisateur, pass: motDePasse },
    connectionTimeout: 15_000, greetingTimeout: 10_000, socketTimeout: 45_000,
  });
}

/** L'adresse de l'asso, d'où partent les mails (et où arrivent les réponses). */
export function adresseAsso(): string | undefined {
  const env = envServeur();
  return env.expediteur ?? env.smtpUtilisateur;
}

/**
 * Envoi par le serveur d'Infomaniak, depuis l'adresse de l'asso (SMTP_USER).
 * En local et dans les tests (BUREAU_MAILS_LOCAL) : rien ne part, le mail est ajouté au
 * fichier indiqué, une ligne JSON par mail.
 */
export async function envoyerMail(mail: Mail): Promise<void> {
  const env = envServeur();
  if (env.mailsLocaux) {
    const { pieces, ...reste } = mail;
    const resume = pieces?.map((p) => ({ nom: p.nom, type: p.type, octets: p.contenu.length }));
    await fs.appendFile(env.mailsLocaux, `${JSON.stringify({ ...reste, pieces: resume, le: new Date().toISOString() })}\n`);
    return;
  }
  const transport = transportSmtp();
  const adresse = env.expediteur ?? env.smtpUtilisateur!;
  await transport.sendMail({
    from: { name: mail.nomExpediteur ?? 'SimTech-VO Bureau', address: adresse },
    replyTo: adresse,
    to: mail.a,
    bcc: mail.copiesCachees?.length ? mail.copiesCachees : undefined,
    subject: mail.sujet,
    text: mail.texte,
    html: mail.html,
    attachments: mail.pieces?.map((p) => ({ filename: p.nom, content: p.contenu, contentType: p.type })),
  });
}

const echapper = (t: string) => t.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

/** Gabarit sobre, lisible sur téléphone, dans la charte (Inter, orange de l'asso en signature). */
export function gabarit(avant: string[], encadre?: string, apres: string[] = []): string {
  const para = (p: string) => `<p style="margin:0 0 14px">${echapper(p)}</p>`;
  const bloc = encadre
    ? `<p style="margin:8px 0 18px;font:600 28px/1.2 'JetBrains Mono',Menlo,monospace;letter-spacing:4px;color:#1d1d1f">${echapper(encadre)}</p>`
    : '';
  return `<div style="font:15px/1.5 Inter,-apple-system,Segoe UI,sans-serif;color:#1d1d1f;max-width:480px">
<p style="margin:0 0 18px"><span style="display:inline-block;width:22px;height:22px;border-radius:6px;background:#f97316;color:#fff;font-weight:700;text-align:center;line-height:22px">S</span>&nbsp; <b>SimTech-VO · Bureau</b></p>
${avant.map(para).join('')}${bloc}${apres.map(para).join('')}</div>`;
}

/** Pour un client : des paragraphes simples, sans habillage, lisibles partout. */
export function gabaritClient(texte: string): string {
  const paragraphes = texte.split(/\n{2,}/).map((p) => `<p style="margin:0 0 14px">${echapper(p).replace(/\n/g, '<br>')}</p>`);
  return `<div style="font:15px/1.55 -apple-system,Segoe UI,Arial,sans-serif;color:#1d1d1f;max-width:560px">${paragraphes.join('')}</div>`;
}
