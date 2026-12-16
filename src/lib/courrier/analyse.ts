import { texteDepuisHtml } from './html';

/**
 * Un mail relevé dans la boîte de l'asso, réduit à ce que le bureau lit : qui, à qui, quoi, le
 * texte (sans l'historique cité ni le HTML), les noms des pièces jointes. Sans réseau : testé seul.
 */

export interface MailRecu {
  message_id: string;
  /** Le fil : le premier mail de la conversation (References, sinon In-Reply-To, sinon lui-même). */
  fil: string;
  sortant: boolean;
  de_nom: string | null;
  de_adresse: string;
  a: string[];
  objet: string;
  recu_le: string;
  texte: string;
  pieces: { nom: string; type: string; taille: number }[];
  publicite: boolean;
  reference: string | null;
  uid: number;
}

interface Adresse { name?: string; address?: string }
interface Adresses { value: Adresse[] }
/** Ce que mailparser rend d'un mail (le strict nécessaire, pour tester sans lui). */
export interface MailDecode {
  messageId?: string;
  inReplyTo?: string;
  references?: string | string[];
  from?: Adresses;
  replyTo?: Adresses;
  to?: Adresses | Adresses[];
  cc?: Adresses | Adresses[];
  subject?: string;
  date?: Date;
  text?: string;
  /** Le HTML du mail (mailparser : false s'il n'y en a pas). On en tire le texte, on ne le garde pas. */
  html?: string | false;
  attachments: { filename?: string; contentType: string; size: number; related?: boolean; contentDisposition?: string }[];
  headers: Map<string, unknown>;
}

const LIMITE_TEXTE = 20_000;
const REFERENCE = /\b([DFA]-\d{4}-\d{3,})\b/;
const ADRESSE_AUTOMATE = /^(no-?reply|ne-?pas-?repondre|newsletter|mailer-daemon|postmaster|bounce)[^@]*@/i;

/**
 * Un texte que la base accepte : sans caractère nul ni moitié d'émoji isolée (un mail mal encodé, ou
 * coupé en plein émoji), sinon tout le lot serait refusé et le relevé bloqué sur ce mail.
 */
