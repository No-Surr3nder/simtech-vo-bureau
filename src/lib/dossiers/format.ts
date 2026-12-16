import type { PointARegler } from '@/lib/accueil/phrase';
import { ecartJours, jourEtMois } from '@/lib/taches/dates';
import type { EvenementFil, LigneJournal } from '@/lib/taches/fil';
import { estModifiable, type StatutDevis } from '@/lib/devis/types';
import { estFactureModifiable, type StatutFacture } from '@/lib/factures/types';
import { ETAPES, LIBELLES_ETAPE, type Dossier, type Etape } from './types';

const JOUR_PARIS = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris', year: 'numeric', month: '2-digit', day: '2-digit' });
const JOUR_SEMAINE = new Intl.DateTimeFormat('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' });
const jourParis = (iso: string) => JOUR_PARIS.format(new Date(iso));
const majuscule = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);

/** Le nom qu'on lit en premier : le client d'une affaire, le titre d'un projet. */
export function nomDossier(d: Pick<Dossier, 'sorte' | 'titre' | 'client'>): string {
  return d.sorte === 'affaire' && d.client ? d.client.nom : d.titre;
}

/** La ligne du dessous : l'objet de l'affaire, ou « Projet du bureau ». */
export function objetDossier(d: Pick<Dossier, 'sorte' | 'titre' | 'formation'>, aujourdhui: string): string {
  if (d.sorte === 'projet') return 'Projet du bureau';
  return d.formation && !d.formation.annule ? `${d.titre} · ${jourEtMois(d.formation.jour, aujourdhui)}` : d.titre;
}

export function etapeSuivante(etape: Etape): Etape | null {
  const i = ETAPES.indexOf(etape);
  return i >= 0 && i < ETAPES.length - 1 ? ETAPES[i + 1] : null;
}

/** « aujourd'hui », « hier », « il y a 4 j ». */
export function depuis(iso: string, aujourdhui: string): string {
  const jours = ecartJours(jourParis(iso), aujourdhui);
  if (jours <= 0) return 'aujourd’hui';
  if (jours === 1) return 'hier';
  return `il y a ${jours} j`;
}

export type Ton = 'neutre' | 'attente' | 'retard' | 'fini';

/** Où en est le dossier, en quelques mots, pour la liste. */
export function etatDossier(d: Dossier, aujourdhui: string): { texte: string; ton: Ton } {
  if (d.closLe) return d.issue === 'sans_suite' ? { texte: 'Sans suite', ton: 'neutre' } : { texte: 'Terminé', ton: 'fini' };
  if (d.sorte === 'projet') {
    return d.taches.total > 0 ? { texte: `${d.taches.finies} tâche${d.taches.finies > 1 ? 's' : ''} sur ${d.taches.total}`, ton: 'neutre' } : { texte: 'En cours', ton: 'neutre' };
  }
  const jours = ecartJours(jourParis(d.etapeLe), aujourdhui);
  switch (d.etape) {
    case 'demande':
      return { texte: `Reçue ${depuis(d.etapeLe, aujourdhui)}`, ton: jours >= 3 ? 'retard' : 'attente' };
    case 'devis':
      return { texte: `Devis ${jours <= 0 ? 'depuis aujourd’hui' : `depuis ${jours} j`}`, ton: 'attente' };
    case 'formation': {
      const f = d.formation && !d.formation.annule ? d.formation : null;
      if (!f) return { texte: 'Date à fixer', ton: 'attente' };
      const dans = ecartJours(aujourdhui, f.jour);
      if (dans < 0) return { texte: 'Formation faite : à facturer', ton: 'retard' };
      if (dans === 0) return { texte: 'Formation aujourd’hui', ton: 'attente' };
      return { texte: dans === 1 ? 'Formation demain' : `Formation dans ${dans} j`, ton: 'neutre' };
    }
    case 'facture':
      return { texte: `Facture ${jours <= 0 ? 'depuis aujourd’hui' : `depuis ${jours} j`}`, ton: jours > 30 ? 'retard' : 'attente' };
    case 'paye':
      return { texte: 'Payé : à clore', ton: 'fini' };
    default:
      return { texte: '', ton: 'neutre' };
  }
}

