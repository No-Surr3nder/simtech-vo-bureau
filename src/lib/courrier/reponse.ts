import type { DevisResume } from '@/lib/devis/types';
import type { FactureResume } from '@/lib/factures/types';
import { expediteur } from './format';
import type { Mail } from './types';

const DATE_LONGUE = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Europe/Paris' });
const HEURE = new Intl.DateTimeFormat('fr-FR', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Paris' });
/** Au-delà, la citation s'arrête : le fil complet reste dans la boîte du destinataire. */
const LIGNES_CITEES = 60;

/** « Re: Devis D-2027-004 », sans empiler les « Re: ». */
export function objetReponse(objet: string): string {
  const propre = objet.trim() || '(sans objet)';
  return /^re\s*:/i.test(propre) ? propre : `Re: ${propre}`;
}

/** À qui répondre : l'expéditeur du dernier mail reçu ; à défaut, le destinataire du dernier envoi. */
export function mailARepondre(fil: Mail[]): Mail | null {
  const recus = fil.filter((m) => !m.sortant && !m.publicite);
  return recus.at(-1) ?? fil.at(-1) ?? null;
}

export function destinataire(m: Pick<Mail, 'sortant' | 'deAdresse' | 'a'>): string | null {
  return (m.sortant ? m.a[0] : m.deAdresse) ?? null;
}

/** Les en-têtes qui rangent la réponse dans la même conversation chez le destinataire. */
export function enTetesFil(m: Pick<Mail, 'fil' | 'messageId'>): { inReplyTo: string; references: string[] } {
  return { inReplyTo: m.messageId, references: [...new Set([m.fil, m.messageId])] };
}

/** « Le 12 décembre 2026 à 16:42, Paul Exemple <p@…> a écrit : » puis le texte, cité. */
export function citation(m: Pick<Mail, 'recuLe' | 'deNom' | 'deAdresse' | 'texte' | 'sortant'>): string {
  const date = new Date(m.recuLe);
  const qui = m.sortant ? 'SimTech-VO' : m.deNom ? `${expediteur(m)} <${m.deAdresse}>` : m.deAdresse;
  const lignes = m.texte.trim().split('\n');
  const coupees = lignes.slice(0, LIGNES_CITEES).map((l) => (l ? `> ${l}` : '>'));
  if (lignes.length > LIGNES_CITEES) coupees.push('> […]');
  return `Le ${DATE_LONGUE.format(date)} à ${HEURE.format(date)}, ${qui} a écrit :\n${coupees.join('\n')}`;
}

/** Le texte envoyé : la réponse, puis le mail auquel elle répond, cité. */
export function texteEnvoye(reponse: string, cite: Pick<Mail, 'recuLe' | 'deNom' | 'deAdresse' | 'texte' | 'sortant'> | null): string {
  const corps = reponse.replace(/\r\n/g, '\n').trimEnd();
  return cite && cite.texte.trim() ? `${corps}\n\n${citation(cite)}\n` : `${corps}\n`;
}

/** Le brouillon proposé : la formule, la place pour écrire, la signature (au vouvoiement, pour un client). */
export function brouillon(signataire: { prenom: string; nom: string; fonction: string }, adresseAsso: string | null): string {
  const signature = [`${signataire.prenom} ${signataire.nom}`, `${signataire.fonction} · SimTech-VO`, adresseAsso].filter(Boolean).join('\n');
  return `Bonjour,\n\n\n\nBien cordialement,\n${signature}`;
}

/** Une réponse vide (le brouillon tel quel) ne part pas. */
export function reponseVide(texte: string, modele: string): boolean {
  const net = (t: string) => t.replace(/\s+/g, ' ').trim();
  return !net(texte) || net(texte) === net(modele);
}

/** Un identifiant de message propre au domaine de l'asso. */
export function identifiantMessage(adresseAsso: string, aleatoire: string): string {
  const domaine = adresseAsso.split('@')[1] ?? 'simtech-vo.fr';
  return `<${aleatoire}@${domaine}>`;
}

export const echapper = (t: string) => t.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
export const paragraphes = (t: string) => t.trim().split(/\n{2,}/).map((p) => `<p style="margin:0 0 14px">${echapper(p).replace(/\n/g, '<br>')}</p>`).join('');

/** La même réponse en HTML sobre : lisible partout, la citation en retrait comme dans une messagerie. */
export function htmlEnvoye(reponse: string, cite: Pick<Mail, 'recuLe' | 'deNom' | 'deAdresse' | 'texte' | 'sortant'> | null): string {
  const corps = paragraphes(reponse.replace(/\r\n/g, '\n'));
  const bloc = cite && cite.texte.trim()
    ? (() => {
      const [entete, ...lignes] = citation(cite).split('\n');
      const texte = lignes.map((l) => l.replace(/^> ?/, '')).join('\n');
      return `<p style="margin:18px 0 6px;color:#6e6e73">${echapper(entete!)}</p><blockquote style="margin:0;padding-left:12px;border-left:2px solid #d2d2d7;color:#6e6e73">${paragraphes(texte)}</blockquote>`;
    })()
    : '';
  return `<div style="font:15px/1.55 -apple-system,Segoe UI,Arial,sans-serif;color:#1d1d1f;max-width:600px">${corps}${bloc}</div>`;
}

/** Une pièce du dossier qu'on peut joindre à une réponse. */
export interface PieceAJoindre {
  /** « devis:<id> » ou « facture:<id> ». */
  cle: string;
  libelle: string;
  /** Pas encore envoyée : la joindre, c'est l'envoyer (elle sera notée envoyée). */
  premierEnvoi: boolean;
}

/**
 * Les pièces numérotées du dossier qu'on peut joindre : devis validés (envoyés ou acceptés compris),
 * factures validées (envoyées ou payées comprises). Jamais un brouillon ni une pièce annulée.
 */
export function piecesAJoindre(devis: Pick<DevisResume, 'id' | 'numero' | 'statut'>[], factures: Pick<FactureResume, 'id' | 'numero' | 'statut'>[]): PieceAJoindre[] {
  return [
    ...devis.filter((d) => d.numero && ['valide', 'envoye', 'accepte'].includes(d.statut))
      .map((d) => ({ cle: `devis:${d.id}`, libelle: `Devis ${d.numero}`, premierEnvoi: d.statut === 'valide' })),
    ...factures.filter((f) => f.numero && ['validee', 'envoyee', 'payee'].includes(f.statut))
      .map((f) => ({ cle: `facture:${f.id}`, libelle: `Facture ${f.numero}`, premierEnvoi: f.statut === 'validee' })),
  ];
}

/** « avec le devis D-2027-004 », « avec le devis D-… et la facture F-… » */
export function avecPieces(libelles: string[]): string {
  if (libelles.length === 0) return '';
  const pieces = libelles.map((l) => {
    const nom = l.charAt(0).toLowerCase() + l.slice(1);
    return `${nom.startsWith('facture') ? 'la' : 'le'} ${nom}`;
  });
  return `avec ${pieces.length === 1 ? pieces[0] : `${pieces.slice(0, -1).join(', ')} et ${pieces.at(-1)}`}`;
}
