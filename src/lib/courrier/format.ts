import type { PointARegler } from '@/lib/accueil/phrase';
import { ecartJours } from '@/lib/taches/dates';
import type { EvenementFil } from '@/lib/taches/fil';
import { heureCourte, quandDansLaListe } from '@/lib/messages/format';
import { apercuCorps } from './corps';
import type { Conversation, EtatMail, Mail, VueCourrier } from './types';

const JOUR_ISO = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris', year: 'numeric', month: '2-digit', day: '2-digit' });
const jourParis = (iso: string) => JOUR_ISO.format(new Date(iso));
const plusRecent = (x: Mail, y: Mail) => (x.recuLe < y.recuLe ? 1 : x.recuLe > y.recuLe ? -1 : 0);

/** Qui a écrit : le nom s'il est donné, sinon l'adresse. */
export function expediteur(m: Pick<Mail, 'deNom' | 'deAdresse'>): string {
  return m.deNom?.trim() || m.deAdresse;
}

/** L'autre partie d'un mail : l'expéditeur d'un mail reçu, le premier destinataire d'un mail envoyé. */
export function autrePartie(m: Pick<Mail, 'sortant' | 'deNom' | 'deAdresse' | 'a'>): string {
  return m.sortant ? m.a[0] ?? 'un destinataire' : expediteur(m);
}

/** L'objet, sans les « Re : » et « TR : » empilés. */
export function objetPropre(objet: string): string {
  const propre = objet.replace(/^(\s*(re|tr|fw|fwd|réf)\s*(\[\d+\])?\s*:\s*)+/i, '').trim();
  return propre || '(sans objet)';
}

/** Le début du texte, sur une ligne, pour la liste. */
export function apercu(texte: string, longueur = 140): string {
  return apercuCorps(texte, longueur);
}

/** « 2 pièces jointes · 340 ko » */
export function taillePiece(octets: number): string {
  if (octets < 1024) return `${octets} o`;
  if (octets < 1024 * 1024) return `${Math.round(octets / 1024)} ko`;
  return `${(octets / 1024 / 1024).toLocaleString('fr-FR', { maximumFractionDigits: 1 })} Mo`;
}

/**
 * L'état d'une conversation, d'après ses mails reçus : quelqu'un s'en occupe, sinon il reste
 * un mail à traiter, sinon tout est écarté (publicité), sinon c'est réglé.
 */
export function etatConversation(mails: Mail[]): { etat: EtatMail; prisPar: Mail['prisPar'] } {
  const recus = mails.filter((m) => !m.sortant);
  const pris = recus.find((m) => m.etat === 'en_cours');
  if (pris) return { etat: 'en_cours', prisPar: pris.prisPar };
  if (recus.some((m) => m.etat === 'a_traiter')) return { etat: 'a_traiter', prisPar: null };
  if (recus.length > 0 && recus.every((m) => m.etat === 'ignore')) return { etat: 'ignore', prisPar: null };
  return { etat: 'traite', prisPar: null };
}

/** Les mails regroupés par conversation, la plus récente d'abord. */
export function conversations(mails: Mail[]): Conversation[] {
  const parFil = new Map<string, Mail[]>();
  for (const m of mails) parFil.set(m.fil, [...(parFil.get(m.fil) ?? []), m]);
  const resultat: Conversation[] = [];
  for (const [fil, liste] of parFil) {
    const tries = [...liste].sort(plusRecent);
    const dernier = tries[0]!;
    const dernierRecu = tries.find((m) => !m.sortant);
    const { etat, prisPar } = etatConversation(tries);
    const enAttente = tries.filter((m) => !m.sortant && (m.etat === 'a_traiter' || m.etat === 'en_cours'));
    const range = tries.find((m) => m.dossier || m.client);
    resultat.push({
      fil, id: (dernierRecu ?? dernier).id, objet: objetPropre((dernierRecu ?? dernier).objet),
      correspondant: autrePartie(dernierRecu ?? dernier), dernier, nombre: tries.length, etat, prisPar,
      dossier: range?.dossier ?? null, client: range?.client ?? null,
      attendDepuis: enAttente.at(-1)?.recuLe ?? null, publicite: tries.every((m) => m.publicite || m.sortant) && tries.some((m) => m.publicite),
    });
  }
  return resultat.sort((x, y) => plusRecent(x.dernier, y.dernier));
}