export type BoutonDossier =
  | { sorte: 'prendre'; libelle: string }
  | { sorte: 'etape'; libelle: string; etape: Etape }
  | { sorte: 'clore'; libelle: string }
  | { sorte: 'tache'; libelle: string }
  | { sorte: 'devis'; libelle: string; devis: string | null }
  | { sorte: 'facture'; libelle: string; facture: string | null; devis: string | null }
  | { sorte: 'rouvrir'; libelle: string };

/**
 * Le seul bouton noir du dossier : la prochaine chose à faire, pour celui qui peut la faire.
 * À la demande et au devis, c'est le devis : le préparer, ou reprendre le brouillon.
 */
export function boutonPrincipal(
  d: Dossier, moi: string, admin: boolean, devis: { id: string; statut: StatutDevis }[] = [],
  factures: { id: string; statut: StatutFacture }[] = [], aujourdhui = '9999-12-31',
): BoutonDossier | null {
  const responsable = suitLeDossier(d, moi) || admin;
  if (d.closLe) return responsable ? { sorte: 'rouvrir', libelle: 'Rouvrir' } : null;
  if (!d.responsable) return { sorte: 'prendre', libelle: 'Je prends ce dossier' };
  if (!responsable) return null;
  if (d.sorte === 'projet') return { sorte: 'tache', libelle: 'Ajouter une tâche' };
  if (d.etape === 'demande' || d.etape === 'devis') {
    const brouillon = devis.find((x) => estModifiable(x.statut));
    if (brouillon) return { sorte: 'devis', libelle: 'Reprendre le devis', devis: brouillon.id };
    const valide = devis.find((x) => x.statut === 'valide');
    if (valide) return { sorte: 'devis', libelle: 'Envoyer le devis', devis: valide.id };
    const envoye = devis.find((x) => x.statut === 'envoye');
    if (envoye) return { sorte: 'devis', libelle: 'Suivre le devis', devis: envoye.id };
    if (!devis.some((x) => x.statut === 'accepte')) return { sorte: 'devis', libelle: devis.length ? 'Préparer un nouveau devis' : 'Préparer le devis', devis: null };
  }
  // Après la formation (ou à l'étape Facture) : la facture, depuis le devis accepté.
  const formationFaite = !d.formation || d.formation.annule || d.formation.jour <= aujourdhui;
  if (d.etape === 'facture' || (d.etape === 'formation' && formationFaite)) {
    const enCours = factures.find((f) => estFactureModifiable(f.statut));
    if (enCours) return { sorte: 'facture', libelle: 'Reprendre la facture', facture: enCours.id, devis: null };
    const validee = factures.find((f) => f.statut === 'validee');
    if (validee) return { sorte: 'facture', libelle: 'Envoyer la facture', facture: validee.id, devis: null };
    const envoyee = factures.find((f) => f.statut === 'envoyee');
    if (envoyee) return { sorte: 'facture', libelle: 'Noter le paiement', facture: envoyee.id, devis: null };
    const accepte = devis.find((x) => x.statut === 'accepte');
    if (accepte && !factures.some((f) => f.statut !== 'annulee')) {
      // Une facture annulée par un avoir se refait depuis le même devis.
      return { sorte: 'facture', libelle: factures.length ? 'Refaire la facture' : 'Préparer la facture', facture: null, devis: accepte.id };
    }
  }
  const suivante = d.etape ? etapeSuivante(d.etape) : null;
  if (suivante) return { sorte: 'etape', libelle: `Étape suivante : ${LIBELLES_ETAPE[suivante]}`, etape: suivante };
  return { sorte: 'clore', libelle: 'Clore le dossier' };
}

export type VueDossiers = 'tous' | 'miens' | 'a_prendre' | 'finis';

