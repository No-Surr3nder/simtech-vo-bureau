import 'server-only';
import { promises as fs } from 'node:fs';
import nodemailer from 'nodemailer';
import { envServeur } from '@/lib/env';

export interface Mail {
  a: string;
  sujet: string;
  texte: string;
  html: string;
}

/**
 * Envoi par le serveur d'Infomaniak, depuis l'adresse de l'asso (SMTP_USER).
 * En local et dans les tests (BUREAU_MAILS_LOCAL) : rien ne part, le mail est ajouté au
 * fichier indiqué, une ligne JSON par mail.
 */
export async function envoyerMail(mail: Mail): Promise<void> {
  const env = envServeur();
  if (env.mailsLocaux) {
    await fs.appendFile(env.mailsLocaux, `${JSON.stringify({ ...mail, le: new Date().toISOString() })}\n`);
    return;
  }
  if (!env.smtpUtilisateur || !env.smtpMotDePasse) throw new Error('SMTP_USER ou SMTP_PASS manquant');
  const transport = nodemailer.createTransport({
    host: env.smtpHote,
    port: env.smtpPort,
    secure: env.smtpPort === 465,
    auth: { user: env.smtpUtilisateur, pass: env.smtpMotDePasse },
  });
  await transport.sendMail({
    from: { name: 'SimTech-VO Bureau', address: env.expediteur ?? env.smtpUtilisateur },
    to: mail.a,
    subject: mail.sujet,
    text: mail.texte,
    html: mail.html,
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