const VUE_DE: Record<EtatMail, VueCourrier> = { a_traiter: 'a_traiter', en_cours: 'en_cours', traite: 'regles', ignore: 'ecartes' };

export function vueDe(c: Pick<Conversation, 'etat'>): VueCourrier {
  return VUE_DE[c.etat];
}

/** « À traiter » montre aussi ce dont tu t'occupes : c'est ta liste de travail. */
export function conversationsDeLaVue(liste: Conversation[], vue: VueCourrier, moi: string): Conversation[] {
  if (vue === 'a_traiter') return liste.filter((c) => c.etat === 'a_traiter' || (c.etat === 'en_cours' && c.prisPar?.id === moi));
  return liste.filter((c) => vueDe(c) === vue);
}

export function compteurs(liste: Conversation[], moi: string): Record<VueCourrier, number> {
  return {
    a_traiter: conversationsDeLaVue(liste, 'a_traiter', moi).length,
    en_cours: liste.filter((c) => c.etat === 'en_cours').length,
    regles: liste.filter((c) => c.etat === 'traite').length,
    ecartes: liste.filter((c) => c.etat === 'ignore').length,
  };
}

/** Depuis combien de temps un mail attend : rien le jour même, puis « depuis 2 jours ». */
export function attente(iso: string | null, aujourdhui: string): string | null {
  if (!iso) return null;
  const jours = ecartJours(jourParis(iso), aujourdhui);
  if (jours <= 0) return null;
  return jours === 1 ? 'depuis hier' : `depuis ${jours} jours`;
}

/** Au-delà, l'accueil regroupe les mails sans responsable en une seule ligne. */
const MAX_A_PRENDRE = 2;

/**
 * Les points du courrier pour l'accueil : les mails dont tu t'occupes, ceux de tes dossiers,
 * et ceux que personne ne suit (regroupés quand il y en a beaucoup). Un mail rangé dans le
 * dossier d'un autre membre est pour lui : il ne s'affiche pas chez toi.
 * `suiveurs` : pour chaque dossier ouvert, les membres qui le suivent.
 */
export function pointsDuCourrier(liste: Conversation[], moi: string, suiveurs: Map<string, string[]>, aujourdhui: string): PointARegler[] {
  const points: PointARegler[] = [];
  const aPrendre: Conversation[] = [];
  for (const c of liste) {
    const detail = [c.objet, attente(c.attendDepuis, aujourdhui)].filter(Boolean).join(' · ');
    const lien = `/courrier/${c.id}`;
    if (c.etat === 'en_cours' && c.prisPar?.id === moi) {
      points.push({ id: `mail:${c.fil}`, titre: `Répondre à ${c.client?.nom ?? c.correspondant}`, detail, pour: 'moi', lien });
    } else if (c.etat === 'a_traiter') {
      const qui = c.dossier ? suiveurs.get(c.dossier.id) ?? [] : [];
      if (qui.includes(moi)) points.push({ id: `mail:${c.fil}`, titre: `${c.client?.nom ?? c.correspondant} a écrit`, detail, pour: 'moi', lien });
      else if (qui.length === 0) aPrendre.push(c);
    }
  }
  if (aPrendre.length > MAX_A_PRENDRE) {
    const plusAncien = [...aPrendre].sort((x, y) => ((x.attendDepuis ?? '') < (y.attendDepuis ?? '') ? -1 : 1))[0]!;
    points.push({
      id: 'courrier:a-prendre', titre: `${aPrendre.length} mails attendent quelqu’un`,
      detail: `Le plus ancien : ${plusAncien.client?.nom ?? plusAncien.correspondant}${attente(plusAncien.attendDepuis, aujourdhui) ? `, ${attente(plusAncien.attendDepuis, aujourdhui)}` : ''}`,
      pour: 'a_prendre', lien: '/courrier',
    });
  } else {
    for (const c of aPrendre) {
      points.push({
        id: `mail:${c.fil}`, titre: `Mail de ${c.client?.nom ?? c.correspondant} à prendre`,
        detail: [c.objet, attente(c.attendDepuis, aujourdhui)].filter(Boolean).join(' · '), pour: 'a_prendre', lien: `/courrier/${c.id}`,
      });
    }
  }
  return points;
}