export function texteSur(texte: string): string {
  return texte.replace(/\u0000/g, '').replace(/[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g, '');
}

/** Coupe à `max` caractères sans casser un émoji en deux. */
export function couper(texte: string, max: number): string {
  if (texte.length <= max) return texte;
  const coupe = texte.slice(0, max);
  return /[\uD800-\uDBFF]$/.test(coupe) ? coupe.slice(0, -1) : coupe;
}

const nettoyerId = (id: string | undefined) => {
  const t = id ? texteSur(id).trim() : '';
  return t ? couper(t, 998) : null;
};
const liste = (a?: Adresses | Adresses[]) => (Array.isArray(a) ? a : a ? [a] : []).flatMap((x) => x.value);

/** Le texte nouveau d'un mail : on coupe à « Le … a écrit : » et on retire les lignes citées « > ». */
export function sansCitation(texte: string): string {
  const lignes = texte.replace(/\r\n?/g, '\n').split('\n');
  const garder: string[] = [];
  for (const ligne of lignes) {
    const l = ligne.trim();
    if (/^(Le .{3,200} a écrit ?:|On .{3,200} wrote:|-{2,}\s*(Original Message|Message d['’]origine|Message original)\s*-{2,}|_{10,})$/i.test(l)) break;
    if (/^(De|From)\s?:\s.+/i.test(l) && garder.length > 0 && garder.at(-1)?.trim() === '') break;
    if (l.startsWith('>')) continue;
    garder.push(ligne.replace(/\s+$/, ''));
  }
  return garder.join('\n').replace(/\n{3,}/g, '\n\n').trim();
}

/** Publicité, lettre d'information, réponse automatique : grisée, sans alerte. */
export function estPublicite(entetes: Map<string, unknown>, adresse: string): boolean {
  const valeur = (cle: string) => String(entetes.get(cle) ?? '').toLowerCase();
  // mailparser range les en-têtes « List-* » sous « list » ; on accepte les deux formes.
  if (entetes.has('list') || entetes.has('list-unsubscribe') || entetes.has('list-id')) return true;
  if (['bulk', 'list', 'junk'].includes(valeur('precedence'))) return true;
  const auto = valeur('auto-submitted');
  if (auto && auto !== 'no') return true;
  return ADRESSE_AUTOMATE.test(adresse);
}

/** Le mail décodé, réduit et prêt à ranger. Rend null s'il n'a pas d'expéditeur lisible. */
export function analyserMail(m: MailDecode, ctx: { uid: number; uidValidite: number; adresseAsso: string; dateInterne?: Date | null; maintenant?: Date; boite?: string }): MailRecu | null {
  const asso = ctx.adresseAsso.trim().toLowerCase();
  const expediteur = m.from?.value.find((x) => x.address);
  const brute = expediteur?.address?.trim().toLowerCase();
  // Le formulaire du site écrit depuis contact@ pour le compte de la personne (« Répondre à ») :
  // c'est un mail reçu d'elle, pas un mail envoyé par l'asso.
  const relais = brute === asso && /^\[Site\]/.test((m.subject ?? '').trim())
    ? liste(m.replyTo).find((x) => x.address && x.address.trim().toLowerCase() !== asso)
    : undefined;
  const de = relais ?? expediteur;
  const adresse = de?.address?.trim().toLowerCase();
  if (!adresse || adresse.length < 3) return null;
  // Sans identifiant : on en fabrique un, propre à la boîte (les numéros UID de deux dossiers se recoupent).
  const boite = ctx.boite && ctx.boite !== 'INBOX' ? `${ctx.boite.toLowerCase()}-` : '';
  const messageId = nettoyerId(m.messageId) ?? `<releve-${boite}${ctx.uidValidite}-${ctx.uid}@bureau.simtech-vo.fr>`;
  const references = (Array.isArray(m.references) ? m.references : m.references ? m.references.split(/\s+/) : []).map(nettoyerId).filter((x): x is string => !!x);
  const fil = references[0] ?? nettoyerId(m.inReplyTo) ?? messageId;
  const maintenant = ctx.maintenant ?? new Date();
  // Une date d'en-tête absente ou dans le futur : la date d'arrivée dans la boîte fait foi.
  const date = m.date && !Number.isNaN(m.date.getTime()) && m.date.getTime() < maintenant.getTime() + 86_400_000 ? m.date : ctx.dateInterne ?? maintenant;
  // Le HTML donne un texte plus propre que la version « texte » des lettres d'information (aperçu
  // caché, liens entre crochets, lignes collées) ; sans HTML, ou s'il ne donne rien, le texte fourni.
  const brut = texteSur(((m.html ? texteDepuisHtml(m.html) : '') || (m.text ?? '')).trim());
  const texte = couper(sansCitation(brut) || brut, LIMITE_TEXTE);
  const objet = couper(texteSur(m.subject ?? '').replace(/\s+/g, ' ').trim(), 500);
  const destinataires = [...new Set([...liste(m.to), ...liste(m.cc)].map((x) => couper(texteSur(x.address ?? '').trim().toLowerCase(), 320)).filter((x) => !!x))].slice(0, 50);
  const pieces = m.attachments
    .filter((p) => !p.related && p.contentDisposition !== 'inline')
    .slice(0, 30)
    .map((p) => ({ nom: couper(texteSur(p.filename ?? '') || 'pièce jointe', 200), type: couper(texteSur(p.contentType), 100), taille: p.size }));
  const sortant = adresse === asso;
  return {
    message_id: messageId, fil, sortant, de_nom: couper(texteSur(de?.name ?? '').trim(), 200) || null, de_adresse: couper(texteSur(adresse), 320),
    a: destinataires, objet, recu_le: date.toISOString(), texte, pieces,
    publicite: !sortant && estPublicite(m.headers, adresse),
    reference: objet.match(REFERENCE)?.[1] ?? texte.match(REFERENCE)?.[1] ?? null,
    uid: ctx.uid,
  };
}