/** La liste : à prendre d'abord, puis le plus récemment touché ; les clos à part. */
export function dossiersDeLaVue(dossiers: Dossier[], moi: string, vue: VueDossiers): Dossier[] {
  const ouverts = dossiers.filter((d) => !d.closLe)
    .sort((a, b) => Number(!!a.responsable) - Number(!!b.responsable) || (a.majLe < b.majLe ? 1 : a.majLe > b.majLe ? -1 : 0));
  if (vue === 'finis') return dossiers.filter((d) => d.closLe).sort((a, b) => ((a.closLe ?? '') < (b.closLe ?? '') ? 1 : -1));
  if (vue === 'miens') return ouverts.filter((d) => suitLeDossier(d, moi));
  if (vue === 'a_prendre') return ouverts.filter((d) => !d.responsable);
  return ouverts;
}

export function compteurs(dossiers: Dossier[], moi: string): Record<VueDossiers, number> {
  return {
    tous: dossiersDeLaVue(dossiers, moi, 'tous').length,
    miens: dossiersDeLaVue(dossiers, moi, 'miens').length,
    a_prendre: dossiersDeLaVue(dossiers, moi, 'a_prendre').length,
    finis: dossiersDeLaVue(dossiers, moi, 'finis').length,
  };
}

/** Le responsable ou le second membre : tous deux suivent le dossier, avec les mêmes droits. */
export const suitLeDossier = (d: { responsable: { id: string } | null; binome?: { id: string } | null }, moi: string) =>
  d.responsable?.id === moi || d.binome?.id === moi;

/** « Julien », « Julien ou Loïc » : qui s'occupe du dossier, pour « C'est … qui envoie ». */
export const quiSuit = (d: { responsable: { prenom: string } | null; binome?: { prenom: string } | null }) =>
  [d.responsable?.prenom, d.binome?.prenom].filter(Boolean).join(' ou ') || null;

/**
 * Pour l'accueil : un dossier que personne n'a pris est « à prendre » ; une demande qui
 * t'attend, ou une formation faite qui n'est pas facturée, est « pour toi ».
 */
export function pointsDesDossiers(dossiers: Dossier[], moi: string, aujourdhui: string): PointARegler[] {
  const points: PointARegler[] = [];
  for (const d of dossiers) {
    if (d.closLe || d.sorte !== 'affaire') continue;
    if (!d.responsable) {
      points.push({ id: `dossier:${d.id}`, titre: `${nomDossier(d)} attend quelqu’un`, detail: d.titre, pour: 'a_prendre' });
    } else if (suitLeDossier(d, moi) && d.etape === 'demande') {
      points.push({ id: `dossier:${d.id}`, titre: `Répondre à ${nomDossier(d)}`, detail: d.titre, pour: 'moi' });
    } else if (suitLeDossier(d, moi) && d.etape === 'formation' && d.formation && !d.formation.annule && d.formation.jour < aujourdhui) {
      points.push({ id: `dossier:${d.id}`, titre: `Facturer ${nomDossier(d)}`, detail: `Formation du ${jourEtMois(d.formation.jour, aujourdhui)}`, pour: 'moi' });
    }
  }
  return points;
}

export interface NoteDossier { id: string; le: string; auteur: string; texte: string }