/** Les mails d'un dossier, dans son fil : qui a écrit, ce que l'asso a envoyé, qui a répondu. */
export function evenementsDesMails(mails: Mail[], moi?: string): EvenementFil[] {
  const titre = (m: Mail) => {
    if (!m.sortant) return `${expediteur(m)} a écrit`;
    if (!m.envoyePar) return `Mail envoyé à ${autrePartie(m)}`;
    return m.envoyePar.id === moi ? `Tu as répondu à ${autrePartie(m)}` : `${m.envoyePar.prenom} a répondu à ${autrePartie(m)}`;
  };
  return mails.map((m) => ({
    cle: `m${m.id}`, le: m.recuLe, auteur: m.envoyePar?.id ?? null, mot: false, lien: `/courrier/${m.id}`,
    titre: titre(m),
    texte: `${objetPropre(m.objet)}${m.texte ? ` · ${apercu(m.texte, 120)}` : ''}`,
  }));
}

export type BoutonMail =
  | { sorte: 'prendre'; libelle: string }
  | { sorte: 'regler'; libelle: string }
  | { sorte: 'rouvrir'; libelle: string };

/** Le seul bouton noir d'un mail : le prendre, le régler, ou le rouvrir. */
export function boutonMail(c: Pick<Conversation, 'etat' | 'prisPar'>, moi: string, sortant: boolean): BoutonMail | null {
  if (c.etat === 'a_traiter') return { sorte: 'prendre', libelle: 'Je m’en occupe' };
  if (c.etat === 'en_cours') return c.prisPar?.id === moi ? { sorte: 'regler', libelle: 'C’est réglé' } : null;
  return sortant ? null : { sorte: 'rouvrir', libelle: 'Rouvrir' };
}

/** Le bouton tel qu'il sera après le geste : on l'affiche tout de suite, sans attendre le serveur. */
export function boutonSuivant(b: BoutonMail): BoutonMail {
  if (b.sorte === 'prendre') return { sorte: 'regler', libelle: 'C’est réglé' };
  if (b.sorte === 'regler') return { sorte: 'rouvrir', libelle: 'Rouvrir' };
  return { sorte: 'prendre', libelle: 'Je m’en occupe' };
}

/** « à 9 h 05 » aujourd'hui, sinon « hier à 9 h 05 », « lundi à… », « 12 déc. à… ». */
export function quandReleve(iso: string, aujourdhui: string): string {
  const jour = jourParis(iso) === aujourdhui ? '' : `${quandDansLaListe(iso, aujourdhui).toLowerCase()} `;
  return `${jour}à ${heureCourte(iso)}`;
}

/**
 * Les points de ma boîte pour l'accueil (moi seul les vois) : chaque mail à traiter, regroupés
 * au-delà de trois.
 */
export function pointsDeMaBoite(liste: Conversation[], aujourdhui: string): PointARegler[] {
  const aTraiter = liste.filter((c) => c.etat === 'a_traiter');
  if (aTraiter.length > 3) {
    return [{ id: 'boite:tous', titre: `${aTraiter.length} mails t’attendent dans ta boîte`, detail: `Le plus récent : ${aTraiter[0]!.correspondant}`, pour: 'moi', lien: '/boite' }];
  }
  return aTraiter.map((c) => ({
    id: `boite:${c.fil}`, titre: `${c.correspondant} t’a écrit`, pour: 'moi' as const, lien: `/boite/${c.id}`,
    detail: [c.objet, attente(c.attendDepuis, aujourdhui)].filter(Boolean).join(' · '),
  }));
}
