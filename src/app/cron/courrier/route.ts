import { simpleParser } from 'mailparser';
import { NextResponse, type NextRequest } from 'next/server';
import type { MailDecode } from '@/lib/courrier/analyse';
import { depotCourrier } from '@/lib/courrier/depot';
import { boiteImap, type AccesImap } from '@/lib/courrier/imap';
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

  // Une boîte : la réception, puis les envoyés (une réponse partie d'ailleurs règle le mail). Chacun de
  // son côté : une panne sur l'un n'empêche pas l'autre ; elle est notée et se voit à l'écran.
  const releverBoite = async (acces: AccesImap, adresseBoite: string, membre: string | null) => {
    const bilans: Record<string, Bilan | { erreur: string }> = {};
    for (const [nom, lot] of [['INBOX', membre ? 25 : LOT], ['ENVOYES', 20]] as const) {
      try {
        bilans[nom] = await releverCourrier({
          nom, lot, decoder, adresseAsso: adresseBoite, depot: depotCourrier(membre ? `perso:${membre}:${nom}` : nom, membre),
          boite: boiteImap({ ...acces, dossier: nom }),
        });
      } catch (erreur) {
        console.error(`Relevé du courrier (${membre ? 'boîte perso' : 'contact@'}, ${nom})`, erreur instanceof Error ? erreur.message : erreur);
        bilans[nom] = { erreur: 'Relevé impossible' };
      }
    }
    return bilans;
  };

  // Les boîtes perso branchées : leur mot de passe vient du coffre de la base, au serveur seul.
  const perso = await supabaseAdmin().rpc('boites_a_relever');
  if (perso.error) console.error('Boîtes perso à relever', perso.error.message);
  const boites = (perso.data ?? []) as { membre: string; adresse: string; mot_de_passe: string }[];
  const serveur = { hote: env.imapHote, port: env.imapPort };
  const [contact, ...persos] = await Promise.all([
    releverBoite({ ...serveur, utilisateur: env.smtpUtilisateur, motDePasse: env.smtpMotDePasse }, adresse, null),
    ...boites.map((b) => releverBoite({ ...serveur, utilisateur: b.adresse, motDePasse: b.mot_de_passe }, b.adresse, b.membre)),
  ]);
  const ajoutes = [contact, ...persos].flatMap((b) => Object.values(b!)).reduce((n, b) => n + ('ajoutes' in b ? b.ajoutes : 0), 0);
  const envoi = ajoutes > 0 ? await pousserNotifications() : null;
  const enPanne = Object.values(contact!).every((b) => 'erreur' in b);
  // Rien de personnel dans la réponse (elle est gardée par la base) : des nombres seulement.
  const resumePerso = { boites: boites.length, ajoutes: persos.flatMap((b) => Object.values(b)).reduce((n, b) => n + ('ajoutes' in b ? b.ajoutes : 0), 0), pannes: persos.flatMap((b) => Object.values(b)).filter((b) => 'erreur' in b).length };
  return NextResponse.json({ ...contact, perso: resumePerso, envoi }, { status: enPanne ? 502 : 200 });
}
