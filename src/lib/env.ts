import { z } from 'zod';

/** Variables publiques : lisibles par le navigateur (adresse du projet Supabase et sa clé publique). */
const schemaPublic = z.object({
  url: z.url(),
  cle: z.string().min(20),
});

export function envPublic() {
  return schemaPublic.parse({
    url: process.env.NEXT_PUBLIC_SUPABASE_URL,
    cle: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
  });
}

/** Variables secrètes : serveur uniquement. Les valeurs vivent dans Vercel, jamais dans le code. */
const schemaServeur = z.object({
  cleSecrete: z.string().min(20),
  smtpHote: z.string().default('mail.infomaniak.com'),
  smtpPort: z.coerce.number().int().default(465),
  smtpUtilisateur: z.string().optional(),
  smtpMotDePasse: z.string().optional(),
  // La boîte de l'asso, relevée en IMAP avec le même compte que l'envoi (SMTP_USER, SMTP_PASS).
  imapHote: z.string().default('mail.infomaniak.com'),
  imapPort: z.coerce.number().int().default(993),
  expediteur: z.string().optional(),
  mailsLocaux: z.string().optional(),
  urlAppli: z.url().default('https://bureau.simtech-vo.fr'),
});

export function envServeur() {
  return schemaServeur.parse({
    cleSecrete: process.env.SUPABASE_SECRET_KEY,
    smtpHote: process.env.SMTP_HOST || undefined,
    smtpPort: process.env.SMTP_PORT || undefined,
    smtpUtilisateur: process.env.SMTP_USER || undefined,
    smtpMotDePasse: process.env.SMTP_PASS || undefined,
    imapHote: process.env.IMAP_HOST || undefined,
    imapPort: process.env.IMAP_PORT || undefined,
    expediteur: process.env.MAIL_EXPEDITEUR || undefined,
    mailsLocaux: process.env.BUREAU_MAILS_LOCAL || undefined,
    urlAppli: process.env.BUREAU_URL || undefined,
  });
}

/** L'adresse publique du Bureau (liens dans les mails et le calendrier). Pas un secret. */
export function urlAppli(): string {
  return z.url().default('https://bureau.simtech-vo.fr').parse(process.env.BUREAU_URL || undefined);
}

/** La clé de l'assistant IA (Console Claude), côté serveur seulement. Absente : l'assistant n'est pas branché. */
export function cleAssistant(): string | null {
  return process.env.ANTHROPIC_API_KEY?.trim() || null;
}
