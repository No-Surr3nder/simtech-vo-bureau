import { simpleParser } from 'mailparser';
import { NextResponse, type NextRequest } from 'next/server';
import type { MailDecode } from '@/lib/courrier/analyse';
import { depotCourrier } from '@/lib/courrier/depot';
import { boiteImap } from '@/lib/courrier/imap';
import { LOT, releverCourrier, type Bilan } from '@/lib/courrier/releve';
import { envServeur } from '@/lib/env';
import { adresseAsso } from '@/lib/mail';
import { pousserNotifications } from '@/lib/notifications/pousser';
import { supabaseAdmin } from '@/lib/supabase/admin';

export const maxDuration = 60;

/**
 * Toutes les 5 minutes, la base (pg_cron) demande le relevé de la boîte de l'asso, avec le jeton
 * rangé dans son coffre. La base vérifie elle-même le jeton : il n'existe nulle part ailleurs.
 */
export async function POST(requete: NextRequest) {
  const jeton = (requete.headers.get('authorization') ?? '').replace(/^Bearer\s+/i, '');
  if (!/^[0-9a-f]{64}$/.test(jeton)) return NextResponse.json({ erreur: 'Non autorisé' }, { status: 401 });
  const { data: valide, error } = await supabaseAdmin().rpc('jeton_courrier_valide', { p_jeton: jeton });
  if (error || valide !== true) return NextResponse.json({ erreur: 'Non autorisé' }, { status: 401 });

  const env = envServeur();
  const adresse = adresseAsso();
  if (!env.smtpUtilisateur || !env.smtpMotDePasse || !adresse) return NextResponse.json({ erreur: 'Boîte non réglée' }, { status: 503 });
  const decoder = async (source: Buffer) =>
    (await simpleParser(source, { skipTextToHtml: true, skipImageLinks: true, maxHtmlLengthToParse: 2_000_000 })) as unknown as MailDecode;
  // La boîte de réception, puis les envoyés (une réponse partie depuis Infomaniak Mail règle le mail).
  // Chacun de son côté : une panne sur l'un n'empêche pas l'autre ; elle est notée et se voit à l'écran.
  const bilans: Record<string, Bilan | { erreur: string }> = {};
  for (const [nom, lot] of [['INBOX', LOT], ['ENVOYES', 20]] as const) {
    try {
      bilans[nom] = await releverCourrier({
        nom, lot, decoder, adresseAsso: adresse, depot: depotCourrier(nom),
        boite: boiteImap({ hote: env.imapHote, port: env.imapPort, utilisateur: env.smtpUtilisateur, motDePasse: env.smtpMotDePasse, dossier: nom }),
      });
    } catch (erreur) {
      console.error(`Relevé du courrier (${nom})`, erreur);
      bilans[nom] = { erreur: 'Relevé impossible' };
    }
  }
  const ajoutes = Object.values(bilans).reduce((n, b) => n + ('ajoutes' in b ? b.ajoutes : 0), 0);
  const envoi = ajoutes > 0 ? await pousserNotifications() : null;
  const enPanne = Object.values(bilans).every((b) => 'erreur' in b);
  return NextResponse.json({ ...bilans, envoi }, { status: enPanne ? 502 : 200 });
}