/** Le fil du dossier, en phrases : ouvert, pris, passé, étapes, clos ; et les notes du bureau. */
export function filDeDossier(journal: LigneJournal[], notes: NoteDossier[], prenoms: Map<string, string>, moi: string, devis: LigneJournal[] = []): EvenementFil[] {
  const nom = (id: unknown) => (typeof id === 'string' ? (id === moi ? 'toi' : prenoms.get(id) ?? 'un ancien membre') : '');
  const evenements: EvenementFil[] = [];
  for (const ligne of journal) {
    const estMoi = ligne.auteur === moi;
    const qui = estMoi ? 'Tu' : ligne.auteur ? prenoms.get(ligne.auteur) ?? 'Un ancien membre' : 'Quelqu’un';
    const a = estMoi ? 'as' : 'a';
    const ajouter = (titre: string, texte?: string, suffixe = '') =>
      evenements.push({ cle: `j${ligne.id}${suffixe}`, le: ligne.le, auteur: ligne.auteur, titre, texte, mot: false });
    if (ligne.action === 'insert') {
      const pour = ligne.apres?.responsable;
      ajouter(`${qui} ${a} ouvert le dossier`, pour ? `Pour ${nom(pour)}.` : 'À prendre.');
      continue;
    }
    if (ligne.action !== 'update' || !ligne.avant || !ligne.apres) continue;
    const { avant, apres } = ligne;
    if (avant.responsable !== apres.responsable) {
      if (!apres.responsable) ajouter(`${qui} l’${a} remis à prendre`, undefined, 'r');
      else if (!avant.responsable && apres.responsable === ligne.auteur) ajouter(`${qui} l’${a} pris`, undefined, 'r');
      else ajouter(`${qui} l’${a} passé à ${nom(apres.responsable)}`, undefined, 'r');
    }
    if (avant.binome !== apres.binome) {
      if (apres.binome) ajouter(`${qui} ${a} mis ${nom(apres.binome)} en second sur le dossier`, undefined, 'b');
      else if (avant.binome && avant.binome !== apres.responsable) ajouter(`${qui} ${a} retiré ${nom(avant.binome)} du dossier`, undefined, 'b');
    }
    if (avant.etape !== apres.etape && typeof apres.etape === 'string') {
      const recule = ETAPES.indexOf(apres.etape as Etape) < ETAPES.indexOf(avant.etape as Etape);
      ajouter(`${qui} l’${a} ${recule ? 'remis' : 'passé'} à l’étape ${LIBELLES_ETAPE[apres.etape as Etape]}`, undefined, 'e');
    }
    if (!avant.clos_le && apres.clos_le) ajouter(`${qui} l’${a} clos`, apres.issue === 'sans_suite' ? 'Sans suite.' : 'Terminé.', 'c');
    if (avant.clos_le && !apres.clos_le) ajouter(`${qui} l’${a} rouvert`, undefined, 'c');
    if (avant.titre !== apres.titre) ajouter(`${qui} l’${a} renommé`, `« ${String(apres.titre)} »`, 't');
    if (avant.note !== apres.note) ajouter(`${qui} ${a} changé la description`, undefined, 'n');
    if (avant.client !== apres.client) ajouter(`${qui} ${a} changé le client`, undefined, 'k');
  }
  for (const ligne of devis) {
    const estMoi = ligne.auteur === moi;
    const qui = estMoi ? 'Tu' : ligne.auteur ? prenoms.get(ligne.auteur) ?? 'Un ancien membre' : 'Quelqu’un';
    const a = estMoi ? 'as' : 'a';
    if (ligne.action === 'insert') evenements.push({ cle: `d${ligne.id}`, le: ligne.le, auteur: ligne.auteur, titre: `${qui} ${a} commencé un devis`, mot: false });
    if (ligne.action === 'delete') {
      const numero = typeof ligne.avant?.numero === 'string' ? ` ${ligne.avant.numero}` : '';
      evenements.push({ cle: `d${ligne.id}`, le: ligne.le, auteur: ligne.auteur, titre: `${qui} ${a} supprimé un brouillon de devis${numero}`, mot: false });
    }
  }
  for (const n of notes) {
    evenements.push({ cle: `n${n.id}`, le: n.le, auteur: n.auteur, titre: n.auteur === moi ? 'Toi' : prenoms.get(n.auteur) ?? 'Un ancien membre', texte: n.texte, mot: true });
  }
  return evenements.sort((x, y) => (x.le < y.le ? -1 : x.le > y.le ? 1 : 0));
}

/** « Jeudi 21 janvier · 8 h 30 · Centre de secours » pour la formation du dossier. */
export function quandFormation(f: { jour: string; heureDebut: string | null; lieu: string | null }): string {
  const jour = majuscule(JOUR_SEMAINE.format(new Date(`${f.jour}T12:00:00Z`)));
  const heure = f.heureDebut ? `${Number(f.heureDebut.slice(0, 2))} h${f.heureDebut.slice(3, 5) !== '00' ? ` ${f.heureDebut.slice(3, 5)}` : ''}` : null;
  return [jour, heure, f.lieu].filter(Boolean).join(' · ');
}

/** Pour chaque dossier ouvert, les membres qui le suivent : un mail de leur dossier est pour eux. */
export function suiveurs(dossiers: Dossier[]): Map<string, string[]> {
  return new Map(dossiers.filter((d) => !d.closLe).map((d) => [d.id, [d.responsable?.id, d.binome?.id].filter((x): x is string => !!x)]));
}
